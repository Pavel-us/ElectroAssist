'use strict';
/* Замечания по протоколам cable_sizing_full: консервативная температура
 * табл. 1.3.3, авто-выбор k, привязки группировки и грунта, читаемые подписи
 * и единый фильтр применимых полей для протокола/печати/копирования. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const store = new Map();
global.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
global.window = global;
for (const file of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data', 'motor-data', 'normative-extra-data', 'normative-extra', 'normative-links']) require(path.join(ROOT, 'src', file + '.js'));
require(path.join(ROOT, 'src', 'normative.js'));
const N = global.EANormative;
const core = require(path.join(ROOT, 'src', 'core.js'));
const blocks = require(path.join(ROOT, 'src', 'result-blocks.js'));
const core2 = require(path.join(ROOT, 'src', 'core2.js'));
const { T, vals } = core2;
const tool = T.find(t => t.id === 'cable_sizing_full');
assert.ok(tool, 'cable_sizing_full exists');

const row = (rows, re) => rows.find(r => re.test(String(r[0])));
const rowValue = (rows, re) => { const r = row(rows, re); return r ? r[1] : undefined; };
const otherRow = (rows, key) => rows.find(r => String(r[0]).indexOf(key) >= 0);
const setPue = () => N.save({ profile: 'pue', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });
const setIec = () => N.save({ profile: 'iec', mode: 'database', revision: '', ampacityCsv: '', criteriaCsv: '', maxVoltageDrop: '', tripMultiplier: '', region: '', notes: '' });

const base = {
  I: 32, U: 400, ph: '3', L: 40, du: 3, cos: 0.9, currentType: 'ac', xkm: 0.08,
  mat: 'cu', install: '', normMethod: '', method: 'B2', variant: '', cores: 3, loaded: 3,
  insulation: 'XLPE', ambientC: 30, soilRho: 2.5, group: 1, parallel: 1, kt: 1, kg: 1,
  kother: 1, Ik: 6, t: 0.2, k: 'auto', pueSoilRho: 120, groundSpacing: 100,
  pueGroupLayout: 'multilayer', pueMinUse: 'none'
};
const sizing = (over = {}) => tool.fn(vals(tool, Object.assign({}, base, over)));

/* Четырёхжильный медный кабель в земле с тремя нагруженными жилами:
 * не должен блокироваться предупреждением про алюминий и должен считаться. */
setPue();
{
  const cu4 = sizing({ normMethod: 'pue-ground-three-core', cores: 4, loaded: 3, mat: 'cu', insulation: 'XLPE' });
  assert.ok(cu4.some(r => /^Минимальное сечение по расчёту$/.test(String(r[0]))), 'copper four-core ground scheme continues to selection result');
  assert.ok(!cu4.some(r => /алюминиев/i.test(String(r[1]))), 'copper four-core calculation has no aluminium warning');
  const al4 = sizing({ normMethod: 'pue-ground-three-core', cores: 4, loaded: 3, mat: 'al', insulation: 'PVC' });
  assert.ok(al4.some(r => /^Минимальное сечение по расчёту$/.test(String(r[0]))), 'aluminium four-core ground scheme continues to selection result');
  const cu5 = sizing({ normMethod: 'pue-ground-three-core', cores: 5, loaded: 3, mat: 'cu', insulation: 'XLPE' });
  assert.ok(cu5.some(r => /^Минимальное сечение по расчёту$/.test(String(r[0]))), 'copper five-or-more-core ground scheme continues to selection result');
  assert.ok(!cu5.some(r => /Выбранная графа ПУЭ/.test(String(r[0]))), 'copper five-core with three loaded has no blocking core-count warning');
  const al5 = sizing({ normMethod: 'pue-ground-three-core', cores: 5, loaded: 3, mat: 'al', insulation: 'PVC' });
  assert.ok(al5.some(r => /^Минимальное сечение по расчёту$/.test(String(r[0]))), 'aluminium five-core ground scheme continues to selection result');
  const cu5Tray = sizing({ normMethod: 'pue-tray-air', install: 'tray', cores: 5, loaded: 3, mat: 'cu', insulation: 'XLPE' });
  assert.ok(cu5Tray.some(r => /^Минимальное сечение по расчёту$/.test(String(r[0]))), 'copper five-core tray scheme continues to selection result');
  assert.equal(row(cu5Tray, /^Источник таблицы допустимого тока$/)[3], 'ok', 'copper five-core tray scheme resolves table 1.3.6');
  assert.ok(!cu5Tray.some(r => /^Предварительное сечение без таблицы допустимого тока$/.test(String(r[0]))), 'copper five-core tray scheme does not fall back to preliminary mode');
  assert.ok(!cu5Tray.some(r => /Выбранная графа ПУЭ/.test(String(r[0]))), 'copper five-core tray scheme has no blocking core-count warning');
}

/* Case 1: ПУЭ, XLPE, воздух, 3 жилы, 40 м, k по умолчанию — авто (143). */
setPue();
{
  const rows = sizing({ normMethod: 'pue-air-three-core' });
  assert.equal(rowValue(rows, /^Минимальное сечение по расчёту$/), 25, 'case 1 selects 25 mm²');
  assert.equal(rowValue(rows, /^Минимальное сечение по термической стойкости КЗ$/), 25, 'thermal minimum is 25 mm²');
  assert.equal(rowValue(rows, /^Коэффициент k для термической проверки$/), 143, 'auto k for copper XLPE is 143');
  assert.match(String(rowValue(rows, /^Источник k$/)), /Авто по материалу\/изоляции.*XLPE.*143/, 'auto k source is disclosed');
  assert.notEqual(row(rows, /^Источник k$/)[3], 'warn', 'auto k does not trigger a manual mismatch warning');
  assert.equal(rowValue(rows, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.94, 'PUE XLPE uses conservative 0.94 at 30 °C air');

  const note = String(rowValue(rows, /^Пояснение к температурной поправке ПУЭ$/));
  assert.match(note, /не содержит колонки 90 °C/, 'explanation names the missing 90 °C column');
  assert.match(note, /65 °C/, 'explanation names the adopted 65 °C column');
  assert.match(note, /консервативно/, 'explanation marks the choice as conservative');
  assert.match(note, /0,96/, 'explanation shows the 90 °C formula reference 0,96');
  assert.match(note, /1\.3\.6\/1\.3\.7/, 'explanation states the 65 °C base of ampacity tables 1.3.6/1.3.7');
  assert.match(note, /слои согласованы/, 'explanation says the temperature and ampacity layers are consistent');
  assert.match(note, /всегда принимается/, 'column 65 °C rule is stated as permanent, not chosen at 30 °C');
  assert.match(note, /случайно/, 'coincidence with 70 °C at 30 °C is explicitly not the basis');
  assert.match(note, /40 °C: 0,79 против 0,81/, 'explanation shows divergence at 40 °C');

  const tableSource = String(rowValue(rows, /^Источник таблицы допустимого тока$/));
  assert.match(tableSource, /табл\. 1\.3\.6/, 'table source names table 1.3.6');
  assert.match(tableSource, /резиновой изоляцией/, 'table source states that table 1.3.6 is for rubber insulation');
  assert.match(tableSource, /XLPE принят.*резиновой изоляцией консервативно, жилы 65 °C вместо 90 °C/, 'table 1.3.6/1.3.7 wording states the conservative XLPE assumption');
  assert.doesNotMatch(tableSource, /применять только к конструкции/, 'generic table-scope phrase is replaced by an explicit decision');

  const groupingLabel = String(row(rows, /^Поправка группировки по ПУЭ/) ? row(rows, /^Поправка группировки по ПУЭ/)[0] : '');
  assert.match(groupingLabel, /1\.3\.11/, 'grouping row names clause 1.3.11');
  assert.match(groupingLabel, /табл\. 1\.3\.12/, 'grouping row names table 1.3.12 for boxes');
  assert.match(groupingLabel, /1\.3\.26/, 'grouping row mentions ground table 1.3.26');
  assert.match(groupingLabel, /1\.3\.10.*пучки проводов.*0,68\/0,63\/0,6.*только для проводов.*кабели пучками — как в воздухе без этих коэффициентов/s, 'grouping row marks p. 1.3.10 coefficients as wire-only and excludes cable bundles');
  assert.doesNotMatch(groupingLabel, /1\.3\.9/, 'grouping row no longer cites clause 1.3.9');

  const model = String(rowValue(rows, /^Модель падения напряжения$/));
  assert.match(model, /R·cosφ \+ X·sinφ/);
  assert.match(model, /90 °C/, 'ΔU model row states the R temperature basis');
  assert.match(model, /консервативно/, 'ΔU model row marks the temperature assumption conservative');
  const bases = String(rowValue(rows, /^Температурные базы проверок$/));
  assert.match(bases, /Для ΔU — максимальная температура изоляции \(90 °C\)/, 'temperature-basis row states max insulation temperature for ΔU');
  assert.match(bases, /база ПУЭ 65 °C/, 'temperature-basis row states the PUE 65 °C base for ampacity/temperature correction');
  assert.match(bases, /разных проверок одного расчёта/, 'temperature-basis row distinguishes the two checks of one calculation');
  assert.doesNotMatch(bases, /одной проверки/, 'old misleading wording is gone');
  assert.ok(!rows.some(r => /^Причина ограничения$/.test(String(r[0])) && /Одна цепь/.test(String(r[1]))), 'single-circuit grouping does not produce a fake limitation reason');
  assert.ok(!/Одна цепь; коэффициент группировки 1/.test(JSON.stringify(rows)), 'the false single-circuit limitation line is absent from the banner data');
  const chosenMeta = blocks.resultStatus(rows);
  assert.equal(chosenMeta.status, 'ok', 'selected-method reference case has no warnings');
  assert.equal(chosenMeta.warnings, 0, 'ordinary coefficient 0.94 is not a warning');
  assert.equal(chosenMeta.notes, 5, 'informational notes incl. data provenance are counted in the header');
  assert.notEqual(row(rows, /^Итоговый коэффициент$/)[3], 'warn', 'ordinary coefficient is not marked as a warning');
  assert.deepEqual(blocks.limitationRows(rows).map(blocks.limitationText), [], 'no limitations means no limitation banner');

  const methodRow = row(rows, /^Выбранный способ прокладки по нормативу$/);
  assert.ok(methodRow, 'selected normative method row exists');
  assert.equal(methodRow[1], 'Табл. 1.3.6/1.3.7 — «трёхжильный кабель в воздухе» (токовая графа 4)', 'normative method is human-readable');
  assert.ok(!JSON.stringify(rows).includes('pue-air-three-core'), 'raw slug is not shown in results');

  /* Non-default X is echoed and used in the ΔU calculation. */
  const customX = sizing({ normMethod: 'pue-air-three-core', L: 100, xkm: 0.075 });
  assert.equal(String(rowValue(customX, /^Принятое реактивное сопротивление X \(ввод\)$/)), '0,075', 'echo equals the non-default input X without 2-decimal rounding');
  const sinPhi = Math.sqrt(1 - 0.9 * 0.9);
  const expectedCustomDrop = Math.sqrt(3) * 32 * 100 * (core.earho('cu', 90) / 25 * 0.9 + 0.075 / 1000 * sinPhi) / 400 * 100;
  assert.ok(Math.abs(Number(rowValue(customX, /^Расчётное падение напряжения$/)) - expectedCustomDrop) < 1e-9, 'ΔU is recalculated with the entered X=0.075');

  assert.match(String(rowValue(rows, /^Примечание по термической проверке$/)), /0,1–5 с.*токоограничивающих.*I²t/s, 'adiabatic range and current-limiting I²t note is present');
  const peNotes = rows.filter(r => /^Примечание по .*PE/.test(String(r[0])));
  assert.equal(peNotes.length, 1, 'only one PE note is shown for a 3-core cable');
  assert.match(String(peNotes[0][0]), /^Примечание по PE трёхжильного кабеля$/, 'the concrete PE note is kept');
  assert.match(String(peNotes[0][1]), /16 мм².*систему заземления/s, 'the PE note includes the concrete section and earthing-system reminder');
  assert.equal(String(rowValue(rows, /^Принятое реактивное сопротивление X \(ввод\)$/)), '0,08', 'result echoes the actual default X value');
  assert.ok(!/подтвердите схему группировки/.test(String(rowValue(rows, /^Нормативная проверка$/))), 'single-circuit calculation does not ask to confirm the grouping scheme');
  const tnNote = String(rowValue(rows, /^Область применения времени отключения TN$/));
  assert.match(tnNote, /1\.7\.79.*5 с/s, 'TN 0.4 s final-circuit scope and 5 s distribution note is present');

  const kSource = String(rowValue(rows, /^Источник справочного k$/));
  assert.match(kSource, /защитному проводнику.*многожильный кабель/i, 'table 1.7.7 scope is stated as PE in multicore cable');
  assert.match(kSource, /IEC 60364-4-43 \/ ГОСТ Р 50571\.4\.43/, 'transfer to phase conductor is attributed to IEC/ГОСТ');

  /* Manual override: 115 and 143 both select 25 mm², but only the mismatch warns. */
  const k115 = sizing({ normMethod: 'pue-air-three-core', k: 115 });
  const k143 = sizing({ normMethod: 'pue-air-three-core', k: 143 });
  assert.equal(rowValue(k115, /^Минимальное сечение по расчёту$/), 25, 'manual k=115 still selects 25 mm²');
  assert.equal(rowValue(k143, /^Минимальное сечение по расчёту$/), 25, 'manual k=143 selects 25 mm²');
  const src115 = row(k115, /^Источник справочного k$/);
  assert.equal(src115[3], 'warn', 'manual k mismatch keeps the warning');
  assert.match(String(src115[1]), /Введённое вручную k=115 отличается более чем на 5 %/);
  assert.notEqual(row(k143, /^Источник справочного k$/)[3], 'warn', 'manual k equal to reference does not warn');
}

/* Case 2: ПУЭ, ПВХ, земля, 400 м, 30 °C; marginal 2.5 mm² rejection and soil source. */
setPue();
{
  const ground = sizing({ normMethod: 'pue-ground-three-core', cores: 3, loaded: 3, insulation: 'PVC', L: 400, ambientC: 30 });
  const groundBases = String(rowValue(ground, /^Температурные базы проверок$/));
  assert.match(groundBases, /температура жилы по ПУЭ для ПВХ \(65 °C\).*та же база ПУЭ 65 °C.*Базы проверок совпадают/s, 'PVC PUE states that the ΔU and ampacity temperature bases coincide');
  assert.doesNotMatch(groundBases, /разные консервативные базы|максимальная температура изоляции/, 'PVC PUE does not claim different bases or maximum insulation temperature');
  assert.equal(rowValue(ground, /^Минимальное сечение по расчёту$/), 50, 'case 2 selects 50 mm²');
  assert.equal(rowValue(ground, /^Минимальное сечение по длительно допустимому току$/), 4, '2.5 mm² is rejected before rounding: 38 × 0.84 = 31.92 A < 32 A, so minimum is 4 mm²');
  assert.equal(rowValue(ground, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.84, 'ground row uses 0.84 at 30 °C for PVC');
  assert.match(String(rowValue(ground, /^Источник таблицы допустимого тока$/)), /ПВХ — прямое соответствие таблице, консервативно по температурной базе 65 °C вместо номинальных 70 °C/, 'PVC table applicability is direct; only the temperature base is conservative');
  assert.doesNotMatch(String(rowValue(ground, /^Источник таблицы допустимого тока$/)), /ПВХ принят по таблице|жилы 65 °C — консервативно/, 'old PVC transfer wording is gone');
  assert.match(String(rowValue(ground, /^Модель падения напряжения$/)), /65 °C.*ПУЭ для ПВХ.*консервативно/, 'ΔU model row states 65 °C PVC/PUE basis');
  assert.match(String(rowValue(ground, /^Источник матрицы коэффициентов$/)), /табл\. 1\.3\.23/, 'PUE soil source cites table 1.3.23');
  const soilRow = row(ground, /^Поправка теплового сопротивления грунта/);
  assert.ok(soilRow && /ПУЭ.*1\.3\.23/.test(String(soilRow[0])), 'soil correction row cites PUE table 1.3.23');
  assert.ok(!JSON.stringify(ground).includes('B.52.16'), 'PUE ground result does not leak IEC B.52.16');
  const grouping = row(ground, /^Поправка группировки по ПУЭ/);
  assert.match(String(grouping[0]), /1\.3\.26.*1\.3\.23/, 'ground grouping row cites tables 1.3.26 and 1.3.23');
  assert.doesNotMatch(String(grouping[0]), /1\.3\.9/);

  /* Air → ground switches the table 1.3.3 base row. */
  const air = sizing({ normMethod: 'pue-air-three-core', insulation: 'PVC' });
  assert.equal(rowValue(air, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.94, 'air base row is 0.94');
  assert.equal(rowValue(ground, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.84, 'ground base row switches to 0.84');

  /* Ground + XLPE keeps the explicit conservative wording and PUE soil source. */
  const groundXlpe = sizing({ normMethod: 'pue-ground-three-core', cores: 3, loaded: 3, insulation: 'XLPE', ambientC: 30 });
  const groundSource = String(rowValue(groundXlpe, /^Источник таблицы допустимого тока$/));
  assert.match(groundSource, /табл\. 1\.3\.6.*XLPE принят.*резиновой изоляцией консервативно.*65 °C вместо 90 °C/s, 'ground XLPE result keeps table/pvc conservative wording');
  assert.ok(!JSON.stringify(groundXlpe).includes('B.52.16'), 'ground XLPE PUE result has no IEC B.52.16 reference');

  /* EPR is rubber: direct table correspondence, conservative only in temperature base. */
  const groundEpr = sizing({ normMethod: 'pue-ground-three-core', cores: 3, loaded: 3, insulation: 'EPR', ambientC: 30, L: 100 });
  const eprSource = String(rowValue(groundEpr, /^Источник таблицы допустимого тока$/));
  assert.match(eprSource, /EPR — прямое соответствие таблице \(резиновая изоляция\), консервативно по температурной базе 65 °C вместо номинальных 90 °C/, 'EPR table applicability is direct, conservative only by temperature base');
  assert.doesNotMatch(eprSource, /XLPE\/EPR принят|XLPE принят/, 'EPR wording does not describe an insulation transfer');
  assert.match(String(rowValue(groundEpr, /^Пояснение к температурной поправке ПУЭ$/)), /EPR — прямое соответствие таблице \(резиновая изоляция\)/);

  /* Column stability: 65 °C is used at 35/40 °C even when 70 °C differs. */
  const hot35 = sizing({ normMethod: 'pue-air-three-core', insulation: 'XLPE', ambientC: 35 });
  const hot40 = sizing({ normMethod: 'pue-air-three-core', insulation: 'XLPE', ambientC: 40 });
  assert.equal(rowValue(hot35, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.87, '35 °C XLPE uses the 65 °C column (0.87, not 0.88)');
  assert.equal(rowValue(hot40, /^Поправка температуры по ПУЭ табл\. 1\.3\.3$/), 0.79, '40 °C XLPE uses the 65 °C column (0.79, not 0.81)');
  assert.match(String(rowValue(hot40, /^Пояснение к температурной поправке ПУЭ$/)), /40 °C: 0,79 против 0,81/, '40 °C explanation shows both columns');

  /* Grouping in ground with more than one cable uses table 1.3.26. */
  const minLabelResult = sizing({ normMethod: 'pue-air-three-core', pueMinUse: 'cord' });
  const minLabelRow = row(minLabelResult, /^Наименьшее сечение по ПУЭ:/);
  assert.ok(minLabelRow, 'minimum-section row exists');
  assert.match(String(minLabelRow[0]), /^Наименьшее сечение по ПУЭ: табл\. 2\.1\.1 \(п\. 2\.1\.14\) для «Шнуры для присоединения бытовых электроприёмников»/, 'cord row cites only table 2.1.1 and clause 2.1.14');
  assert.doesNotMatch(String(minLabelRow[0]), /7\.1\.1/, 'cord row does not cite table 7.1.1');
  assert.ok(!/по ПУЭ 2\.1\.1/.test(String(minLabelRow[0])), 'table is not mislabelled as a clause without the table prefix');
  const pipesRow = row(sizing({ normMethod: 'pue-air-three-core', pueMinUse: 'pipes' }), /^Наименьшее сечение по ПУЭ:/);
  assert.match(String(pipesRow[0]), /^Наименьшее сечение по ПУЭ: табл\. 2\.1\.1 \(п\. 2\.1\.14\) для «В трубах, металлических рукавах и глухих коробах»$/, 'pipes row cites only table 2.1.1');
  assert.doesNotMatch(String(pipesRow[0]), /7\.1\.1/);
  const dwellingRow = row(sizing({ normMethod: 'pue-air-three-core', pueMinUse: 'res-group' }), /^Наименьшее сечение по ПУЭ:/);
  assert.match(String(dwellingRow[0]), /^Наименьшее сечение по ПУЭ: табл\. 7\.1\.1 для «Жилые здания: линии групповых сетей»$/, 'residential group row cites only table 7.1.1');
  assert.doesNotMatch(String(dwellingRow[0]), /2\.1\.1/);
  assert.equal(Number(dwellingRow[1]), 1.5, 'residential group minimum is 1.5 mm²');

  /* Cable bundles in boxes/trays use table 1.3.12, never the wire-only 0.68/0.63/0.6 from p. 1.3.10. */
  const cableGroup = N.pueCorrectionFactors({ installMethod: 'pue-tray-air', install: 'tray', ambientC: 25, conductorTempC: 65, coreCount: 3, loadedConductors: 3, groupCount: 5, groupLayout: 'bunched', utilizationFactor: 0.7, insulation: 'PVC' });
  assert.equal(cableGroup.valid, true, 'cable grouping is calculated');
  assert.equal(cableGroup.grouping, 0.85, 'five multicore cables in a box/tray use table 1.3.12 factor 0.85');
  assert.ok(![0.68, 0.63, 0.6].includes(cableGroup.grouping), 'wire-only p. 1.3.10 coefficients are not applied to cable bundles');
  const cableGroupedRows = sizing({ normMethod: 'pue-tray-air', cores: 3, loaded: 3, group: 5, pueGroupLayout: 'multilayer' });
  assert.equal(rowValue(cableGroupedRows, /^Поправка группировки по ПУЭ/), 0.85, 'cable_sizing_full applies table 1.3.12 to grouped cables, not wire coefficients');
  assert.match(String(rowValue(cableGroupedRows, /^Нормативная проверка$/)), /подтвердите схему группировки/, 'grouped calculation asks to confirm the grouping scheme');
  const trayChoice = N.installationChoices('pue').choices.find(c => c.id === 'pue-tray-air');
  assert.match(trayChoice.label, /однорядно — как в воздухе \(п\. 1\.3\.11\)/, 'tray label distinguishes single-row air installation');
  assert.match(trayChoice.label, /пучки проводов — п\. 1\.3\.10/, 'tray label identifies wire bundles under p. 1.3.10');
  assert.match(trayChoice.label, /табл\. 1\.3\.12 — для коробов/, 'tray label restricts table 1.3.12 to boxes');
  assert.equal(trayChoice.short, 'Кабель в лотке/коробе, однорядно', 'tray choice exposes a short name for input/result echo');
  const trayState = Object.assign({}, base, { normMethod: 'pue-tray-air' });
  assert.equal(core2.fieldDisplayValue(tool, trayState, 'normMethod'), trayChoice.label, 'input keeps the full method description; only result rows use the short name');
  assert.equal(core2.fieldLabelFor(tool, 'normMethod'), 'Способ прокладки по ПУЭ, гл. 1.3, таблицы 1.3.6/1.3.7', 'input label names the selected normative profile');
  const trayRows = sizing({ normMethod: 'pue-tray-air', cores: 3, loaded: 3, group: 1 });
  assert.equal(rowValue(trayRows, /^Выбранный способ прокладки по нормативу$/), 'Кабель в лотке/коробе, однорядно', 'result echo uses the short method name');
  assert.match(String(row(trayRows, /^Поправка группировки по ПУЭ/)[0]), /однорядно — как в воздухе.*табл\. 1\.3\.12.*пучки проводов.*0,68\/0,63\/0,6/s, 'full method breakdown is kept once in the grouping note');
  assert.equal((JSON.stringify(trayRows).match(/0,68\/0,63\/0,6/g) || []).length, 1, 'method breakdown is not repeated across result rows');

  const grouped = sizing({ normMethod: 'pue-ground-three-core', insulation: 'PVC', group: 2, groundSpacing: 200 });
  assert.equal(rowValue(grouped, /^Поправка группировки по ПУЭ/), 0.92, 'two cables 200 mm apart in ground use 0.92 from table 1.3.26');
  assert.match(String(rowValue(grouped, /^Источник матрицы коэффициентов$/)), /табл\. 1\.3\.26/, 'ground grouping source cites table 1.3.26');
}

/* Wire table in a cable object: documented conservative transfer and cable section series. */
setPue();
{
  const cableWireTable = sizing({ normMethod: 'pue-wire-pipe-1x3c', cores: 3, loaded: 3, insulation: 'EPR', xkm: 0.075 });
  assert.equal(rowValue(cableWireTable, /^Минимальное сечение по длительно допустимому току$/), 10, 'cable object excludes wire-only 8 mm² from the candidate series');
  assert.ok(!/8 мм²/.test(JSON.stringify(cableWireTable)), 'wire-only 8 mm² does not appear in cable candidates or rejection text');
  const transferRow = row(cableWireTable, /^Примечание о переносе таблицы \(провод → кабель\)$/);
  const transfer = String(transferRow[1]);
  assert.equal(blocks.rowKind(transferRow), 'assumption', 'wire-to-cable transfer is an assumption, not a limitation');
  assert.equal(blocks.rowCode(transferRow), 'cable.transfer.wire_to_cable', 'transfer row has a stable code');
  assert.match(transfer, /табл\. 1\.3\.4 — для проводов и шнуров/, 'transfer note names the wire table scope');
  assert.match(transfer, /кабель в трубе принят консервативно как трёхжильный провод/, 'transfer is disclosed as conservative');
  assert.match(transfer, /85 А на 25 мм² < 95 А по табл\. 1\.3\.6\/1\.3\.7 для воздуха/, 'transfer compares wire-table and air cable-table ampacity');
  assert.match(transfer, /стандартного кабельного ряда.*Провод \/ шнур/s, 'transfer explains cable series and how to calculate a wire');
  assert.match(String(rowValue(cableWireTable, /^Температурные базы проверок$/)), /табл\. 1\.3\.4.*база ПУЭ 65 °C/s, 'temperature-basis row names the active table 1.3.4, not a hardcoded 1.3.6/1.3.7');
  assert.doesNotMatch(String(rowValue(cableWireTable, /^Температурные базы проверок$/)), /1\.3\.6\/1\.3\.7/);
  assert.match(String(rowValue(cableWireTable, /^Пояснение к температурной поправке ПУЭ$/)), /табл\. 1\.3\.4/, 'temperature note names the active table 1.3.4');
  assert.doesNotMatch(String(rowValue(cableWireTable, /^Пояснение к температурной поправке ПУЭ$/)), /1\.3\.6\/1\.3\.7/);

  const wireObject = sizing({ normMethod: 'pue-wire-pipe-1x3c', cores: 3, loaded: 3, insulation: 'EPR', xkm: 0.075, objectType: 'wire' });
  assert.equal(rowValue(wireObject, /^Минимальное сечение по длительно допустимому току$/), 8, 'wire object keeps the wire-table minimum 8 mm²');
  assert.ok(!row(wireObject, /^Примечание о переносе таблицы/), 'no wire-to-cable transfer note is shown for a wire object');
  assert.equal(blocks.resultStatus(wireObject).status, 'ok', 'wire object calculation has no transfer warning');
}

/* Dry calculation status wording and stale placeholder removal. */
setPue();
{
  const dry = sizing({ normMethod: '', install: '', variant: '' });
  const status = row(dry, /^Проверка длительно допустимого тока$/);
  assert.ok(status, 'dry result uses the narrower ampacity-check label');
  assert.match(String(status[1]), /Не выполнялась.*способ прокладки не выбран/);
  assert.ok(!row(dry, /^Статус нормативной проверки$/), 'old broad status label is gone');
  const dryMeta = blocks.resultStatus(dry);
  assert.equal(dryMeta.warnings, 1, 'dry case has exactly one limitation warning');
  assert.equal(dryMeta.notes, 4, 'dry case reports its notes after removing the duplicate PE note');
  assert.deepEqual(blocks.limitationRows(dry).map(blocks.limitationText), ['не проверен длительно допустимый ток (не выбран способ прокладки)'], 'banner reason matches the unperformed ampacity check');
  const dryLimRow = row(dry, /^Проверка длительно допустимого тока$/);
  assert.equal(blocks.rowKind(dryLimRow), 'limitation', 'dry ampacity row has typed limitation kind');
  assert.equal(blocks.rowCode(dryLimRow), 'cable.limitation.ampacity_unchecked', 'dry ampacity row has a stable limitation code');
  const dryNoteRow = row(dry, /^Примечание по термической проверке$/);
  assert.equal(blocks.rowKind(dryNoteRow), 'note', 'adiabatic note is typed as note');
  assert.equal(core2.fieldDisplayValue(tool, { normMethod: '' }, 'normMethod'), 'Способ прокладки не выбран', 'empty normative method has a neutral label');
  assert.ok(!fs.readFileSync(path.join(ROOT, 'src', 'core2.js'), 'utf8').includes('Сначала выберите нормативный профиль'), 'stale normative-profile placeholder is removed');
}

/* Common field applicability filters protocol/print/copy inputs for cable_sizing_full. */
setPue();
{
  const state = Object.assign({}, base, { normMethod: 'pue-air-three-core', advOpen: true });
  const keys = core2.applicableFields(tool, state).map(f => f[0]);
  const mustInclude = ['I', 'U', 'ph', 'L', 'du', 'cos', 'xkm', 'mat', 'normMethod', 'cores', 'loaded', 'insulation', 'ambientC', 'group', 'pueMinUse', 'parallel', 'kother', 'Ik', 't', 'k', 'objectType'];
  for (const key of mustInclude) assert.ok(keys.includes(key), 'applicable field includes ' + key);
  const mustHide = ['install', 'method', 'variant', 'currentType', 'cableRatedVoltage', 'mineralSheathTempC', 'mineralBareExposedTouch', 'groupLayout', 'groupSpacing', 'trayCount', 'cablesPerTray', 'trayType', 'cableArrangement', 'thirdHarmonicPct', 'soilRho', 'kt', 'kg', 'pueSoilRho', 'groundSpacing', 'pueGroupLayout', 'utilization', 'parallelCurrentSharingConfirmed'];
  for (const key of mustHide) assert.ok(!keys.includes(key), 'irrelevant field is filtered out: ' + key);
  const closedState = Object.assign({}, state, { advOpen: false });
  const closedKeys = core2.applicableFields(tool, closedState).map(f => f[0]);
  for (const key of ['xkm', 'pueMinUse', 'kother', 'kt', 'kg', 'soilRho', 'thirdHarmonicPct']) {
    assert.ok(!closedKeys.includes(key), key + ' is hidden in the collapsed advanced block');
  }
  for (const key of ['I', 'U', 'ph', 'L', 'du', 'cos', 'mat', 'normMethod', 'cores', 'loaded', 'insulation', 'ambientC', 'group', 'parallel', 'Ik', 't', 'k', 'objectType']) {
    assert.ok(closedKeys.includes(key), key + ' remains a main field');
  }
  assert.equal(core2.fieldDisplayValue(tool, state, 'normMethod'), 'Табл. 1.3.6/1.3.7 — «трёхжильный кабель в воздухе» (токовая графа 4)', 'protocol display value is human-readable');
  assert.match(String(core2.fieldDisplayValue(tool, state, 'k')), /авто \(143/, 'auto k is displayed with its resolved value');
  assert.equal(core2.fieldApplicable(tool, state, 'install'), false, 'generic installation field is hidden beside the normative selector');

  const groundState = Object.assign({}, state, { normMethod: 'pue-ground-three-core', insulation: 'PVC', group: 2, groundSpacing: 200 });
  const groundKeys = core2.applicableFields(tool, groundState).map(f => f[0]);
  assert.ok(groundKeys.includes('pueSoilRho'), 'PUE soil resistivity is applicable for ground installation');
  assert.ok(groundKeys.includes('groundSpacing'), 'ground spacing is applicable when several cables lie side by side');
  assert.ok(!groundKeys.includes('soilRho'), 'IEC soil resistivity is hidden under PUE');

  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  const journal = fs.readFileSync(path.join(ROOT, 'src', 'journal.js'), 'utf8');
  const pilot = fs.readFileSync(path.join(ROOT, 'src', 'pilot.js'), 'utf8');
  assert.match(ui, /EAFieldApplicability\.isStaticActive/, 'UI visibility uses the shared field applicability');
  assert.match(ui, /EAFieldApplicability\.isActive\(cur,cur\.v\|\|\{\},field\.dataset\.k\)/, 'print sheet uses the shared field filter');
  assert.match(journal, /EAFieldApplicability/, 'journal/protocol saves inputs through the shared field filter');
  assert.match(journal, /API\.activeFields\(t,v\)/, 'journal uses the active field set');
  assert.match(pilot, /EAFieldApplicability/, 'result copy uses the shared field filter');
  assert.match(pilot, /API\.isActive\(cur,cur\.v\|\|\{\},k\)/, 'result copy filters inactive fields');
}

/* Adiabatic applicability warning for t outside 0.1–5 s. */
setPue();
{
  const dryLong = sizing({ normMethod: '', install: '', variant: '', t: 6 });
  assert.deepEqual(blocks.limitationRows(dryLong).map(blocks.limitationText), ['не проверен длительно допустимый ток (не выбран способ прокладки)', 'адиабатическая формула вне диапазона'], 'dry + out-of-range t enumerates both limitations');
  assert.equal(blocks.resultStatus(dryLong).warnings, 2, 'warning counter matches the two limitations');
  for (const t of [0.05, 6]) {
    const out = sizing({ normMethod: 'pue-air-three-core', t });
    const warning = row(out, /^Применимость адиабатической формулы$/);
    assert.ok(warning, `t=${t} s produces an applicability warning`);
    assert.equal(warning[3], 'warn', `t=${t} s warning has warn status`);
    assert.match(String(warning[1]), /0,1–5 с/, 'warning names the 0.1–5 s range');
    const adLimRow = blocks.limitationRows(out)[0];
    assert.equal(blocks.rowCode(adLimRow), 'thermal.adiabatic_range', 'out-of-range time limitation has a stable code');
    assert.deepEqual(blocks.limitationRows(out).map(blocks.limitationText), ['адиабатическая формула вне диапазона'], 'out-of-range time is reported as the limitation');
  }
  assert.ok(!row(sizing({ normMethod: 'pue-air-three-core', t: 0.2 }), /^Применимость адиабатической формулы$/), 't=0.2 s stays inside the adiabatic range');
}

/* Two parallel conductors: equal current sharing for load/fault and ΔU recalculation. */
setPue();
{
  const par = sizing({ normMethod: 'pue-air-three-core', parallel: 2 });
  assert.equal(rowValue(par, /^Расчётный ток на один параллельный проводник$/), 16, 'load current is split equally between two conductors');
  assert.equal(rowValue(par, /^Минимальное сечение по термической стойкости КЗ$/), 10, 'fault-current thermal check includes the factor n=2');
  assert.equal(rowValue(par, /^Минимальное сечение по расчёту$/), 10, 'two parallel conductors select 10 mm² in the reference air case');
  const rho = core.earho('cu', 90), sin = Math.sqrt(1 - 0.9 * 0.9);
  const expectedDrop = Math.sqrt(3) * 16 * 40 * (rho / 10 * 0.9 + 0.08 / 1000 * sin) / 400 * 100;
  const actualDrop = Number(rowValue(par, /^Расчётное падение напряжения$/));
  assert.ok(Math.abs(actualDrop - expectedDrop) < 1e-9, 'ΔU is recalculated for the per-conductor current I/2 and selected section');
  const parallelNote = String(rowValue(par, /^Условия параллельных проводников$/));
  assert.match(parallelNote, /нагрузки и КЗ.*ΔU.*термическая стойкость.*множителем n/s, 'parallel note states equal load/fault sharing and recomputation');
}

/* IEC profile keeps its own soil source and table wording. */
setIec();
{
  const iec = sizing({ normMethod: 'C', insulation: 'PVC', k: 'auto' });
  assert.equal(rowValue(iec, /^Коэффициент k для термической проверки$/), 115, 'auto k for PVC is 115');
  const soil = sizing({ normMethod: 'D2', insulation: 'PVC', xkm: 0, k: 'auto' });
  const soilRow = row(soil, /^Поправка теплового сопротивления грунта/);
  assert.ok(soilRow && /IEC B\.52\.16/.test(String(soilRow[0])), 'IEC ground row keeps the IEC B.52.16 source label');
  assert.ok(!JSON.stringify(soil).includes('ПУЭ табл. 1.3.23'), 'IEC ground row does not cite PUE table 1.3.23');
}
setPue();

console.log('cable_sizing_full: замечания по протоколам — табл. 1.3.3, авто k, привязки, подписи и фильтр полей — PASS');
