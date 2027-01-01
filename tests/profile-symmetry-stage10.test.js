'use strict';
/* Этап 10: профильная симметрия.
 * Проверяем закрытие однопрофильного остатка busbar_package_box_pue:
 * таблицы ПУЭ 1.3.34/1.3.35 реализованы полностью, IEC-профиль закрыт
 * принятым отказом без подстановки ПУЭ; этап 10 не имеет actionable-долга. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.window = global;
for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'iec-motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(SRC, f + '.js'));
require(path.join(SRC, 'core.js'));
const { T, vals } = require(path.join(SRC, 'core2.js'));
const N = require(path.join(SRC, 'normative.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));
const TP = global.EANormativeToolProfiles;
const setProfile = p => N.save({ profile: p });

const tool = id => {
  const t = T.find(x => x.id === id);
  assert.ok(t, id + ' exists');
  return t;
};
const row = (rows, label) => rows.find(r => r[0] === label);
const value = (rows, label) => row(rows, label)?.[1];
const run = (t, input) => t.fn(vals(t, input || {}));

const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
const pueTables = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'data/normative/standards/pue-7/tables/1.3-ampacity.json'), 'utf8')).tables;

/* Однопрофильными остаются два инструмента; оба закрыты принятыми
 * границами/отказами и не дают actionable-долга. */
const single = Object.entries(TP.tools)
  .filter(([, cfg]) => cfg.supported.length === 1)
  .map(([id, cfg]) => [id, cfg.supported[0]])
  .sort();
assert.deepEqual(single, [
  ['busbar_package_box_pue', 'pue'],
  ['vl_earthing_limit_pue', 'pue']
], 'однопрофильные расчёты: только ПУЭ/ГОСТ, IEC-only нет');

/* busbar_package_box_pue: PUE-профиль полный, IEC — принятый отказ. */
{
  const rec = registry.tools.busbar_package_box_pue;
  const pue = rec.references && rec.references.pue;
  const iec = rec.references && rec.references.iec;
  assert.ok(pue && iec, 'busbar_package_box_pue has PUE and IEC references');
  assert.match(pue.embedded, /^Реализовано:/, 'PUE reference states implemented scope');
  assert.doesNotMatch(pue.embedded, /частично|не реализован|не включ|только|не полн|ограничен|выборочн/i,
    'PUE reference has no partial flag');
  assert.match(pue.embedded, /1\.3\.34/, 'PUE reference names table 1.3.34');
  assert.match(pue.embedded, /1\.3\.35/, 'PUE reference names table 1.3.35');
  assert.match(iec.embedded, /^Не реализовано/, 'IEC reference states not implemented');
  assert.ok(rec.standardsDocs.includes('gost-iec-61439-1-2024'), 'GOST IEC 61439-1-2024 remains linked');
  assert.ok(rec.standardsDocs.includes('iec-tr-61597-2021'), 'IEC TR 61597:2021 remains linked');
  const boundary = rec.acceptedBoundaries && rec.acceptedBoundaries.iec;
  assert.ok(boundary, 'IEC accepted boundary exists');
  assert.equal(boundary.kind, 'accepted-refusal', 'IEC boundary kind is accepted-refusal');
  assert.ok(boundary.reason.trim().length >= 80, 'IEC refusal reason is substantive');
  assert.match(boundary.reason, /61439-1/, 'refusal cites IEC 61439-1');
  assert.match(boundary.reason, /61597/, 'refusal cites IEC TR 61597');
  assert.match(boundary.reason, /полый пакет/i, 'refusal names hollow package');
  assert.match(boundary.reason, /коробчат/i, 'refusal names box section');
  assert.match(boundary.reason, /алюмин/i, 'refusal names aluminium');
  assert.match(boundary.reason, /ПУЭ 1\.3\.34\/1\.3\.35/, 'refusal forbids substituting PUE tables');
  assert.equal(rec.acceptedBoundaries.pue, undefined, 'PUE profile has no accepted boundary');

  const t = tool('busbar_package_box_pue');
  assert.deepEqual(TP.configFor(t).supported, ['pue'], 'busbar_package_box_pue stays PUE-only');
  assert.equal(TP.nativeProfile(t), 'pue');
  assert.equal(TP.statusFor(t, { normProfile: 'pue' }).available, true, 'PUE is available');
  const iecStatus = TP.statusFor(t, { normProfile: 'iec' });
  assert.equal(iecStatus.available, false, 'IEC is not available');
  assert.ok(iecStatus.standards.some(ref => /IEC 61439-1:2020/.test(ref.standard)
    && /IEC TR 61597:2021/.test(ref.standard) && ref.implemented === false),
  'IEC status exposes the verified IEC documents as not implemented');
  const pueRef = N.applicableStandardsFor({ id: 'busbar_package_box_pue' }, 'pue')[0];
  assert.ok(pueRef && pueRef.implemented === true, 'PUE reference is marked implemented');
  assert.match(pueRef.embedded, /1\.3\.34/, 'PUE reference names table 1.3.34');
  assert.match(pueRef.embedded, /1\.3\.35/, 'PUE reference names table 1.3.35');
}

/* Таблицы 1.3.34 (5 строк) и 1.3.35 (11 строк) перенесены полностью. */
{
  const hollow = pueTables['PUE-1.3.34'];
  const box = pueTables['PUE-1.3.35'];
  assert.ok(hollow && box, 'PUE tables 1.3.34/1.3.35 exist');
  assert.equal(hollow.status, 'transcribed');
  assert.equal(box.status, 'transcribed');
  assert.equal(hollow.rows.length, 5, 'table 1.3.34 has all 5 source rows');
  assert.equal(box.rows.length, 11, 'table 1.3.35 has all 11 source rows');
  const h = Object.fromEntries(hollow.rows);
  const b = Object.fromEntries(box.rows);
  assert.equal(h['100x10'].cu, 7700, '1.3.34 100x10 copper');
  assert.equal(h['100x10'].al, 6200, '1.3.34 100x10 aluminium');
  assert.equal(h['120x10'].cu, 9050, '1.3.34 120x10 copper');
  assert.equal(b['75x35x4'].al, null, '1.3.35 75x35x4 aluminium dash stays null');
  assert.equal(b['250x115x12,5'].cu, null, '1.3.35 250x115x12.5 copper dash stays null');
  assert.equal(b['200x90x10'].cu, 9900, '1.3.35 200x90x10 copper');
  assert.equal(b['250x115x12,5'].al, 10800, '1.3.35 250x115x12.5 aluminium');
}

/* Каждая строка и каждый материал ПУЭ считаются; прочерк источника — явный отказ. */
{
  const t = tool('busbar_package_box_pue');
  for (const [tableId, type, table] of [
    ['PUE-1.3.34', 'hollow', pueTables['PUE-1.3.34']],
    ['PUE-1.3.35', 'box', pueTables['PUE-1.3.35']]
  ]) {
    for (const [key, data] of table.rows) {
      for (const mat of ['cu', 'al']) {
        setProfile('pue');
        const out = run(t, { type, size: String(key).replace(',', '.'), mat, ta: 25, I: 0 });
        const bad = out.some(r => Array.isArray(r) && r[3] === 'bad');
        if (data[mat] == null) {
          assert.ok(bad, `${tableId} ${key} ${mat}: source dash is explicit refusal`);
          assert.equal(value(out, 'Допустимый длительный ток'), undefined,
            `${tableId} ${key} ${mat}: no substituted ampacity`);
          assert.ok(out.some(r => /нет значения для выбранного материала/i.test(String(r[1] || ''))),
            `${tableId} ${key} ${mat}: refusal explains missing material`);
        } else {
          assert.ok(!bad, `${tableId} ${key} ${mat}: calculation passes`);
          assert.equal(value(out, 'Ток по таблице (воздух +25 °C)'), data[mat],
            `${tableId} ${key} ${mat}: base ampacity matches source`);
          assert.equal(value(out, 'Допустимый длительный ток'), data[mat],
            `${tableId} ${key} ${mat}: ampacity at +25 °C matches source`);
          assert.equal(value(out, 'Поперечное сечение (на пакет / одну шину)'), data.area,
            `${tableId} ${key} ${mat}: area matches source`);
          assert.match(String(value(out, 'Основание')), tableId === 'PUE-1.3.34' ? /1\.3\.34/ : /1\.3\.35/,
            `${tableId} ${key} ${mat}: basis cites source table`);
        }
      }
    }
  }

  setProfile('pue');
  const heated = run(t, { type: 'hollow', size: '100x10', mat: 'cu', ta: 30, I: 0 });
  const factor = value(heated, 'Поправка на температуру воздуха (табл. 1.3.3, 70 °C)');
  assert.ok(Math.abs(factor - 0.94) < 1e-12, 'table 1.3.3 factor at +30 °C for base 25 °C / 70 °C');
  const expected = 7700 * factor;
  assert.ok(Math.abs(value(heated, 'Допустимый длительный ток') - expected) < 1e-9,
    'temperature correction applied to table 1.3.34 value');
}

/* IEC-профиль отказывает и не подставляет значения ПУЭ. */
{
  setProfile('iec');
  const t = tool('busbar_package_box_pue');
  const refused = run(t, { type: 'box', size: '200x90x10', mat: 'cu', ta: 25, I: 0 });
  assert.ok(refused.some(r => Array.isArray(r) && r[3] === 'bad'), 'IEC run returns explicit refusal');
  assert.ok(refused.some(r => /Для выбранного норматива таблица в этом расчёте не реализована/.test(String(r[1] || ''))),
    'IEC refusal message is explicit');
  assert.ok(!JSON.stringify(refused).includes('9900'), 'IEC refusal does not substitute PUE ampacity');
  assert.ok(!JSON.stringify(refused).includes('ПУЭ, глава 1.3'), 'IEC refusal does not cite PUE table as result');
}

/* Бэклог: этап 10 без actionable-долга, счётчики согласованы. */
{
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-backlog.js')], { stdio: 'pipe' });
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.json'), 'utf8'));
  assert.equal(report.counts.openStages[10] || 0, 0, 'stage 10 has no actionable open tools');
  assert.equal(report.counts.openTools, 0, 'stage 11 closes all actionable open tools');
  assert.equal(report.counts.acceptedTools, 64, 'accepted tools include stage 11 boundaries and busbar IEC refusal');
  assert.equal(report.counts.statuses.partial || 0, 0, 'no partial tools remain');
  assert.equal(report.counts.statuses.mapped, 69, 'mapped tool count');
  assert.equal(report.counts.statuses['accepted-refusal'], 2, 'accepted-refusal tool count');
  assert.equal(report.counts.statuses['accepted-boundary'], 62, 'accepted-boundary tool count');
  assert.equal(report.counts.profiles.iec.refusal || 0, 0, 'no refusal statuses remain in IEC profiles');
  assert.equal(report.counts.profiles.iec['accepted-refusal'], 2, 'two IEC accepted-refusal profiles');
  assert.equal(report.counts.profiles.iec['accepted-boundary'], 59, 'IEC accepted-boundary profile count');
  assert.equal(report.counts.profiles.iec.mapped, 72, 'IEC mapped profile count');
  assert.equal(report.counts.profiles.iec.partial || 0, 0, 'IEC has no partial profiles');
  assert.equal(report.counts.profiles.pue.partial || 0, 0, 'PUE has no partial profiles');
  assert.equal(report.counts.profiles.pue['accepted-boundary'], 39, 'PUE accepted-boundary profile count');
  assert.equal(report.counts.profiles.pue.mapped, 94, 'PUE mapped profile count');

  const item = report.tools.find(entry => entry.id === 'busbar_package_box_pue');
  assert.equal(item.status, 'accepted-refusal');
  assert.deepEqual(item.open, []);
  assert.equal(item.accepted.length, 1);
  assert.equal(item.accepted[0].profile, 'iec');
  assert.equal(item.accepted[0].kind, 'accepted-refusal');
  assert.equal(item.profiles.pue.status, 'mapped');
  assert.equal(item.profiles.iec.status, 'accepted-refusal');
  assert.ok(item.stages.includes(10), 'busbar keeps its stage 10 context');

  const earthing = report.tools.find(entry => entry.id === 'vl_earthing_limit_pue');
  assert.equal(earthing.status, 'accepted-refusal');
  assert.deepEqual(earthing.open, []);

  const md = fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.md'), 'utf8');
  const acceptedStart = md.indexOf('## Принятые границы и отказы');
  const allStart = md.indexOf('## Все инструменты');
  const acceptedSection = md.slice(acceptedStart, allStart);
  assert.ok(acceptedSection.includes('`busbar_package_box_pue`'), 'accepted boundary is visible in markdown');
  const openSection = md.slice(md.indexOf('## Actionable-открытые инструменты'), acceptedStart);
  assert.ok(!openSection.includes('`busbar_package_box_pue`'), 'busbar is not listed as actionable open');
  assert.ok(!openSection.includes('`vl_earthing_limit_pue`'), 'earthing is not listed as actionable open');
}

console.log('Этап 10: профильная симметрия (ПУЭ 1.3.34/1.3.35 полностью, IEC accepted-refusal, openStages[10]=0) — PASS');
