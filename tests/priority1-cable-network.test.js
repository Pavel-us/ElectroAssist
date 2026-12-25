'use strict';
const assert = require('node:assert/strict');
const {T, vals} = require('../src/core2.js');
const required = [
  'cablemulti','cablelength','cablesc','cablethermal','cableparams',
  'distributed','neutral','conduitfill','busbarcalc','phasebalance'
];
for (const id of required) assert.ok(T.some(x => x.id === id), `missing priority-1 calculator ${id}`);
const get = id => T.find(x => x.id === id);
const result = (id, overrides={}) => get(id).fn(vals(get(id), overrides));
const close = (a,b,tol=1e-3) => assert.ok(Math.abs(a-b)<=tol, `${a} differs from ${b}`);
close(result('cablelength')[0][1], 39.6447, .01);
close(result('cablethermal',{Ik:5,t:.2,S:16,K:115,I2t:0})[0][1], 19.44, .01);
assert.match(result('cablethermal',{Ik:5,t:.2,S:16,K:115,I2t:0})[4][1], /не выполняется/);
close(result('distributed')[3][1], 5.56947, .01);
close(result('neutral',{I1:10,I2:10,I3:10,I3h:2})[2][1], 6, .01);
close(result('conduitfill')[3][1], 321.6991, .01);
close(result('phasebalance',{I1:10,I2:10,I3:10})[2][1], 0, .001);
const cm = result('cablemulti');
assert.ok(cm.some(r => String(r[1]).includes('нет доступной таблицы Iz') || String(r[1]).includes('Использована встроенная таблица')),
  'comprehensive cable sizing must disclose its normative-table source/availability');
assert.ok(result('cablesc').some(r => r[0] === 'Оценочный ток КЗ в конце линии'));
assert.ok(result('cableparams').some(r => r[0] === 'Потери мощности в кабельных жилах'));
assert.ok(result('busbarcalc').some(r => String(r[1]).includes('Плотность тока') || r[0] === 'Плотность тока'));
const busIec = result('busbarcalc', { normProfile:'iec', w:40, h:5, L:1, temp:70, mat:'cu' });
const busRes = busIec.find(r => r[0] === 'Сопротивление одной шины');
assert.ok(busRes && Number.isFinite(busRes[1]) && busRes[1] > 0,
  'IEC busbar resistance must be computed from length, geometry and temperature');

// The comprehensive cable selector uses an AC voltage-drop model with both R and X,
// while DC explicitly excludes the reactive component.
const full = get('cable_sizing_full');
const row = (rows, label) => rows.find(r => r[0] === label);
const ac0 = result('cable_sizing_full', {ph:'1', currentType:'ac', xkm:0});
const acX = result('cable_sizing_full', {ph:'1', currentType:'ac', xkm:0.8});
const dc0 = result('cable_sizing_full', {ph:'1', currentType:'dc', xkm:0});
const dcX = result('cable_sizing_full', {ph:'1', currentType:'dc', xkm:0.8});
assert.ok(row(acX,'Расчётное падение напряжения')[1] > row(ac0,'Расчётное падение напряжения')[1], 'AC drop must include X·sinφ');
close(row(dcX,'Расчётное падение напряжения')[1], row(dc0,'Расчётное падение напряжения')[1], 1e-9);
assert.match(row(acX,'Модель падения напряжения')[1], /R·cosφ \+ X·sinφ/);
assert.match(row(dcX,'Модель падения напряжения')[1], /DC/);
// Extreme short-circuit input must be rejected at the input boundary, not reach the thermal equation.
const hugeIk = full.fn(vals(full, { Ik: 1e300 }));
assert.equal(hugeIk[0][0], 'Ошибка ввода', 'extreme Ik must be rejected before cable thermal sizing');
assert.match(String(hugeIk[0][1]), /чрезмерно большое значение/);

console.log(`Priority 1 cable/network calculators: ${required.length} calculators, formula smoke tests PASS`);
