'use strict';
/* Шаблоны протоколов/документов: A4, манифест, ГОСТ-чек-листы, DOCX-движок,
 * профили реквизитов, подписи/печать/логотип, мягкие предупреждения. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rootDir = path.join(__dirname, '..');
const src = path.join(rootDir, 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
require(path.join(src, 'fflate-vendor.js'));
globalThis.fflate = require(path.join(src, 'fflate-vendor.js'));
require(path.join(src, 'protocol-templates-index.js'));
require(path.join(src, 'protocol-templates-data.js'));
const D = require(path.join(src, 'protocol-docx.js'));
const P = require(path.join(src, 'protocol-profiles.js'));
const M = global.EAProtocolTemplates;

assert.ok(M && M.schemaVersion === 1, 'манифест шаблонов загружен');
assert.equal(M.templates.length, 14, '11 протоколов + температурный протокол + универсальный техотчёт + служебная записка');
assert.equal(M.templates.filter(t => t.kind === 'protocol').length, 12);
assert.equal(M.templates.filter(t => t.kind === 'report').length, 1);
assert.equal(M.templates.filter(t => t.kind === 'memo').length, 1);
for (const id of ['izolyatsiya','petlya_faza_nul','uzo_avdt','progruzka_avtomatov','zazemlenie_metallsvyaz','molniezashchita','silovoy_transformator','kalibrovka_kipia','vizualny_osmotr','elektromekhanika','universalny_protokol','temperaturnye_ispytaniya','universalny_tehotchet','universalnaya_zapiska']) {
  assert.ok(M.templates.some(t => t.id === id), 'шаблон на месте: ' + id);
}
for (const t of M.templates) {
  assert.match(t.format, /A4/);
  assert.ok(t.orientation === 'portrait' || t.orientation === 'landscape');
  assert.ok(t.standards.some(s => s.includes('ГОСТ Р 58973-2020')), t.id + ': ГОСТ Р 58973-2020');
  assert.ok(t.standards.some(s => s.includes('8.417')), t.id + ': ГОСТ 8.417-2002');
  for (const tok of t.placeholders) assert.ok(M.fields[tok], t.id + ': поле описано в манифесте — ' + tok);
  const docx = D.templateBytes(t.id);
  const files = globalThis.fflate.unzipSync(docx);
  const xml = globalThis.fflate.strFromU8(files['word/document.xml']);
  const pg = /<w:pgSz\b[^>]*w:w="(\d+)"[^>]*w:h="(\d+)"/.exec(xml)
    || /<w:pgSz\b[^>]*w:h="(\d+)"[^>]*w:w="(\d+)"/.exec(xml);
  assert.ok(pg, t.id + ': размер страницы найден');
  const w = Number(pg[1]), h = Number(pg[2]);
  if (t.orientation === 'landscape') assert.ok(w > h && Math.abs(w - 16838) < 80 && Math.abs(h - 11906) < 80, t.id + ': A4 landscape');
  else assert.ok(h > w && Math.abs(h - 16838) < 80 && Math.abs(w - 11906) < 80, t.id + ': A4 portrait');
  assert.ok(files['word/footer1.xml'], t.id + ': футер есть');
  const footer = globalThis.fflate.strFromU8(files['word/footer1.xml']);
  assert.match(footer, /\{\{(protocol_number|report_number|document_number)\}\}/, t.id + ': номер документа в футере');
  assert.ok(t.placeholders.includes('logo') && t.placeholders.includes('stamp_image'), t.id + ': логотип и печать предусмотрены');
  for (const sig of ['engineer_signature','assistant_signature','chief_signature']) {
    if (t.placeholders.includes(sig.replace('_signature','_name').replace('chief_name','chief_engineer_name'))) {
      assert.ok(t.placeholders.includes(sig), t.id + ': подпись подписанта ' + sig);
    }
  }
}
assert.ok(M.templates.find(t => t.id === 'universalny_tehotchet').placeholders.includes('normative_basis'), 'техотчёт содержит нормативную основу');
assert.ok(M.templates.find(t => t.id === 'universalnaya_zapiska').placeholders.includes('addressee_name'), 'записка содержит адресата по ГОСТ Р 58973');
const memoTemplate = M.templates.find(t => t.id === 'universalnaya_zapiska');
assert.ok(memoTemplate.standards.includes('ГОСТ Р 7.0.97-2016'), 'служебная записка отмечена по ГОСТ Р 7.0.97-2016');
for (const tok of ['addressee_name','addressee_organization','addressee_position','app_version','attachments_list','conclusion_text','document_date','document_number','engineer_name','engineer_position','engineer_signature','lab_address','lab_contacts','lab_name','logo','memo_body','memo_from_name','memo_from_position','memo_normative','memo_results','record_id','stamp_image','subject']) {
  assert.ok(memoTemplate.placeholders.includes(tok), 'служебная записка сохраняет поле заполнения: ' + tok);
}
assert.ok(!memoTemplate.placeholders.includes('basis_text') && !memoTemplate.placeholders.includes('normative_basis'), 'старые поля протоколов не дублируются в служебной записке');
const memoFiles = globalThis.fflate.unzipSync(D.templateBytes('universalnaya_zapiska'));
const memoDocXml = globalThis.fflate.strFromU8(memoFiles['word/document.xml']);
const memoStylesXml = globalThis.fflate.strFromU8(memoFiles['word/styles.xml']);
assert.match(memoDocXml, /<w:pgSz w:w="11906" w:h="16838"\/>/, 'служебная записка — A4');
assert.match(memoDocXml, /<w:pgMar[^>]*w:top="1134"[^>]*w:right="567"[^>]*w:bottom="1134"[^>]*w:left="1134"/, 'поля служебной записки 20/10/20/20 мм');
assert.match(memoStylesXml, /<w:style[^>]*w:styleId="Normal"[\s\S]*?<w:spacing w:line="276" w:lineRule="auto" w:after="0"\/>[\s\S]*?<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"\/>[\s\S]*?<w:sz w:val="28"\/>/, 'Times New Roman 14 пт и интервал 1,15');
// ГОСТ ISO/IEC 17025: протокол содержит ключевые реквизиты состава отчёта
for (const id of ['universalny_protokol','izolyatsiya','petlya_faza_nul','uzo_avdt','kalibrovka_kipia','temperaturnye_ispytaniya']) {
  const toks = M.templates.find(t => t.id === id).placeholders;
  for (const tok of ['lab_name','protocol_number','measurement_date','customer_name','equipment_name','instrument_name','instrument_serial','calibration_due_date','conclusion_text','overall_status','engineer_name','chief_engineer_name']) {
    assert.ok(toks.includes(tok), `${id}: реквизит по ГОСТ ISO/IEC 17025 — ${tok}`);
  }
}
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const res = D.renderDocx('universalny_protokol', {
  fields: {protocol_number: 'EA-2026-012', lab_name: 'ООО Ромашка', engineer_name: 'Иванов И.И.', assistant_name: 'Петров П.П.', chief_engineer_name: 'Сидоров С.С.', app_version: '1.0.0'},
  tables: {instruments: [{instrument_name: 'Мегаомметр', instrument_serial: '123'}], results: [{row_num: '1', point_or_tag: 'PT-1', measured_value: '12.0'}, {row_num: '2', point_or_tag: 'PT-2', measured_value: '13.0'}]},
  images: {logo: {dataUrl: png}, engineer_signature: {dataUrl: png}, assistant_signature: {dataUrl: png}, chief_signature: {dataUrl: png}, stamp_image: {dataUrl: png}}
});
const filesOut = globalThis.fflate.unzipSync(res.bytes);
const docXml = globalThis.fflate.strFromU8(filesOut['word/document.xml']);
assert.ok(!/\{\{[^}]+\}\}/.test(docXml), 'в документе не осталось нераскрытых плейсхолдеров');
assert.ok(docXml.includes('ООО Ромашка') && docXml.includes('EA-2026-012'));
assert.ok(docXml.includes('PT-1') && docXml.includes('PT-2') && docXml.includes('PT-2') && docXml.includes('13.0'));
assert.equal((docXml.match(/<w:drawing>/g) || []).length, 1, 'в DOCX автоматически вставляется только логотип; подписи и печать пользователь добавляет сам');
assert.equal(Object.keys(filesOut).filter(n => n.startsWith('word/media/')).length, 1);
assert.ok(globalThis.fflate.strFromU8(filesOut['word/footer1.xml']).includes('EA-2026-012'));
// Мягкая генерация с пустыми полями: не блокирует и не оставляет токенов
const empty = D.renderDocx('izolyatsiya', {fields: {}, tables: {}, images: {}});
const emptyXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(empty.bytes)['word/document.xml']);
assert.ok(!/\{\{[^}]+\}\}/.test(emptyXml), 'пустые поля не ломают документ');
// Профили: несколько, активный, нумерация, экспорт/импорт
const first = P.active();
assert.equal(P.list().length, 1);
const second = P.create('ЭТЛ-2');
first.lab_name = 'ООО Первая'; P.save(first);
second.lab_name = 'ООО Вторая'; second.images = {logo: png}; second.numbering.protocol = {prefix: 'ЭТЛ', next: 7, year: 2026}; P.save(second);
assert.equal(P.list().length, 2);
assert.equal(P.setActive(second.id), true);
assert.equal(P.active().lab_name, 'ООО Вторая');
assert.equal(P.peekNumber(second.id, 'protocol', 2026), 'ЭТЛ-2026-007');
assert.equal(P.consumeNumber(second.id, 'protocol', 2026), 'ЭТЛ-2026-007');
assert.equal(P.peekNumber(second.id, 'protocol', 2026), 'ЭТЛ-2026-008');
const exported = P.exportData();
assert.equal(exported.profiles.length, 2);
const imp = P.importData({schema: 'electroassist.protocol-profiles', schemaVersion: 1, profiles: [P.emptyProfile('Импорт')]});
assert.equal(imp.ok, true);
assert.equal(P.list().length, 3);
assert.equal(P.importData({bad: true}).ok, false);
const profileFrom = P.normalizeProfile(Object.assign(P.emptyProfile('С шапкой записки'), {memo_from_position: 'инженера', memo_from_name: 'Иванова И.И.'}));
assert.equal(profileFrom.memo_from_position, 'инженера');
assert.equal(profileFrom.memo_from_name, 'Иванова И.И.');
assert.ok(P.FIELDS.includes('memo_from_position') && P.FIELDS.includes('memo_from_name'), 'поля шапки «от» входят в профиль реквизитов');
assert.ok(P.FIELDS.includes('memo_from'), 'поле «От» входит в профиль реквизитов');
const profileFromMain = P.normalizeProfile(Object.assign(P.emptyProfile('С полем От'), {memo_from: 'инженера Иванова И.И.'}));
assert.equal(profileFromMain.memo_from, 'инженера Иванова И.И.', 'поле «От» сохраняется в профиле');
assert.equal(P.exportData().profiles.length >= 1, true);
assert.equal(M.fields.memo_from_position.group, 'profile');
assert.equal(M.fields.memo_from_name.group, 'profile');
assert.match(M.fields.memo_from_position.label, /родительный падеж/);
assert.match(M.fields.memo_from_name.label, /родительный падеж/);
assert.equal(typeof P.NO_PROFILE, 'string');
assert.equal(P.setActive(P.NO_PROFILE), true);
assert.equal(P.active(), null, 'режим «Без профиля»: активный профиль отсутствует');
assert.equal(P.peekNumber(undefined, 'protocol'), '', 'без профиля номер по умолчанию не подставляется');
assert.equal(P.peekNumber(null, 'memo'), '');
const exportedNone = P.exportData();
assert.equal(exportedNone.activeId, P.NO_PROFILE);
assert.equal(P.normalizeState(exportedNone).activeId, P.NO_PROFILE, 'режим «Без профиля» сохраняется после перезагрузки');
assert.equal(P.setActive(second.id), true);
assert.equal(P.active().id, second.id, 'выбор профиля возвращает автозаполнение');
// Пользовательские шаблоны: импорт DOCX, анализ, рендер, экспорт ZIP/удаление
const Custom = require(path.join(src, 'protocol-custom-templates.js'));
const customBase = D.templateBytes('universalny_protokol');
const cmeta = Custom.addDocx(customBase, {title: 'Мой шаблон', kind: 'protocol'});
assert.ok(cmeta && cmeta.custom && cmeta.id.startsWith('custom-'));
assert.ok(cmeta.placeholders.includes('protocol_number'));
assert.ok(Array.isArray(cmeta.tables) && cmeta.tables.some(t => t.key === 'results'));
assert.equal(Custom.list().length, 1);
assert.ok(D.templateMeta(cmeta.id) && D.templateMeta(cmeta.id).title === 'Мой шаблон');
const customOut = D.renderDocx(cmeta.id, {fields: {protocol_number: 'C-1', lab_name: 'ООО Кастом'}, tables: {results: [{row_num: '1', point_or_tag: 'X'}]}, images: {}});
const customXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(customOut.bytes)['word/document.xml']);
assert.ok(customXml.includes('ООО Кастом') && !/\{\{/.test(customXml));
const zipBytes = Custom.exportZip(cmeta.id);
assert.ok(zipBytes && zipBytes.length > 1000);
const imported = Custom.addZip(zipBytes);
assert.ok(imported && imported.custom);
assert.equal(Custom.list().length, 2);
assert.equal(Custom.remove(imported.id), true);
assert.equal(Custom.list().length, 1);
// Общие поля и блоки для всех протоколов; профиль: подрядчик и заказчик по умолчанию
for (const t of M.templates.filter(x => x.kind === 'protocol')) {
  assert.ok(t.placeholders.includes('contractor_name'), t.id + ': подрядчик');
  assert.ok(t.placeholders.includes('calc_summary_block'), t.id + ': справочный блок расчёта');
  assert.ok(t.placeholders.includes('normative_basis_block'), t.id + ': блок нормативной основы');
}
assert.equal(M.fields.calc_summary_block.group, 'system');
assert.ok(M.templates.find(t => t.id === 'universalny_tehotchet').placeholders.includes('contractor_name'));
const profWithDefaults = {id: 'p-test', lab_name: 'ООО Лаб', contractor_name: '', default_customer_name: 'ООО Заказчик', default_customer_inn: '7700000000'};
const rfDefaults = (() => {
  const ProtocolsTmp = require(path.join(src, 'protocols.js'));
  return ProtocolsTmp.recordFields([{id: 'quick', n: 'Быстрый расчёт', ts: '2026-12-19T09:00:00Z', outputsDetailed: [], r: 'Итог'}], profWithDefaults);
})();
assert.equal(rfDefaults.contractor_name, 'ООО Лаб', 'подрядчик берётся из lab_name, если не задан отдельно');
assert.equal(rfDefaults.customer_name, 'ООО Заказчик');
assert.equal(rfDefaults.customer_inn, '7700000000');
const htmlSrc = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
assert.ok(htmlSrc.includes('<button id="proto"') && htmlSrc.includes('>Протоколы</button>'), 'кнопка «Протоколы» в шапке');
const uiSrc = fs.readFileSync(path.join(src, 'ui.js'), 'utf8');
assert.ok(uiSrc.includes("b.id==='proto'") && uiSrc.includes('openLibrary'), 'кнопка шапки открывает библиотеку протоколов');
const protoSrc = fs.readFileSync(path.join(src, 'protocols.js'), 'utf8');
assert.ok(protoSrc.includes('data-lib-template') && protoSrc.includes('UNIVERSAL_IDS') && protoSrc.includes('universalOnly'), 'библиотека: универсальные и отдельная группа специальных');
assert.ok(protoSrc.includes('calc_summary_block') && protoSrc.includes('normative_basis_block'), 'автозаполнение общих блоков');
assert.ok(protoSrc.includes('memo-page') && protoSrc.includes('memo-head') && protoSrc.includes('20mm 10mm 20mm 20mm') && protoSrc.includes('.memo-subject{font-weight:700;margin:3mm 0 0;white-space:pre-wrap;text-align:left}') && protoSrc.includes('.memo-title{font-weight:700;margin:8mm 0 0;text-align:left;font-size:14pt}') && protoSrc.includes('.memo-plain{white-space:pre-wrap;margin:2mm 0 0;text-indent:1.25cm}') && protoSrc.includes('.memo-res-line{text-indent:1.25cm}'), 'предпросмотр служебной записки: заголовок и тема слева, красная строка результатов и приложения');
assert.ok(protoSrc.includes('.proto-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto') && protoSrc.includes('.proto-shell.no-toolbar{grid-template-rows:auto minmax(0,1fr) auto}') && protoSrc.includes('class="proto-shell no-toolbar"'), 'сетка диалогов: с тулбаром и без него, панель действий предпросмотра остаётся в пределах окна');
assert.ok(protoSrc.includes('id="pvPrint"') && protoSrc.includes('Печать / сохранить PDF'), 'в предпросмотре есть кнопка печати/сохранения PDF');
assert.ok(protoSrc.includes('protoPrintRoot') && protoSrc.includes('body.proto-preview-open>*:not(#protoPrintRoot)') && protoSrc.includes('proto-preview-open'), 'печать идёт из отдельного корня поверх правил печати журнала и не даёт пустую страницу');
assert.ok(protoSrc.includes('.proto-print-page .memo-sign-pos{text-align:left}') && protoSrc.includes('memo-sign-line'), 'должность в подписи выровнена по левому краю, линия подписи — CSS-линия без зазора под изображением');
assert.ok(protoSrc.includes('id="protoBack"') && protoSrc.includes('id="libBack"') && protoSrc.includes('fromJournal'), 'кнопки «Назад» в библиотеке и форме');
const journalSrc = fs.readFileSync(path.join(src, 'journal.js'), 'utf8');
assert.ok(journalSrc.includes('fromJournal:true'), 'вход из журнала помечается для возврата');
// Перенос данных из журнала без проекта: протокол/отчёт получают поля и строки расчёта
const Protocols = require(path.join(src, 'protocols.js'));
const pvProfile = Protocols.profileValues({lab_name: 'ООО Лаб', contractor_name: '', default_customer_name: 'ООО Заказчик'});
assert.equal(pvProfile.lab_name, 'ООО Лаб');
assert.equal(pvProfile.contractor_name, 'ООО Лаб');
assert.deepEqual(Protocols.profileValues(null), {}, 'без профиля реквизиты профиля пусты');
const rfNoProfile = Protocols.recordFields([{id: 'quick', n: 'Быстрый расчёт', ts: '2026-12-19T09:00:00Z', outputsDetailed: [], r: 'Итог'}], null);
assert.ok(!rfNoProfile.customer_name && !rfNoProfile.contractor_name, 'без профиля заказчик и подрядчик по умолчанию не подставляются');
const entry = {
  id: 'cable_sizing_full', n: 'Комплексный подбор кабеля: ток, падение, КЗ и параллельные жилы', p: '', ts: '2026-12-19T09:00:00Z',
  r: 'Итог расчёта: Расчёт с ограничениями; Сечение: 25 мм²',
  outputsDetailed: [{label: 'Итог расчёта', value: 'Расчёт с ограничениями', unit: '', status: 'warning'}, {label: 'Рекомендуемое сечение', value: '25', unit: 'мм²', status: 'ok'}],
  normative: {profile: 'ПУЭ / ГОСТ', revision: 'ПУЭ, гл. 1.3', classLabel: 'связан с нормативом', requirements: ['Допустимый ток и выбор сечения']}
};
const rf = Protocols.recordFields([entry], P.active());
assert.equal(rf.object_name, entry.n, 'без проекта объект заполняется названием расчёта');
assert.equal(rf.test_type, entry.n);
assert.equal(rf.protocol_custom_title, entry.n);
assert.match(rf.normative_basis, /ПУЭ, гл\. 1\.3/);
assert.equal(rf.overall_status, 'Требует проверки');
assert.equal(rf.result_summary, '   Итог расчёта: Расчёт с ограничениями [проверить]\nРекомендуемое сечение: 25 мм²', 'каждое поле расчёта выводится с новой строки, первая строка с отступом 3 пробела');
assert.equal(rf.memo_results, 'Итог расчёта: Расчёт с ограничениями [проверить]\n\nРекомендуемое сечение: 25 мм²', 'краткая выжимка для записки группирует блоки и не содержит ведущих пробелов');
assert.match(rf.memo_body, /Комплексный подбор кабеля/, 'текст записки получает осмысленную заготовку с названием расчёта');
assert.match(rf.memo_normative, /ПУЭ \/ ГОСТ\. ПУЭ, гл\. 1\.3/, 'краткая нормативная основа для записки');
const systemFields = Protocols.applySystemFields({result_summary: rf.result_summary, normative_basis: 'ПУЭ, гл. 1.3'});
assert.equal(systemFields.calc_summary_block, 'Расчётные данные (справочно):\n   Итог расчёта: Расчёт с ограничениями [проверить]\nРекомендуемое сечение: 25 мм²', 'справочный блок сохраняет построчный вывод и отступ');
const manyEntry = Object.assign({}, entry, {outputsDetailed: Array.from({length: 15}, (_, i) => ({label: 'Поле ' + (i + 1), value: String(i + 1), unit: '', status: 'ok'}))});
const manyFields = Protocols.recordFields([manyEntry], P.active());
assert.equal(manyFields.result_summary.split('\n').length, 15, 'полный result_summary не обрезается');
assert.equal(manyFields.memo_results.split('\n').filter(Boolean).length, 15, 'memo_results содержит все поля без обрезки');
assert.ok(!/… ещё/.test(manyFields.memo_results), 'строка «… ещё … поз.» не выводится');
const pvFallback = Protocols.profileValues({lab_name: 'Служба', default_customer_name: 'ООО «Пример»', addressee_organization: ''});
assert.equal(pvFallback.addressee_organization, 'ООО «Пример»', 'организация адресата берётся из профиля, если поле пустое');
const pvExplicit = Protocols.profileValues({lab_name: 'Служба', default_customer_name: 'ООО «Пример»', addressee_organization: 'АО «Своя»'});
assert.equal(pvExplicit.addressee_organization, 'АО «Своя»', 'заполненное поле организации адресата имеет приоритет');
const pvMemoFrom = Protocols.profileValues({lab_name: 'Служба', memo_from_position: 'инженера', memo_from_name: 'Иванова И.И.'});
assert.equal(pvMemoFrom.memo_from_position, 'инженера');
assert.equal(pvMemoFrom.memo_from_name, 'Иванова И.И.');
const unitWarnings = Protocols.warningsFor(memoTemplate, {document_number: '1', document_date: '20.12.2026', lab_name: 'Орг', engineer_name: 'Иванов', memo_body: 'Текст', memo_results: '   Итог: 10 шт\nPUR 4×1,5 · 32 280 шт', memo_normative: 'ПУЭ, гл. 1.3'}, {});
assert.ok(!unitWarnings.some(w => /Единица вне словаря/.test(w)), 'свободный текст результатов не даёт ложных предупреждений по единицам');
const idWarnings = Protocols.warningsFor(memoTemplate, {document_number: 'EA-СЗ-2026-001', document_date: '20.12.2026', lab_name: 'Орг', engineer_name: 'Иванов', record_id: 'jr-mxvjci79-8cxulj, jr-mxvj6vbd-2kk321'}, {});
assert.ok(!idWarnings.some(w => /Единица вне словаря/.test(w)), 'ID записей журнала не проверяются как единицы измерения');
const realUnitWarnings = Protocols.warningsFor(memoTemplate, {lab_name: 'Орг 10 футы'}, {});
assert.ok(realUnitWarnings.some(w => /Единица вне словаря ГОСТ 8\.417: «футы»/.test(w)), 'единицы вне словаря по-прежнему предупреждают');
// Несколько отмеченных записей журнала попадают во все документы, а не только первая.
const entry2 = {
  id: 'motor_current_power', n: 'Электродвигатель: ток по мощности', p: '', ts: '2026-12-19T10:00:00Z',
  r: '', outputsDetailed: [{label: 'Итог расчёта', value: 'Расчёт выполнен', unit: '', status: 'ok'}, {label: 'Расчётный ток', value: '27,04', unit: 'А', status: 'ok'}],
  normative: {profile: 'IEC', revision: 'IEC 60364-5-52:2009', classLabel: '', requirements: ['Нагрев']}
};
entry.jid = 'jr-entry-1';
entry2.jid = 'jr-entry-2';
const multi = Protocols.recordFields([entry, entry2], P.active());
assert.match(multi.result_summary, /^1\. [^\n]*\n\s+Итог расчёта/, 'сводка начинается с первой записи');
assert.match(multi.result_summary, /\n\n2\. [^\n]*\n\s+Итог расчёта/, 'сводка содержит вторую запись');
assert.match(multi.result_summary, /Расчётный ток: 27,04 А/, 'поля второй записи входят в полную сводку');
assert.match(multi.memo_results, /1\. [^\n]*\nИтог расчёта[\s\S]*2\. [^\n]*\nИтог расчёта[\s\S]*Расчётный ток: 27,04 А/, 'краткая выжимка содержит все отмеченные записи');
assert.match(multi.memo_body, /выполненными расчётами[\s\S]*Электродвигатель/, 'текст записки упоминает все выбранные расчёты');
assert.equal(multi.record_id.split(', ').length, 2, 'ID всех записей сохраняются');
const multiRows = Protocols.autoRowsFor(M.templates.find(t => t.id === 'universalny_protokol'), M.templates.find(t => t.id === 'universalny_protokol').tables.find(t => t.key === 'results'), [entry, entry2]);
assert.equal(multiRows.length, 4, 'таблица результатов универсального протокола заполняется по всем записям');
const multiMemo = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-002', document_date: '20.12.2026', memo_results: multi.memo_results, memo_body: multi.memo_body}, tables: {}, images: {}});
const multiMemoXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(multiMemo.bytes)['word/document.xml']);
assert.ok(multiMemoXml.includes('<w:t>1.</w:t><w:tab/>') && multiMemoXml.includes('<w:t>2.</w:t><w:tab/>') && multiMemoXml.includes('Расчётный ток: 27,04 А'), 'DOCX служебной записки включает обе отмеченные записи');
assert.ok(multiMemoXml.includes('<w:ind w:left="1049" w:hanging="340"/>'), 'нумерованные записи оформлены как список с висячим отступом и табуляцией');
assert.ok(!/… ещё/.test(multiMemoXml), 'в DOCX нет строки обрезки перечня');
const multiReport = D.renderDocx('universalny_tehotchet', {fields: {report_number: 'EA-ТО-2026-002', report_date: '20.12.2026', result_summary: multi.result_summary}, tables: {}, images: {}});
const multiReportXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(multiReport.bytes)['word/document.xml']);
assert.ok(multiReportXml.includes('<w:ind w:left="340" w:hanging="340"/>') && multiReportXml.includes('<w:t>2.</w:t><w:tab/>'), 'технический отчёт нумерует все записи с висячим отступом');
const memoOut = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-001', document_date: '20.12.2026', subject: 'О согласовании результатов расчёта', engineer_position: 'Инженер', engineer_name: 'Петров П.П.', memo_results: rf.memo_results, memo_body: rf.memo_body, memo_normative: 'ПУЭ, гл. 1.3', conclusion_text: 'Вывод', attachments_list: 'Копия схемы'}, tables: {}, images: {}});
const memoXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(memoOut.bytes)['word/document.xml']);
assert.ok(memoXml.includes('Итог расчёта: Расчёт с ограничениями [проверить]') && memoXml.includes('Рекомендуемое сечение: 25 мм²'), 'DOCX содержит все строки результатов');
assert.match(memoXml, /<w:pPr><w:ind w:firstLine="709"\/><w:jc w:val="left"\/><\/w:pPr><w:r><w:rPr>[\s\S]*?<w:t xml:space="preserve">Рекомендуемое сечение: 25 мм²<\/w:t>/, 'каждый абзац результатов имеет красную строку 12,5 мм');
assert.ok(memoXml.includes('<w:ind w:firstLine="709"/>') && memoXml.includes('20.12.2026 № EA-СЗ-2026-001'), 'у результатов есть абзацный отступ, дата и номер выводятся в формате образца');
assert.ok(!memoXml.includes('<w:tbl'), 'в служебной записке нет таблиц-ячеек в шапке и подписи');
const memoParagraphs = memoXml.match(/<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g) || [];
const memoSignMain = memoParagraphs.find(p => p.includes('Инженер') && p.includes('Петров П.П.'));
assert.ok(memoSignMain, 'должность и ФИО находятся в строке подписи');
assert.ok(!memoSignMain.includes('<w:u w:val="single"/>'), 'заполненные должность и ФИО не подчёркиваются');
assert.ok(!memoSignMain.includes('/ ') && !memoSignMain.includes('20.12.2026'), 'в строке подписи нет слэшей и даты');
const memoSubject = memoParagraphs.find(p => p.includes('О согласовании результатов расчёта'));
assert.ok(memoSubject && !memoSubject.includes('w:val="center"'), 'тема служебной записки выравнивается по левому краю');
const memoTitle = memoParagraphs.find(p => p.includes('СЛУЖЕБНАЯ ЗАПИСКА'));
assert.ok(memoTitle && !memoTitle.includes('w:val="center"'), 'название служебной записки выравнивается по левому краю');
const memoAttach = memoParagraphs.find(p => p.includes('Приложение: Копия схемы'));
assert.ok(memoAttach && memoAttach.includes('<w:ind w:firstLine="709"/>'), 'отметка о приложении имеет красную строку 12,5 мм');
assert.ok(memoSignMain.includes('<w:tabs>') && memoSignMain.includes('<w:tab w:pos="4592" w:val="center"/>') && memoSignMain.includes('<w:tab w:pos="10205" w:val="right"/>'), 'должность от левого края, подпись по центру 81 мм, ФИО по правому краю 180 мм');
const memoSignHints = memoParagraphs.find(p => p.includes('(подпись)'));
assert.ok(memoSignHints && !memoSignHints.includes('(должность)') && !memoSignHints.includes('(Ф.И.О)'), 'под заполненными должностью и ФИО пояснения не выводятся');
assert.ok(memoSignHints.includes('<w:tab w:pos="4592" w:val="center"/>'), 'пояснение подписи выровнено по своей колонке');
assert.ok(protoSrc.includes("list[mn] = 'memo_results'") && protoSrc.includes("list[mi] = 'memo_normative'"), 'в форме «Нормативная основа» расположена под «Краткими результатами расчёта»');
const emptyMemo = D.renderDocx('universalnaya_zapiska', {fields: {lab_name: '', addressee_position: 'Начальнику', memo_body: 'Текст'}, tables: {}, images: {}});
const emptyMemoXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(emptyMemo.bytes)['word/document.xml']);
assert.ok(!emptyMemoXml.includes('Приложение:') && !emptyMemoXml.includes('Нормативная основа:') && !emptyMemoXml.includes('Результаты расчёта и выводы:'), 'пустые поля и их префиксы не попадают в документ');
assert.ok((emptyMemoXml.match(/_____________/g) || []).length >= 3, 'при пустых должности и ФИО выводятся линии для заполнения, как у подписи');
assert.ok(emptyMemoXml.includes('(должность)') && emptyMemoXml.includes('(подпись)') && emptyMemoXml.includes('(Ф.И.О)'), 'под пустыми полями подписи выводятся пояснения');
assert.ok(emptyMemoXml.includes('(должность, подразделение)') && emptyMemoXml.includes('(инициалы, фамилия отправителя)'), 'при пустом отправителе выводятся линии «от» с пояснениями');
assert.ok(!emptyMemoXml.includes('Сформировано в ElectroAssist'), 'служебная строка без записи журнала не выводится');
const emptyMemoWithDate = D.renderDocx('universalnaya_zapiska', {fields: {document_number: '', document_date: ''}, tables: {}, images: {}});
const emptyMemoWithDateXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(emptyMemoWithDate.bytes)['word/document.xml']);
assert.ok(emptyMemoWithDateXml.includes('«___»') && emptyMemoWithDateXml.includes('20__') && emptyMemoWithDateXml.includes('№ __________'), 'при пустой дате и номере сверху выводятся строки для заполнения');
assert.ok(emptyMemoWithDateXml.includes('(должность, наименование организации)') && emptyMemoWithDateXml.includes('(инициалы, фамилия адресата)') && emptyMemoWithDateXml.includes('(должность, подразделение)') && emptyMemoWithDateXml.includes('(инициалы, фамилия отправителя)'), 'при пустой шапке выводятся линии «кому/от» с пояснениями');
const memoFooter = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(memoOut.bytes)['word/footer1.xml']);
assert.ok(memoFooter.includes(' PAGE ') && memoFooter.includes(' NUMPAGES ') && memoFooter.includes('Служебная записка № '), 'в нижнем колонтитуле есть «Служебная записка №» и нумерация страниц');
assert.ok(memoParagraphs.some(p => p.includes('от Инженер')) && memoParagraphs.some(p => p.includes('Петров П.П.') && !p.includes('Инженер')), 'без полей шапки «от» шапка берёт должность и ФИО подписанта');
const fromMemoOut = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-010', document_date: '20.12.2026', engineer_position: 'Инженер', engineer_name: 'Иванов И.И.', memo_from_position: 'инженера', memo_from_name: 'Иванова И.И.', memo_body: 'Текст'}, tables: {}, images: {}});
const fromMemoXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(fromMemoOut.bytes)['word/document.xml']);
const fromMemoParas = fromMemoXml.match(/<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g) || [];
assert.ok(fromMemoParas.some(p => p.includes('от инженера')), 'в шапке DOCX выводится должность отправителя в родительном падеже');
assert.ok(fromMemoParas.some(p => p.includes('Иванова И.И.')), 'в шапке DOCX выводится ФИО отправителя в родительном падеже');
assert.ok(fromMemoParas.some(p => p.includes('Инженер') && p.includes('Иванов И.И.') && !p.includes('от инженера')), 'подпись DOCX остаётся в именительном падеже и не зависит от шапки');
const mainFromMemoOut = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-012', document_date: '20.12.2026', engineer_position: 'Инженер', engineer_name: 'Иванов И.И.', memo_from: 'инженера Иванова И.И.', memo_body: 'Текст'}, tables: {}, images: {}});
const mainFromMemoXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(mainFromMemoOut.bytes)['word/document.xml']);
const mainFromMemoParas = mainFromMemoXml.match(/<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g) || [];
assert.ok(mainFromMemoParas.some(p => p.includes('от инженера Иванова И.И.')), 'поле «От» выводится в шапке DOCX одной строкой');
assert.ok(!mainFromMemoParas.some(p => p.includes('от Инженер')), 'DOCX при поле «От» не дублирует fallback');
const partialFromOut = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-011', document_date: '20.12.2026', engineer_position: 'Инженер', engineer_name: 'Петров П.П.', memo_from_position: 'инженера', memo_body: 'Текст'}, tables: {}, images: {}});
const partialFromXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(partialFromOut.bytes)['word/document.xml']);
const partialFromParas = partialFromXml.match(/<w:p\b(?:(?!\/>)[^>])*>[\s\S]*?<\/w:p>/g) || [];
assert.ok(partialFromParas.some(p => p.includes('от инженера')), 'заполненная должность шапки используется отдельно');
assert.ok(partialFromParas.some(p => p.includes('Петров П.П.') && !p.includes('Инженер')), 'пустое ФИО шапки подставляется из подписанта');
const memoFromPreview = Protocols.previewPageHtml(memoTemplate, {engineer_position: 'Инженер', engineer_name: 'Иванов И.И.', memo_from_position: 'инженера', memo_from_name: 'Иванова И.И.'}, {}, {images: {}}, []);
assert.ok(memoFromPreview.includes('от инженера') && memoFromPreview.includes('Иванова И.И.') && memoFromPreview.includes('Инженер') && memoFromPreview.includes('Иванов И.И.'), 'предпросмотр разделяет шапку «от» и подпись');
const memoFromPreviewFallback = Protocols.previewPageHtml(memoTemplate, {engineer_position: 'Инженер', engineer_name: 'Иванов И.И.'}, {}, {images: {}}, []);
assert.ok(memoFromPreviewFallback.includes('от Инженер') && memoFromPreviewFallback.includes('Иванов И.И.'), 'предпросмотр без полей шапки «от» использует подписанта');
const memoFromMainPreview = Protocols.previewPageHtml(memoTemplate, {engineer_position: 'Инженер', engineer_name: 'Иванов И.И.', memo_from: 'инженера Иванова И.И.'}, {}, {images: {}}, []);
assert.ok(memoFromMainPreview.includes('<div>от инженера Иванова И.И.</div>'), 'поле «От» выводится в шапке записки одной строкой');
assert.ok(!memoFromMainPreview.includes('<div>от Инженер</div>'), 'при заполненном поле «От» fallback по должности не дублируется');
const memoFromMainPreviewEdit = Protocols.previewPageHtml(memoTemplate, {engineer_position: 'Инженер', engineer_name: 'Иванов И.И.', memo_from: 'инженера Иванова И.И.'}, {}, {images: {}}, [], {edit: true});
assert.match(memoFromMainPreviewEdit, /<div>от <span[^>]*data-edit-field="memo_from"[^>]*>инженера Иванова И.И.<\/span><\/div>/, 'в редакторе поле «От» редактируется прямо в шапке');
const memoFromPreviewEdit = Protocols.previewPageHtml(memoTemplate, {engineer_position: 'Инженер', engineer_name: 'Иванов И.И.'}, {}, {images: {}}, [], {edit: true});
assert.match(memoFromPreviewEdit, /data-edit-field="memo_from_position"[^>]*>Инженер<\/span>/, 'в редакторе шапка «от» привязана к отдельному полю, но показывает fallback');
assert.match(memoFromPreviewEdit, /data-edit-field="memo_from_name"[^>]*>Иванов И.И.<\/span>/, 'в редакторе ФИО шапки привязано к отдельному полю');
assert.ok(protoSrc.includes("['memo_from_position','memo_from_name']") && protoSrc.includes("memo_from_position: 'Должность отправителя в шапке записки (родительный падеж)'"), 'поля шапки «от» доступны в реквизитах профиля');
assert.ok(protoSrc.includes('renumberTableRows') && protoSrc.includes('orderedTableColumns') && protoSrc.includes('visibleTableColumns'), 'таблицы: автонумерация строк, порядок и скрытие пустых столбцов');
assert.ok(protoSrc.includes('data-proto-pressure-unit') && protoSrc.includes('PRESSURE_UNITS') && protoSrc.includes('pressureToKpaString'), 'в форме есть выбор единиц атмосферного давления с пересчётом в кПа');
assert.equal(Protocols.pressureToKpaString('760', 'mmHg'), '101,325', '760 мм рт. ст. пересчитываются в кПа');
assert.equal(Protocols.pressureToKpaString('101,325', 'kPa'), '101,325', 'кПа не меняются');
assert.equal(Protocols.pressureToKpaString('2', 'bar'), '200', '2 бара = 200 кПа');
assert.equal(Protocols.convertPressureValue('101,325', 'kPa', 'mmHg'), '760', 'при смене единицы значение пересчитывается в мм рт. ст.');
assert.equal(Protocols.pressureToKpaString('1', 'atm'), '101,325', '1 атм = 101,325 кПа');
assert.equal(Protocols.smartQuotes('ООО "Пример" и "Другое"'), 'ООО «Пример» и «Другое»', 'прямые кавычки заменяются на «ёлочки»');
const quoteMemo = D.renderDocx('universalnaya_zapiska', {fields: {lab_name: 'ООО "Ромашка"', addressee_organization: 'АО "Пример"', addressee_name: 'Иванов И.И.', memo_body: 'Текст'}, tables: {}, images: {}});
const quoteMemoXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(quoteMemo.bytes)['word/document.xml']);
assert.ok(quoteMemoXml.includes('ООО «Ромашка»') && quoteMemoXml.includes('АО «Пример»') && !quoteMemoXml.includes('&quot;Ромашка&quot;'), 'в шапке DOCX прямые кавычки заменяются на «ёлочки»');
assert.ok(!/Point or tag|Deviation or error/.test(protoSrc) && M.fields.point_or_tag.label === 'Точка измерения / тег' && M.fields.deviation_or_error.label === 'Отклонение / погрешность', 'английские названия столбцов переведены на русский');
const filteredTpl = M.templates.find(t => t.id === 'universalny_protokol');
const filteredOut = D.renderDocx('universalny_protokol', {
  fields: {protocol_number: 'EA-2026-001', measurement_date: '20.12.2026', lab_name: 'Служба', engineer_name: 'Иванов И.И.'},
  tables: {
    instruments: [{}],
    results: [
      {row_num: '1', measured_value: '1,33', parameter_name: 'Ток через R1', point_or_tag: 'Делитель', unit: 'А', deviation_or_error: '', normative_limit: '', row_status: ''},
      {row_num: '2', measured_value: '0,67', parameter_name: 'Ток через R2', point_or_tag: 'Делитель', unit: 'А', deviation_or_error: '', normative_limit: '', row_status: ''}
    ]
  },
  images: {}
});
const filteredXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(filteredOut.bytes)['word/document.xml']);
assert.ok(!filteredXml.includes('Deviation or error') && !filteredXml.includes('Норма / допустимое значение') && !filteredXml.includes('Вывод / статус строки'), 'пустые столбцы таблицы результатов не выводятся');
assert.ok(!filteredXml.includes('Дата след. поверки'), 'полностью незаполненная таблица средств измерений не выводится');
const filteredTables = filteredXml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || [];
const filteredRes = filteredTables.find(t => t.includes('Ток через R1'));
assert.ok(filteredRes, 'таблица результатов присутствует');
const filteredHeadRow = (filteredRes.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/) || [''])[0];
const filteredHeads = (filteredHeadRow.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) || []).map(c => (c.match(/<w:t[^>]*>[\s\S]*?<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join(''));
assert.equal(filteredHeads[0], '№ п/п', 'первая ячейка таблицы — № п/п');
assert.ok(filteredHeads.includes('Измеряемый параметр') && filteredHeads.includes('Ед. изм.') && filteredHeads.length === 5, 'заполненные столбцы сохраняются, пустые скрыты');
assert.ok(!/\{\{[^}]+\}\}/.test(filteredRes), 'в таблице результатов не осталось нераскрытых токенов');
const noteReport = D.renderDocx('universalny_tehotchet', {
  fields: {report_number: 'EA-ТО-1', report_date: '20.12.2026', lab_name: 'Служба'},
  tables: {results: [{result_param: 'Итог', result_value: '1', result_unit: 'шт', result_note: 'Примечание к строке'}]},
  images: {}
});
const noteReportXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(noteReport.bytes)['word/document.xml']);
const noteTables = noteReportXml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || [];
const noteRes = noteTables.find(t => t.includes('Примечание к строке'));
const noteHeadRow = (noteRes.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/) || [''])[0];
const noteHeads = (noteHeadRow.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) || []).map(c => (c.match(/<w:t[^>]*>[\s\S]*?<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join(''));
assert.equal(noteHeads[noteHeads.length - 1], 'Примечание', 'примечание — последняя ячейка таблицы');
const noNoteReport = D.renderDocx('universalny_tehotchet', {fields: {report_number: 'EA-ТО-2'}, tables: {results: [{result_param: 'Итог', result_value: '1', result_unit: 'шт', result_note: ''}]}, images: {}});
const noNoteXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(noNoteReport.bytes)['word/document.xml']);
assert.ok(!noNoteXml.includes('<w:t>Примечание</w:t>'), 'пустой столбец примечания не выводится');
const calcMemo = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-004', document_date: '20.12.2026'}, tables: {}, images: {}, calcImages: [{dataUrl: png, caption: 'Схема подключения двигателя'}]});
const calcMemoFiles = globalThis.fflate.unzipSync(calcMemo.bytes);
const calcMemoXml = globalThis.fflate.strFromU8(calcMemoFiles['word/document.xml']);
assert.ok(calcMemoXml.includes('Приложение. Графики и схемы расчётов') && calcMemoXml.includes('Рис. 1. Схема подключения двигателя'), 'блок графиков и схем выводит заголовок и подпись рисунка');
assert.ok(!calcMemoXml.includes('calc_images_block') && Object.keys(calcMemoFiles).some(n => /^word\/media\/ea_calc_image_/.test(n)), 'изображение расчёта встроено в DOCX, служебный токен раскрыт');
const noCalcMemo = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-005'}, tables: {}, images: {}, calcImages: []});
const noCalcMemoXml = globalThis.fflate.strFromU8(globalThis.fflate.unzipSync(noCalcMemo.bytes)['word/document.xml']);
assert.ok(!noCalcMemoXml.includes('Приложение. Графики и схемы расчётов') && !noCalcMemoXml.includes('calc_images_block'), 'без изображений блок графиков не выводится');
for (const t of M.templates) assert.ok(t.placeholders.includes('calc_images_block'), t.id + ': шаблон содержит блок графиков и схем расчётов');
assert.equal(M.fields.calc_images_block.group, 'system');
assert.ok(protoSrc.includes('id="pvPageNumbers"') && protoSrc.includes('id="pvDocNumber"') && protoSrc.includes('id="pvStampAllPages"') && protoSrc.includes('ea.protocolPrintPrefs.v1'), 'в предпросмотре есть настройки колонтитула, нумерации страниц и штампа на всех страницах');
assert.ok(protoSrc.includes('proto-page-footer') && protoSrc.includes('paginatePreview') && protoSrc.includes('Страница '), 'предпросмотр разбивается на страницы A4 с нижним колонтитулом');
assert.ok(protoSrc.includes('proto-page-stamp') && protoSrc.includes('stampSpecFor') && protoSrc.includes('position:absolute;right:8mm;bottom:8mm') && !protoSrc.includes('has-stamp'), 'печать организации — плавающий оверлей поверх текста на всех страницах предпросмотра');
assert.ok(protoSrc.includes('positionPreviewStamps') && protoSrc.includes('let top = lastBottom - pageR.top'), 'штамп привязан под последней строкой содержимого (с подписью) и ограничен низом страницы');
assert.ok(protoSrc.includes('renderPreviewDocument') && protoSrc.includes('stampAllPages'), 'переключение штампа на всех страницах пересобирает предпросмотр');
assert.ok(protoSrc.includes('height:296.5mm!important') && protoSrc.includes('max-height:296.5mm!important') && protoSrc.includes('height:209.5mm!important') && protoSrc.includes('max-height:209.5mm!important') && protoSrc.includes('overflow:hidden!important;break-inside:avoid;page-break-inside:avoid'), 'печатные листы A4 имеют запас по высоте и не разрываются внутри');
assert.ok(!/proto-print-page\{[^}]*page-break-after:always/.test(protoSrc) && protoSrc.includes('.proto-print-page+.proto-print-page{break-before:page;page-break-before:always}'), 'разрыв страницы ставится только перед следующей страницей, без лишних пустых листов');
assert.ok(protoSrc.includes('id="protoCalcImages"') && protoSrc.includes('calcImagesFor') && protoSrc.includes('calc-figure'), 'в форме есть выбор иллюстраций из расчётов и их предпросмотр');
const anchoredMemo = D.renderDocx('universalnaya_zapiska', {fields: {document_number: 'EA-СЗ-2026-003', document_date: '20.12.2026', engineer_position: 'Инженер ЭТЛ', engineer_name: 'Петров Т.О.'}, tables: {}, images: {engineer_signature: {dataUrl: png}}});
const anchoredMemoFiles = globalThis.fflate.unzipSync(anchoredMemo.bytes);
const anchoredMemoXml = globalThis.fflate.strFromU8(anchoredMemoFiles['word/document.xml']);
assert.ok(!anchoredMemoXml.includes('<w:drawing') && !Object.keys(anchoredMemoFiles).some(n => /^word\/media\//.test(n)), 'подпись и печать не встраиваются в DOCX — пользователь вставляет их сам');
const upTpl = M.templates.find(t => t.id === 'universalny_protokol');
const resSpec = upTpl.tables.find(t => t.key === 'results');
const autoRows = Protocols.autoRowsFor(upTpl, resSpec, [entry]);
assert.equal(autoRows.length, 2, 'строки универсального протокола заполнены из результатов расчёта');
assert.equal(autoRows[1].parameter_name, 'Рекомендуемое сечение');
assert.equal(autoRows[1].measured_value, '25');
assert.equal(autoRows[1].unit, 'мм²');
const reportTpl = M.templates.find(t => t.id === 'universalny_tehotchet');
const rRows = Protocols.autoRowsFor(reportTpl, reportTpl.tables[0], [entry]);
assert.equal(rRows.length, 2);
assert.equal(rRows[0].result_param, 'Итог расчёта');
const izTpl = M.templates.find(t => t.id === 'izolyatsiya');
const izRows = Protocols.autoRowsFor(izTpl, izTpl.tables.find(t => t.key === 'results'), [entry]);
assert.equal(izRows.length, 1);
assert.equal(izRows[0].circuit_name, entry.n);
assert.equal(izRows[0].r_l1_n, '', 'измеряемые колонки специализированного протокола не заполняются расчётом');
// Режим «Просмотр и редактирование»: правятся только значения полей и ячеек, вычисляемые блоки доступны для правки
assert.ok(protoSrc.includes('>Без профиля</option>') && protoSrc.includes('Режим без профиля') && protoSrc.includes('Без профиля:</b> реквизиты организации'), 'в списках профилей есть режим «Без профиля» с пустыми реквизитами');
assert.ok(protoSrc.includes('id="protoEditView"') && protoSrc.includes('Просмотр и редактирование'), 'в форме есть кнопка «Просмотр и редактирование»');
assert.ok(protoSrc.includes("edlg.id = 'protoEditDialog'") && protoSrc.includes('id="peApply"') && protoSrc.includes('id="peCancel"') && protoSrc.includes('id="pePrint"') && protoSrc.includes('id="peDocx"'), 'окно редактирования: применить, отмена, печать/PDF и DOCX');
assert.ok(protoSrc.includes('contenteditable="plaintext-only"') && protoSrc.includes('data-edit-field') && protoSrc.includes('data-edit-cell') && protoSrc.includes('syncEditDraftFromDom') && protoSrc.includes('prepareDocxData'), 'редактор синхронизирует черновик с формой и DOCX');
const memoEditHtml = Protocols.previewPageHtml(memoTemplate, {document_number: 'EA-СЗ-1', document_date: '20.12.2026', lab_name: 'ООО Орг', subject: 'Тема', memo_body: 'Текст записки', memo_results: 'Итог: 10 шт', memo_normative: 'ПУЭ, гл. 1.3', conclusion_text: 'Вывод', attachments_list: 'Копия', engineer_position: 'Инженер', engineer_name: 'Иванов И.И.'}, {}, {images: {}}, [], {edit: true});
for (const key of ['lab_name', 'document_number', 'document_date', 'subject', 'memo_body', 'memo_from_name', 'memo_from_position', 'memo_results', 'memo_normative', 'conclusion_text', 'attachments_list', 'engineer_position', 'engineer_name']) {
  assert.ok(memoEditHtml.includes(`data-edit-field="${key}"`), 'служебная записка: поле редактируется в макете — ' + key);
}
assert.ok(memoEditHtml.includes('contenteditable="plaintext-only"'), 'редактирование только обычного текста без HTML');
assert.ok(!/contenteditable="plaintext-only"[^>]*>\s*СЛУЖЕБНАЯ ЗАПИСКА/.test(memoEditHtml), 'заголовок и постоянные подписи не редактируются');
const upEditHtml = Protocols.previewPageHtml(upTpl, {protocol_number: 'EA-1', protocol_custom_title: 'Проверка'}, {instruments: [{}], results: [{row_num: '1', parameter_name: 'Ток', measured_value: '1,5'}]}, {images: {}}, [], {edit: true});
assert.ok(upEditHtml.includes('data-edit-field="protocol_number"') && upEditHtml.includes('data-edit-field="protocol_custom_title"'), 'универсальный протокол: реквизиты редактируются в макете');
assert.match(upEditHtml, /data-edit-cell="results" data-edit-col="parameter_name" data-edit-row="0"[^>]*>Ток<\/span>/, 'ячейка таблицы редактируется и привязана к строке/столбцу');
assert.ok(!/data-edit-cell="results" data-edit-col="row_num"/.test(upEditHtml), 'номер строки таблицы не редактируется вручную');
const upEditEmpty = Protocols.previewPageHtml(upTpl, {}, {instruments: [], results: []}, {images: {}}, [], {edit: true});
assert.ok(upEditEmpty.includes('data-edit-cell="instruments" data-edit-col="instrument_name" data-edit-row="0"'), 'в редакторе пустая таблица показывает ячейки для заполнения');
const upReadEmpty = Protocols.previewPageHtml(upTpl, {protocol_number: 'EA-1'}, {instruments: [{}], results: [{}]}, {images: {}}, []);
assert.ok(!upReadEmpty.includes('proto-print-table'), 'в обычном предпросмотре пустые таблицы по-прежнему скрыты');
// В исходниках протокольных модулей нет внешних URL
for (const f of ['protocol-docx.js','protocol-profiles.js','protocol-custom-templates.js','protocols.js','protocol-templates-index.js','protocol-templates-data.js']) {
  assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(src, f), 'utf8')), f + ': без внешних URL');
}
console.log(`Шаблоны документов: ${M.templates.length} шаблонов (11 протоколов + температурный протокол + 3 универсальных), A4/альбом, ГОСТ-чек-листы, DOCX-движок, профили — PASS`);
