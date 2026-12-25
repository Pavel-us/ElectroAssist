'use strict';
/* Regression: conductor cross-section from measured geometry.
 * Covers all six shapes, the equivalent round diameter, the stranded-conductor
 * summation rule and the reference AWG/kcmil lookup. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { T, vals } = require('../src/core2.js');

const tool = T.find(item => item.id === 'conductor_area_geometry');
assert.ok(tool, 'conductor_area_geometry is registered');
assert.equal(tool.s, 'cab', 'the calculator belongs to the cable section');

const value = (rows, label) => rows.find(row => row[0] === label)?.[1];
const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

const circle = tool.fn(vals(tool, { form: 'circle', d: 1 }));
near(value(circle, 'Площадь металла одного элемента'), Math.PI / 4);
near(value(circle, 'Эквивалентный диаметр одного элемента'), 1);

const ring = tool.fn(vals(tool, { form: 'ring', D: 10, di: 8 }));
near(value(ring, 'Площадь металла одного элемента'), 9 * Math.PI);
near(value(ring, 'Эквивалентный диаметр одного элемента'), 6);

const rectangle = tool.fn(vals(tool, { form: 'rectangle', w: 2, h: 3 }));
near(value(rectangle, 'Площадь металла одного элемента'), 6);
near(value(rectangle, 'Эквивалентный диаметр одного элемента'), Math.sqrt(24 / Math.PI));

const triangle = tool.fn(vals(tool, { form: 'triangle', b: 4, h: 3 }));
near(value(triangle, 'Площадь металла одного элемента'), 6);

const trapezoid = tool.fn(vals(tool, { form: 'trapezoid', a: 2, b: 4, h: 3 }));
near(value(trapezoid, 'Площадь металла одного элемента'), 9);

const threeSides = tool.fn(vals(tool, { form: 'triangle3', s1: 3, s2: 4, s3: 5 }));
near(value(threeSides, 'Площадь металла одного элемента'), 6, 1e-12);

/* Stranded conductor: seven 1 mm wires give the sum of metal areas, not the
 * area of the outer 3 mm envelope. Equivalent diameter follows the total. */
const stranded = tool.fn(vals(tool, { form: 'circle', d: 1, n: 7 }));
near(value(stranded, 'Суммарная площадь металла'), 7 * Math.PI / 4);
near(value(stranded, 'Эквивалентный диаметр по суммарной площади'), Math.sqrt(7));
assert.ok(stranded.some(row => row[0] === 'Многопроволочная жила' && row[3] === 'warn'));

/* Reference AWG: 100 mm² is nearest to 0000 AWG (107.22 mm²); 0.785 mm² is 18 AWG. */
assert.equal(value(rectangle, 'Ближайший размер AWG/kcmil по суммарной площади'), '9 AWG');
const large = tool.fn(vals(tool, { form: 'rectangle', w: 10, h: 10 }));
assert.equal(value(large, 'Ближайший размер AWG/kcmil по суммарной площади'), '0000 AWG');
assert.equal(value(tool.fn(vals(tool, { form: 'circle', d: 1 })), 'Ближайший размер AWG/kcmil по суммарной площади'), '18 AWG');
/* 110 mm² is still closer to 0000 AWG (107.22 mm²) than to 250 kcmil
 * (126.7 mm²); above that the kcmil series wins. */
assert.equal(value(tool.fn(vals(tool, { form: 'rectangle', w: 11, h: 10 })), 'Ближайший размер AWG/kcmil по суммарной площади'), '0000 AWG');
assert.equal(value(tool.fn(vals(tool, { form: 'rectangle', w: 30, h: 20 })), 'Ближайший размер AWG/kcmil по суммарной площади'), '1250 kcmil');

/* Geometry and range guards are explicit, not silent. */
const badTriangle = tool.fn(vals(tool, { form: 'triangle3', s1: 1, s2: 2, s3: 5 }));
assert.match(String(badTriangle[0][1]), /не образуют треугольник/);
assert.equal(badTriangle[0][3], 'bad');
const badRing = tool.fn(vals(tool, { form: 'ring', D: 8, di: 10 }));
assert.match(String(badRing[0][1]), /больше внутреннего/);
const badCount = tool.fn(vals(tool, { form: 'circle', n: 0 }));
assert.match(String(badCount[0][1]), /Количество одинаковых элементов/);
const badSize = tool.fn(vals(tool, { form: 'circle', d: 0 }));
assert.equal(badSize[0][3], 'bad');

/* The interface and Wiki must actually expose the shape scheme. */
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const wiki = fs.readFileSync(path.join(__dirname, '..', 'src', 'wiki.js'), 'utf8');
assert.ok(ui.includes("t.id==='conductor_area_geometry'"), 'calculator shows a dynamic shape scheme');
assert.ok(wiki.includes('conductor_area_geometry()'), 'Wiki has a shape diagram for the calculator');
assert.ok(wiki.includes("conductor_area_geometry:'Площадь металла поперечного сечения"), 'Wiki has the shape formulas');

const structure = require('../src/catalog-structure.js');
assert.equal(structure.subsectionOf('conductor_area_geometry'), 'Проводники: сопротивление, длина и сечение');

console.log('Conductor area by geometry: six shapes, stranded summation, equivalent diameter, AWG reference and guards — PASS');
