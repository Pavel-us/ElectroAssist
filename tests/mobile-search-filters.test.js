'use strict';
/* Мобильная шапка: раскрывающийся поиск без мобильных фильтров; десктопная панель фильтров сохранена. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'ui.js'), 'utf8');
const hmenu = fs.readFileSync(path.join(root, 'hmenu.js'), 'utf8');

assert.match(html, /<button id="qToggle"[^>]*aria-controls="q"[^>]*aria-expanded="false"/, 'mobile search toggle is in the header');
assert.match(html, /<button id="qBack"[^>]*aria-label="Закрыть поиск"/, 'search mode has a back action');
assert.match(html, /<input id="q" placeholder="Поиск: pt100, замыкание, CRC… или «7,5 кВт 380 В»"/, 'desktop search field is unchanged');
assert.ok(!html.includes('id="filterSheet"'), 'mobile filter sheet dialog is removed');
assert.ok(!ui.includes('mobile-filter-trigger') && !ui.includes('filtersOpen'), 'mobile filter trigger is not rendered');

assert.ok(hmenu.includes('function setSearch(open)') && hmenu.includes("h.classList.toggle('search-open'"), 'header search toggles search-open state');
assert.ok(hmenu.includes("q.getAttribute('placeholder')") && hmenu.includes("'Поиск…'"), 'mobile placeholder is shortened without touching desktop');
assert.ok(hmenu.includes("e.key !== 'Escape'") && hmenu.includes("setSearch(false)"), 'Escape closes search');
assert.ok(hmenu.includes("qToggle.addEventListener('click'") && hmenu.includes("qBack.addEventListener('click'"), 'search buttons are wired');

assert.ok(ui.includes('function filterControlsHtml()'), 'desktop filter controls are preserved');
assert.ok(ui.includes('function catalogFilterBar(q)') && ui.includes("details class=\"catalog-filters\""), 'catalog filter bar renders only the desktop filter panel');
assert.ok(!ui.includes('mobile-search-chip') && !ui.includes('data-clear-search'), 'mobile filter/search chip bar is removed');
assert.ok(ui.includes("closest('[data-filter]')") && ui.includes("closest('[data-filter-tag],[data-filter-reset]')"), 'desktop filter handlers remain wired');
assert.ok(!ui.includes("closest('#list [data-filter]')"), 'filter handlers are not limited to the list container');

assert.ok(html.includes('#qBack,#qToggle{display:none}'), 'search buttons stay hidden on desktop');
assert.ok(html.includes('@media(max-width:760px){') && html.includes('body>header #qToggle{display:inline-flex;margin-left:auto}'), 'search toggle is mobile-only and pushes the search-to-settings group to the right, leaving the app icon on the left');
assert.ok(html.includes('body>header #q{display:none}') && html.includes('body>header.search-open #q{display:block'), 'mobile search is hidden until opened');
assert.ok(html.includes('body>header.search-open #home,body>header.search-open #qToggle,body>header.search-open #hmenu'), 'search mode frees the header row');
assert.ok(html.includes('.catalog-filters{display:none!important}'), 'desktop filter block is hidden on mobile');
assert.ok(!html.includes('.mobile-filter-bar{display:flex;') && !html.includes('.filter-sheet{position:fixed'), 'mobile filter bar and sheet styles are removed');
assert.ok(html.includes('body>header{flex-wrap:nowrap;gap:8px;padding:8px 10px;position:relative;top:auto}'), 'mobile header scrolls with the list so cards are not clipped underneath it');
assert.ok(html.includes('@media (max-height:560px) and (max-width:1024px) and (orientation:landscape){'), 'mobile header and single-column layout also apply to landscape phones');
assert.ok(html.includes('body>header #qToggle{display:inline-flex;margin-left:auto}'), 'landscape mobile keeps the app icon on the left and controls on the right');
assert.ok(html.includes('.app{grid-template-columns:1fr}') && html.includes('.app.open .list{display:none}'), 'landscape phone uses the single-column mobile list/panel layout');
assert.ok(hmenu.includes("(max-width:760px), (max-height:560px) and (max-width:1024px) and (orientation:landscape)"), 'mobile search detection follows the landscape phone media query');

console.log('Мобильная шапка: раскрывающийся поиск и чистая лента без мобильного фильтра — PASS');
