const assert = require('node:assert/strict');
const {T, vals} = require('../src/core2.js');
const fs = require('node:fs');
const path = require('node:path');
const get = id => T.find(t => t.id === id);
const motor = get('motorstart');
assert.ok(motor, 'motorstart calculator exists');
assert.equal(motor.fn(vals(motor, {In:28,k:6,method:'direct'}))[0][1], 168);
assert.equal(motor.fn(vals(motor, {In:28,k:6,method:'star'}))[0][1], 56);
for (const input of [{In:0,k:6,method:'direct'},{In:28,k:0,method:'direct'},{In:-1,k:6,method:'direct'},{In:28,k:6,method:'unknown'}]) {
  const rows = motor.fn(vals(motor,input));
  assert.ok(rows.length && rows[0][3] === 'bad', `invalid input must return a controlled validation result: ${JSON.stringify(input)}`);
  assert.ok(!rows.some(r => typeof r[1] === 'number' && !Number.isFinite(r[1])));
}
const ui = fs.readFileSync(path.join(__dirname,'../src/ui.js'),'utf8');
assert.ok(ui.includes('Расчётная функция вернула результат неверного формата'), 'runtime must guard malformed calculator return values');
assert.ok(ui.includes('Расчётная функция не вернула ни одного результата'), 'runtime must guard empty calculator results');
console.log('Calculation runtime hardening: motor-start validation and malformed-result guards PASS');
