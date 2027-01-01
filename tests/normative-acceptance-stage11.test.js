'use strict';
/* Этап 11: финальная приёмка нормативного блока.
 * Проверяем решение по AMD1:2024, явные implemented-флаги, принятые границы,
 * подключение таблиц IEC 60204-1, IEC 61439-1 и IS 3961, аудит таблиц и
 * отсутствие actionable-открытых инструментов. */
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
require(path.join(SRC, 'core2.js'));
const N = require(path.join(SRC, 'normative.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
const near = (actual, expected, tol, message) => assert.ok(Math.abs(actual - expected) <= tol, `${message}: ${actual} != ${expected} ± ${tol}`);

/* Решение владельца по IEC 60364-5-52:2009/COR1:2011: редакция 2009 актуальна,
 * AMD1:2024 не включена и не смешивается с ней; implemented задан явно. */
{
  for (const topic of ['ampacity', 'voltage_drop', 'installation']) {
    const ref = registry.topicReferences[topic].iec;
    assert.equal(ref.standard, 'IEC 60364-5-52:2009', `${topic}: edition 2009 stays the local source`);
    assert.equal(ref.implemented, true, `${topic}: explicit implemented flag`);
    assert.match(ref.embedded, /AMD1:2024 не включена/, `${topic}: AMD1:2024 decision is explicit`);
    assert.match(ref.embedded, /2009\/COR1:2011|редакции 2009/, `${topic}: edition 2009/COR1:2011 named`);
  }
  const quickIec = N.applicableStandardsFor({ id: 'quick' }, 'iec');
  assert.ok(quickIec.length && quickIec.every(ref => ref.implemented === true),
    'topic references expose explicit implemented flag instead of regex-only partial');
  assert.ok(registry.tools.bare_wire_ampacity_pue.references.pue.implemented === true,
    'bare wire PUE table scope is explicitly implemented');
  assert.ok(registry.tools.bare_round_misc_ampacity_pue.references.pue.implemented === true,
    'round bars/bronze/steel PUE table scope is explicitly implemented');
  assert.equal(N.applicableStandardsFor({ id: 'bare_wire_ampacity_pue' }, 'pue')[0].implemented, true);
  assert.equal(N.applicableStandardsFor({ id: 'bare_round_misc_ampacity_pue' }, 'pue')[0].implemented, true);
}

/* Принятые границы: причины конкретны, IEC overload остаётся implemented:false. */
{
  const boundaries = {
    quick: ['iec', 'pue'],
    cableparams: ['iec', 'pue'],
    distributed: ['iec', 'pue'],
    cablebydrop: ['iec', 'pue'],
    series_drop: ['iec', 'pue'],
    conduitfill: ['iec'],
    cablebybreaker: ['iec'],
    cablebywire: ['iec'],
    cable_ampacity_correct: ['iec'],
    cable_gland_select: ['iec'],
    cable_routing_planner: ['iec'],
    cable_overload_pue: ['iec']
  };
  for (const [id, profiles] of Object.entries(boundaries)) {
    for (const profile of profiles) {
      const boundary = registry.tools[id].acceptedBoundaries && registry.tools[id].acceptedBoundaries[profile];
      assert.ok(boundary, `${id}/${profile}: boundary exists`);
      assert.equal(boundary.kind, 'accepted-boundary', `${id}/${profile}: boundary kind`);
      assert.ok(boundary.reason.trim().length >= 80, `${id}/${profile}: boundary reason is substantive`);
    }
  }
  const overload = registry.tools.cable_overload_pue;
  assert.match(overload.acceptedBoundaries.iec.reason, /60853-2/, 'IEC overload boundary names IEC 60853-2');
  assert.match(overload.acceptedBoundaries.iec.reason, /раздел 4/, 'IEC overload boundary names section 4');
  assert.match(overload.acceptedBoundaries.iec.reason, /3\.2\.1/, 'IEC overload boundary names cycle 3.2.1');
  assert.equal(N.applicableStandardsFor({ id: 'cable_overload_pue' }, 'iec')[0].implemented, false,
    'IEC overload reference still discloses unimplemented thermal model');
  assert.equal(overload.acceptedBoundaries.pue, undefined, 'PUE overload needs no accepted boundary');
  assert.match(registry.tools.quick.acceptedBoundaries.iec.reason, /AMD1:2024/, 'quick IEC boundary records AMD1 decision');
  assert.match(registry.tools.quick.acceptedBoundaries.iec.reason, /ΔU/, 'quick IEC boundary records voltage-drop limit');
  assert.match(registry.tools.conduitfill.acceptedBoundaries.iec.reason, /A\.52\.3/, 'conduitfill boundary names the catalogue');
}

/* Подключение ранее не задействованных таблиц к расчётным ветвям. */
{
  N.save({ profile: 'iec60204' });
  const cu = N.ampacityTable('cu', { installMethod: 'iec60204-1c-air', insulation: 'PVC', section: 10 });
  const al = N.ampacityTable('al', { installMethod: 'iec60204-1c-air', insulation: 'PVC', section: 10 });
  assert.equal(cu.current, 58, 'IEC 60204-1 copper 10 mm² PVC air');
  assert.equal(al.current, 46, 'IEC 60204-1 aluminium uses its own table');
  assert.equal(al.tableId, 'IEC-60204-1-Conductors-Al', 'aluminium table id is reported');
  assert.match(al.source, /Clause 12 Al/, 'aluminium source names the table');
  assert.deepEqual(N.ampacityTable('al', { installMethod: 'iec60204-1c-air', insulation: 'PVC', section: 1.5 }), {},
    'aluminium has no 1.5 mm² row in IEC 60204-1 and refuses instead of using copper');
  assert.equal(N.iec60204PeK('PVC', 'cu', 'PVC').k, 115, 'IEC 60204-1 PE k PVC/Cu');
  assert.equal(N.iec60204PeK('XLPE', 'al', 'XLPE').k, 88, 'IEC 60204-1 PE k XLPE/Al');
  assert.equal(N.iec60204PeK('PVC', 'cu', 'nonsense'), null, 'unknown line insulation is refused');

  N.save({ profile: 'iec61439' });
  const bus55 = N.ampacityTable('cu', { installMethod: 'iec61439-busbar', section: '20x5' });
  assert.equal(bus55.current, 178, 'IEC 61439-1 K.1 base at 55 °C / 70 °C');
  const bus30 = N.ampacityTable('cu', { installMethod: 'iec61439-busbar', section: '20x5', ambientC: 30 });
  near(bus30.current, 178 * 1.82, 1e-9, 'IEC 61439-1 K.2 k4 at 30 °C / 70 °C');
  assert.equal(bus30.temperatureFactor, 1.82);
  assert.match(bus30.source, /Tables K\.1 и K\.2/, 'busbar source cites K.2');
  const bus60x90 = N.ampacityTable('cu', { installMethod: 'iec61439-busbar', section: '20x5', ambientC: 60, conductorTempC: 90 });
  near(bus60x90.current, 178 * 1.48, 1e-9, 'IEC 61439-1 K.2 k4 at 60 °C / 90 °C');
  assert.deepEqual(N.ampacityTable('cu', { installMethod: 'iec61439-busbar', section: '20x5', ambientC: 65 }), {},
    'IEC 61439-1 refuses temperatures outside K.2');
  const cable55 = N.ampacityTable('cu', { installMethod: 'iec61439-cable', section: 4 });
  assert.equal(cable55.current, 14, 'IEC 61439-1 H.1 base cable 4 mm²');
  const cable30 = N.ampacityTable('cu', { installMethod: 'iec61439-cable', section: 4, ambientC: 30 });
  near(cable30.current, 14 / 0.61, 1e-9, 'IEC 61439-1 H.2 k1 normalised to the 55 °C base');
  assert.match(cable30.source, /Tables H\.1 и H\.2/, 'cable source cites H.2');

  N.save({ profile: 'is' });
  const isBase = N.ampacityTable('cu', { installMethod: 'is-3961-cu', normMethod: '1c-air', section: 10 });
  assert.equal(isBase.current, 75, 'IS 3961 base current 10 mm² Cu 1c-air');
  const isCorrected = N.ampacityTable('cu', { installMethod: 'is-3961-cu', normMethod: '1c-air', section: 10, ambientC: 40, circuits: 3 });
  near(isCorrected.current, 75 * 0.87 * 0.7, 1e-9, 'IS 3961 Table 31 temperature and Table 32 grouping');
  assert.equal(isCorrected.temperatureFactor, 0.87);
  assert.equal(isCorrected.groupingFactor, 0.7);
  assert.match(isCorrected.source, /табл\. 31/, 'IS source cites temperature table');
  assert.match(isCorrected.source, /табл\. 32/, 'IS source cites grouping table');
  assert.deepEqual(N.ampacityTable('cu', { installMethod: 'is-3961-cu', normMethod: '1c-air', section: 10, ambientC: 33 }), {},
    'IS 3961 refuses temperatures not present in Table 31');
  assert.deepEqual(N.ampacityTable('cu', { installMethod: 'is-3961-cu', normMethod: '1c-air', section: 10, circuits: 5 }), {},
    'IS 3961 refuses grouping counts not present in Table 32');
  N.save({ profile: 'iec' });
}

/* Аудит таблиц: пересечений нет; без прямых ссылок остались только
 * справочные таблицы, перечисленные в отчёте этапа 11. */
{
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-usage-audit.js'), '--strict'], { stdio: 'pipe' });
  const audit = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-usage-audit.json'), 'utf8'));
  assert.equal(audit.counts.collisions, 0, 'no table id collisions');
  assert.equal(audit.counts.mainEmpty, 0);
  assert.equal(audit.counts.extraEmpty, 0);
  assert.deepEqual(audit.orphanCandidates, [
    'PUE-1.3.9',
    'PUE-2.5.1', 'PUE-2.5.10', 'PUE-2.5.11', 'PUE-2.5.2', 'PUE-2.5.3',
    'PUE-2.5.4', 'PUE-2.5.7', 'PUE-2.5.8', 'PUE-2.5.9'
  ], 'only documented reference-only PUE tables remain without a calculation branch');
  for (const id of ['GOST-3062-80-ROPE', 'GOST-3063-80-ROPE', 'GOST-3064-80-ROPE', 'IEC-C.52.1', 'IEC-60947-7-1-T1', 'IEC-K-PE-IN', 'IEC-NEUTRAL', 'PUE-7.4.1', 'PUE-1.6.1', 'PUE-1.3.27', 'PUE-1.3.28']) {
    assert.ok(!audit.orphanCandidates.includes(id), id + ' is discoverable via code or citation alias');
  }
}

/* Бэклог: actionable-открытых инструментов нет, счётчики согласованы. */
{
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-backlog.js')], { stdio: 'pipe' });
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.json'), 'utf8'));
  assert.equal(report.counts.openTools, 0, 'no actionable open tools');
  assert.deepEqual(report.counts.openStages, {}, 'no actionable open stages');
  assert.equal(report.counts.statuses.partial || 0, 0, 'no partial tools');
  assert.equal(report.counts.acceptedTools, 64, 'accepted boundaries/refusals count');
  assert.equal(report.counts.statuses.mapped, 69, 'mapped tools count');
  assert.equal(report.counts.profiles.iec.partial || 0, 0, 'no IEC partial profiles');
  assert.equal(report.counts.profiles.pue.partial || 0, 0, 'no PUE partial profiles');
  assert.equal(report.counts.profiles.iec.mapped, 72, 'IEC mapped profiles');
  assert.equal(report.counts.profiles.pue.mapped, 94, 'PUE mapped profiles');
  for (const id of ['quick', 'conduitfill', 'cable_overload_pue', 'bare_wire_ampacity_pue', 'bare_round_misc_ampacity_pue']) {
    const item = report.tools.find(tool => tool.id === id);
    assert.ok(item, id + ' is present in backlog');
    assert.deepEqual(item.open, [], id + ' has no actionable open entries');
  }
  const md = fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.md'), 'utf8');
  assert.match(md, /Actionable-открытых инструментов: 0/, 'markdown reports zero actionable open tools');
}

console.log('Этап 11: финальная приёмка нормативного блока (AMD1:2024, границы, таблицы IEC 60204/61439 и IS 3961, аудит) — PASS');
