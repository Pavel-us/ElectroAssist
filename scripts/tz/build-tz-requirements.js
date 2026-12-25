/* Build the machine-readable transcription of the technical specification.
 *
 * Source of the class A–D split: docs/ADVANCED_MODE_AUDIT.md (the audit the
 * specification refers to). The five tools added after that audit are the
 * "special attention" list of the specification and join class C, which makes
 * 89 + 5 = 94 tools — the number stated in the specification.
 *
 * Usage: node scripts/tz/build-tz-requirements.js
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const pkg = require(path.join(ROOT, 'package.json'));
const { T } = require(path.join(ROOT, 'src/core2.js'));

const ids = new Set(T.map(t => t.id));
const audit = fs.readFileSync(path.join(ROOT, 'docs/ADVANCED_MODE_AUDIT.md'), 'utf8');

function parseClass(cls){
  const re = new RegExp('\\*\\*' + cls + ' —[^\\n]*\\*\\* \\((\\d+)\\)\\n([\\s\\S]*?)\\n\\n');
  const m = audit.match(re);
  if (!m) throw new Error('class ' + cls + ' not found in the audit');
  const list = m[2].split(',').map(s => s.trim()).filter(Boolean);
  return { declared: Number(m[1]), live: list.filter(id => ids.has(id)), retired: list.filter(id => !ids.has(id)) };
}

const classes = {};
for (const cls of ['A', 'B', 'C', 'D']) classes[cls] = parseClass(cls);

const specialAttention = [
  'kty84',
  'resistance_temperature_correction',
  'resistance_tcr_two_point',
  'winding_temperature_resistance',
  'cable_overload_pue'
];

/* The five special-attention tools were added after the audit; they belong to
 * class C, which is why the specification states 94 tools there. */
for (const id of specialAttention) {
  if (!ids.has(id)) throw new Error('unknown special-attention tool: ' + id);
  if (!classes.C.live.includes(id)) classes.C.live.push(id);
}
classes.C.live.sort();
classes.C.declared = classes.C.live.length;

const requirements = {
  source: {
    title: 'ElectroAssist — развитие расчётного ядра и расширение инженерных инструментов',
    file: 'ТЗ норм.docx',
    base: 'r109',
    version: pkg.version,
    transcription: 'scripts/tz/tz-requirements.json'
  },
  classes: {
    A: classes.A.live, B: classes.B.live, C: classes.C.live, D: classes.D.live
  },
  classNotes: {
    A: 'Расчёт достаточно полный; оставить без изменений.',
    B: 'Работает, но модель упрощена; добавить расширенный режим.',
    C: 'Не хватает важных входных параметров; дополнить базовый и расширенный режимы.',
    D: 'Неполная физическая модель; разработать отдельную модель.'
  },
  specialAttention: specialAttention,
  cableAreas: [
    { id: 'A01', title: 'Допустимый длительный ток', tools: ['quick', 'cablemulti', 'cable_sizing_full', 'cable_ampacity_correct'] },
    { id: 'A02', title: 'Падение напряжения', tools: ['cablelength', 'cablebydrop', 'cableparams', 'distributed', 'cable_sizing_full'] },
    { id: 'A03', title: 'Комплексный подбор', tools: ['cablemulti', 'cable_sizing_full'] },
    { id: 'A04', title: 'Многоступенчатая сеть', tools: ['distributed'] },
    { id: 'A05', title: 'Кабель при пуске двигателя', tools: ['motorstart'] },
    { id: 'A06', title: 'Потери мощности и энергии', tools: ['cableparams'] },
    { id: 'A07', title: 'Максимальная длина по условию отключения', tools: ['cable_max_length_ik', 'cablelength', 'cablesc', 'cable_protect'] },
    { id: 'A08', title: 'Параллельные кабели', tools: ['cable_sizing_full'] },
    { id: 'A09', title: 'Нейтраль и гармоники', tools: ['neutral', 'harmonics_thd', 'cable_sizing_full'] },
    { id: 'A10', title: 'Заполнение трубы', tools: ['conduitfill'] },
    { id: 'A11', title: 'Заполнение короба и лотка', tools: ['conduitfill', 'cable_sizing_full'] },
    { id: 'A12', title: 'Термическая стойкость PE при КЗ', tools: ['cablethermal', 'cable_protect', 'cable_sizing_full'] }
  ],
  newTools: [
    { n: 1, title: 'Buck DC–DC', implementation: 'Новый расчёт' },
    { n: 2, title: 'Boost DC–DC', implementation: 'Новый расчёт' },
    { n: 3, title: 'Flyback converter', implementation: 'Новый расчёт' },
    { n: 4, title: 'Потери MOSFET/IGBT', implementation: 'Единый расчёт с выбором типа ключа' },
    { n: 5, title: 'Магнитная цепь', implementation: 'Новый расчёт' },
    { n: 6, title: 'Электромагнит и усилие', implementation: 'Новый расчёт' },
    { n: 7, title: 'AC-сопротивление проводника, skin/proximity effect', implementation: 'Расширение cableparams' },
    { n: 8, title: 'Феррорезонанс', implementation: 'Исследовательская модель' },
    { n: 9, title: 'Отражения, согласование, VSWR', implementation: 'Расширение coax' },
    { n: 10, title: 'Энергия дуговой вспышки', implementation: 'Отдельный расчёт по проверенной методике IEEE 1584' },
    { n: 11, title: 'Подшипниковые токи и напряжение вала двигателя', implementation: 'Новый расчёт' },
    { n: 12, title: 'MCSA — признаки неисправностей по спектру тока', implementation: 'Ручной ввод числовых параметров' },
    { n: 13, title: 'CAN bus timing/load', implementation: 'Новый расчёт' },
    { n: 14, title: 'RS-485 / Modbus RTU timing/bus budget', implementation: 'Расширение Modbus-раздела' }
  ],
  normativeSystems: [
    { id: 'pue', label: 'ПУЭ', region: 'Россия', implemented: true },
    { id: 'iec', label: 'IEC / EN', region: 'Международные и европейские стандарты', implemented: true },
    { id: 'vde', label: 'DIN VDE', region: 'Германия', implemented: false },
    { id: 'nf', label: 'NF', region: 'Франция', implemented: false },
    { id: 'bs7671', label: 'BS 7671', region: 'Великобритания', implemented: false },
    { id: 'aszns', label: 'AS/NZS', region: 'Австралия и Новая Зеландия', implemented: false },
    { id: 'is', label: 'IS', region: 'Индия', implemented: false }
  ],
  clauses: [
    { id: '2', title: 'Общие требования' },
    { id: '3.1', title: 'Выбор нормативной системы' },
    { id: '3.2', title: 'Применение нормативных формул' },
    { id: '3.3', title: 'Где нормативные ссылки не нужны' },
    { id: '4.1', title: 'Показывать только применимые параметры' },
    { id: '4.2', title: 'Использовать уже существующие параметры' },
    { id: '4.3', title: 'Зависимость полей от режима' },
    { id: '4.4', title: 'Требования к полям' },
    { id: '5.1', title: 'Обязательная перекрёстная проверка' },
    { id: '5.2', title: 'Использование нормативных документов' },
    { id: '5.3', title: 'Разрешение расхождений' },
    { id: '6.1', title: 'Класс C — 94 инструмента' },
    { id: '6.2', title: 'Класс D — 15 инструментов' },
    { id: '7', title: 'Кабельные расчёты A01–A12' },
    { id: '8', title: 'Новые инструменты и расширение существующих' },
    { id: '9', title: 'Представление результатов' },
    { id: '10', title: 'Тестирование и приёмка' },
    { id: '11', title: 'Итоговый результат' }
  ],
  decisions: {
    firstDelivery: 'Матрица соответствия + пилот',
    calculationCore: 'Разрешено; результаты можно менять с обоснованием',
    newNormativeSystems: 'Регистрируем с явным отказом, затем наполняем',
    sources: 'Сеть разрешена на этапе разработки, реестр обязателен',
    modbus: 'Чистый расчёт допустим, I/O — нет'
  }
};

const out = path.join(ROOT, 'scripts/tz/tz-requirements.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(requirements, null, 2) + '\n', 'utf8');
console.log('TZ requirements: A=' + requirements.classes.A.length + ' B=' + requirements.classes.B.length +
  ' C=' + requirements.classes.C.length + ' D=' + requirements.classes.D.length +
  ' (sum ' + Object.values(requirements.classes).reduce((n, l) => n + l.length, 0) + ' of ' + T.length + ')');
console.log('wrote ' + out);
