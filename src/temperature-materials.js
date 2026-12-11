(function (root) {
  'use strict';

  const STORAGE_KEY = 'ea_temperature_materials_v1';
  const SCHEMA = 'electroassist.temperature-materials';
  const STATUSES = Object.freeze(['manufacturer', 'normative', 'reference', 'experimental', 'user', 'preliminary']);
  const UNITS = Object.freeze(['ppm/°C', '1/°C']);
  const FAMILIES = Object.freeze(['pure-metal', 'electrical-conductor', 'general-alloy', 'resistive-alloy', 'winding-material', 'user']);
  const FAMILY_LABELS = Object.freeze({
    'pure-metal': 'Чистые металлы',
    'electrical-conductor': 'Электротехнические проводники',
    'general-alloy': 'Сплавы общего назначения',
    'resistive-alloy': 'Резистивные сплавы',
    'winding-material': 'Материалы обмоток',
    user: 'Пользовательские материалы'
  });
  const RESISTIVITY_TO_OHM_M = Object.freeze({
    'Ω·m': 1,
    'µΩ·cm': 1e-8,
    'nΩ·m': 1e-9,
    'Ω·mm²/m': 1e-6
  });
  const MAX_MATERIALS = 5000;
  const REFERENCE_TCR_SOURCE = 'Встроенная справочная таблица TCR (предварительные значения)';
  const REFERENCE_TCR = Object.freeze([
    ['aluminum', 'Алюминий', 'Алюминий', 3800],
    ['brass-58-cu', 'Латунь, 58% Cu', 'Медные сплавы', 1500],
    ['brass-63-cu', 'Латунь, 63% Cu', 'Медные сплавы', 1500],
    ['graphite', 'Углерод (графит)', 'Углеродные материалы', -480],
    ['chromel', 'Хромель', 'Резистивные сплавы', 580],
    ['constantan', 'Константан', 'Резистивные сплавы', 30],
    ['copper', 'Медь', 'Медь и медные материалы', 3930],
    ['eureka', 'Эврика', 'Резистивные сплавы', 100],
    ['iron', 'Железо', 'Железо и стали', 6410],
    ['mild-steel', 'Мягкая сталь', 'Железо и стали', 6600],
    ['nichrome', 'Нихром', 'Резистивные сплавы', 400],
    ['nickeline', 'Никелин', 'Резистивные сплавы', 230],
    ['platinum', 'Платина', 'Драгоценные металлы', 3930],
    ['silver', 'Серебро', 'Драгоценные металлы', 3820],
    ['tin', 'Олово', 'Другие металлы', 4200],
    ['tungsten', 'Вольфрам', 'Другие металлы', 4500]
  ].map(([id, name, category, coefficientPpmPerCelsius]) => Object.freeze({
    id,
    name,
    category,
    family: ['aluminum', 'copper'].includes(id) ? 'electrical-conductor' :
      id.startsWith('brass-') || id === 'mild-steel' ? 'general-alloy' :
        ['chromel', 'constantan', 'eureka', 'nichrome', 'nickeline'].includes(id) ? 'resistive-alloy' :
          id === 'graphite' ? 'user' : 'pure-metal',
    coefficient: coefficientPpmPerCelsius,
    unit: 'ppm/°C',
    referenceTemperatureC: 20,
    coefficientReferenceTemperatureC: 20,
    materialState: '',
    resistivityValue: null,
    resistivityUnit: 'Ω·m',
    status: 'preliminary',
    source: REFERENCE_TCR_SOURCE,
    sourceRevision: 'Таблица справочных свойств при 20 °C; диапазон и точная марка не указаны',
    note: 'Ориентировочное значение таблицы при 20 °C. Диапазон применения и соответствие конкретной марке не подтверждены. Для точных расчётов проверьте марку и паспортные данные.'
  })));
  const TEMPLATES = Object.freeze([
    ['copper-pure', 'Чистая медь', 'Медь и медные материалы'],
    ['copper-electrolytic', 'Электролитическая медь', 'Медь и медные материалы'],
    ['copper-annealed', 'Отожжённая медь', 'Медь и медные материалы'],
    ['copper-hard-drawn', 'Твёрдая медь', 'Медь и медные материалы'],
    ['copper-electrical', 'Электротехническая медь', 'Медь и медные материалы'],
    ['copper-ofc', 'Бескислородная медь', 'Медь и медные материалы'],
    ['copper-alloy', 'Медный проводниковый сплав', 'Медь и медные материалы'],
    ['aluminum-pure', 'Чистый алюминий', 'Алюминий'],
    ['aluminum-electrical', 'Электротехнический алюминий', 'Алюминий'],
    ['aluminum-1xxx', 'Алюминиевый сплав серии 1xxx', 'Алюминий'],
    ['aluminum-6xxx', 'Алюминиевый сплав серии 6xxx', 'Алюминий'],
    ['aluminum-conductor-alloy', 'Алюминиевый проводниковый сплав', 'Алюминий'],
    ['iron-pure', 'Чистое железо', 'Железо и стали'],
    ['steel-low-carbon', 'Низкоуглеродистая сталь', 'Железо и стали'],
    ['steel-carbon', 'Углеродистая сталь', 'Железо и стали'],
    ['steel-alloy', 'Легированная сталь', 'Железо и стали'],
    ['steel-stainless', 'Нержавеющая сталь', 'Железо и стали'],
    ['steel-stainless-ferritic', 'Ферритная нержавеющая сталь', 'Железо и стали'],
    ['steel-stainless-austenitic', 'Аустенитная нержавеющая сталь', 'Железо и стали'],
    ['steel-stainless-martensitic', 'Мартенситная нержавеющая сталь', 'Железо и стали'],
    ['steel-electrical', 'Электротехническая сталь', 'Железо и стали'],
    ['steel-silicon', 'Кремнистая электротехническая сталь', 'Железо и стали'],
    ['nickel-pure', 'Чистый никель', 'Никель и никелевые сплавы'],
    ['nichrome', 'Нихром', 'Никель и никелевые сплавы'],
    ['nickel-resistive-alloy', 'Никелевый резистивный сплав', 'Никель и никелевые сплавы'],
    ['invar', 'Инвар', 'Никель и никелевые сплавы'],
    ['brass', 'Латунь', 'Медные сплавы'],
    ['bronze', 'Бронза', 'Медные сплавы'],
    ['bronze-tin', 'Оловянная бронза', 'Медные сплавы'],
    ['bronze-phosphor', 'Фосфористая бронза', 'Медные сплавы'],
    ['bronze-aluminum', 'Алюминиевая бронза', 'Медные сплавы'],
    ['bronze-silicon', 'Кремниевая бронза', 'Медные сплавы'],
    ['copper-beryllium', 'Бериллиевая медь', 'Медные сплавы'],
    ['constantan', 'Константан', 'Резистивные сплавы'],
    ['manganin', 'Манганин', 'Резистивные сплавы'],
    ['nichrome-resistance', 'Нихром (резистивный)', 'Резистивные сплавы'],
    ['fecral', 'Фехраль', 'Резистивные сплавы'],
    ['precision-resistive-alloy', 'Прецизионный резистивный сплав', 'Резистивные сплавы'],
    ['silver', 'Серебро', 'Драгоценные металлы'],
    ['gold', 'Золото', 'Драгоценные металлы'],
    ['platinum', 'Платина', 'Драгоценные металлы'],
    ['palladium', 'Палладий', 'Драгоценные металлы'],
    ['zinc', 'Цинк', 'Другие металлы'],
    ['tin', 'Олово', 'Другие металлы'],
    ['lead', 'Свинец', 'Другие металлы'],
    ['tungsten', 'Вольфрам', 'Другие металлы'],
    ['molybdenum', 'Молибден', 'Другие металлы'],
    ['titanium', 'Титан', 'Другие металлы'],
    ['magnesium', 'Магний', 'Другие металлы'],
    ['chromium', 'Хром', 'Другие металлы'],
    ['cobalt', 'Кобальт', 'Другие металлы'],
    ['zirconium', 'Цирконий', 'Другие металлы'],
    ['other-metal', 'Другой металл или сплав', 'Другие металлы']
  ].map(([id, name, category]) => Object.freeze({
    id,
    name,
    category,
    family: ['copper-pure', 'copper-electrolytic', 'copper-annealed', 'copper-hard-drawn', 'copper-electrical', 'copper-ofc', 'aluminum-pure'].includes(id) ? 'winding-material' :
      ['aluminum-electrical', 'aluminum-1xxx', 'aluminum-6xxx', 'aluminum-conductor-alloy'].includes(id) ? 'electrical-conductor' :
        ['copper-alloy', 'copper-beryllium'].includes(id) ? 'general-alloy' :
      ['brass', 'bronze', 'bronze-tin', 'bronze-phosphor', 'bronze-aluminum', 'bronze-silicon', 'copper-beryllium', 'steel-low-carbon', 'steel-carbon', 'steel-alloy', 'steel-stainless', 'steel-stainless-ferritic', 'steel-stainless-austenitic', 'steel-stainless-martensitic', 'invar'].includes(id)
        ? 'general-alloy' :
          ['constantan', 'manganin', 'nichrome', 'nichrome-resistance', 'fecral', 'precision-resistive-alloy', 'nickel-resistive-alloy'].includes(id)
            ? 'resistive-alloy' :
              ['other-metal'].includes(id) ? 'user' : 'pure-metal',
    coefficient: null,
    source: null
  })));

  function requiredText(value, label, maxLength) {
    const text = String(value ?? '').trim();
    if (!text) throw new RangeError(`${label}: обязательное поле`);
    if (text.length > maxLength) throw new RangeError(`${label}: не более ${maxLength} символов`);
    return text;
  }

  function optionalTemperature(value, label) {
    if (value === '' || value === null || value === undefined) return null;
    const temperature = Number(value);
    if (!Number.isFinite(temperature) || temperature < -273.15) {
      throw new RangeError(`${label}: конечная температура не ниже абсолютного нуля`);
    }
    return temperature;
  }

  function resistivityToOhmMeter(value, unit = 'Ω·m') {
    const factor = RESISTIVITY_TO_OHM_M[unit];
    if (!factor) throw new RangeError(`Неподдерживаемая единица удельного сопротивления: ${unit}`);
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) throw new RangeError('Удельное сопротивление должно быть конечным и неотрицательным');
    return numeric * factor;
  }

  function ohmMeterToResistivity(value, unit = 'Ω·m') {
    const factor = RESISTIVITY_TO_OHM_M[unit];
    if (!factor) throw new RangeError(`Неподдерживаемая единица удельного сопротивления: ${unit}`);
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) throw new RangeError('Удельное сопротивление должно быть конечным и неотрицательным');
    return numeric / factor;
  }

  function cleanMaterial(input, id) {
    const name = requiredText(input.name, 'Материал или марка', 120);
    const source = requiredText(input.source, 'Источник', 500);
    const modelType = String(input.modelType || 'linear');
    if (modelType !== 'table' &&
        (input.coefficient === null || input.coefficient === undefined || String(input.coefficient).trim() === '')) {
      throw new RangeError('ТКС: обязательное поле');
    }
    const coefficientRaw = input.coefficient;
    const coefficient = coefficientRaw === '' || coefficientRaw === null || coefficientRaw === undefined
      ? null : Number(coefficientRaw);
    const unit = String(input.unit || '');
    const status = String(input.status || '');
    if (modelType !== 'table' && (!Number.isFinite(coefficient) || coefficient === null)) throw new RangeError('ТКС должно быть конечным числом');
    if (!UNITS.includes(unit)) throw new RangeError('Неподдерживаемая единица ТКС');
    if (!STATUSES.includes(status)) throw new RangeError('Неподдерживаемый статус источника');
    if (!['linear', 'polynomial', 'table'].includes(modelType)) throw new RangeError('Неподдерживаемая модель материала');
    const minTemperatureC = optionalTemperature(input.minTemperatureC, 'Минимальная температура');
    const maxTemperatureC = optionalTemperature(input.maxTemperatureC, 'Максимальная температура');
    if ((minTemperatureC === null) !== (maxTemperatureC === null)) {
      throw new RangeError('Укажите оба конца температурного диапазона или ни одного');
    }
    if (minTemperatureC !== null && maxTemperatureC <= minTemperatureC) {
      throw new RangeError('Максимальная температура должна быть больше минимальной');
    }
    const referenceTemperatureC = Number(input.referenceTemperatureC ?? 20);
    if (!Number.isFinite(referenceTemperatureC) || referenceTemperatureC < -273.15) throw new RangeError('Некорректная опорная температура');
    const coefficientReferenceTemperatureC = Number(input.coefficientReferenceTemperatureC ?? referenceTemperatureC);
    if (!Number.isFinite(coefficientReferenceTemperatureC) || coefficientReferenceTemperatureC < -273.15 ||
        (modelType !== 'table' && Math.abs(coefficientReferenceTemperatureC - referenceTemperatureC) > 1e-9)) {
      throw new RangeError('Опорная температура ТКС должна совпадать с опорной температурой модели');
    }
    if (minTemperatureC !== null && (referenceTemperatureC < minTemperatureC || referenceTemperatureC > maxTemperatureC)) {
      throw new RangeError('Опорная температура должна находиться в пределах диапазона материала');
    }
    const family = String(input.family || 'user');
    if (!FAMILIES.includes(family)) throw new RangeError('Неподдерживаемое семейство материалов');
    const resistivityValue = input.resistivityValue === '' || input.resistivityValue === null || input.resistivityValue === undefined
      ? null : Number(input.resistivityValue);
    const resistivityUnit = String(input.resistivityUnit || 'Ω·m');
    if (!RESISTIVITY_TO_OHM_M[resistivityUnit]) throw new RangeError(`Неподдерживаемая единица удельного сопротивления: ${resistivityUnit}`);
    if (resistivityValue !== null && (!Number.isFinite(resistivityValue) || resistivityValue <= 0)) {
      throw new RangeError('Удельное сопротивление должно быть конечным и больше нуля');
    }
    const beta = Number(input.beta ?? 0), gamma = Number(input.gamma ?? 0);
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) throw new RangeError('Коэффициенты полинома должны быть конечными');
    const windingConstantCelsius = input.windingConstantCelsius === '' || input.windingConstantCelsius === null || input.windingConstantCelsius === undefined
      ? null : Number(input.windingConstantCelsius);
    if (windingConstantCelsius !== null && (!Number.isFinite(windingConstantCelsius) || windingConstantCelsius <= 0)) {
      throw new RangeError('Постоянная материала обмотки должна быть конечной и больше нуля');
    }
    let tablePoints = [];
    if (modelType === 'table') {
      if (!Array.isArray(input.tablePoints) || input.tablePoints.length < 2) throw new RangeError('Табличная модель требует не менее двух точек');
      tablePoints = input.tablePoints.map(point => {
        const temperature = Number(point.temperature), resistanceRatio = Number(point.resistanceRatio);
        if (!Number.isFinite(temperature) || temperature < -273.15 || !Number.isFinite(resistanceRatio) || resistanceRatio <= 0) {
          throw new RangeError('Табличная модель содержит некорректную температуру или отношение сопротивлений');
        }
        return { temperature, resistanceRatio };
      }).sort((a, b) => a.temperature - b.temperature);
      if (tablePoints.some((point, index) => index > 0 && point.temperature === tablePoints[index - 1].temperature)) {
        throw new RangeError('Температуры в табличной модели не должны повторяться');
      }
      if (referenceTemperatureC < tablePoints[0].temperature ||
          referenceTemperatureC > tablePoints[tablePoints.length - 1].temperature) {
        throw new RangeError('Табличная модель должна включать свою опорную температуру');
      }
      if (minTemperatureC !== null && (tablePoints[0].temperature < minTemperatureC ||
          tablePoints[tablePoints.length - 1].temperature > maxTemperatureC)) {
        throw new RangeError('Точки табличной модели должны оставаться в пределах заданного температурного диапазона');
      }
    }
    return {
      id,
      name,
      coefficient,
      unit,
      category: String(input.category ?? '').trim().slice(0, 120),
      family,
      grade: String(input.grade ?? '').trim().slice(0, 120),
      manufacturer: String(input.manufacturer ?? '').trim().slice(0, 160),
      composition: String(input.composition ?? '').trim().slice(0, 500),
      materialState: String(input.materialState ?? '').trim().slice(0, 120),
      resistivityValue,
      resistivityUnit,
      modelType,
      referenceTemperatureC,
      coefficientReferenceTemperatureC,
      beta,
      gamma,
      tablePoints,
      windingConstantCelsius,
      accuracy: String(input.accuracy ?? '').trim().slice(0, 120),
      verificationDate: String(input.verificationDate ?? '').trim().slice(0, 32),
      source,
      status,
      sourceRevision: String(input.sourceRevision ?? '').trim().slice(0, 120),
      minTemperatureC,
      maxTemperatureC,
      note: String(input.note ?? '').trim().slice(0, 500)
    };
  }

  function readMaterials() {
    const raw = root.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Библиотека материалов температуры содержит некорректный JSON: ${error.message}`);
    }
    if (!data || data.schema !== SCHEMA || data.schemaVersion !== 1 || !Array.isArray(data.materials)) {
      throw new Error('Библиотека материалов температуры имеет неподдерживаемый формат');
    }
    const ids = new Set();
    return data.materials.map(material => {
      if (!material || typeof material.id !== 'string' || !material.id.trim() || ids.has(material.id)) {
        throw new Error('Библиотека материалов температуры содержит отсутствующий или повторяющийся ID записи');
      }
      ids.add(material.id);
      return cleanMaterial(material, material.id);
    });
  }

  function writeMaterials(materials) {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        schema: SCHEMA,
        schemaVersion: 1,
        materials
      }));
    } catch (error) {
      throw new Error(`Не удалось сохранить библиотеку материалов температуры: ${error.message}`);
    }
  }

  function makeId() {
    return `tm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function list() {
    return readMaterials();
  }

  function get(id) {
    return readMaterials().find(material => material.id === id) || null;
  }

  function getTemplate(id) {
    return TEMPLATES.find(material => material.id === id) || null;
  }

  function save(input, id = '') {
    const materials = readMaterials();
    const existingIndex = id ? materials.findIndex(material => material.id === id) : -1;
    if (id && existingIndex < 0) throw new RangeError('Выбранный материал больше не существует');
    const material = cleanMaterial(input, id || makeId());
    if (existingIndex < 0) materials.push(material);
    else materials[existingIndex] = material;
    writeMaterials(materials);
    return material;
  }

  function remove(id) {
    const materials = readMaterials();
    const remaining = materials.filter(material => material.id !== id);
    if (remaining.length === materials.length) throw new RangeError('Выбранный материал больше не существует');
    writeMaterials(remaining);
  }

  function calculationModel(material) {
    if (!material || typeof material !== 'object') throw new TypeError('Требуется запись материала');
    const model = {
      type: material.modelType || 'linear',
      alpha: material.coefficient,
      coefficientUnit: material.unit,
      beta: material.beta || 0,
      gamma: material.gamma || 0,
      referenceTemperature: material.referenceTemperatureC,
      points: material.tablePoints || []
    };
    if (material.minTemperatureC !== null && material.minTemperatureC !== undefined) {
      model.minTemperatureC = material.minTemperatureC;
    }
    if (material.maxTemperatureC !== null && material.maxTemperatureC !== undefined) {
      model.maxTemperatureC = material.maxTemperatureC;
    }
    return model;
  }

  function exportData() {
    return {
      schema: SCHEMA,
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      materials: readMaterials()
    };
  }

  function referenceTcr() {
    return REFERENCE_TCR.map(material => ({ ...material }));
  }

  function importData(data) {
    if (!data || data.schema !== SCHEMA || data.schemaVersion !== 1 || !Array.isArray(data.materials)) {
      throw new RangeError('Неподдерживаемый файл библиотеки материалов температуры');
    }
    if (data.materials.length > MAX_MATERIALS) throw new RangeError(`Импорт ограничен ${MAX_MATERIALS} записями`);
    const importedIds = new Set();
    const incoming = data.materials.map(material => {
      if (!material || typeof material.id !== 'string' || !material.id.trim() || importedIds.has(material.id)) {
        throw new RangeError('Импорт содержит отсутствующий или повторяющийся ID записи');
      }
      importedIds.add(material.id);
      return cleanMaterial(material, material.id);
    });
    const existing = readMaterials();
    const byId = new Map(existing.map(material => [material.id, material]));
    let skipped = 0;
    for (const material of incoming) {
      const current = byId.get(material.id);
      if (current) {
        if (JSON.stringify(current) !== JSON.stringify(material)) {
          throw new RangeError(`Импорт конфликтует с существующей записью "${material.name}"`);
        }
        skipped++;
      } else {
        byId.set(material.id, material);
      }
    }
    const merged = [...byId.values()];
    if (merged.length > MAX_MATERIALS) throw new RangeError(`Библиотека ограничена ${MAX_MATERIALS} записями`);
    if (merged.length !== existing.length) writeMaterials(merged);
    return { added: merged.length - existing.length, skipped };
  }

  const api = Object.freeze({
    list, get, getTemplate, templates: TEMPLATES, referenceTcr, save, remove, calculationModel,
    exportData, importData, statuses: STATUSES, units: UNITS, families: FAMILIES, familyLabels: FAMILY_LABELS,
    resistivityUnits: Object.keys(RESISTIVITY_TO_OHM_M), resistivityToOhmMeter, ohmMeterToResistivity
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EATemperatureMaterials = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
