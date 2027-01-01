'use strict';
/* Этап 6: молниезащита и УЗИП.
 * Проверяем полное приложение C ГОСТ Р 59789-2021 / IEC 62305-3:2010
 * (kc в схемах C.1–C.5, интерполяция таблицы C.1, отказы вне области)
 * и фиксацию оставшихся границ УЗИП (риск 62305-2, каскадная координация). */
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
require(path.join(SRC, 'normative.js'));
require(path.join(SRC, 'normative-tool-profiles.js'));

const tool = T.find(t => t.id === 'lightning_protection_screen');
const row = (rows, label) => rows.find(r => r[0] === label);
const value = (rows, label) => row(rows, label)?.[1];
const near = (actual, expected, tol, message) => {
  assert.ok(Math.abs(actual - expected) <= tol, `${message}: got ${actual}, expected ${expected} ± ${tol}`);
};
const separation = input => tool.fn(vals(tool, { method: 'separation', class: 'III', sepL: 10, sepKm: 'air', ...input }));

/* C.1 — wire air-termination system: kc = (h + c)/(2h + c). */
{
  const rows = separation({ sepMode: 'c1', sepC: 10, sepH: 10, sepDowns: 2 });
  near(value(rows, 'Коэффициент kc по формуле (C.1)'), 20 / 30, 1e-12, 'C.1 kc');
  near(value(rows, 'Требуемое разделительное расстояние s = ki·kc·l/km'), 0.04 * (20 / 30) * 10, 1e-12, 'C.1 s');
  assert.match(String(value(rows, 'Формула')), /приложение C, рисунок C\.1/);
  assert.equal(row(separation({ sepMode: 'c1', sepC: 0 }), 'Ошибка')[3], 'bad');
}

/* C.2 — multiple down-conductors: kc = 1/(2n) + 0,1 + 0,2*cuberoot(c/h); n>=4, c/h 3..20 m. */
{
  const rows = separation({ sepMode: 'c2', sepC: 10, sepH: 10, sepDowns: 4 });
  near(value(rows, 'Коэффициент kc по формуле (C.2)'), 0.125 + 0.1 + 0.2, 1e-12, 'C.2 kc');
  near(value(rows, 'Требуемое разделительное расстояние s = ki·kc·l/km'), 0.04 * 0.425 * 10, 1e-12, 'C.2 s');
  assert.match(String(row(separation({ sepMode: 'c2', sepC: 10, sepH: 10, sepDowns: 3 }), 'Ошибка')[1]), /n ≥ 4/);
  assert.match(String(row(separation({ sepMode: 'c2', sepC: 2, sepH: 10, sepDowns: 4 }), 'Ошибка')[1]), /3…20/);
  assert.match(String(row(separation({ sepMode: 'c2', sepC: 10, sepH: 21, sepDowns: 4 }), 'Ошибка')[1]), /3…20/);
}

/* C.3 — sloped roof, kc table C.1 with linear interpolation by c/h. */
{
  const exact = separation({ sepMode: 'c3', sepC: 5, sepH: 10, sepC3Case: 1 });
  assert.equal(value(exact, 'Схема по таблице C.1'), 'C.3-1');
  near(value(exact, 'Коэффициент kc по таблице C.1 (интерполяция)'), 0.60, 1e-12, 'C.3 row 1 c/h=0.5');
  near(value(exact, 'Требуемое разделительное расстояние s = ki·kc·l/km'), 0.24, 1e-12, 'C.3 s');
  const interp = separation({ sepMode: 'c3', sepC: 4, sepH: 10, sepC3Case: 1 });
  near(value(interp, 'Коэффициент kc по таблице C.1 (интерполяция)'), 0.57 + (0.4 - 0.33) / (0.5 - 0.33) * (0.60 - 0.57), 1e-12, 'C.3 interpolation');
  const last = separation({ sepMode: 'c3', sepC: 20, sepH: 10, sepC3Case: 12 });
  near(value(last, 'Коэффициент kc по таблице C.1 (интерполяция)'), 0.35, 1e-12, 'C.3 row 12 c/h=2');
  assert.match(String(row(separation({ sepMode: 'c3', sepC: 25, sepH: 10, sepC3Case: 1 }), 'Ошибка')[1]), /вне таблицы C\.1/);
  const badCase = separation({ sepMode: 'c3', sepC: 5, sepH: 10, sepC3Case: 13 });
  assert.ok(badCase.some(r => r[3] === 'bad'), 'C.3 rejects an unknown case number');
  /* Hidden H2 field must not block a C.3 calculation. */
  const hidden = separation({ sepMode: 'c3', sepC: 5, sepH: 10, sepC3Case: 1, sepC4H2: -5 });
  assert.ok(!hidden.some(r => r[3] === 'bad'), 'hidden C.4 height does not block C.3');
}

/* C.4 — ring conductors at levels: kc1..kc4 and s_a..s_g. */
{
  const base = { sepMode: 'c4', sepC: 10, sepH: 10, sepDowns: 4 };
  const a = separation({ ...base, sepC4Pos: 'a', sepC4L: 10 });
  near(value(a, 'Коэффициент kc1 по формуле (C.2)'), 0.425, 1e-12, 'C.4 kc1');
  assert.equal(value(a, 'Коэффициент kc2 = 1/n + 0,1'), 0.35);
  assert.equal(value(a, 'Коэффициент kc3 = 1/n + 0,01'), 0.26);
  assert.equal(value(a, 'Коэффициент kc4 = 1/n'), 0.25);
  near(value(a, 'Требуемое разделительное расстояние s по приложению C, C.4'), 0.04 * 0.425 * 10, 1e-12, 'C.4 s_a');
  const f = separation({ ...base, sepC4Pos: 'f', sepC4L: 5, sepC4H2: 4 });
  near(value(f, 'Требуемое разделительное расстояние s по приложению C, C.4'), 0.04 * (0.425 * 5 + 0.35 * 4), 1e-12, 'C.4 s_f');
  const g = separation({ ...base, sepC4Pos: 'g', sepC4L: 4, sepC4H3: 3, sepC4H4: 3 });
  near(value(g, 'Требуемое разделительное расстояние s по приложению C, C.4'), 0.04 * (0.35 * 4 + 0.26 * 3 + 0.25 * 3), 1e-12, 'C.4 s_g');
  assert.match(String(value(g, 'Формула')), /s_g = \(ki\/km\)·\(kc2·l_g \+ kc3·h3 \+ kc4·h4\)/);
  /* Hidden h2 does not block g; hidden h3/h4 do not block f. */
  const gHidden = separation({ ...base, sepC4Pos: 'g', sepC4L: 4, sepC4H3: 3, sepC4H4: 3, sepC4H2: -1 });
  assert.ok(!gHidden.some(r => r[3] === 'bad'), 'hidden h2 does not block C.4 g');
  const fHidden = separation({ ...base, sepC4Pos: 'f', sepC4L: 5, sepC4H2: 4, sepC4H3: -1, sepC4H4: -1 });
  assert.ok(!fHidden.some(r => r[3] === 'bad'), 'hidden h3/h4 do not block C.4 f');
}

/* C.5 — meshed air-termination: current splits at injection, junctions and down conductor (min 1/n). */
{
  const base = { sepMode: 'c5', class: 'III', sepL: 10, sepKm: 'air', sepDowns: 24, sepC5Paths: 4, sepC5Joints: 2 };
  const down = separation({ ...base, sepC5Pos: 'down' });
  assert.equal(value(down, 'Коэффициент kc на краю кровли'), 0.25 * 0.25);
  assert.equal(value(down, 'Коэффициент kc на токоотводе (не менее 1/n)'), 1 / 24);
  near(value(down, 'Требуемое разделительное расстояние s = ki·kc·l/km'), 0.04 * (1 / 24) * 10, 1e-12, 'C.5 down');
  const edge = separation({ ...base, sepC5Pos: 'edge' });
  near(value(edge, 'Требуемое разделительное расстояние s = ki·kc·l/km'), 0.04 * 0.0625 * 10, 1e-12, 'C.5 edge');
  const shallow = separation({ ...base, sepC5Joints: 0, sepC5Pos: 'down' });
  assert.equal(value(shallow, 'Коэффициент kc на токоотводе (не менее 1/n)'), 0.5 * 0.25);
  assert.match(String(row(separation({ ...base, sepC5Paths: 1 }), 'Ошибка')[1]), /p должно быть целым ≥ 2/);
  assert.match(String(row(separation({ ...base, sepC5Joints: -1 }), 'Ошибка')[1]), /j должно быть целым ≥ 0/);
}

/* Simplified mode stays the default and hidden C fields do not affect it. */
{
  const clean = separation({});
  const dirty = separation({ sepC: -1, sepH: -1, sepC3Case: 99, sepC4Pos: 'bad', sepC4L: -1, sepC5Paths: -1, sepC5Joints: -1 });
  assert.deepEqual(dirty, clean, 'hidden Annex C fields are ignored in simplified mode');
  assert.equal(value(clean, 'Коэффициент kc по таблице 12'), 0.66);
}

/* The schematic uses the same Annex C result as the calculation. */
{
  const S = require(path.join(SRC, 'schematics.js'));
  const html = S.forTool('lightning_protection_screen', vals(tool, { method: 'separation', sepMode: 'c1', class: 'III', sepC: 10, sepH: 10, sepL: 10, sepKm: 'air', sepDowns: 2 }));
  assert.match(html, /kc \(приложение C, C\.1\): 0,667/);
  assert.match(html, /s = 0,267 м/);
}

/* Registry/backlog: lightning is mapped with full Annex C; SPD keeps explicit
 * accepted boundaries for risk assessment, cascade coordination and transmission. */
{
  const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/registry.json'), 'utf8'));
  const lightning = registry.tools.lightning_protection_screen;
  assert.equal(lightning.acceptedBoundaries, undefined, 'lightning tool has no accepted boundary after Annex C');
  for (const p of ['iec', 'pue']) {
    const ref = lightning.references && lightning.references[p];
    assert.ok(ref, `lightning reference for ${p}`);
    assert.match(ref.embedded, /^Реализовано:/, `${p} reference states implemented scope`);
    assert.match(ref.embedded, /C\.1/, `${p} reference mentions C.1`);
    assert.match(ref.embedded, /C\.5/, `${p} reference mentions C.5`);
    assert.equal(/частично|не реализован|не включ|только|не полн|ограничен|выборочн/i.test(ref.embedded), false, `${p} reference has no partial flag`);
  }
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/normative/standards/gost-r-59789/rules/lightning.json'), 'utf8')).rules.kcAnnexC;
  assert.deepEqual(rules.c3.ratios, [0.33, 0.5, 1, 2]);
  assert.equal(rules.c3.rows.length, 12);
  assert.ok(rules.c3.rows.every(r => r.length === 4));
  for (const id of ['spd_select', 'spd_check']) {
    const b = registry.tools[id].acceptedBoundaries;
    assert.ok(b && b.iec && b.pue, id + ' keeps accepted boundary');
    for (const p of ['iec', 'pue']) {
      assert.equal(b[p].kind, 'accepted-boundary');
      assert.match(b[p].reason, /7\.5\.7/, `${id}/${p} cites cascade coordination clause`);
      assert.match(b[p].reason, /62305-2/, `${id}/${p} cites risk assessment boundary`);
      assert.doesNotMatch(b[p].reason, /kc/, `${id}/${p} no stale kc boundary`);
    }
  }
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'normative-backlog.js')], { stdio: 'pipe' });
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, '.local-reports', 'normative-backlog.json'), 'utf8'));
  const stage6 = report.tools.filter(t => t.stages.includes(6));
  assert.equal(stage6.filter(t => t.open.length).length, 0, 'stage 6 has no actionable open tools');
  assert.equal(report.counts.openStages[6] || 0, 0, 'openStages[6] is empty');
  const lightningReport = report.tools.find(t => t.id === 'lightning_protection_screen');
  assert.equal(lightningReport.status, 'mapped', 'lightning tool is mapped in the backlog');
  assert.equal(lightningReport.profiles.iec.status, 'mapped');
  assert.equal(lightningReport.profiles.pue.status, 'mapped');
  for (const id of ['spd_select', 'spd_check']) {
    const item = report.tools.find(t => t.id === id);
    assert.equal(item.accepted.length, 2, id + ' has two accepted profiles (IEC and PUE)');
    assert.equal(item.open.length, 0, id + ' has no actionable open entries');
  }
}

console.log('Этап 6: молниезащита и УЗИП (приложение C C.1–C.5, границы УЗИП) — PASS');
