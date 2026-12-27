'use strict';
/* Result shell: status header, source badge, counts and copy-result action. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const blocks = require('../src/result-blocks.js');
const ui = fs.readFileSync(path.join(__dirname, '../src/ui.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const pilot = fs.readFileSync(path.join(__dirname, '../src/pilot.js'), 'utf8');
const journal = fs.readFileSync(path.join(__dirname, '../src/journal.js'), 'utf8');

/* Pure status/count helper. */
{
  const ok = blocks.resultStatus([['Сечение', 4, 'мм²', 'ok']]);
  assert.deepEqual([ok.status, ok.label, ok.errors, ok.warnings], ['ok', '✓ Проходит', 0, 0]);
  assert.equal(ok.counts, 'Ошибок: 0 · Замечаний: 0');

  const warn = blocks.resultStatus([['Проверка резерва', 'резерв недостаточен', '', 'warn']]);
  assert.deepEqual([warn.status, warn.label, warn.errors, warn.warnings, warn.notes], ['warn', '! Есть замечания', 0, 1, 0]);
  assert.equal(warn.counts, 'Ошибок: 0 · Замечаний: 1');

  const notesOnly = blocks.resultStatus([
    ['Причина выбора сечения', 'Пояснение выбора', '', 'warn'],
    ['Ограничение', 'Проверить по каталогу', '', 'warn'],
    ['Примечание по защите от перегрузки', 'Формально выполняется', '', 'warn'],
    ['Проверка отключения при КЗ', 'требуется отдельно', '', 'warn']
  ]);
  assert.deepEqual([notesOnly.status, notesOnly.label, notesOnly.warnings, notesOnly.notes], ['ok', '✓ Проходит', 0, 4]);
  assert.equal(notesOnly.counts, 'Ошибок: 0 · Замечаний: 0 · Примечаний: 4');

  const core = require('../src/core.js');
  require('../src/core2.js');
  const cableBreaker = core.T.find(t => t.id === 'cablebybreaker');
  const cableStatus = blocks.resultStatus(cableBreaker.fn(core.vals(cableBreaker)));
  assert.equal(cableStatus.status, 'warn', 'cablebybreaker is preliminary and keeps an explicit scope limitation');
  assert.equal(cableStatus.errors, 0);
  assert.equal(cableStatus.warnings, 1, 'only the explicit scope limitation is a warning');
  assert.ok(cableStatus.notes >= 4, 'explanations and overload note are counted as notes');

  const moreNotes = blocks.resultStatus([
    ['Защита перегрузки', 'предусмотреть и согласовать', '', 'warn'],
    ['Ifi (номинальный ток отключения сопровождающего тока)', 'Не задано — проверьте по паспорту', '', 'warn']
  ]);
  assert.deepEqual([moreNotes.status, moreNotes.warnings, moreNotes.notes], ['ok', 0, 2], 'preliminary notes do not become result warnings');

  const statusById = id => blocks.resultStatus(core.T.find(t => t.id === id).fn(core.vals(core.T.find(t => t.id === id))));
  for (const id of ['motor_fuse_select', 'motor_reversing_starter', 'ssr_select']) {
    const meta = statusById(id);
    assert.equal(meta.status, 'ok', id + ': normal selection is not permanently yellow');
    assert.equal(meta.warnings, 0, id + ': only notes remain');
  }
  assert.equal(statusById('asu_redundant_psu').status, 'warn', 'real insufficient reserve stays a warning');
  assert.ok(statusById('asu_redundant_psu').warnings >= 1);
  assert.equal(statusById('vfd_filter_select').status, 'warn', 'real long-cable and EMC warnings stay yellow');
  assert.equal(statusById('cablebydrop').status, 'bad', 'actual voltage-drop failure stays red');

  const bad = blocks.resultStatus([['Ошибка', 'нет', '', 'bad'], ['Замечание', 'есть', '', 'warn'], ['Ошибка 2', 'нет', '', 'bad']]);
  assert.deepEqual([bad.status, bad.label, bad.errors, bad.warnings], ['bad', '✕ Не проходит', 2, 1]);
  assert.equal(bad.counts, 'Ошибок: 2 · Замечаний: 1');

  const invalid = blocks.resultStatus([['Расчёт', 1, '', '']], {invalidOutput: true});
  assert.deepEqual([invalid.status, invalid.errors, invalid.warnings], ['warn', 0, 1]);
}

/* Source/confidence label. */
{
  const normFree = blocks.resultSource({id: 'meter'}, null);
  assert.equal(normFree.text, 'Инженерный расчёт');
  assert.equal(normFree.tone, 'muted');

  const pue = blocks.resultSource({id: 'cablebybreaker'}, {
    relevant: true, available: true, profile: {short: 'ПУЭ', label: 'ПУЭ / ГОСТ — российские нормы'},
    profileId: 'pue', revision: 'ПУЭ, гл. 1.3'
  });
  assert.equal(pue.text, 'Норматив: ПУЭ/ГОСТ');
  assert.equal(pue.tone, 'norm');
  assert.match(pue.title, /ПУЭ/);

  const manual = blocks.resultSource({id: 'cablebybreaker'}, {
    relevant: true, available: true, profile: {short: 'ПУЭ'}, profileId: 'pue', manualTable: true
  });
  assert.equal(manual.text, 'Норматив: ПУЭ/ГОСТ · ручные данные');

  const unsupported = blocks.resultSource({id: 'cablebybreaker'}, {
    relevant: true, available: false, profile: {short: 'VDE'}, profileId: 'vde', message: 'Таблица не реализована'
  });
  assert.deepEqual([unsupported.text, unsupported.tone], ['Норматив не поддержан', 'bad']);

  const gap = blocks.resultSource({id: 'x'}, {relevant: false, gap: true, message: 'Нет проверенной таблицы'});
  assert.deepEqual([gap.text, gap.tone], ['Норматив не реализован', 'bad']);
}

/* Rendered header and copy button are wired into the result. */
assert.match(ui, /resultApi\.resultStatus\?resultApi\.resultStatus\(r,\{invalidOutput\}\)/, 'UI uses the pure result-status helper');
assert.match(ui, /resultApi\.resultSource\?resultApi\.resultSource\(t,normStatus\)/, 'UI uses the pure source-label helper');
assert.match(ui, /class="result-head \$\{dryClass\}"/, 'result header is rendered before rows');
assert.match(ui, /data-result-status="\$\{dryClass\}"/, 'result header exposes status for copy and tests');
assert.match(ui, /class="result-status-badge/, 'result header contains status badge');
assert.match(ui, /class="result-counts"/, 'result header contains error/warning counts');
assert.match(ui, /class="result-source-badge/, 'result header contains source/confidence badge');
assert.match(ui, /class="result-summary"/, 'summary text has a stable selector for journal and copy');
assert.match(ui, /id="resCopy"/, 'result header has a copy-result button');
assert.match(journal, /const line=dry\.querySelector\('\.result-summary'\);/, 'journal reads only the real summary/banner line, never the status badge line');
assert.match(pilot, /function resultCopyText\(\)/, 'pilot exposes result text builder');
assert.match(pilot, /window\.EAResultCopy=\{buildText:resultCopyText,copyResult\}/, 'pilot exposes result copy API');
assert.match(pilot, /b\.id==='resCopy'\)copyResult\(b\)/, 'copy-result button is wired');

/* Styles for the shell, including mobile and print. */
assert.match(html, /\.result-head\{display:flex;flex-wrap:wrap/, 'result header layout exists');
assert.match(html, /\.result-status-badge\.ok\{/, 'ok status badge style exists');
assert.match(html, /\.result-status-badge\.warn\{/, 'warn status badge style exists');
assert.match(html, /\.result-status-badge\.bad\{/, 'bad status badge style exists');
assert.match(html, /\.result-source-badge\.norm\{/, 'norm source badge style exists');
assert.match(html, /@media\(max-width:560px\)\{\.result-actions\{width:100%\}/, 'copy button becomes full-width on mobile');
assert.match(html, /@media print\{\.result-actions\{display:none\}\.result-details>summary\{display:none\}\.result-details-body\{display:block\}\}/, 'print hides controls and summary, and shows details body');

/* Stage 3: detail rows are grouped into a collapsed details block. */
{
  const blocksApi = require('../src/result-blocks.js');
  assert.equal(blocksApi.isNoteRow(['Ограничение', 'Проверить по каталогу', '', 'warn']), true);
  assert.equal(blocksApi.isNoteRow(['Проверка резерва', 'резерв недостаточен', '', 'warn']), false);
  assert.match(ui, /const detailRowRe=\/\^\(\?:Норматив/, 'detail rows are detected by stable label prefixes');
  assert.match(ui, /const renderedRows=visibleRows\.map/, 'main and detail rows are split during render without changing result indices');
  assert.match(ui, /resultDetailsHtml=detailRows\.length/, 'details block is built only when detail rows exist');
  assert.match(ui, /<details class="result-details"><summary>Методика, источники и ограничения/, 'detail rows are collapsed under an explicit summary');
  assert.match(ui, /mainRowsHtml=renderedRows\.filter\(r=>!r\.detail&&!r\.advanced\)/, 'normal rows remain visible above details');
  assert.match(ui, /realWarning=w==='warn'&&!\(resultApi\.isNoteRow&&resultApi\.isNoteRow\(row\)\)/, 'real warnings stay outside collapsed details');
  assert.match(ui, /window\.addEventListener\('beforeprint',expandResultDetailsForPrint\)/, 'print expands collapsed details');
  assert.match(ui, /window\.addEventListener\('afterprint',restoreResultDetailsAfterPrint\)/, 'collapsed state is restored after print');
  assert.match(html, /\.result-details>summary\{display:flex/, 'details summary styling exists');
  assert.match(html, /\.result-details\[open\]>summary::before\{transform:rotate\(90deg\)\}/, 'details disclosure rotates when opened');
  assert.match(html, /\.result-details-body\{border-top:1px solid var\(--bd\)\}/, 'details body separator exists');
  assert.match(html, /@media print\{\.result-actions\{display:none\}\.result-details>summary\{display:none\}\.result-details-body\{display:block\}\}/, 'print hides details summary and shows body');
}

/* Stage 4: status icons, reason-row accent and accessible status metadata. */
{
  assert.match(ui, /data-status="\$\{w\|\|'none'\}"/, 'each row exposes its status in data-status');
  assert.match(ui, /data-row-kind="\$\{rowKind\}"/, 'each row exposes semantic kind');
  assert.match(ui, /rowKind=\/\^\(\?:Причина\|Примечание\|Отклонённые\)\/i/, 'reason and note rows are classified for accent');
  assert.match(ui, /rowKind==='reason'\?' row-reason'/, 'reason rows receive the accent class');
  assert.match(ui, /role="group" aria-label="\$\{statusWord\}: \$\{normEsc\(String\(l\|\|''\)\)\}"/, 'rows expose accessible status and label');
  assert.match(ui, /function highlightInvalidInput\(t,r\)/, 'invalid input highlighting helper exists');
  assert.match(ui, /highlightInvalidInput\(t,r\);\}/, 'invalid input highlighting runs after render');
  assert.match(html, /\.row\[data-status="ok"\] \.result-label::before\{content:"✓";color:var\(--ok\)\}/, 'ok rows show a check icon without relying on color alone');
  assert.match(html, /\.row\[data-status="warn"\] \.result-label::before\{content:"!";color:var\(--wn\)\}/, 'warn rows show an exclamation icon');
  assert.match(html, /\.row\[data-status="bad"\] \.result-label::before\{content:"✕";color:var\(--er\)\}/, 'bad rows show a cross icon');
  assert.match(html, /\.row\.row-reason\{background-image:linear-gradient/, 'reason rows have an accent background');
  assert.match(html, /\.fields label\.input-error input,\.fields label\.input-error select,\.fields label\.input-error textarea\{border-color:var\(--er\)/, 'an invalid input is visibly highlighted');
}

/* Stage 6: print/PDF view of the current result. */
{
  assert.match(ui, /id="resPrint" class="result-copy" aria-label="Печать или сохранить результат в PDF"/, 'result header has a print/PDF action');
  assert.match(ui, /else if\(b\.id==='resPrint'\)\{printResult\(b\)\}/, 'print/PDF button is wired');
  assert.match(ui, /function resultPrintShellHtml\(\)/, 'print sheet builder exists');
  assert.match(ui, /function prepareResultForPrint\(\)/, 'print preparation helper exists');
  assert.match(ui, /clone\.querySelectorAll\('\.result-actions,button'\)\.forEach\(el=>el\.remove\(\)\)/, 'print clone removes action buttons');
  assert.match(ui, /clone\.querySelectorAll\('select'\)\.forEach\(sel=>\{/, 'print clone replaces unit selects with selected values');
  assert.match(ui, /clone\.querySelectorAll\('details'\)\.forEach\(d=>\{d\.open=true\}\)/, 'print clone expands details');
  assert.match(ui, /clone\.querySelectorAll\('\.rb-blocks \.pue-panel'\)\.forEach\(el=>el\.remove\(\)\)/, 'print sheet excludes interactive IEC panel');
  assert.match(ui, /fieldVisible\(cur,field\.dataset\.k\)/, 'print sheet includes only visible input fields');
  assert.match(ui, /document\.querySelector\('#res'\)&&!document\.querySelector\('#report-preview'\)\)prepareResultForPrint\(\)/, 'direct print of a calculation builds a print sheet without overriding protocol preview');
  assert.match(html, /\.print-result-sheet \.row\{break-inside:avoid;page-break-inside:avoid/, 'result rows do not split across pages');
  assert.match(html, /\.print-result-sheet \.result-details-body\{display:block!important;border-top:0!important\}/, 'collapsed details are printed in full');
  assert.match(html, /\.print-result-sheet thead\{display:table-header-group\}/, 'table headers repeat when printing');
  assert.match(html, /\.print-result-sheet tr\{break-inside:avoid;page-break-inside:avoid\}/, 'table rows do not split across pages');
  assert.match(html, /\.print-result-sheet \.result-head\{display:block!important;margin:0 0 8px!important;break-inside:avoid;page-break-inside:avoid\}/, 'result summary stays intact');
  assert.match(html, /\.print-result-sheet \.norm-advice,\.print-result-sheet \.component-visual,\.print-result-sheet \.tool-chart\{break-inside:avoid;page-break-inside:avoid\}/, 'diagrams and small blocks do not split across pages');
  assert.match(html, /\.print-result-sheet \.rb-block\{break-inside:auto!important;page-break-inside:auto!important\}/, 'large result blocks may continue on the next page instead of leaving half-empty pages');
  assert.match(html, /\.print-result-sheet button,\.print-result-sheet select\{display:none!important\}/, 'print view hides interactive controls');
}

/* Stage 7: catalog rows choose what goes to the journal and print/PDF. */
{
  const blocksSrc = fs.readFileSync(path.join(__dirname, '../src/result-blocks.js'), 'utf8');
  const protocols = fs.readFileSync(path.join(__dirname, '../src/protocols.js'), 'utf8');
  assert.match(blocksSrc, /details\.dataset\.rbCatalog = '1'/, 'catalog blocks are marked for journal/print selection');
  assert.match(blocksSrc, /data-rb-pick="\$\{esc\(key\)\}"/, 'each catalog row exposes a selection key');
  assert.match(blocksSrc, /data-rb-pick-block="\$\{esc\(state\._pickBlockId\)\}"/, 'row checkboxes are grouped by catalog block');
  assert.match(blocksSrc, /aria-label="Включить строку в журнал и печать"/, 'checkbox has an accessible explanation');
  assert.match(blocksSrc, /\{label: 'В отчёт'/, 'catalog tables get a trailing selection column');
  assert.match(blocksSrc, /function catalogSelection\(host\)/, 'selected rows can be extracted structurally');
  assert.match(blocksSrc, /render, catalogSelection, resultStatus/, 'selection API is exported for UI and journal');
  assert.match(blocksSrc, /document\.addEventListener\('change'/, 'row checkbox changes are handled');
  assert.match(journal, /C\.catalogSelection\(document\.querySelector\('#res'\)\)/, 'journal reads selected catalog rows from the current result');
  assert.match(journal, /if\(catalog\.length\)entry\.catalog=catalog/, 'selected catalog rows are stored in the journal entry');
  assert.match(journal, /function renderCatalog\(x\)/, 'journal protocol renders selected catalog rows');
  assert.match(journal, /Выбранные данные каталога/, 'protocol card has a selected-catalog section');
  assert.match(journal, /Каталог: \$\{catalogCount\(x\)\} поз\./, 'journal list shows the number of selected catalog rows');
  assert.match(journal, /x\.r\+\(x\.catalog\?' \| Каталог: '\+catalogText\(x\):''\)/, 'CSV/TSV exports include selected catalog rows');
  assert.match(ui, /selectedCatalog=rb\.catalogSelection\(res\)/, 'print reads selected catalog rows before cloning');
  assert.match(ui, /clone\.querySelectorAll\('\.rb-blocks \.rb-block\[data-rb-catalog="1"\]'\)\.forEach\(el=>el\.remove\(\)\)/, 'print removes all unselected catalog blocks before adding the chosen rows');
  assert.match(ui, /print-catalog-block/, 'print sheet builds tables for selected catalog rows');
  assert.match(html, /\.print-result-sheet \.rb-pick-head,\.print-result-sheet \.rb-pick-cell\{display:none!important\}/, 'selection checkboxes never print');
  assert.match(protocols, /function catalogOutputItems\(entry\)/, 'generated protocol documents understand selected catalog rows');
  assert.match(protocols, /catalogOutputItems\(entry\)/, 'selected catalog rows are included in protocol result fields');
}

/* Stage 8: numeric normative tables are included in PDF only when checked. */
{
  const normLinks = fs.readFileSync(path.join(__dirname, '../src/normative-links.js'), 'utf8');
  assert.match(ui, /id="resPrintTablesWrap" hidden title="Включить числовые таблицы нормативов в печатный лист и PDF"/, 'print-tables option is hidden until numeric tables exist');
  assert.match(ui, /<input type="checkbox" id="resPrintTables" aria-label="Включить числовые таблицы нормативов в PDF"[^>]*> Таблицы в PDF/, 'result header has the per-result PDF tables checkbox');
  assert.match(ui, /let printTablesChoice=false,printTablesCur=null;/, 'checkbox choice is kept per current calculation only');
  assert.match(ui, /if\(e\.target&&e\.target\.id==='resPrintTables'\)\{printTablesChoice=!!e\.target\.checked;printTablesCur=cur;\}/, 'checkbox changes update the per-calculation choice');
  assert.match(ui, /function syncResultPrintOption\(\)/, 'helper shows the option only when tables exist');
  assert.match(ui, /document\.querySelector\('#res \.rb-norm-tables'\)/, 'option visibility is driven by the actual numeric tables block');
  assert.match(ui, /window\.EAResultBlocks\.render\(t,v,r,\$\('#res'\)\);syncResultPrintOption\(\)/, 'option is synchronized after result blocks render');
  assert.match(ui, /const includeTables=!!\(document\.getElementById\('resPrintTables'\)&&document\.getElementById\('resPrintTables'\)\.checked\)/, 'print reads the checkbox state for both button and Ctrl+P');
  assert.match(ui, /if\(!includeTables\)clone\.querySelectorAll\('\.rb-norm-tables'\)\.forEach\(el=>el\.remove\(\)\)/, 'unchecked option excludes numeric normative tables from the print sheet');
  assert.match(html, /\.result-print-option\{display:inline-flex;align-items:center;gap:6px;min-height:38px/, 'checkbox option is styled inline next to the print button');
  assert.match(html, /@media\(max-width:560px\)\{\.result-actions\{width:100%\}\.result-copy\{width:100%\}\.result-print-option\{width:100%;min-height:30px\}\}/, 'option wraps to full width on mobile');
  assert.match(html, /\.print-result-sheet \.rb-norm-tables,\.print-result-sheet \.rb-norm-tables-body\{overflow:visible!important;max-width:none!important;width:auto!important\}/, 'print removes scroll containers from normative tables');
  assert.match(html, /\.print-result-sheet \.norm-link-table\{width:100%!important;min-width:0!important;table-layout:auto!important/, 'normative tables fill the printable width');
  assert.match(normLinks, /const hasRowHead=t\.rows\.some\(r=>Array\.isArray\(r\)&&r\.length>t\.columns\.length\)/, 'normative table header adds a leading blank cell only when rows have a row header');
  assert.match(normLinks, /const th=`<tr>\$\{hasRowHead\?'<th><\/th>':''\}\$\{t\.columns\.map/, 'normative table headings align with row columns');
}

/* Copy-result text excludes hidden fields, raw select values and other options. */
{
  const textNode = value => ({nodeType: 3, nodeValue: String(value), textContent: String(value)});
  const element = (tag, childNodes, extra = {}) => Object.assign({nodeType: 1, tagName: tag, childNodes, textContent: '', ...extra}, extra);
  const select = {
    nodeType: 1, tagName: 'SELECT', selectedIndex: 0,
    options: [{textContent: '%', value: '%'}, {textContent: '‰', value: '‰'}, {textContent: 'ppm', value: 'ppm'}],
    childNodes: [element('OPTION', [textNode('%')]), element('OPTION', [textNode('‰')]), element('OPTION', [textNode('ppm')])]
  };
  const resultRow = element('DIV', [
    element('SPAN', [textNode('Падение напряжения')]),
    element('DIV', [element('STRONG', [textNode('2.04 ')]), select])
  ]);
  const selectors = {
    '#res .result-status-badge': {textContent: '! Есть замечания'},
    '#res .result-counts': {textContent: 'Ошибок: 0 · Замечаний: 1'},
    '#res .result-source-badge': {textContent: 'Норматив: ПУЭ/ГОСТ'},
    '#res .result-summary': {textContent: 'Итог расчёта: принято 4 мм²'}
  };
  const listeners = {};
  const clipboard = {value: '', writeText(text) { this.value = text; return Promise.resolve(); }};
  const sandbox = {
    console, Date, JSON, Math, Number, String, Object, Array, Error, Promise, RegExp,
    setTimeout() {}, navigator: {userAgent: 'node', clipboard},
    APP_CONFIG: {repo: 'test', version: '1.0.0'},
    cur: {
      id: 'cablebybreaker', n: 'Кабель по автомату',
      f: [
        ['In', 'Номинал автомата', 16, 'А'],
        ['condT', 'Температура жилы (вручную)', 20, '°C'],
        ['insul', 'Изоляция жилы', 'pvc', '', [['pvc', 'ПВХ, 70 °C'], ['xlpe', 'СПЭ, 90 °C']]]
      ],
      v: {In: 16, condT: 20, insul: 'pvc'}
    },
    fieldVisible(tool, key) { return key !== 'condT'; },
    document: {
      querySelector(selector) { return selectors[selector] || null; },
      querySelectorAll(selector) { return selector === '#res .row' ? [resultRow] : []; },
      addEventListener(event, handler) { listeners[event] = handler; }
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(pilot, sandbox, {filename: 'pilot.js'});
  const text = sandbox.EAResultCopy.buildText();
  assert.match(text, /^### Результат расчёта/);
  assert.match(text, /\*\*Инструмент:\*\* Кабель по автомату \(cablebybreaker\)/);
  assert.match(text, /\*\*Статус:\*\* ! Есть замечания \(Ошибок: 0 · Замечаний: 1\)/);
  assert.match(text, /\*\*Источник:\*\* Норматив: ПУЭ\/ГОСТ/);
  assert.match(text, /\*\*Ввод:\*\*\n- Номинал автомата \(А\): 16\n- Изоляция жилы: ПВХ, 70 °C/);
  assert.ok(!text.includes('Температура жилы'), 'hidden field is not copied');
  assert.match(text, /- Падение напряжения 2\.04 %/);
  assert.ok(!text.includes('‰') && !text.includes('ppm') && !text.includes('<option'), 'other unit options are not copied');
  listeners.click({target: {closest() { return {id: 'resCopy', textContent: 'Скопировать результат'}; }}});
  assert.equal(clipboard.value, text, 'clicking the copy button copies the sanitized result text');
}

console.log('Оболочка результата: статус, счётчики, источник и копирование результата — PASS');
