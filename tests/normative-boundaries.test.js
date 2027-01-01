'use strict';
/* Принятые границы нормативного блока: actionable-долг отделён от
 * зафиксированных отказов/границ. Проверяем реестр, схему и отчёт бэклога. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));

/* Registry metadata for the two stage-4 residuals. */
for (const [id, profile, kind] of [
  ['vl_earthing_limit_pue', 'iec', 'accepted-refusal'],
  ['vl_corona_diameter_pue', 'iec', 'accepted-boundary']
]) {
  const tool = registry.tools[id];
  assert.ok(tool, id + ' exists in the registry');
  const b = tool.acceptedBoundaries && tool.acceptedBoundaries[profile];
  assert.ok(b, `${id} has explicit accepted boundary metadata for ${profile}`);
  assert.equal(b.kind, kind, `${id}/${profile} boundary kind`);
  assert.ok(String(b.reason || '').trim().length >= 40, `${id}/${profile} boundary reason is substantive`);
}

/* Rebuild and inspect the generated backlog report. */
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-backlog.js')], { stdio: 'pipe' });
const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.json'), 'utf8'));
assert.equal(report.counts.acceptedTools, 2, 'exactly two accepted boundaries are registered');
assert.equal(report.counts.openTools, report.tools.filter(t => t.open.length).length, 'summary open count matches tool rows');
assert.equal(report.counts.acceptedTools, report.tools.filter(t => t.accepted.length).length, 'summary accepted count matches tool rows');

for (const [id, status] of [['vl_earthing_limit_pue', 'accepted-refusal'], ['vl_corona_diameter_pue', 'accepted-boundary']]) {
  const tool = report.tools.find(t => t.id === id);
  assert.equal(tool.status, status, id + ' tool status');
  assert.deepEqual(tool.open, [], id + ' has no actionable open entries');
  assert.equal(tool.accepted.length, 1, id + ' has one accepted boundary entry');
  assert.equal(tool.accepted[0].profile, 'iec', id + ' accepted entry is for IEC');
  assert.equal(tool.accepted[0].status, status, id + ' accepted entry status');
  assert.ok(tool.accepted[0].reason.length >= 40, id + ' accepted reason is present');
  assert.equal(tool.profiles.iec.status, status, id + ' IEC profile carries the accepted status');
  assert.ok(tool.stages.includes(4), id + ' still records its stage context');
}

/* Stage 4 has no actionable debt; every open entry belongs to actionable partial/refusal. */
assert.equal(report.counts.openStages[4] || 0, 0, 'stage 4 has no actionable open tools');
for (const tool of report.tools) {
  for (const entry of tool.open) {
    assert.ok(/:partial$|:refusal$|:missing-reference$/.test(entry), `${tool.id}: actionable open entry ${entry}`);
    assert.ok(!/accepted-|blocked/.test(entry), `${tool.id}: accepted boundary leaked into actionable open`);
  }
  for (const entry of tool.accepted) {
    assert.ok(['accepted-refusal', 'accepted-boundary', 'blocked'].includes(entry.kind), `${tool.id}: accepted kind`);
    assert.ok(entry.reason.trim().length > 0, `${tool.id}: accepted reason is not empty`);
  }
}

/* Generated markdown exposes the boundary section and excludes accepted items
 * from the actionable-open table. */
const md = fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.md'), 'utf8');
assert.ok(md.includes('## Принятые границы и отказы'), 'markdown contains accepted-boundaries section');
assert.ok(md.includes('vl_earthing_limit_pue') && md.includes('accepted-refusal'), 'earthing refusal is visible');
assert.ok(md.includes('vl_corona_diameter_pue') && md.includes('accepted-boundary'), 'corona boundary is visible');
assert.ok(md.includes('Actionable-открытых инструментов:'), 'markdown summary separates actionable debt');
const openSection = md.slice(md.indexOf('## Actionable-открытые инструменты'), md.indexOf('## Принятые границы и отказы'));
assert.ok(!openSection.includes('`vl_earthing_limit_pue`'), 'earthing is not listed as actionable open');
assert.ok(!openSection.includes('`vl_corona_diameter_pue`'), 'corona is not listed as actionable open');

console.log('Принятые границы нормативного блока: этап 4 без actionable-долга, отказ и граница зафиксированы — PASS');
