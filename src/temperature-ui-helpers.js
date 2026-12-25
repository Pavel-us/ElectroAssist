(function (root) {
  'use strict';

  const DRAFT_KEY = 'ea_temperature_input_memory_v1';
  const DRAFT_SCHEMA = 'electroassist.temperature-input-memory';
  const DRAFT_VERSION = 1;

  /* Быстрые пресеты заполняют черновик явно как предварительные: расчёт не
   * выдаёт табличное или номинальное значение за подтверждённый паспорт. */
  /* Медь и алюминий берутся из встроенной таблицы referenceTcr(), чтобы не
   * дублировать значения. Pt100/Pt1000 заданы отдельно: это α₀ при 0 °C, а не
   * линейный TCR из таблицы при 20 °C. */
  const TCR_PRESETS = Object.freeze([
    Object.freeze({
      id: 'copper',
      label: 'Медь (справочно)',
      referenceId: 'copper',
      sourceStatus: 'preliminary'
    }),
    Object.freeze({
      id: 'aluminum',
      label: 'Алюминий (справочно)',
      referenceId: 'aluminum',
      sourceStatus: 'preliminary'
    }),
    Object.freeze({
      id: 'pt100',
      label: 'Pt100 (справочно)',
      material: 'Платина, Pt100',
      tcr: 0.00385,
      tcrUnit: '1/°C',
      source: 'Справочный пресет Pt100: номинальный α₀ = 0,00385 °C⁻¹ (при 0 °C) по IEC 60751 / ГОСТ 6651-2009; линейная модель — приближение, проверьте паспорт, опорную температуру и диапазон.',
      sourceStatus: 'preliminary'
    }),
    Object.freeze({
      id: 'pt1000',
      label: 'Pt1000 (справочно)',
      material: 'Платина, Pt1000',
      tcr: 0.00385,
      tcrUnit: '1/°C',
      source: 'Справочный пресет Pt1000: номинальный α₀ = 0,00385 °C⁻¹ (при 0 °C) по IEC 60751 / ГОСТ 6651-2009; линейная модель — приближение, проверьте паспорт, опорную температуру и диапазон.',
      sourceStatus: 'preliminary'
    })
  ]);

  function buildTcrPresets(referenceItems = []) {
    const byId = new Map((Array.isArray(referenceItems) ? referenceItems : []).map(item => [item.id, item]));
    return TCR_PRESETS.map(definition => {
      if (!definition.referenceId) return definition;
      const item = byId.get(definition.referenceId);
      if (!item) return null;
      return Object.freeze({
        ...definition,
        material: item.name,
        tcr: item.coefficient,
        tcrUnit: item.unit,
        sourceStatus: item.status || definition.sourceStatus || 'preliminary',
        source: `Справочный пресет «${definition.label}»: ${item.source} (${item.sourceRevision || `${item.referenceTemperatureC ?? 20} °C`}). Значение требует подтверждения по паспорту или нормативу.`
      });
    }).filter(Boolean);
  }

  const WINDING_PRESETS = Object.freeze([
    Object.freeze({
      id: 'copper',
      label: 'Медь 235 °C',
      choice: 'ref:copper',
      method: 'typical-copper',
      constantCelsius: 235,
      material: 'Медь',
      source: 'Типовое справочное значение K=235 °C; требуется сверка с принятой методикой и маркой проводника.'
    }),
    Object.freeze({
      id: 'aluminum',
      label: 'Алюминий 225 °C',
      choice: 'ref:aluminum',
      method: 'typical-aluminum',
      constantCelsius: 225,
      material: 'Алюминий',
      source: 'Типовое справочное значение K=225 °C; требуется сверка с принятой методикой и маркой проводника.'
    })
  ]);

  function storage() {
    try {
      return root.localStorage || null;
    } catch (error) {
      return null;
    }
  }

  function readStore() {
    const store = storage();
    if (!store) return { schema: DRAFT_SCHEMA, schemaVersion: DRAFT_VERSION, tools: {} };
    let raw;
    try {
      raw = store.getItem(DRAFT_KEY);
    } catch (error) {
      return { schema: DRAFT_SCHEMA, schemaVersion: DRAFT_VERSION, tools: {} };
    }
    if (raw === null) return { schema: DRAFT_SCHEMA, schemaVersion: DRAFT_VERSION, tools: {} };
    try {
      const data = JSON.parse(raw);
      if (!data || data.schema !== DRAFT_SCHEMA || data.schemaVersion !== DRAFT_VERSION ||
          !data.tools || typeof data.tools !== 'object' || Array.isArray(data.tools)) {
        return { schema: DRAFT_SCHEMA, schemaVersion: DRAFT_VERSION, tools: {} };
      }
      return data;
    } catch (error) {
      return { schema: DRAFT_SCHEMA, schemaVersion: DRAFT_VERSION, tools: {} };
    }
  }

  function writeStore(data) {
    const store = storage();
    if (!store) return false;
    try {
      store.setItem(DRAFT_KEY, JSON.stringify(data));
      return true;
    } catch (error) {
      return false;
    }
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function loadDraft(toolId) {
    const store = readStore();
    const entry = store.tools[String(toolId || '')];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    try {
      return clone(entry);
    } catch (error) {
      return null;
    }
  }

  function saveDraft(toolId, entry) {
    const id = String(toolId || '').trim();
    if (!id || !entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    let data;
    try {
      data = clone(entry);
    } catch (error) {
      return false;
    }
    const store = readStore();
    store.tools[id] = data;
    return writeStore(store);
  }

  function clearDraft(toolId) {
    const id = String(toolId || '').trim();
    if (!id) return false;
    const store = readStore();
    if (!Object.prototype.hasOwnProperty.call(store.tools, id)) return true;
    delete store.tools[id];
    return writeStore(store);
  }

  function parseDecimal(text) {
    return String(text ?? '').trim().replace(',', '.').replace(/\s+/g, '');
  }

  function parseRows(text, kind) {
    const rows = [];
    const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index].trim();
      if (!line || line.startsWith('#')) continue;
      const columns = line.split(/[;\t]/).map(item => parseDecimal(item));
      if (kind === 'tcr') {
        if (columns.length < 2) throw new RangeError(`Строка ${index + 1}: нужны температура и сопротивление через «;»`);
        const temperature = Number(columns[0]), resistance = Number(columns[1]);
        if (!Number.isFinite(temperature) || !Number.isFinite(resistance) || resistance <= 0) {
          throw new RangeError(`Строка ${index + 1}: температура и положительное сопротивление должны быть числами`);
        }
        rows.push({ temperature: String(temperature), resistance: String(resistance) });
      } else if (kind === 'cooling') {
        if (columns.length < 2) throw new RangeError(`Строка ${index + 1}: нужны время и сопротивление через «;»`);
        const timeSeconds = Number(columns[0]), resistance = Number(columns[1]);
        if (!Number.isFinite(timeSeconds) || timeSeconds < 0 || !Number.isFinite(resistance) || resistance <= 0) {
          throw new RangeError(`Строка ${index + 1}: время должно быть ≥ 0, сопротивление — положительным числом`);
        }
        const row = { timeSeconds: String(timeSeconds), resistance: String(resistance), temperature: '' };
        if (columns.length >= 3 && columns[2] !== '') {
          const temperature = Number(columns[2]);
          if (!Number.isFinite(temperature)) throw new RangeError(`Строка ${index + 1}: температура должна быть числом`);
          row.temperature = String(temperature);
        }
        rows.push(row);
      } else {
        throw new RangeError('Неизвестный тип таблицы для вставки строк');
      }
    }
    if (!rows.length) throw new RangeError('В буфере нет строк для добавления');
    return rows;
  }

  const api = Object.freeze({
    TCR_PRESETS,
    buildTcrPresets,
    WINDING_PRESETS,
    parseTcrRows: text => parseRows(text, 'tcr'),
    parseCoolingRows: text => parseRows(text, 'cooling'),
    loadDraft,
    saveDraft,
    clearDraft
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EATemperatureUIHelpers = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
