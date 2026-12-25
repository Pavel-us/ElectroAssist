'use strict';
/* GOST R 59789-2021 (IEC 62305-3:2010, MOD), 6.3.1 formula (4), tables 10-12:
 * separation distance s = ki * kc * l / km. */
const assert = require('node:assert/strict');
const { T, vals } = require('../src/core2.js');

const tool = T.find(t => t.id === 'lightning_protection_screen');
assert.ok(tool, 'lightning_protection_screen exists');
const row = (rows, label) => {
  const found = rows.find(r => r[0] === label);
  assert.ok(found, 'missing row: ' + label);
  return found;
};
const near = (actual, expected, tol, message) => {
  assert.ok(Math.abs(actual - expected) <= tol, `${message}: got ${actual}, expected ${expected} ± ${tol}`);
};

/* Class III (ki = 0.04), air (km = 1), 3 down conductors (kc = 0.44), l = 10 m. */
{
  const rows = tool.fn(vals(tool, { method: 'separation', class: 'III', sepL: 10, sepKm: 'air', sepDowns: 3 }));
  assert.equal(row(rows, 'Коэффициент ki по таблице 10 ГОСТ Р 59789-2021')[1], 0.04);
  assert.equal(row(rows, 'Коэффициент km по таблице 11')[1], 1);
  assert.equal(row(rows, 'Коэффициент kc по таблице 12')[1], 0.44);
  near(row(rows, 'Требуемое разделительное расстояние s = ki·kc·l/km')[1], 0.176, 1e-12, 's for class III, air, n>=3');
  assert.match(row(rows, 'Формула')[1], /ГОСТ Р 59789-2021/);
}

/* Class I (ki = 0.08), solid material (km = 0.5), 2 down conductors (kc = 0.66). */
{
  const rows = tool.fn(vals(tool, { method: 'separation', class: 'I', sepL: 10, sepKm: 'solid', sepDowns: 2 }));
  near(row(rows, 'Требуемое разделительное расстояние s = ki·kc·l/km')[1], 1.056, 1e-12, 's for class I, solid, n=2');
}

/* One down conductor: kc = 1 (isolated LPS only), classes III and IV share ki = 0.04. */
{
  const rows = tool.fn(vals(tool, { method: 'separation', class: 'IV', sepL: 5, sepKm: 'air', sepDowns: 1 }));
  assert.equal(row(rows, 'Коэффициент kc по таблице 12')[1], 1);
  near(row(rows, 'Требуемое разделительное расстояние s = ki·kc·l/km')[1], 0.2, 1e-12, 's for class IV, one down conductor');
  assert.match(row(rows, 'Ограничение')[1], /kc=1/);
}

/* Invalid separation inputs are rejected. */
{
  for (const patch of [{ sepL: -1 }, { sepDowns: 0 }, { sepDowns: 1.5 }, { sepKm: 'unknown' }]) {
    const rows = tool.fn(vals(tool, { method: 'separation', class: 'III', sepL: 10, sepKm: 'air', sepDowns: 2, ...patch }));
    assert.match(String(rows[0][0]), /^Ошибка/, `rejects ${JSON.stringify(patch)}`);
  }
}

/* Hidden geometry fields do not affect the separation mode. */
{
  const clean = tool.fn(vals(tool, { method: 'separation', class: 'III', sepL: 10, sepKm: 'air', sepDowns: 2 }));
  const dirty = tool.fn(vals(tool, {
    method: 'separation', class: 'III', sepL: 10, sepKm: 'air', sepDowns: 2,
    h: -5, offset: -5, areaL: -1, areaW: -1, downStep: -1
  }));
  assert.deepEqual(dirty, clean, 'hidden geometry fields are ignored');
  assert.ok(!dirty.some(r => r[3] === 'bad'), 'hidden invalid values do not block separation');
}

console.log('Молниезащита: разделительное расстояние по ГОСТ Р 59789-2021, 6.3.1 — PASS');
