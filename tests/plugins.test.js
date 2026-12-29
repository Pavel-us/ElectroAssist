'use strict';
/* Плагины-библиотеки: декларативный формат без исполняемого кода, локальное
 * хранение, включение/отключение, поиск и безопасный рендер документов. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo-library.eaplug.json'), 'utf8');
const store = new Map();
global.localStorage = {
  getItem: key => store.has(key) ? store.get(key) : null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key)
};
global.APP_CONFIG = {version: '1.2.5'};

const plugins = require('../src/plugins.js');
const reader = require('../src/library-reader.js');

/* 1. Установка демо-плагина и выдача документов читалке. */
plugins.remove('demo-library');
const installed = plugins.installJson(fixture);
assert.equal(installed.ok, true, JSON.stringify(installed.errors));
assert.equal(installed.plugin.id, 'demo-library');
assert.equal(installed.plugin.enabled, true);
assert.equal(installed.plugin.documentsCount, 1);
assert.deepEqual(installed.plugin.capabilities, ['library']);
assert.equal(plugins.listPlugins().length, 1);
assert.ok(store.get(plugins.STORAGE_KEY).includes('demo-library'), 'плагин сохранён локально');

const entries = plugins.libraryEntries();
assert.equal(entries.length, 1);
assert.equal(entries[0].key, 'demo-library/demo-panel');
assert.equal(entries[0].pluginName, 'Демо-библиотека');
assert.equal(entries[0].document.sections.length, 3);
assert.equal(reader.hasContent(), true);

/* 2. Поиск по документу и разрешение ссылок по ID/алиасу/якорю. */
const found = reader.searchLibrary('УЗО');
assert.equal(found.length, 1);
assert.equal(found[0].documentId, 'demo-panel');
assert.equal(found[0].sectionId, 'spec');
assert.match(found[0].snippet, /УЗО/);
assert.deepEqual(reader.searchLibrary(''), []);
assert.deepEqual(reader.searchLibrary('а'), []);

const byAlias = plugins.resolveReference({alias: 'ЩР-1', anchor: 'scheme'});
assert.deepEqual(byAlias, {pluginId: 'demo-library', documentId: 'demo-panel', key: 'demo-library/demo-panel', sectionId: 'scheme'});
assert.equal(plugins.resolveReference({documentId: 'demo-panel', anchor: 'missing'}), null);
assert.equal(plugins.resolveReference({alias: 'Нет такого'}), null);
assert.deepEqual(plugins.resolveReference({alias: 'ПУЭ', table: '1.3.6'}), {pluginId: 'demo-library', documentId: 'demo-panel', key: 'demo-library/demo-panel', sectionId: 'spec'});
assert.deepEqual(plugins.resolveReference({alias: 'ПУЭ', clause: '1.7.79'}), {pluginId: 'demo-library', documentId: 'demo-panel', key: 'demo-library/demo-panel', sectionId: 'spec'});
assert.equal(plugins.resolveReference({alias: 'ПУЭ'}).sectionId, '', 'ссылка на документ без якоря открывает его целиком');
assert.equal(plugins.resolveReference({alias: 'ПУЭ', table: '9.9.9'}), null);
const link = reader.linkHtml({aliases: ['ПУЭ'], table: '1.3.6'}, 'Открыть таблицу');
assert.match(link, /^<button type="button" class="ea-lib-open-link"/);
assert.match(link, /data-lib-plugin="demo-library"/);
assert.match(link, /data-lib-document="demo-panel"/);
assert.match(link, /data-lib-section="spec"/);
assert.match(link, />Открыть таблицу<\/button>$/);
assert.equal(reader.linkHtml({aliases: ['ПУЭ'], table: '9.9.9'}), '', 'без совпадения кнопка не показывается');
assert.equal(plugins.findLibraryEntry('demo-library', 'demo-panel').document.title, 'Демонстрационный щит ЩР-1');

/* 3. Безопасный рендер: структура, таблицы, изображения и экранирование. */
const html = reader.renderDocumentHtml(entries[0]);
assert.match(html, /<h2>Демонстрационный щит ЩР-1<\/h2>/);
assert.match(html, /Плагин: Демо-библиотека 1\.0\.0/);
assert.match(html, /class="ea-lib-table"/);
assert.match(html, /<li>УЗО 40 А \/ 30 мА<\/li>/);
assert.match(html, /<td>QF1<\/td><td>32 А<\/td>/);
assert.match(html, /data-section-id="scheme"/);
assert.match(html, /<img src="data:image\/png;base64,/);
assert.match(html, /id="ea-lib-demo-library-demo-panel-purpose"/);

const unsafe = {
  pluginId: 'x', pluginName: 'X', pluginVersion: '1.0.0',
  document: {
    id: 'd', title: '<img src=x onerror=alert(1)>', author: '<b>a</b>', edition: '', source: '', tags: [], aliases: [],
    sections: [{id: 's', title: '<script>alert(1)</script>', blocks: [
      {type: 'paragraph', text: '<script>alert(1)</script>'},
      {type: 'note', text: '5 < 6 & 7 > 4'},
      {type: 'table', columns: ['<i>A</i>'], rows: [['<b>B</b>']]},
      {type: 'image', src: 'https://example.com/x.png', alt: 'x', caption: ''}
    ]}]
  }
};
const safeHtml = reader.renderDocumentHtml(unsafe);
assert.doesNotMatch(safeHtml, /<script>/);
assert.doesNotMatch(safeHtml, /<img[^>]*onerror/i);
assert.match(safeHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
assert.match(safeHtml, /5 &lt; 6 &amp; 7 &gt; 4/);
assert.match(safeHtml, /&lt;i&gt;A&lt;\/i&gt;/);
assert.doesNotMatch(safeHtml, /<img[^>]+https:\/\//, 'внешние изображения не рендерятся');

/* 4. Отключение и удаление плагина убирают документы из читалки. */
plugins.setEnabled('demo-library', false);
assert.equal(reader.hasContent(), false, 'отключённый плагин не даёт документов');
assert.deepEqual(plugins.libraryEntries(), []);
assert.equal(plugins.resolveReference({documentId: 'demo-panel'}), null);
assert.equal(reader.openLibrary(), false, 'без документов читалка не открывается');
plugins.setEnabled('demo-library', true);
assert.equal(reader.hasContent(), true);
assert.equal(plugins.remove('demo-library'), true);
assert.equal(reader.hasContent(), false);
assert.equal(plugins.installJson(fixture).ok, true);
plugins.remove('demo-library');

/* 5. Валидация и отклонение опасных/некорректных плагинов. */
const base = JSON.parse(fixture);
const reject = (raw, pattern, options) => {
  const result = plugins.install(raw, options);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), pattern);
};
reject({...base, schema: 2}, /версия схемы/i);
reject({...base, id: 'Bad ID'}, /id плагина/i);
reject({...base, name: ''}, /название плагина/i);
reject({...base, version: '1.0'}, /X\.Y\.Z/);
reject({...base, minAppVersion: '99.0.0'}, /не ниже 99\.0\.0/);
reject({...base, capabilities: ['unknown']}, /не поддерживается/);
reject({...base, capabilities: []}, /capabilities/i);
reject({...base, documents: []}, /хотя бы один документ/i);
reject({...base, documents: [base.documents[0], base.documents[0]]}, /повтор документа/i);
reject({...base, documents: [{...base.documents[0], sections: [{id: 's', title: 'X', blocks: [{type: 'script', text: 'x'}]}]}]}, /неизвестный тип блока/i);
reject({...base, documents: [{...base.documents[0], sections: [{id: 's', title: 'X', blocks: [{type: 'image', src: 'https://example.com/a.png'}]}]}]}, /data:image/);
reject({...base, documents: [{...base.documents[0], sections: [{id: 's', title: 'X', blocks: []}, {id: 's', title: 'Y', blocks: []}]}]}, /повтор раздела/i);
const tooBig = '{"x":"' + 'a'.repeat(plugins.MAX_FILE_BYTES + 10) + '"}';
assert.equal(plugins.installJson(tooBig).ok, false);
assert.match(plugins.installJson('{broken').errors[0], /JSON/);
assert.equal(plugins.installJson(fixture).ok, true);
assert.equal(plugins.installJson(fixture).ok, false, 'повторная установка того же плагина отклоняется');
assert.match(plugins.installJson(fixture).errors[0], /уже установлен/);
plugins.remove('demo-library');

/* 6. Интеграция в интерфейс: настройки, скрытая кнопка библиотеки и безопасность. */
const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
const pluginsSrc = fs.readFileSync(path.join(ROOT, 'src', 'plugins.js'), 'utf8');
const readerSrc = fs.readFileSync(path.join(ROOT, 'src', 'library-reader.js'), 'utf8');
assert.ok(htmlSrc.includes('<script src="plugins.js" defer></script>') && htmlSrc.includes('<script src="library-reader.js" defer></script>'), 'модули плагинов и читалки подключены страницей');
assert.ok(htmlSrc.indexOf('plugins.js') < htmlSrc.indexOf('ui.js') && htmlSrc.indexOf('library-reader.js') < htmlSrc.indexOf('ui.js'), 'модули загружаются до ui.js');
assert.ok(htmlSrc.includes('<button id="lib" title="Библиотека документов" hidden>Библиотека</button>'), 'кнопка библиотеки в шапке скрыта по умолчанию');
assert.ok(htmlSrc.includes('.ea-library-dialog{') && htmlSrc.includes('.ea-lib-layout{') && htmlSrc.includes('.plugin-row{'), 'у читалки и менеджера плагинов есть стили');
assert.ok(ui.includes('id="pluginImport"') && ui.includes('data-plugin-toggle') && ui.includes('data-plugin-open-library') && ui.includes('renderPluginSettings'), 'в настройках есть импорт, включение и открытие плагинов');
assert.ok(ui.includes('function refreshLibraryEntry') && ui.includes('btn.hidden=!(has&&allowed)'), 'кнопка библиотеки показывается только при наличии документов и разрешении настройки');
assert.ok(ui.includes("else if(b.id==='lib')") && ui.includes('openLibrary()'), 'кнопка библиотеки открывает читалку');
assert.ok(!/\beval\s*\(|new\s+Function\s*\(/.test(pluginsSrc + readerSrc), 'плагины и читалка не используют eval/new Function');
assert.ok(!/https?:\/\//.test(pluginsSrc + readerSrc), 'модули читалки и плагинов не содержат внешних ссылок');

console.log('Плагины-библиотеки: валидация, хранение, переключение, поиск и безопасная читалка — PASS');
