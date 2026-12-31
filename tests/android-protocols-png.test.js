'use strict';
/* Android: протоколы открываются без блокировок, страницы сохраняются в PNG
 * через MediaStore (save_protocol_file), DOCX и экспорт шаблонов идут тем же
 * каналом; на компьютере печать/PDF остаётся. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
global.window = global;
const calls = [];
let rejectNative = false;
global.__TAURI__ = {
  core: {
    invoke: (cmd, payload) => {
      calls.push({cmd, payload});
      if (rejectNative) return Promise.reject(new Error('native failure'));
      return Promise.resolve('/storage/emulated/0/Download/' + payload.filename);
    }
  }
};
const PNG = require(path.join(src, 'page-png.js'));

(async () => {
  assert.equal(PNG.sanitizeFileName('protocol:1?.png'), 'protocol_1_.png');
  const res = await PNG.saveBytes('protocol:1?.png', new Uint8Array([1, 2, 3]), 'image/png');
  assert.equal(calls[0].cmd, 'save_protocol_file', 'PNG сохраняется существующей Tauri-командой');
  assert.equal(calls[0].payload.filename, 'protocol_1_.png');
  assert.equal(calls[0].payload.mime, 'image/png');
  assert.deepEqual(calls[0].payload.data, [1, 2, 3]);
  assert.equal(res.mode, 'native');
  assert.match(res.path, /\/Download\/protocol_1_\.png$/);
  assert.equal(PNG.describeSaved(res, 'PNG'), 'PNG сохранён: ' + res.path);
  assert.equal(
    PNG.describeSaved([{mode: 'native', path: 'a-1.png'}, {mode: 'native', path: 'a-2.png'}], 'PNG'),
    'PNG сохранены (2): a-1.png; a-2.png'
  );
  assert.equal(PNG.describeSaved([{mode: 'download', fileName: 'a-1.png'}], 'PNG'), 'PNG отправлен в загрузки браузера.');

  rejectNative = true;
  await assert.rejects(() => PNG.saveBytes('a.png', [1], 'image/png', {fallback: false}), /native failure/);
  rejectNative = false;

  const protoSrc = fs.readFileSync(path.join(src, 'protocols.js'), 'utf8');
  assert.ok(!protoSrc.includes('if (ANDROID_APP()) return;'), 'диалоги протоколов не блокируются на Android');
  assert.ok(!protoSrc.includes('if (!record || ANDROID_APP()) return;'), 'температурный протокол открывается на Android');
  assert.ok(protoSrc.includes('id="pvPng"') && protoSrc.includes('id="pePng"'), 'в предпросмотре и редакторе есть PNG');
  assert.ok(protoSrc.includes('pvPrintBtn.hidden = true') && protoSrc.includes('pePrintBtn.hidden = true'), 'печать/PDF скрыта на Android');
  assert.ok(protoSrc.includes('savePreviewPng') && protoSrc.includes('saveEditPng'), 'обработчики PNG подключены');
  assert.ok(protoSrc.includes("saveProtocolFile(id + '.docx'") && protoSrc.includes("saveProtocolFile(id + '-template.zip'"), 'экспорт шаблонов сохраняется в Download');
  assert.ok(protoSrc.includes("saveProtocolFile('electroassist-protocol-profiles.json'"), 'экспорт профилей сохраняется в Download');
  assert.ok(protoSrc.includes('function prepareEditPageClone') && protoSrc.includes('transformClone: clone => prepareEditPageClone'), 'редактор передаёт финальный клон страницы в PNG');
  assert.ok(protoSrc.includes("protocolFileNameBase(tpl, fields) + '.docx'"), 'имя DOCX и PNG строится по номеру/названию документа');

  const journalSrc = fs.readFileSync(path.join(src, 'journal.js'), 'utf8');
  assert.ok(!journalSrc.includes('if(ANDROID_APP)return;') && !journalSrc.includes('if(!ANDROID_APP&&window.EAProtocols)'), 'журнал не блокирует документы и профили на Android');
  assert.ok(!journalSrc.includes('Шаблонные протоколы и DOCX-документы формируются на компьютере'), 'устаревшая заглушка журнала удалена');
  assert.ok(journalSrc.includes("ANDROID_APP?'Протокол: предпросмотр и PNG'"), 'кнопка журнала на Android ведёт к PNG');
  assert.ok(journalSrc.includes('id="jpngnow"') && journalSrc.includes('id="jsharenow"'), 'в предпросмотре журнала есть PNG и «Поделиться текстом»');
  assert.ok(journalSrc.includes('function buildReportPngPages') && journalSrc.includes('function saveJournalReportPng'), 'простой протокол журнала рендерится в PNG по страницам A4');
  assert.ok(journalSrc.includes('st.id=\'journalReportStyle\''), 'стили журнала передаются в PNG-рендер');

  const uiSrc = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
  assert.ok(!uiSrc.includes('Протоколы по ГОСТ формируются на компьютере'), 'устаревшая заглушка температурных протоколов удалена');
  assert.ok(uiSrc.includes("data-temp-protocol=\"${normEsc(record.id)}\">Протокол по ГОСТ"), 'кнопка протокола по ГОСТ видна на Android');
  assert.ok(uiSrc.includes('id="temperatureTcrProtocol"') && uiSrc.includes('id="temperatureWindingProtocol"') && uiSrc.includes('id="temperatureCorrectionProtocol"'), 'кнопки ГОСТ-протоколов в температурных расчётах доступны на Android');

  const html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
  assert.ok(!html.includes('.android-app #proto{display:none!important}'), 'кнопка «Протоколы» не скрыта на Android');
  assert.ok(html.includes('<script src="page-png.js" defer></script>') && html.indexOf('page-png.js') < html.indexOf('protocols.js'), 'page-png.js загружается до protocols.js');

  const wiki = fs.readFileSync(path.join(src, 'wiki.js'), 'utf8');
  assert.ok(wiki.includes('«Сохранить PNG»') && wiki.includes('публичную папку Download'), 'Wiki описывает PNG и сохранение в Download на Android');
  assert.ok(wiki.includes('на Android — <b>«Протокол: предпросмотр и PNG»</b>'), 'Wiki описывает кнопку протокола журнала на Android');
  console.log('Android-протоколы: разблокировка, PNG через MediaStore, DOCX/шаблоны в Download — PASS');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
