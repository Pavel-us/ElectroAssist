const assert = require('node:assert/strict');
const { T, fieldActive, vals } = require('../src/core2.js');

const invalidLabel = rows => Array.isArray(rows) && rows.some(r => Array.isArray(r) && /Ошибка ввода|Расчёт не выполнен|Расчёт остановлен/.test(String(r[0])));
const finiteRows = (tool, rows) => {
  assert.ok(Array.isArray(rows) && rows.length, `${tool.id}: must return result rows`);
  for (const row of rows) {
    assert.ok(Array.isArray(row) && row.length >= 2, `${tool.id}: malformed result row`);
    if (typeof row[1] === 'number') assert.ok(Number.isFinite(row[1]) && Math.abs(row[1]) <= 1e100, `${tool.id}/${row[0]}: unsafe numeric result ${row[1]}`);
    if (typeof row[1] === 'string') assert.ok(!/\b(?:NaN|Infinity|-Infinity)\b/.test(row[1]), `${tool.id}/${row[0]}: non-finite token leaked`);
  }
};
/* The values of the result rows, used to compare the runs. */
const valuesOf = rows => rows.map(row => (Array.isArray(row) ? row[1] : row));

let numericFields = 0, invalidInputsRejected = 0, enumInputsRejected = 0, defaultsChecked = 0, blankNullCases = 0, hiddenProbes = 0;
for (const tool of T) {
  const base = vals(tool);
  const normal = tool.fn(base);
  finiteRows(tool, normal); defaultsChecked++;
  for (const field of tool.f || []) {
    const [key, label, defaultValue, , options] = field;
    /* A field that the selected mode hides does not take part in the formula:
     * an invalid value in it must neither be accepted as a result nor block
     * the calculation (clause 4.1 of the specification). */
    const active = fieldActive(tool, base, key);
    if (typeof defaultValue === 'number') {
      numericFields++;
      for (const value of ['', null]) {
        const rows = tool.fn({ ...base, [key]: value });
        finiteRows(tool, rows);
        blankNullCases++;
      }
      for (const value of [NaN, Infinity, -Infinity, 1e300, -1e300]) {
        const rows = tool.fn({ ...base, [key]: value });
        finiteRows(tool, rows);
        if (active) {
          assert.ok(invalidLabel(rows), `${tool.id}.${key} (${label}) must reject ${String(value)}`);
          invalidInputsRejected++;
        } else {
          assert.deepEqual(valuesOf(rows), valuesOf(normal), `${tool.id}.${key} (${label}) is hidden and must not change the result`);
          hiddenProbes++;
        }
      }
    }
    if (Array.isArray(options) && options.length > 1 && options.some(option => String(option[0]) === String(defaultValue)) && !(tool.id === 'cable_sizing_full' && ['normMethod', 'variant'].includes(key))) {
      const rows = tool.fn({ ...base, [key]: '__INVALID_ENUM_VALUE__' });
      finiteRows(tool, rows);
      if (active) {
        assert.ok(invalidLabel(rows), `${tool.id}.${key} must reject unknown selector values`);
        enumInputsRejected++;
      } else {
        assert.deepEqual(valuesOf(rows), valuesOf(normal), `${tool.id}.${key} is hidden and must not change the result`);
        hiddenProbes++;
      }
    }
  }
}

assert.equal(T.length, 229, 'tool registry count changed; review audit baseline');
console.log(`Systematic input audit: ${T.length} tools; ${defaultsChecked} defaults; ${numericFields} numeric fields × 5 invalid-value cases (${invalidInputsRejected} rejected); ${enumInputsRejected} invalid enum cases rejected; ${hiddenProbes} hidden-field probes did not change the result; ${blankNullCases} blank/null probes remained finite and non-crashing; finite output checks PASS.`);
