const fs = require('fs');
const path = require('path');
const ui = fs.readFileSync(path.join(__dirname, '../src/ui.js'), 'utf8');
const match = ui.match(/const UNIT_GROUPS=(\{[\s\S]*?\n\});/);
if (!match) throw new Error('UNIT_GROUPS registry not found');
const groups = Function(`return (${match[1]})`)();
const core = require('../src/core.js');
require('../src/core2.js');
const units = [...new Set(core.T.flatMap(t => t.f || []).map(f => f[3]).filter(unit => typeof unit === 'string' && unit))];
let errors = 0;
function check(ok, message) { if (!ok) { errors++; console.error('FAIL:', message); } }
for (const unit of units) {
  const options = groups[unit];
  check(Array.isArray(options) && options.length >= 1, `missing registry entry for field unit ${unit}`);
  if (!options) continue;
  for (const [label, factor, offset = 0] of options) {
    check(Number.isFinite(factor) && factor > 0, `${unit} -> ${label}: invalid factor`);
    check(Number.isFinite(offset), `${unit} -> ${label}: invalid offset`);
    if (label === unit) check(factor === 1 && offset === 0, `${unit}: base unit must be identity`);
  }
}
function toBase(base, selected, value) { const a = groups[base].find(x => x[0] === selected); return value * a[1] + (a[2] || 0); }
function fromBase(base, selected, value) { const a = groups[base].find(x => x[0] === selected); return (value - (a[2] || 0)) / a[1]; }
const examples = [
  ['м','мм',1000,1], ['мм','дюйм',1,25.4], ['Ом','мОм',1000,1],
  ['Ω','кОм',1,1000], ['пФ/м','нФ/м',1,1000], ['Ом/м','Ом/км',1000,1],
  ['кВт','Вт',2,.002], ['л','US gal',1,3.785411784], ['м³','ft³',1,0.028316846592],
  ['°C','°F',32,0], ['К','°C',0,273.15], ['Па','psi',1,6894.757293168],
  ['кг','мг',1,1e-6], ['кг','lb',1,0.45359237], ['кг','oz',1,0.028349523125], ['имп/с','имп/мин',60,1]
];
for (const [base, selected, input, expected] of examples) {
  const actual = toBase(base, selected, input);
  check(Math.abs(actual - expected) < Math.max(1e-8, Math.abs(expected) * 1e-8), `${base}/${selected}: expected ${expected}, got ${actual}`);
  const back = fromBase(base, selected, actual);
  check(Math.abs(back - input) < Math.max(1e-8, Math.abs(input) * 1e-8), `${base}/${selected}: roundtrip ${input} -> ${back}`);
}
// Регрессионный пример из замечания пользователя: длина проводника по сопротивлению.
const wire = core.T.find(t => t.id === 'wirelengthr');
if (wire) {
  const defaults = Object.fromEntries(wire.f.map(([k, label, d]) => [k, d]));
  const baseline = wire.fn({...defaults}).find(r => r[0] === 'Расчётная длина проводника')[1];
  const alternate = {...defaults,
    R: toBase('Ом','мОм',172),
    S: toBase('мм²','см²',0.025),
    T: toBase('°C','°F',68)
  };
  const converted = wire.fn(alternate).find(r => r[0] === 'Расчётная длина проводника')[1];
  check(Math.abs(converted-baseline)<1e-9, `wirelengthr must return same length for equivalent Ω/mΩ, mm²/cm², °C/°F; ${baseline} vs ${converted}`);
}
console.log(`Единицы: ${units.length} обозначений проверено, ${errors} ошибок`);
if (errors) process.exit(1);
// Battery Ah ↔ Wh conversion requires a positive voltage and rejects negative capacity/energy.
const battery = core.T.find(t => t.id === 'cv_battery');
check(!!battery, 'battery capacity/energy converter exists');
if (battery) {
  const invalidVoltage = battery.fn({mode:'ah2wh', Ah:100, U:0, Wh:1200});
  check(invalidVoltage[0][3] === 'bad', 'battery converter rejects zero voltage');
  const negativeAh = battery.fn({mode:'ah2wh', Ah:-1, U:12, Wh:1200});
  check(negativeAh[0][3] === 'bad', 'battery converter rejects negative Ah');
  const negativeWh = battery.fn({mode:'wh2ah', Ah:100, U:12, Wh:-1});
  check(negativeWh[0][3] === 'bad', 'battery converter rejects negative Wh');
}
