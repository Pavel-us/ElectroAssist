'use strict';
/* GOST R 50571.17-2000 (IEC 60364-4-482:82) section 482 fire-protection
 * branch of fire_zone_ip_pue: BE2 materials and BD2–BD4 evacuation conditions. */
const assert = require('node:assert/strict');
const path = require('node:path');
const SRC = path.join(__dirname, '..', 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(SRC, f + '.js'));
require(path.join(SRC, 'core.js'));
require(path.join(SRC, 'normative.js'));
const core2 = require(path.join(SRC, 'core2.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));
const T = core2.T;
const N = global.EANormative;
const TP = global.EANormativeToolProfiles;
const tool = T.find(t => t.id === 'fire_zone_ip_pue');
assert.ok(tool, 'fire-zone tool exists');
const row = (rows, label) => rows.find(r => r[0] === label);
const text = rows => JSON.stringify(rows);
const run = input => tool.fn(core2.vals(tool, { normProfile: 'iec', ...input }));

/* Profile registry. */
assert.deepEqual(TP.configFor(tool).supported, ['pue', 'iec']);
assert.equal(TP.statusFor(tool, { normProfile: 'iec' }).available, true);
assert.match(TP.statusFor(tool, { normProfile: 'iec' }).message, /ГОСТ Р 50571\.17-2000/);
assert.ok(N.applicableStandardsFor({ id: 'fire_zone_ip_pue' }, 'iec').some(r => /ГОСТ Р 50571\.17-2000/.test(r.standard) && /482/.test(r.clauses)));

/* BE2: devices IP4X, luminaires IP4X, cable fire propagation, RCD 0.5 A, PEN prohibition, SELV IP2X. */
{
  const dev = run({ iecCondition: 'BE2', iecItem: 'device' });
  assert.ok(dev.some(r => /IP4X/.test(String(r[1])) && r[3] === 'ok'), 'BE2 device requires IP4X');
  assert.match(String(row(dev, 'Размещение')?.[1]), /вне BE2.*482\.2\.4/s, 'BE2 devices are placed outside the room or in IP4X enclosure');
  assert.match(String(row(dev, 'Основание')?.[1]), /ГОСТ Р 50571\.17-2000/);
  assert.ok(!/ПУЭ, таблица 7\.4/.test(text(dev)), 'IEC branch does not substitute PUE 7.4 tables');

  const lum = run({ iecCondition: 'BE2', iecItem: 'luminaire' });
  assert.match(String(row(lum, 'Минимальная степень защиты оболочки')?.[1]), /IP4X/);
  assert.match(String(row(lum, 'Защита ламп')?.[1]), /механических повреждений/);

  const cable = run({ iecCondition: 'BE2', iecItem: 'cable' });
  assert.match(String(row(cable, 'Распространение горения')?.[1]), /ГОСТ Р МЭК 332-1\/-2\/-3/);
  assert.match(String(row(cable, 'Проводка, пересекающая BE2')?.[1]), /482\.2\.6/);
  assert.match(String(row(cable, 'Питающие цепи')?.[1]), /482\.2\.11/);

  const motor = run({ iecCondition: 'BE2', iecItem: 'motor' });
  assert.match(String(row(motor, 'Температурная защита')?.[1]), /482\.2\.8/);

  const rcd = run({ iecCondition: 'BE2', iecItem: 'rcd' });
  assert.match(String(row(rcd, 'Защита при аварийном токе')?.[1]), /0,5 А/);
  assert.match(String(row(rcd, 'Защита при аварийном токе')?.[1]), /контрол.*изоляц/);

  const pen = run({ iecCondition: 'BE2', iecItem: 'pen' });
  assert.match(String(row(pen, 'Совмещённый PEN')?.[1]), /не разрешаются/);

  const selv = run({ iecCondition: 'BE2', iecItem: 'selv' });
  assert.match(String(row(selv, 'Цепи БСНН')?.[1]), /IP2X/);
  assert.match(String(row(selv, 'Цепи БСНН')?.[1]), /500 В/);
}

/* BD3/BD4: IP44 for switchgear in passages, escape-route wiring, flammable liquids. */
{
  for (const cond of ['BD3', 'BD4']) {
    const dev = run({ iecCondition: cond, iecItem: 'device' });
    assert.match(String(row(dev, 'Минимальная степень защиты оболочки')?.[1]), /IP44/);
    assert.match(String(row(dev, 'Доступ')?.[1]), /уполномоченному/);

    const cable = run({ iecCondition: cond, iecItem: 'cable' });
    assert.match(String(row(cable, 'Маршруты эвакуации')?.[1]), /482\.1\.1/);

    const flam = run({ iecCondition: cond, iecItem: 'flammable' });
    assert.match(String(row(flam, 'Оборудование с горючими жидкостями')?.[1]), /запрещается/);
    assert.match(String(row(flam, 'Оборудование с горючими жидкостями')?.[1]), /482\.1\.3/);
  }
  const bd2 = run({ iecCondition: 'BD2', iecItem: 'device' });
  assert.match(String(row(bd2, 'Требование 482.1.2')?.[1]), /BD2/);
}

/* Field visibility and PUE branch preservation. */
{
  const iec = core2.vals(tool, { normProfile: 'iec' });
  assert.equal(core2.fieldActive(tool, iec, 'iecCondition'), true);
  assert.equal(core2.fieldActive(tool, iec, 'iecItem'), true);
  const pue = core2.vals(tool, { normProfile: 'pue' });
  assert.equal(core2.fieldActive(tool, pue, 'zone'), true);
  assert.equal(core2.fieldActive(tool, pue, 'iecCondition'), false);
  const pueResult = tool.fn(core2.vals(tool, { normProfile: 'pue', zone: 'P-II', what: 'machine-spark' }));
  assert.equal(row(pueResult, 'Наименьшая степень защиты оболочки')?.[1], 'IP54');
  const invalid = run({ iecCondition: 'XXX' });
  assert.equal(invalid[0]?.[3], 'bad');
  assert.ok(!/NaN|Infinity/.test(text(invalid)));
}

console.log('ГОСТ Р 50571.17-2000 (МЭК 60364-4-482): BE2 и BD2–BD4, IP4X/IP44, защита от пожара — PASS');
