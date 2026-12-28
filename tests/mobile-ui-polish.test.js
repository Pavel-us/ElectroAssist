'use strict';
/* Mobile UI regressions for result dialogs, readers and reference tables. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..', 'src');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

const blocks = read('result-blocks.js');
assert.ok(blocks.includes('@media(max-width:900px), (max-height:560px)'), 'result dialogs switch to mobile layout in portrait and short landscape');
assert.ok(blocks.includes("matchMedia('(max-width:900px), (max-height:560px)')"), 'mobile card detection follows the same responsive rule');
assert.ok(blocks.includes('.rb-dialog-tools>input{') && !blocks.includes('.rb-dialog-tools input{'), 'dialog search styling does not leak into facet checkboxes');
assert.ok(blocks.includes('.rb-multiselect-list input{width:16px;height:16px'), 'facet checkboxes keep their native compact size');
assert.ok(blocks.includes('.rb-dialog-tabs button{flex:1 1 140px'), 'filter tabs fit the dialog width and wrap instead of clipping');
assert.ok(blocks.includes('.rb-mobile-card-field-wide'), 'long card values span both mobile columns');
assert.ok(blocks.includes('.rb-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;margin:0;inset:0'), 'fullscreen dialog is pinned to the viewport without horizontal shift');
assert.ok(blocks.includes('.rb-dialog-scroll{overflow-x:hidden;overflow-y:auto'), 'dialog scroller never pans the whole dialog horizontally');

const ref = read('ref.js');
assert.ok(ref.includes('.ref-table-wrap{max-width:100%;overflow-x:auto'), 'reference tables scroll inside their own wrapper');
assert.ok(ref.includes("querySelectorAll('table')"), 'reference tables are wrapped at open time');
assert.ok(ref.includes('.ref-head h2{font-size:16px}'), 'reference heading is compact on mobile');
assert.ok(ref.includes('function prepareRefTables(root)') && ref.includes("tbl.classList.add('ref-table-cards')") && ref.includes("cells[c].setAttribute('data-label',heads[c])"), 'reference tables are annotated with column labels for mobile cards');
assert.ok(ref.includes('.ref table.ref-table-cards{display:block;width:100%;min-width:0'), 'mobile reference tables render as full-width cards without horizontal scrolling');
assert.ok(ref.includes(".ref table.ref-table-cards td::before{content:attr(data-label)"), 'card fields show their column label');

assert.ok(blocks.includes('.rb-dialog-list>.rb-scroll{display:none}') && blocks.includes('.rb-dialog-list>.rb-mobile-cards{display:grid'), 'inline result tables also switch to cards on mobile');
assert.ok(read('index.html').includes('.tool-head .tool-actions{display:contents}'), 'desktop tool header keeps flat flex layout');
assert.ok(read('ui.js').includes('<div class="tool-actions"><button type="button" class="wiki-help wiki-tool-help"'), 'tool header groups help, flag and journal actions');
assert.ok(read('index.html').includes('.result-label{flex:1 1 0;min-width:0;overflow-wrap:anywhere;word-break:break-word}'), 'long result labels wrap inside their column on mobile');
assert.ok(read('index.html').includes('.result-value strong{display:block;max-width:100%;min-width:0;font-weight:700;overflow-wrap:anywhere;word-break:break-word}'), 'long result values stay inside the value column');
assert.ok(read('index.html').includes('@media(max-width:560px){.row{gap:8px}.result-value,.row>b{max-width:52%}}'), 'mobile result columns reserve space for labels');
assert.ok(read('index.html').includes('.tool-head{display:grid;grid-template-columns:auto minmax(0,1fr)') && read('index.html').includes('.tool-head .tool-actions{grid-column:1/-1;grid-row:2;display:flex'), 'mobile tool header gives the title its own row and moves actions below');

console.log('Мобильный интерфейс: окно списков, фильтры, карточки и справочные таблицы — PASS');
