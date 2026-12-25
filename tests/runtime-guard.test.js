const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');
let intercepted = 0;
for (const tool of T) {
  const base = vals(tool);
  const cases = [base];
  for (const field of tool.f || []) {
    if (typeof field[2] !== 'number') continue;
    cases.push({ ...base, [field[0]]: 0 });
  }
  for (const input of cases) {
    const rows = tool.fn(input);
    assert.ok(Array.isArray(rows) && rows.length, `${tool.id}: result must be a non-empty row array`);
    for (const row of rows) {
      assert.ok(Array.isArray(row) && row.length >= 2, `${tool.id}: malformed result row`);
      if (typeof row[1] === 'number') assert.ok(Number.isFinite(row[1]), `${tool.id}/${row[0]} leaked ${row[1]}`);
      if (typeof row[1] === 'string') assert.ok(!/(?:^|[^\w])(?:NaN|Infinity|-Infinity)(?:$|[^\w])/.test(row[1]), `${tool.id}/${row[0]} leaked non-finite token`);
    }
    if (rows.some(row => row[0] === 'Расчёт не выполнен' || row[0] === 'Расчёт остановлен')) intercepted++;
  }
}
assert.ok(intercepted > 0, 'boundary test must exercise the runtime guard');
console.log(`Runtime guard: ${T.length} tools; default and zero-boundary cases checked; ${intercepted} invalid cases safely intercepted; no NaN/Infinity leaked.`);
