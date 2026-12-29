'use strict';
/* Генератор однолинейных схем: модель, JSON, SVG одного листа, таблица потребителей, паспорт, UI и Wiki. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SL = require('../src/singleline.js');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

/* 1. Модель и значения по умолчанию. */
const def = SL.defaultScheme();
assert.equal(def.schemaVersion, 3);
assert.equal(def.format, 'A4');
assert.equal(def.frame, 'compact');
assert.equal(def.elementsSheet, true);
assert.equal(def.panel.show, false, 'panel passport is optional and off by default');
assert.equal(def.input.phases, 3);
assert.equal(def.input.voltage, '400');
assert.equal(def.input.frequency, '50');
assert.equal(def.input.source, 'От ВРУ-1');
assert.equal(def.input.cable, 'ВВГнг(А)-LS 5×6');
assert.equal(def.input.showN, true);
assert.equal(def.input.showPE, true);
assert.equal(def.input.breaker.designation, 'QF1');
assert.equal(def.input.breaker.type, 'ВА47-29');
assert.equal(def.groups.length, 3);
assert.deepEqual(def.groups.map(g => g.phase), ['L1', 'L2', 'L3']);
assert.deepEqual(def.groups.map(g => g.planNo), ['1', '2', '3']);
assert.equal(def.groups[0].powerKw, '0.80');
assert.equal(SL.inputDescriptor(def), '3NPE~ 50 Гц 230/400 В');
assert.equal(SL.inputPoles(def), 3);
assert.equal(SL.maxGroups('A4', 'compact'), 9);
assert.equal(SL.maxGroups('A4', 'full'), 0);
assert.equal(SL.maxGroups('A3', 'full'), 24);
assert.equal(SL.maxGroups('A3', 'compact'), 24);
assert.deepEqual(SL.validate(def), []);

assert.equal(SL.normalize({ format: 'A1', groups: [] }).format, 'A4', 'unknown format falls back to A4');
assert.equal(SL.normalize({ frame: 'weird', groups: [] }).frame, 'compact');
const one = SL.normalize({ input: { phases: 1 } });
assert.equal(one.input.voltage, '230', 'single phase gets 230 V by default');
assert.equal(one.input.cable, 'ВВГнг(А)-LS 3×6');
assert.equal(SL.inputDescriptor(one), '1NPE~ 50 Гц 230 В');
assert.equal(SL.inputPoles(one), 1);
assert.equal(SL.inputDescriptor({ input: { phases: 3, voltage: '380', frequency: '50' } }), '3NPE~ 50 Гц 220/380 В');
const noPE = SL.normalize({ input: { phases: 3, showPE: false } });
assert.equal(SL.inputDescriptor(noPE), '3N~ 50 Гц 230/400 В');
assert.equal(SL.inputDescriptor({ input: { phases: 3, showN: false, showPE: false } }), '3~ 50 Гц 400 В');
assert.equal(SL.inputDescriptor({ input: { phases: 1, showPE: false } }), '1N~ 50 Гц 230 В');
assert.equal(SL.normalize({ groups: [{ designation: ' X1 ', rating: ' 16 ', cable: ' 3×2,5  ' }] }).groups[0].designation, 'X1');
assert.equal(SL.normalize({ groups: [{}, {}] }).groups.map(g => g.designation).join(','), 'QF2,QF3', 'empty designations are auto-numbered');
assert.deepEqual(SL.normalize({ groups: [{}, {}, {}, {}] }).groups.map(g => g.phase), ['L1', 'L2', 'L3', 'L1'], 'phases balance automatically');
assert.equal(SL.normalize({ input: { phases: 1 }, groups: [{ phase: 'L3', phases: 3 }] }).groups[0].phase, 'L1', 'single-phase groups are fixed to L1');
assert.equal(SL.normalize({ input: { phases: 1 }, groups: [{ phase: 'L3', phases: 3 }] }).groups[0].phases, 1, 'single-phase input forces 1-phase groups');
assert.equal(SL.normalize({ input: { phases: 3 }, groups: [{ phases: 3, phase: 'L2' }] }).groups[0].phase, 'L1-L3', 'three-phase group gets L1-L3');
assert.equal(SL.phaseLabel({ input: { phases: 3 } }, { phases: 3, phase: 'L1-L3' }), 'L1-L3');
assert.equal(SL.groupPoles({ phases: 3 }), 3);
assert.equal(SL.groupPoles({ phases: 1 }), 1);
const many = SL.normalize({ groups: Array.from({ length: 40 }, (_, i) => ({ load: 'G' + i })) });
assert.equal(many.groups.length, SL.MAX_GROUPS, 'groups are capped at 24');
assert.equal(SL.normalize({ groups: [{ id: 'same' }, { id: 'same' }] }).groups[1].id !== 'same', true, 'duplicate group IDs are repaired');
assert.equal(SL.defaultGroup(4, 3).designation, 'QF6');
assert.equal(SL.defaultGroup(1, 3).phase, 'L2');
assert.equal(SL.defaultGroup(1, 1).phase, 'L1');
assert.equal(SL.nextDesignation([{ designation: 'QF2' }, { designation: 'QF3' }]), 'QF4');
assert.equal(SL.nextDesignation([{ designation: 'QF2' }, { designation: 'QF4' }]), 'QF3');
assert.equal(SL.normalize({ input: { breaker: { designation: '' } } }).input.breaker.designation, 'QF1');

/* 2. Старые схемы без новых полей получают безопасные значения. */
const legacy = SL.normalize({ schemaVersion: 1, input: { phases: 3, voltage: '400', breaker: { designation: 'QF1', rating: '25', curve: 'C' } }, groups: [{ designation: 'QF2', rating: '16', curve: 'C', cable: 'ВВГнг 3×2,5', load: 'Розетки' }] });
assert.equal(legacy.schemaVersion, 3);
assert.equal(legacy.frame, 'compact');
assert.equal(legacy.elementsSheet, true);
assert.equal(legacy.panel.show, false);
assert.equal(legacy.input.showN, true);
assert.equal(legacy.input.showPE, true);
assert.equal(legacy.input.source, 'От ВРУ-1');
assert.equal(legacy.input.cable, 'ВВГнг(А)-LS 5×6');
assert.equal(legacy.input.breaker.type, 'ВА47-29');
assert.equal(legacy.groups[0].type, 'ВА47-29');
assert.equal(legacy.groups[0].phase, 'L1');
assert.equal(legacy.groups[0].planNo, '1');
assert.equal(legacy.groups[0].cosφ, '0.95');

/* 3. Расчёты мощности/тока и паспорт. */
assert.equal(SL.groupPower(def.groups[0]), 0.8);
assert.equal(Math.abs(SL.groupCurrent(def, def.groups[0]) - 3.662) < 0.01, true, 'group current is calculated from P, U and cosφ');
const manual = SL.groupCurrent(def, { powerKw: '0.8', currentA: '5', cosφ: '0.95' });
assert.equal(manual, 5, 'manual group current overrides calculation');
const metrics = SL.panelMetrics(def);
assert.equal(Math.abs(metrics.pu - 2.9) < 1e-9, true);
assert.equal(Math.abs(metrics.pp - 2.697) < 1e-9, true);
const three = SL.normalize({ input: { phases: 3, voltage: '400' }, groups: [{ phases: 3, powerKw: '3', cosφ: '1' }] });
assert.equal(Math.abs(SL.groupCurrent(three, three.groups[0]) - 4.3301) < 0.01, true, 'three-phase current uses sqrt(3)');

/* 4. Валидация: дубли, числа, лимиты формата/рамки. */
const dup = SL.normalize({ input: { breaker: { designation: 'QF1', rating: 'abc' } }, groups: [{ designation: 'QF1', rating: '16' }, { designation: 'QF2', rating: 'x', powerKw: 'abc', cosφ: '2', cableLength: 'x' }] });
const dupErrors = SL.validate(dup);
assert.ok(dupErrors.some(x => x.includes('Повторяются обозначения') && x.includes('QF1')));
assert.ok(dupErrors.some(x => x.includes('вводного автомата')));
assert.ok(dupErrors.some(x => x.includes('группы 2')));
assert.ok(dupErrors.some(x => x.includes('Мощность группы 2')));
assert.ok(dupErrors.some(x => x.includes('cosφ группы 2')));
assert.ok(dupErrors.some(x => x.includes('Длина кабеля группы 2')));
assert.deepEqual(SL.validate({ format: 'A4', frame: 'compact', groups: [{ designation: 'QF2', rating: '16,5', powerKw: '0,8', cosφ: '0.95' }] }), [], 'decimal comma is accepted');
const overA4 = SL.validate({ format: 'A4', frame: 'compact', groups: Array.from({ length: 10 }, (_, i) => ({ designation: 'QF' + (i + 2), rating: '10' })) });
assert.ok(overA4.some(x => x.includes('A4') && x.includes('9')), 'A4 capacity is 9 groups');
const fullA4 = SL.validate({ format: 'A4', frame: 'full', groups: [{ designation: 'QF2', rating: '10' }] });
assert.ok(fullA4.some(x => x.includes('Полная основная надпись') && x.includes('A3') && x.includes('компактную')), 'full title block is not allowed on A4 with the consumer table');
assert.deepEqual(SL.validate({ format: 'A3', frame: 'full', groups: Array.from({ length: 24 }, (_, i) => ({ designation: 'QF' + (i + 2), rating: '10' })) }), [], 'A3 allows 24 groups');

/* 5. JSON: экспорт, импорт и ошибки. */
const json = SL.exportJson(def);
assert.equal(JSON.parse(json).schemaVersion, 3);
const imported = SL.importJson(json);
assert.equal(imported.ok, true);
assert.deepEqual(imported.scheme, SL.normalize(def));
assert.equal(SL.importJson('{bad').ok, false);
assert.match(SL.importJson('{bad').error, /JSON/);
assert.equal(SL.importJson('[]').ok, false);
assert.match(SL.importJson(JSON.stringify({ schemaVersion: 1 })).error, /групп/);
assert.equal(SL.importJson(JSON.stringify({ schemaVersion: 99, groups: [] })).ok, false, 'future schema version is rejected');
assert.equal(SL.importJson('x'.repeat(SL.MAX_FILE_BYTES + 1)).ok, false, 'oversized JSON is rejected');
assert.equal(SL.importJson(JSON.stringify({ schemaVersion: 2, groups: [] })).ok, true, 'old JSON is still accepted and migrated');

/* 6. SVG одного листа: рамка, компактная/полная надпись, таблица, паспорт, N/PE, 1–3 фазы. */
const scheme = SL.normalize({
  format: 'A4', frame: 'compact',
  title: 'Щит <тест> & проверка',
  code: 'ЭА-01', organization: 'ООО "Ромашка"', litera: 'О', mass: '12', scale: '1:2',
  panel: { show: false, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' },
  input: { phases: 3, voltage: '400', frequency: '50', source: 'От ТП-1', cable: 'ВВГнг 5×10', showN: true, showPE: true, breaker: { designation: 'QF1', type: 'ВА47-29', rating: '25', curve: 'C' } },
  groups: [
    { planNo: '1', designation: 'QF2', type: 'ВА47-29', rating: '16', curve: 'C', phases: 1, phase: 'L1', cable: 'ВВГнг 3×2,5', cableLength: '15', laying: 'В лотке', load: 'Розетки', powerKw: '0.8', cosφ: '0.95', note: 'Кухня' },
    { planNo: '2', designation: 'QF3', type: 'Диф. автомат', rating: '10', curve: 'B', phases: 1, phase: 'L2', cable: 'ВВГнг 3×1,5', load: 'Освещение', powerKw: '0.4', cosφ: '0.95' },
    { planNo: '3', designation: 'QF4', type: 'ВА47-29', rating: '16', curve: 'C', phases: 3, phase: 'L1-L3', cable: 'ВВГнг 5×2,5', load: 'Вентиляция', powerKw: '2.2', cosφ: '0.9' }
  ]
});
const svg = SL.renderSvg(scheme);
assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
assert.ok(svg.includes('viewBox="0 0 297 210"') && svg.includes('width="297mm"') && svg.includes('height="210mm"'));
assert.ok(svg.includes('<rect x="20" y="5" width="272" height="200"'), 'GOST frame with 20 mm left margin exists');
assert.ok(svg.includes('ЭА-01') && svg.includes('Щит распределительный') === false, 'compact title block shows code');
assert.ok(svg.includes('Щит &lt;тест&gt; &amp; проверка'), 'compact title block keeps escaped title');
assert.ok(svg.includes('Изм.') && svg.includes('№ докум.') && svg.includes('Лист'), 'compact title block has change table and sheet');
assert.ok(!svg.includes('Масштаб') && !svg.includes('ООО &quot;Ромашка&quot;'), 'compact title block omits full-form fields');
assert.ok(svg.includes('Ввод 3NPE~ 50 Гц 230/400 В'), 'input current type and voltage are shown in phase/line order');
assert.ok(svg.includes('От ТП-1') && svg.includes('ВВГнг 5×10'), 'input source and cable are shown');
assert.ok(svg.includes('QF1') && svg.includes('3P · C25'), 'input breaker designation, poles and rating');
assert.ok(svg.includes('>L1<') && svg.includes('>L2<') && svg.includes('>L3<') && svg.includes('>N<') && svg.includes('>PE<'), 'separate L1/L2/L3, N and PE busbars are labeled');
assert.ok(!svg.includes('L1 L2 L3'), 'phase buses are not merged into one line');
assert.ok(svg.includes('QF2') && svg.includes('1P · C16') && svg.includes('L11'), 'single-phase group and outgoing circuit label are rendered');
assert.ok(svg.includes('QF4') && svg.includes('3P · C16') && svg.includes('L1-L3') && svg.includes('L13/L23/L33'), 'three-phase group is rendered as 3P with three outgoing circuit labels');
assert.ok(svg.includes('ВВГнг 3×2,5 · L=15 м · В лотке'), 'cable label includes length and laying');
assert.ok(!svg.includes('NaN') && !svg.includes('undefined'), 'SVG has no invalid coordinates or labels');
/* Основная надпись компактная 185×15 в правом нижнем углу. */
assert.ok(svg.includes('<rect x="107" y="190" width="185" height="15"'), 'compact title block is 185×15 at bottom right');
/* Таблица потребителей внизу листа. */
for (const t of ['Ввод', '№ по плану', 'Аппарат', 'Фаза', 'Потребитель', 'P, кВт', 'I, А']) assert.ok(svg.includes('>' + t + '<'), 'consumer table row missing: ' + t);
assert.ok(svg.includes('Ввод QF1') && svg.includes('ВА47-29'), 'table input row includes QF1 and its type');
const tableRect = svg.match(/<rect x="25" y="([0-9.]+)" width="267" height="([0-9.]+)"/);
assert.ok(tableRect, 'consumer table rectangle exists');
assert.ok(Math.abs((190 - (Number(tableRect[1]) + Number(tableRect[2]))) - 12) < 0.05, 'gap between consumer table and title block is 12 mm');
assert.ok(svg.includes('Розетки') && svg.includes('ВА47-29') && svg.includes('Диф. автомат') && svg.includes('Вентиляция'), 'consumer table contains group data');
assert.ok(svg.includes('0,80') && svg.includes('1,50') === false && svg.includes('3,66'), 'consumer table shows power and computed current');
/* Толщины: линии 0,4; шины 0,8; без разнобоя внутри УГО. */
assert.ok(svg.includes('stroke-width="0.4"') && svg.includes('stroke-width="0.8"'));
assert.ok(!svg.includes('stroke-width="1.2"') && !svg.includes('stroke-width="0.55"') && !svg.includes('stroke-width="0.5"'));
/* Точки ответвлений: каждая группа подключена к своей фазной шине, N и PE. */
assert.equal((svg.match(/r="0\.65" fill="#000"/g) || []).length, 11, 'junction dots are drawn on each connected bus');
/* Мостики пересечений на шинах и вводных линиях. */
assert.ok((svg.match(/A 1\.2 1\.2 0 0 1/g) || []).length >= 19, 'bus crossing hops are drawn');
/* УГО автоматов: 3 полюса QF1 + 2 однофазных + 3 полюса трёхфазной группы. */
assert.equal((svg.match(/data-breaker-contact="1"/g) || []).length, 8, 'each breaker pole has a stepped moving contact');
assert.equal((svg.match(/data-breaker-step="1"/g) || []).length, 8, 'the rectangular step is closed by the moving-contact line');
assert.equal((svg.match(/data-pole-link="1"/g) || []).length, 2, 'multi-pole breakers have a mechanical link');
assert.ok(svg.includes('→') && svg.includes('L1 → L11'), 'circuit designations differ before and after the breaker');
assert.ok(svg.includes('ВА47-29') && svg.includes('QF1'), 'input breaker type is shown');
assert.equal((svg.match(/data-pole-tick="1"/g) || []).length, 2, 'pole ticks are drawn only on single-line 1P breakers');
assert.equal((svg.match(/data-pin="1"/g) || []).length, 8, 'breaker pin 1 labels are present');
assert.equal((svg.match(/data-pin="2"/g) || []).length, 8, 'breaker pin 2 labels are present');
assert.equal((svg.match(/stroke-dasharray="3 1"/g) || []).length, 2, 'mechanical links use 3 mm dashes');
assert.ok(!svg.includes('stroke-dasharray="1.5 1"'), 'old 1.5 mm link dashes are gone');
/* Подписи цепей и N/PE слева от вертикальных линий и выше наконечников стрелок. */
const nText = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-wire-label="N"[^>]*>N<\/text>/);
const peText = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-wire-label="PE"[^>]*>PE<\/text>/);
const cText = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-wire-label="circuit"[^>]*>L11<\/text>/);
assert.ok(nText && peText && cText, 'wire labels are marked for geometry checks');
assert.ok(Number(nText[1]) <= 92.2 - 0.8, 'N label is left of its vertical line');
assert.ok(Number(peText[1]) <= 88.8 - 0.8, 'PE label is left of its vertical line');
assert.ok(Number(cText[1]) <= 97.0 - 0.8, 'circuit label is left of the vertical line');
const arrowTip = svg.match(/<path d="M 95\.5 91\.6 L 97 94 L 98\.5 91\.6"/);
assert.ok(arrowTip, 'phase arrow path exists');
for (const label of [nText, peText, cText]) assert.ok(Number(label[2]) <= 91.6 - 0.5, 'wire label baseline is above the arrowhead top');
assert.ok(nText[0].includes('text-anchor="end"') && peText[0].includes('text-anchor="end"'), 'wire labels are anchored to the left');
/* Вывод 2 автомата подписан ниже ступеньки, чтобы не наезжать на соседний полюс. */
const pin1 = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-pin="1">1<\/text>/);
const pin2 = svg.match(/<text x="([0-9.]+)" y="([0-9.]+)"[^>]*data-pin="2">2<\/text>/);
assert.ok(pin1 && pin2 && Number(pin2[2]) - Number(pin1[2]) >= 10, 'pin 2 label sits below the breaker symbol');
assert.ok(Number(pin1[1]) > 31 && Number(pin1[1]) < 33 && Number(pin2[1]) > 31 && Number(pin2[1]) < 33, 'pin labels sit to the right of the first pole line');

/* Паспорт щита появляется только по флажку. */
assert.ok(!svg.includes('Паспорт щита'));
const withPassport = SL.normalize(Object.assign({}, scheme, { panel: { show: true, designation: 'ЩР-1', type: 'ЩРн-36', demandFactor: '0.93', cosφ: '0.95' } }));
const pSvg = SL.renderSvg(withPassport);
assert.ok(pSvg.includes('Паспорт щита: ЩР-1 (ЩРн-36)') && pSvg.includes('Pу = 3,40 кВт') && pSvg.includes('Pр = 3,16 кВт') && pSvg.includes('cosφ = 0,95'), 'optional panel passport shows calculated metrics');
assert.ok(pSvg.includes('Iр = 4,8 А'), 'panel current matches Pр, U and cosφ');

/* N/PE по выбору. */
const noPeScheme = SL.normalize(Object.assign({}, scheme, { input: Object.assign({}, scheme.input, { showPE: false }) }));
const noPeSvg = SL.renderSvg(noPeScheme);
assert.ok(noPeSvg.includes('Ввод 3N~ 50 Гц 230/400 В') && noPeSvg.includes('>N<') && !noPeSvg.includes('>PE<'), 'PE can be hidden');
assert.equal((noPeSvg.match(/r="0\.65" fill="#000"/g) || []).length, 8, 'junction dots match the remaining buses when PE is hidden');
const noBarsScheme = SL.normalize(Object.assign({}, scheme, { input: Object.assign({}, scheme.input, { showN: false, showPE: false }) }));
const noBarsSvg = SL.renderSvg(noBarsScheme);
assert.ok(noBarsSvg.includes('Ввод 3~ 50 Гц 400 В') && !noBarsSvg.includes('>N<') && !noBarsSvg.includes('>PE<'), 'N and PE can be hidden together');
assert.equal((noBarsSvg.match(/r="0\.65" fill="#000"/g) || []).length, 5, 'junction dots match phase-only groups');

/* Однофазный ввод. */
const oneSvg = SL.renderSvg(SL.normalize({ input: { phases: 1, voltage: '230' }, groups: [{ designation: 'QF2', rating: '16', curve: 'C', phases: 3, cable: 'ВВГнг 3×1,5', load: 'Свет' }] }));
assert.ok(oneSvg.includes('Ввод 1NPE~ 50 Гц 230 В') && oneSvg.includes('1P · C16'), 'single-phase input and group are 1P');
assert.ok(oneSvg.includes('>L<') && oneSvg.includes('>N<') && oneSvg.includes('>PE<'), 'single-phase bus is L with N and PE');
assert.ok(!oneSvg.includes('>L2<') && !oneSvg.includes('>L3<'), 'single-phase scheme has no L2/L3 busbars');

/* Полная надпись (форма 1) и A3. */
const fullSvg = SL.renderSvg(SL.normalize(Object.assign({}, scheme, { frame: 'full', format: 'A3' })));
assert.ok(fullSvg.includes('viewBox="0 0 420 297"') && fullSvg.includes('width="420mm"'), 'A3 sheet is supported');
assert.ok(fullSvg.includes('<rect x="230" y="237" width="185" height="55"'), 'full title block is 185×55');
assert.ok(fullSvg.includes('Масштаб') && fullSvg.includes('Лит.') && fullSvg.includes('Листов'), 'full title block has full-form fields');
assert.ok(fullSvg.includes('ООО &quot;Ромашка&quot;'), 'full title block includes organization');

/* Пустая схема и плотная схема. */
const emptySvg = SL.renderSvg({ format: 'A4', groups: [] });
assert.ok(emptySvg.includes('Добавьте отходящие группы') && emptySvg.includes('Группы не заданы'), 'empty groups show hints and empty table');
assert.ok(emptySvg.includes('>P, кВт<') && emptySvg.includes('>I, А<'), 'consumer table is present even with no groups');
const crowded = SL.defaultScheme();
for (let i = 3; i < 9; i++) crowded.groups.push({ designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C', phases: 1, phase: ['L1', 'L2', 'L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + i, powerKw: '0.5', cosφ: '0.95' });
const crowdedSvg = SL.renderSvg(crowded);
assert.ok(crowdedSvg.includes('QF10'), 'A4 renders 9 groups');
assert.ok(!crowdedSvg.includes('NaN'), 'crowded layout has valid coordinates');
const a3Svg = SL.renderSvg(Object.assign({}, crowded, { format: 'A3', frame: 'full', groups: Array.from({ length: 24 }, (_, i) => ({ designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C', phases: 1, phase: ['L1', 'L2', 'L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + i, powerKw: '0.5', cosφ: '0.95' })) }));
assert.ok(a3Svg.includes('QF25') && !a3Svg.includes('NaN'), 'A3 renders 24 groups');
assert.ok(a3Svg.includes('rotate(-90'), 'narrow consumer table uses vertical text');
/* Перечень элементов: отдельный лист с графами 2.701-2008. */
const rows = SL.elementRows(scheme);
assert.ok(rows.some(r => r.pos === 'QF1' && r.name.includes('ВА47-29') && r.note === 'Ввод, 3P'), 'element list includes input breaker QF1 and its type');
for (const pos of ['+L1', '+L2', '+L3', '+N', '+PE', 'QF1', 'QF2', 'QF3', 'QF4']) assert.ok(rows.some(r => r.pos === pos), 'element list missing position: ' + pos);
assert.deepEqual(rows.map(r => r.pos), ['+L1', '+L2', '+L3', '+N', '+PE', 'QF1', 'QF2', 'QF3', 'QF4'], 'element list is sorted top-down');
const listSvg = SL.renderElementListSvg(scheme);
for (const h of ['Поз. обозначение', 'Наименование', 'Кол.', 'Примечание']) assert.ok(listSvg.includes('>' + h + '<'), 'element list header missing: ' + h);
assert.ok(listSvg.includes('Автоматический выключатель ВА47-29 25 А C') && listSvg.includes('Ввод, 3P') && listSvg.includes('+PE') && listSvg.includes('Шина PE'), 'element list rows include input, groups and buses');
assert.ok(listSvg.includes('L1 → L11') && listSvg.includes('Освещение'), 'element list note keeps consumer and circuit data');
assert.ok(listSvg.includes('>2<') && listSvg.includes('Перечень элементов'), 'element list is sheet 2');
assert.ok(!listSvg.includes('NaN') && !listSvg.includes('undefined'));
assert.ok(SL.renderElementListSvg(Object.assign({}, scheme, { groups: Array(24).fill(0).map((_, i) => ({ designation: 'QF' + (i + 2), type: 'ВА47-29', rating: '10', curve: 'C', phases: 1, phase: ['L1','L2','L3'][i % 3], cable: 'Кабель 3×1,5', load: 'Нагрузка ' + i, powerKw: '0.5', cosφ: '0.95' })), format: 'A3', frame: 'full' })).includes('QF25'), 'A3 element list renders 24 groups');

const fontSvg = SL.renderSvg(def, {
  fontFamily: "'EA Scheme Custom', sans-serif",
  fontFaceCss: "@font-face{font-family:'EA Scheme Custom';src:url(data:font/ttf;base64,AAAA)}"
});
assert.ok(fontSvg.includes("@font-face{font-family:'EA Scheme Custom'"), 'export embeds the user-loaded font CSS');
assert.ok(fontSvg.includes("font-family=\"&apos;EA Scheme Custom&apos;, sans-serif\""), 'SVG uses the custom font family');

/* 7. Перенос текста. */
assert.deepEqual(SL.wrapText('короткий текст', 100, 2, 2), ['короткий текст']);
assert.equal(SL.wrapText('очень длинное название группы', 15, 2, 1)[0].endsWith('…'), true, 'clipped lines end with ellipsis');
assert.equal(SL.wrapText('', 20, 2, 2).length, 0);

/* 8. Интерфейс: кнопка, диалог, один лист, поля, экспорт, шрифт, настройки и Wiki. */
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
const uiModule = fs.readFileSync(path.join(SRC, 'singleline-dialog.js'), 'utf8');
const menu = fs.readFileSync(path.join(SRC, 'menu-settings.js'), 'utf8');
const wiki = fs.readFileSync(path.join(SRC, 'wiki.js'), 'utf8');
const gostData = fs.readFileSync(path.join(SRC, 'gost-font-data.js'), 'utf8');
const css = html.slice(html.indexOf('.scheme-dialog{'));

assert.ok(/id="proto"[^>]*>Протоколы<\/button><button id="sch"[^>]*>Схемы<\/button>/.test(html), 'header has Schemes button after Protocols');
assert.ok(html.indexOf('<script src="singleline.js"') < html.indexOf('<script src="gost-font-data.js"') &&
  html.indexOf('<script src="gost-font-data.js"') < html.indexOf('<script src="singleline-dialog.js"') &&
  html.indexOf('<script src="singleline-dialog.js"') < html.indexOf('<script src="ui.js"'), 'single-line modules load before ui.js');
assert.ok(menu.includes("{id: 'sch', label: 'Схемы'}"), 'Schemes button is configurable in header settings');
assert.ok(ui.includes("if(b.id==='sch'){if(window.EASingleLineUI)window.EASingleLineUI.open()}"), 'Schemes header button opens the generator');
assert.ok(ui.includes("'tpl','proto','sch','jl'"), 'Schemes button respects header visibility setting');

assert.ok(uiModule.includes('className = \'scheme-dialog\'') && uiModule.includes('data-wiki-guide="schemes"'), 'dialog exists and links to the Wiki guide');
assert.ok(uiModule.includes('data-scheme-action="export-json"') && uiModule.includes('data-scheme-action="export-svg"') &&
  uiModule.includes('data-scheme-action="export-png"') && uiModule.includes('data-scheme-action="print"'), 'dialog exposes JSON, SVG, PNG and print actions');
assert.ok(uiModule.includes('id="schemeImportFile"') && uiModule.includes('id="schemeFontFile"'), 'dialog accepts JSON import and local font upload');
assert.ok(uiModule.includes('DRAFT_KEY = \'ea.singleline.draft.v1\'') && uiModule.includes('FONT_KEY = \'ea.singleline.font.v1\'') && uiModule.includes('FONT_MODE_KEY = \'ea.singleline.fontMode.v1\''), 'draft, font and font mode are stored locally');
assert.ok(uiModule.includes('EA GOST') && uiModule.includes('EA_GOST_FONT') && gostData.includes('EA_GOST_FONT') && gostData.length > 100000, 'built-in GOST font data is bundled and used');
assert.ok(html.includes('@font-face{font-family:"EA GOST"') && html.includes('fonts/GOST2.304-81TypeA-Regular.woff') && html.includes('fonts/GOST2.304-81TypeA-Slanted.woff'), 'built-in GOST font styles are declared');
const gostRegular = fs.statSync(path.join(SRC, 'fonts', 'GOST2.304-81TypeA-Regular.woff'));
const gostSlanted = fs.statSync(path.join(SRC, 'fonts', 'GOST2.304-81TypeA-Slanted.woff'));
const gostLicense = fs.readFileSync(path.join(SRC, 'fonts', 'GOST-OFL.txt'), 'utf8');
assert.ok(gostRegular.size > 40000 && gostSlanted.size > 40000, 'GOST WOFF files are present');
assert.ok(gostLicense.includes('SIL Open Font License') && gostLicense.includes('Sergey S. Betke') && gostLicense.includes('Metrolog/Font.GOST2.304-81'), 'GOST font license and source are included');
assert.ok(uiModule.includes('data-scheme-field="frame"') && uiModule.includes('data-scheme-field="panel.show"') && uiModule.includes('data-scheme-field="input.showN"') && uiModule.includes('data-scheme-field="input.showPE"'), 'frame, optional passport and N/PE switches are in form');
assert.ok(uiModule.includes('data-group-field="phases"') && uiModule.includes('data-group-field="planNo"') && uiModule.includes('data-group-field="powerKw"') && uiModule.includes('data-group-field="currentA"') && uiModule.includes('data-group-field="cableLength"') && uiModule.includes('data-group-field="laying"'), 'group form includes phases, table and cable fields');
assert.ok(uiModule.includes('data-scheme-sheet="0"') && uiModule.includes('data-scheme-sheet="1"') && uiModule.includes('renderElementListSvg'), 'preview has scheme and element-list sheets');
assert.ok(uiModule.includes('data-scheme-field="elementsSheet"'), 'element list sheet can be toggled');
assert.ok(uiModule.includes('printScheme') && uiModule.includes('svgForExport') && uiModule.includes('svgList'), 'print includes both sheets');
assert.ok(uiModule.includes('maxGroups(scheme.format, scheme.frame)') && uiModule.includes('достигнут максимум'), 'group limit accounts for format and frame');
assert.ok(uiModule.includes('MAX_FONT_BYTES') && !uiModule.includes('fetch('), 'font upload is local-only and limited');
assert.ok(!/google|cdn|api\./i.test(uiModule), 'scheme module has no network dependencies');
assert.ok(css.includes('grid-template-columns:minmax(320px,390px) minmax(0,1fr)') && css.includes('@media(max-width:850px)'), 'desktop and mobile layouts exist');
assert.ok(css.includes('.scheme-sheet svg{display:block;width:100%;height:auto'), 'preview scales the SVG to available width');
assert.ok(css.includes('.scheme-check input') && css.includes('.scheme-inline-checks'), 'checkbox styles exist');
const tauri = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri', 'tauri.conf.json'), 'utf8'));
assert.match(tauri.app.security.csp, /font-src[^;]*data:/, 'Tauri CSP allows locally stored data-URL fonts for scheme preview');

assert.ok(wiki.includes('function schemesGuidePage()') && wiki.includes("id==='schemes'?schemesGuidePage()"), 'Wiki has the schemes guide and routes it');
assert.ok(wiki.includes('data-wiki-page=\'{"type":"guide","id":"schemes"}\''), 'Wiki home links to the schemes guide');
for (const text of ['Однолинейные схемы щитов', '3NPE~', 'таблица потребителей', 'паспорт щита', 'форма 2а', 'форма 1', 'показать N', 'показать PE', 'Сохранить JSON', 'Печать / PDF', 'до 9', 'до 24', 'ГОСТ 2.755-87', 'L1/L2/L3', 'L1-L3']) {
  assert.ok(wiki.toLowerCase().includes(text.toLowerCase()), 'Wiki schemes guide missing: ' + text);
}

console.log('Однолинейные схемы щитов: один лист, таблица потребителей, паспорт, N/PE, 1–3 фазы и рамка — PASS');
