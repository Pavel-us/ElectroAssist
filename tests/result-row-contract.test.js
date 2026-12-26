'use strict';
/* Контракт строк результата: kind/code/priority, конструкторы, дедупликация
 * по code и совместимый fallback для легаси-строк без метаданных. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const blocks = require('../src/result-blocks.js');

const {ROW} = core;
assert.equal(typeof ROW.limitation, 'function');
assert.equal(typeof ROW.assumption, 'function');
assert.equal(typeof ROW.note, 'function');
assert.equal(typeof ROW.error, 'function');

const limitation = ROW.limitation('Проверка длительно допустимого тока', 'Не выполнялась', '', 'cable.limitation.ampacity_unchecked', {limitationText: 'не проверен длительно допустимый ток (не выбран способ прокладки)'});
assert.deepEqual(limitation.slice(0, 4), ['Проверка длительно допустимого тока', 'Не выполнялась', '', 'warn']);
assert.deepEqual(limitation[4], {kind: 'limitation', code: 'cable.limitation.ampacity_unchecked', limitationText: 'не проверен длительно допустимый ток (не выбран способ прокладки)'});

const assumption = ROW.assumption('Примечание о переносе', 'перенос', '', 'cable.transfer.wire_to_cable');
assert.equal(assumption[4].kind, 'assumption');
assert.equal(blocks.rowKind(assumption), 'assumption');
assert.equal(blocks.isNoteRow(assumption), true, 'assumptions are counted as notes, not limitations');
assert.equal(blocks.rowCode(assumption), 'cable.transfer.wire_to_cable');

const note = ROW.note('Примечание по термической проверке', 'текст', '', 'thermal.adiabatic_note');
assert.equal(blocks.rowKind(note), 'note');
assert.equal(blocks.isNoteRow(note), true);

const error = ROW.error('Ошибка', 'нет', '', 'input.invalid');
assert.equal(blocks.rowKind(error), 'error');
assert.equal(error[3], 'bad');

/* Mixed typed + legacy rows: fallback keeps legacy counters intact. */
const legacyNote = ['Примечание по защите от перегрузки', 'Формально выполняется', '', 'warn'];
const legacyWarning = ['Проверка резерва', 'резерв недостаточен', '', 'warn'];
const mixed = [
  ROW.result('Сечение', 25, 'мм²', 'ok', 'cable.result.section'),
  note,
  assumption,
  limitation,
  legacyNote,
  legacyWarning,
  error
];
const status = blocks.resultStatus(mixed);
assert.equal(status.errors, 1);
assert.equal(status.warnings, 2, 'typed limitation + legacy hard warning');
assert.equal(status.notes, 3, 'typed note + typed assumption + legacy note');
assert.equal(blocks.limitationRows(mixed).length, 2, 'typed limitation and legacy warning are both limitations');
assert.equal(blocks.limitationText(limitation), 'не проверен длительно допустимый ток (не выбран способ прокладки)');

/* Dedup is by stable code, not by text. */
const duplicateA = ROW.note('Первое имя', 'текст 1', '', 'cable.note.same');
const duplicateB = ROW.note('Другое имя', 'совсем другой текст', '', 'cable.note.same');
const deduped = blocks.dedupeRows([duplicateA, duplicateB, legacyNote, ['Примечание дубль', 'x', '', 'warn']]);
assert.equal(deduped.length, 3, 'same code is deduplicated; rows without code are preserved');
assert.equal(deduped[0], duplicateA);
assert.equal(blocks.resultStatus([duplicateA, duplicateB, ROW.limitation('Л', 'x', '', 'l.same'), ROW.limitation('Л2', 'y', '', 'l.same')]).warnings, 1, 'duplicate limitation code counted once');

/* UI preserves metadata and applies dedupe. */
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
assert.match(ui, /if\(row\[4\]&&typeof row\[4\]==='object'\)q\[4\]=row\[4\]/, 'UI preserves row metadata through normalization');
assert.match(ui, /RB0&&typeof RB0\.dedupeRows==='function'\)r=RB0\.dedupeRows\(r\)/, 'UI deduplicates rows by code');

console.log('Контракт строк результата: kind/code, дедупликация и legacy fallback — PASS');
