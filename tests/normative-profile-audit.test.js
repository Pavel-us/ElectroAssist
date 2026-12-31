'use strict';
/* Аудит профилей: какие расчёты реально работают только в одном нормативе,
 * а какие заявляют поддержку IEC и ПУЭ/ГОСТ и не должны молча подставлять
 * таблицы другого стандарта. */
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
const N = global.EANormative;
const TP = global.EANormativeToolProfiles;
const T = core2.T;
const tool = id => T.find(t => t.id === id);
const save = profile => N.save({ profile, mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
const run = (id, input) => { const t = tool(id); return t.fn(core2.vals(t, input || {})); };
const hasText = (rows, text) => rows.some(r => JSON.stringify(r).includes(text));
const hasBad = rows => rows.some(r => Array.isArray(r) && r[3] === 'bad');
const refusal = rows => rows.some(r => /Норматив не реализован|Данные другого стандарта не подставляются|Для выбранного норматива таблица в этом расчёте не реализована/.test(String(r[1] || '')));

/* Явно однопрофильные расчёты: только ПУЭ/ГОСТ, без IEC-реализации. */
const single = Object.entries(TP.tools)
  .filter(([, cfg]) => cfg.supported.length === 1)
  .map(([id, cfg]) => [id, cfg.supported[0]])
  .sort();
assert.deepEqual(single, [
  ['busbar_package_box_pue', 'pue'],
  ['cable_overload_pue', 'pue'],
  ['fire_zone_ip_pue', 'pue'],
  ['vl_corona_diameter_pue', 'pue'],
  ['vl_earthing_limit_pue', 'pue']
], 'список однопрофильных расчётов зафиксирован: только ПУЭ/ГОСТ, IEC-only нет');
for (const [id] of single) {
  assert.equal(TP.statusFor(tool(id), { normProfile: 'pue' }).available, true, id + ': ПУЭ доступен');
  assert.equal(TP.statusFor(tool(id), { normProfile: 'iec' }).available, false, id + ': IEC не заявлен');
  save('pue');
  assert.ok(!hasBad(run(id)), id + ': в ПУЭ расчёт проходит');
  save('iec');
  const refused = run(id);
  assert.ok(hasBad(refused) && refusal(refused), id + ': в IEC явный отказ без подстановки ПУЭ');
  assert.ok(!hasText(refused, 'ПУЭ, глава 1.3'), id + ': в IEC не выдаёт таблицу ПУЭ как результат');
}

/* Круглые шины и провода: IEC-ветка IEC TR 61597 реализована для круглых
 * проводников и должна быть доступна; бронза/сталь/прямоугольные шины — отказ. */
{
  save('iec');
  const t = tool('bare_round_misc_ampacity_pue');
  assert.deepEqual(TP.configFor(t).supported, ['pue', 'iec']);
  assert.equal(TP.statusFor(t, { normProfile: 'iec' }).available, true);
  const roundIec = run('bare_round_misc_ampacity_pue');
  assert.ok(hasText(roundIec, 'IEC TR 61597'), 'IEC-ветка считает круглые шины по IEC TR 61597');
  assert.ok(!hasText(roundIec, 'ПУЭ, глава 1.3'), 'IEC-ветка не использует таблицы ПУЭ');
  const bronzeIec = run('bare_round_misc_ampacity_pue', { grp: 'bronze', item: 'Б-120' });
  assert.ok(hasBad(bronzeIec) && hasText(bronzeIec, 'Недопустимое значение поля «Тип проводника»'), 'IEC не предлагает и отклоняет бронзу');
  assert.ok(!hasText(bronzeIec, 'Б-120'), 'IEC не подставляет bronze из ПУЭ');
  const busIec = run('bare_round_misc_ampacity_pue', { grp: 'bus-rect', size: '15x3' });
  assert.ok(hasBad(busIec) && !hasText(busIec, '1.3.31'), 'IEC не подставляет прямоугольные шины из ПУЭ');
  save('pue');
  const roundPue = run('bare_round_misc_ampacity_pue');
  assert.ok(hasText(roundPue, 'ПУЭ, глава 1.3'), 'ПУЭ-ветка сохраняет таблицы ПУЭ');
}

/* Заявленные оба профиля не должны давать профильный отказ на дефолтных данных. */
for (const [id, cfg] of Object.entries(TP.tools)) {
  if (cfg.supported.length < 2) continue;
  for (const profile of cfg.supported) {
    save(profile);
    const rows = run(id);
    assert.ok(!refusal(rows), `${id}: профиль ${profile} заявлен, но расчёт вернул отказ профиля`);
  }
}

/* earth_electrode_min_pue работает и в IEC, и имеет нормативную ссылку IEC. */
{
  for (const profile of ['pue', 'iec']) {
    save(profile);
    const refs = N.applicableStandardsFor({ id: 'earth_electrode_min_pue' }, profile);
    assert.ok(refs.length && refs.every(r => !r.missing), 'earth_electrode_min_pue: ссылка на норматив без пропуска для ' + profile);
    const rows = run('earth_electrode_min_pue', { mat: 'steel-galv', prof: 'round-v', dia: 16 });
    assert.ok(!hasBad(rows), 'earth_electrode_min_pue работает в профиле ' + profile);
  }
}

/* motor_nec_430 в ПУЭ требует паспортный ток двигателя, а не падает из-за
 * отсутствия hp-таблицы: с Ifl расчёт выполняется. */
{
  save('pue');
  const noIfl = run('motor_nec_430');
  assert.ok(noIfl.some(r => /В ПУЭ нет таблицы токов полной нагрузки/.test(String(r[1] || ''))), 'ПУЭ просит ввести Ifl для двигателя');
  const withIfl = run('motor_nec_430', { Ifl: 20 });
  assert.ok(!hasBad(withIfl), 'motor_nec_430 в ПУЭ работает при заданном Ifl');
  assert.ok(hasText(withIfl, 'ПУЭ 3.1.12'), 'motor_nec_430 использует ветку ПУЭ');
}
console.log('Аудит нормативных профилей: однопрофильные расчёты, IEC TR 61597, отказы без подстановки — PASS');
