'use strict';
/* Генератор однолинейных схем: модель, JSON, SVG, интерфейс и Wiki. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SL = require('../src/singleline.js');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

/* 1. Модель и значения по умолчанию. */
const def = SL.defaultScheme();
assert.equal(def.schemaVersion, 1);
assert.equal(def.format, 'A4');
assert.equal(def.input.phases, 3);
assert.equal(def.input.voltage, '400');
assert.equal(def.input.breaker.designation, 'QF1');
assert.equal(def.groups.length, 3);
assert.deepEqual(SL.validate(def), []);
assert.equal(SL.normalize({ format: 'A1', groups: [] }).format, 'A4', 'unknown format falls back to A4');
assert.equal(SL.normalize({ input: { phases: 1 } }).input.voltage, '230', 'single phase gets 230 V by default');
assert.equal(SL.normalize({ groups: [{ designation: ' X1 ', rating: ' 16 ', cable: ' 3×2,5  ' }] }).groups[0].designation, 'X1');
assert.equal(SL.normalize({ groups: [{}, {}] }).groups.map(g => g.designation).join(','), 'QF2,QF3', 'empty designations are auto-numbered');
const many = SL.normalize({ groups: Array.from({ length: 40 }, (_, i) => ({ load: 'G' + i })) });
assert.equal(many.groups.length, SL.MAX_GROUPS, 'groups are capped at 24');
assert.equal(SL.normalize({ groups: [{ id: 'same' }, { id: 'same' }] }).groups[1].id !== 'same', true, 'duplicate group IDs are repaired');
assert.equal(SL.defaultGroup(4).designation, 'QF6');
assert.equal(SL.nextDesignation([{ designation: 'QF2' }, { designation: 'QF3' }]), 'QF4');
assert.equal(SL.nextDesignation([{ designation: 'QF2' }, { designation: 'QF4' }]), 'QF3');
assert.equal(SL.normalize({ input: { breaker: { designation: '' } } }).input.breaker.designation, 'QF1');

/* 2. Валидация предупреждает о дублях и нечисловых номиналах. */
const dup = SL.normalize({ input: { breaker: { designation: 'QF1', rating: 'abc' } }, groups: [{ designation: 'QF1', rating: '16' }, { designation: 'QF2', rating: 'x' }] });
const dupErrors = SL.validate(dup);
assert.ok(dupErrors.some(x => x.includes('Повторяются обозначения') && x.includes('QF1')), 'duplicate designations are reported');
assert.ok(dupErrors.some(x => x.includes('вводного автомата')), 'non-numeric input rating is reported');
assert.ok(dupErrors.some(x => x.includes('группы 2')), 'non-numeric group rating is reported');
assert.deepEqual(SL.validate({ groups: [{ designation: 'QF2', rating: '16,5' }] }), [], 'decimal comma rating is accepted');

/* 3. JSON: экспорт, импорт и ошибки. */
const json = SL.exportJson(def);
assert.equal(JSON.parse(json).schemaVersion, 1);
const imported = SL.importJson(json);
assert.equal(imported.ok, true);
assert.deepEqual(imported.scheme, SL.normalize(def));
assert.equal(SL.importJson('{bad').ok, false);
assert.match(SL.importJson('{bad').error, /JSON/);
assert.equal(SL.importJson('[]').ok, false);
assert.match(SL.importJson(JSON.stringify({ schemaVersion: 1 })).error, /групп/);
assert.equal(SL.importJson(JSON.stringify({ schemaVersion: 99, groups: [] })).ok, false, 'future schema version is rejected');
assert.equal(SL.importJson('x'.repeat(SL.MAX_FILE_BYTES + 1)).ok, false, 'oversized JSON is rejected');

/* 4. SVG: рамка, основная надпись, ввод, группы, экранирование и A3. */
const scheme = SL.normalize({
  format: 'A4',
  title: 'Щит <тест> & проверка',
  code: 'ЭА-01',
  organization: 'ООО "Ромашка"',
  litera: 'О',
  mass: '12',
  scale: '1:2',
  input: { phases: 1, voltage: '230', breaker: { designation: 'QF1', rating: '25', curve: 'C' } },
  groups: [
    { designation: 'QF2', rating: '16', curve: 'C', cable: 'ВВГнг 3×2,5', load: 'Розетки', note: 'Кухня' },
    { designation: 'QF3', rating: '10', curve: 'B', cable: 'ВВГнг 3×1,5', load: 'Освещение' }
  ]
});
const svg = SL.renderSvg(scheme);
assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
assert.ok(svg.includes('viewBox="0 0 297 210"') && svg.includes('width="297mm"') && svg.includes('height="210mm"'));
assert.ok(svg.includes('M 20 5') || svg.includes('<rect x="20" y="5" width="272" height="200"'), 'GOST frame with 20 mm left margin exists');
assert.ok(svg.includes('Изм.') && svg.includes('Лист') && svg.includes('Листов') && svg.includes('Масштаб'), 'title block fields exist');
assert.ok(svg.includes('ЭА-01') && svg.includes('ООО &quot;Ромашка&quot;') && svg.includes('1:2'), 'title block values are rendered and escaped');
assert.ok(svg.includes('Щит &lt;тест&gt; &amp; проверка'), 'title text is XML-escaped');
assert.ok(!svg.includes('Щит <тест>'), 'raw user text is not injected into SVG');
assert.ok(svg.includes('Ввод 1~ 230 В') && svg.includes('QF1') && svg.includes('C25'), 'input and input breaker are labeled');
assert.ok(svg.includes('QF2') && svg.includes('C16') && svg.includes('ВВГнг 3×2,5') && svg.includes('Розетки'), 'groups are rendered');
assert.ok(svg.includes('QF3') && svg.includes('B10') && svg.includes('Освещение'), 'second group is rendered');
assert.ok(svg.includes('Кухня'), 'group note fits on A4 when row height allows');
assert.ok(!svg.includes('NaN') && !svg.includes('undefined'), 'SVG has no invalid coordinates or labels');

const emptySvg = SL.renderSvg({ format: 'A3', title: 'Пустая', groups: [] });
assert.ok(emptySvg.includes('viewBox="0 0 420 297"') && emptySvg.includes('width="420mm"'), 'A3 sheet is supported');
assert.ok(emptySvg.includes('Добавьте отходящие группы'), 'empty groups show a helpful hint');

const fontSvg = SL.renderSvg(def, {
  fontFamily: "'EA Scheme Custom', sans-serif",
  fontFaceCss: "@font-face{font-family:'EA Scheme Custom';src:url(data:font/ttf;base64,AAAA)}"
});
assert.ok(fontSvg.includes("@font-face{font-family:'EA Scheme Custom'"), 'export embeds the user-loaded font CSS');
assert.ok(fontSvg.includes("font-family=\"&apos;EA Scheme Custom&apos;, sans-serif\""), 'SVG uses the custom font family');

const crowded = SL.defaultScheme();
for (let i = 0; i < 24; i++) crowded.groups.push({ designation: 'QF' + (i + 5), rating: '10', curve: 'C', cable: 'Кабель 3×1,5', load: 'Нагрузка ' + i });
const crowdedSvg = SL.renderSvg(crowded);
assert.ok(crowdedSvg.includes('QF25'), 'all 24 groups are rendered on wrapped bank rows');
assert.ok(crowdedSvg.includes('Шина (продолжение)'), 'overflow groups wrap to additional busbars');
assert.ok(!crowdedSvg.includes('NaN'), 'crowded layout has valid coordinates');

/* 5. Перенос текста. */
assert.deepEqual(SL.wrapText('короткий текст', 100, 2, 2), ['короткий текст']);
assert.equal(SL.wrapText('очень длинное название группы', 15, 2, 1)[0].endsWith('…'), true, 'clipped lines end with ellipsis');
assert.equal(SL.wrapText('', 20, 2, 2).length, 0);

/* 6. Интерфейс: кнопка в шапке, диалог, экспорт, шрифт, настройки и Wiki. */
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
const uiModule = fs.readFileSync(path.join(SRC, 'singleline-dialog.js'), 'utf8');
const menu = fs.readFileSync(path.join(SRC, 'menu-settings.js'), 'utf8');
const wiki = fs.readFileSync(path.join(SRC, 'wiki.js'), 'utf8');
const gostData = fs.readFileSync(path.join(SRC, 'gost-font-data.js'), 'utf8');
const css = html.slice(html.indexOf('.scheme-dialog{'));

assert.ok(/id="proto"[^>]*>Протоколы<\/button><button id="sch"[^>]*>Схемы<\/button>/.test(html), 'header has Schemes button after Protocols');
assert.ok(html.indexOf('<script src="singleline.js"') < html.indexOf('<script src="gost-font-data.js"') &&
  html.indexOf('<script src="gost-font-data.js"') < html.indexOf('<script src="singleline-dialog.js"') &&
  html.indexOf('<script src="singleline-dialog.js"') < html.indexOf('<script src="ui.js"'), 'single-line modules load before ui.js');
assert.ok(menu.includes("{id: 'sch', label: 'Схемы'}"), 'Schemes button is configurable in header settings');
assert.ok(ui.includes("if(b.id==='sch'){if(window.EASingleLineUI)window.EASingleLineUI.open()}"), 'Schemes header button opens the generator');
assert.ok(ui.includes("'tpl','proto','sch','jl'"), 'Schemes button respects header visibility setting');

assert.ok(uiModule.includes('className = \'scheme-dialog\'') && uiModule.includes('data-wiki-guide="schemes"'), 'dialog exists and links to the Wiki guide');
assert.ok(uiModule.includes('data-scheme-action="export-json"') && uiModule.includes('data-scheme-action="export-svg"') &&
  uiModule.includes('data-scheme-action="export-png"') && uiModule.includes('data-scheme-action="print"'), 'dialog exposes JSON, SVG, PNG and print actions');
assert.ok(uiModule.includes('id="schemeImportFile"') && uiModule.includes('id="schemeFontFile"'), 'dialog accepts JSON import and local font upload');
assert.ok(uiModule.includes('DRAFT_KEY = \'ea.singleline.draft.v1\'') && uiModule.includes('FONT_KEY = \'ea.singleline.font.v1\'') && uiModule.includes('FONT_MODE_KEY = \'ea.singleline.fontMode.v1\''), 'draft, font and font mode are stored locally');
assert.ok(uiModule.includes("EA GOST") && uiModule.includes('EA_GOST_FONT') && gostData.includes('EA_GOST_FONT') && gostData.length > 100000, 'built-in GOST font data is bundled and used');
assert.ok(html.includes('@font-face{font-family:"EA GOST"') && html.includes('fonts/GOST2.304-81TypeA-Regular.woff') && html.includes('fonts/GOST2.304-81TypeA-Slanted.woff'), 'built-in GOST font styles are declared');
const gostRegular = fs.statSync(path.join(SRC, 'fonts', 'GOST2.304-81TypeA-Regular.woff'));
const gostSlanted = fs.statSync(path.join(SRC, 'fonts', 'GOST2.304-81TypeA-Slanted.woff'));
const gostLicense = fs.readFileSync(path.join(SRC, 'fonts', 'GOST-OFL.txt'), 'utf8');
assert.ok(gostRegular.size > 40000 && gostSlanted.size > 40000, 'GOST WOFF files are present');
assert.ok(gostLicense.includes('SIL Open Font License') && gostLicense.includes('Sergey S. Betke') && gostLicense.includes('Metrolog/Font.GOST2.304-81'), 'GOST font license and source are included');
assert.ok(uiModule.includes('MAX_FONT_BYTES') && !uiModule.includes('fetch('), 'font upload is local-only and limited');
assert.ok(uiModule.includes('seed') === false && !/google|cdn|api\./i.test(uiModule), 'scheme module has no network dependencies');
assert.ok(css.includes('grid-template-columns:minmax(320px,390px) minmax(0,1fr)') && css.includes('@media(max-width:850px)'), 'desktop and mobile layouts exist');
assert.ok(css.includes('.scheme-sheet svg{display:block;width:100%;height:auto'), 'preview scales the SVG to available width');

assert.ok(wiki.includes('function schemesGuidePage()') && wiki.includes("id==='schemes'?schemesGuidePage()"), 'Wiki has the schemes guide and routes it');
assert.ok(wiki.includes('data-wiki-page=\'{"type":"guide","id":"schemes"}\''), 'Wiki home links to the schemes guide');
const tauri = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri', 'tauri.conf.json'), 'utf8'));
assert.match(tauri.app.security.csp, /font-src[^;]*data:/, 'Tauri CSP allows locally stored data-URL fonts for scheme preview');
for (const text of ['Однолинейные схемы щитов', 'Сохранить JSON', 'Открыть JSON', 'Печать / PDF', 'ea.singleline.draft.v1', 'ea.singleline.font.v1', 'до 24 групп', 'ГОСТ 2.304-81', 'SIL OFL 1.1']) {
  assert.ok(wiki.includes(text), 'Wiki schemes guide missing: ' + text);
}

console.log('Однолинейные схемы щитов: модель, JSON, SVG, интерфейс и Wiki — PASS');
