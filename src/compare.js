/* ElectroAssist — закреплённые расчёты и их сравнение.
 * Чистые функции без DOM: снимок результата, проверка дублей и таблица
 * различий по исходным данным и строкам результата. UI и localStorage
 * подключаются в ui.js. */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACompare = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const PIN_KEY = 'ea.pinnedCalculations.v1';
  const MAX_PINS = 20;
  const STATUS_LABEL = {ok: '✓ Проходит', warn: '! Есть замечания', bad: '✕ Не проходит'};

  function text(value){
    return value === null || value === undefined ? '' : String(value).replace(/\s+/g, ' ').trim();
  }
  function statusLabel(status){
    return STATUS_LABEL[String(status || '')] || '';
  }
  function parseNumeric(value){
    const s = text(value).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
    if (!/^[-+]?\d+(?:\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  function formatDelta(delta){
    if (typeof delta !== 'number' || !Number.isFinite(delta)) return '';
    if (Math.abs(delta) < 1e-12) return '0';
    const abs = Math.abs(delta);
    const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 3;
    const rounded = Number(abs.toFixed(digits));
    const body = rounded.toLocaleString('ru-RU', {maximumFractionDigits: digits});
    return (delta > 0 ? '+' : delta < 0 ? '−' : '') + body;
  }
  function normalizeInput(item){
    if (!item || typeof item !== 'object') return null;
    const label = text(item.label || item.key);
    if (!label) return null;
    return {
      key: text(item.key),
      label,
      value: text(item.value),
      display: text(item.display !== undefined ? item.display : item.value),
      unit: text(item.unit)
    };
  }
  function normalizeOutput(item){
    if (!item || typeof item !== 'object') return null;
    const label = text(item.label);
    if (!label) return null;
    const value = item.value === undefined || item.value === null ? '' : String(item.value).trim();
    return {
      label,
      value,
      unit: text(item.unit),
      status: ['ok', 'warn', 'bad'].includes(item.status) ? item.status : ''
    };
  }
  function makeSnapshot(raw){
    if (!raw || typeof raw !== 'object') return null;
    const toolId = text(raw.toolId);
    if (!toolId) return null;
    const ts = text(raw.ts) || new Date().toISOString();
    const status = ['ok', 'warn', 'bad'].includes(raw.status) ? raw.status : '';
    return {
      id: text(raw.id) || ('pin-' + toolId + '-' + ts),
      ts,
      t: text(raw.t),
      toolId,
      n: text(raw.n) || toolId,
      status,
      statusLabel: text(raw.statusLabel) || statusLabel(status),
      source: text(raw.source),
      summary: text(raw.summary),
      inputs: Array.isArray(raw.inputs) ? raw.inputs.map(normalizeInput).filter(Boolean) : [],
      outputs: Array.isArray(raw.outputs) ? raw.outputs.map(normalizeOutput).filter(Boolean) : []
    };
  }
  function normalizePinnedList(list){
    return Array.isArray(list) ? list.map(makeSnapshot).filter(Boolean).slice(0, MAX_PINS) : [];
  }
  function signature(snapshot){
    const s = snapshot || {};
    return JSON.stringify([
      text(s.toolId),
      text(s.status),
      Array.isArray(s.inputs) ? s.inputs.map(x => [text(x.key), text(x.label), text(x.display), text(x.unit)]) : [],
      Array.isArray(s.outputs) ? s.outputs.map(x => [text(x.label), text(x.value), text(x.unit), text(x.status)]) : []
    ]);
  }
  function findDuplicateIndex(list, snapshot){
    if (!Array.isArray(list) || !snapshot) return -1;
    const sig = signature(snapshot);
    return list.findIndex(item => signature(item) === sig);
  }
  function inputText(row){
    if (!row) return '—';
    const display = text(row.display);
    const unit = text(row.unit);
    return (display || '—') + (unit ? ' ' + unit : '');
  }
  function outputText(row){
    if (!row) return '—';
    const value = text(row.value);
    const unit = text(row.unit);
    return (value || '—') + (unit ? ' ' + unit : '');
  }
  function indexedRows(list, type){
    const counts = new Map();
    const rows = [];
    for (const row of Array.isArray(list) ? list : []) {
      const label = text(row.label) || text(row.key) || (type === 'input' ? 'Параметр' : 'Показатель');
      const count = (counts.get(label) || 0) + 1;
      counts.set(label, count);
      rows.push({key: label + '\u0000' + count, label, row});
    }
    return rows;
  }
  function compareRow(type, aEntry, bEntry){
    const a = aEntry ? aEntry.row : null;
    const b = bEntry ? bEntry.row : null;
    const textOf = row => type === 'input' ? inputText(row) : outputText(row);
    const aText = textOf(a), bText = textOf(b);
    const same = !!a && !!b
      && aText === bText
      && text(a.unit) === text(b.unit)
      && (type !== 'output' || text(a.status) === text(b.status));
    let delta = null;
    if (a && b) {
      const av = parseNumeric(type === 'input' ? a.display : a.value);
      const bv = parseNumeric(type === 'input' ? b.display : b.value);
      if (av !== null && bv !== null && text(a.unit) === text(b.unit)) delta = bv - av;
    }
    let deltaText = '—';
    if (!a && b) deltaText = 'только в B';
    else if (a && !b) deltaText = 'только в A';
    else if (a && b && !same) {
      if (text(a.unit) !== text(b.unit)) deltaText = `ед.: ${text(a.unit) || '—'} → ${text(b.unit) || '—'}`;
      else if (delta !== null) deltaText = formatDelta(delta);
      else deltaText = 'изменено';
    }
    const statusChanged = type === 'output' && !!a && !!b && text(a.status) !== text(b.status);
    return {
      label: text((a || b).label || (a || b).key),
      key: (aEntry || bEntry).key,
      a, b, aText, bText,
      changed: !same,
      delta,
      deltaText,
      statusA: a ? text(a.status) : '',
      statusB: b ? text(b.status) : '',
      statusChanged,
      statusChangeText: statusChanged ? `${statusLabel(a.status) || '—'} → ${statusLabel(b.status) || '—'}` : ''
    };
  }
  function compareLists(aList, bList, type){
    const aRows = indexedRows(aList, type), bRows = indexedRows(bList, type);
    const aMap = new Map(aRows.map(x => [x.key, x]));
    const bMap = new Map(bRows.map(x => [x.key, x]));
    const order = aRows.map(x => x.key).concat(bRows.map(x => x.key).filter(key => !aMap.has(key)));
    return order.map(key => compareRow(type, aMap.get(key) || null, bMap.get(key) || null));
  }
  function compareSnapshots(aInput, bInput){
    const a = makeSnapshot(aInput), b = makeSnapshot(bInput);
    if (!a || !b) return null;
    const inputs = compareLists(a.inputs, b.inputs, 'input');
    const outputs = compareLists(a.outputs, b.outputs, 'output');
    return {
      a, b,
      sameTool: a.toolId === b.toolId,
      inputs, outputs,
      changedInputs: inputs.filter(row => row.changed).length,
      totalInputs: inputs.length,
      changedOutputs: outputs.filter(row => row.changed).length,
      totalOutputs: outputs.length,
      statusChanged: a.status !== b.status,
      statusChangeText: a.status !== b.status
        ? `${a.statusLabel || statusLabel(a.status) || '—'} → ${b.statusLabel || statusLabel(b.status) || '—'}`
        : ''
    };
  }

  return {
    PIN_KEY, MAX_PINS, statusLabel, parseNumeric, formatDelta,
    makeSnapshot, normalizePinnedList, signature, findDuplicateIndex,
    inputText, outputText, compareSnapshots
  };
});
