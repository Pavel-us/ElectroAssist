(function (root) {
  'use strict';

  const KEY = 'ea_temperature_data_v1';
  const SCHEMA = 'electroassist.temperature-data';
  const TYPES = new Set(['experiment', 'winding-test', 'thermal-series', 'correction', 'protocol']);
  const MAX_RECORDS = 10000;
  const MAX_BYTES = 10 * 1024 * 1024;

  function clone(value) {
    let result;
    try {
      result = JSON.parse(JSON.stringify(value));
    } catch (error) {
      throw new TypeError(`Record must be JSON serializable: ${error.message}`);
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new TypeError('Record data must be a JSON object');
    }
    return result;
  }

  function read() {
    let raw;
    try {
      raw = root.localStorage.getItem(KEY);
    } catch (error) {
      throw new Error(`Unable to read temperature records: ${error.message}`);
    }
    if (raw === null) return { schema: SCHEMA, schemaVersion: 1, records: [] };
    let data;
    try {
      data = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Temperature record store contains invalid JSON: ${error.message}`);
    }
    if (!data || data.schema !== SCHEMA || data.schemaVersion !== 1 || !Array.isArray(data.records)) {
      throw new Error('Temperature record store has an unsupported format');
    }
    if (data.records.length > MAX_RECORDS) throw new Error(`Temperature record store exceeds ${MAX_RECORDS} records`);
    const ids = new Set();
    for (const record of data.records) {
      if (!record || typeof record.id !== 'string' || !record.id || ids.has(record.id) ||
          !TYPES.has(record.type) || !record.data || typeof record.data !== 'object' || Array.isArray(record.data)) {
        throw new Error('Temperature record store contains an invalid record');
      }
      ids.add(record.id);
    }
    return data;
  }

  function write(data) {
    const serialized = JSON.stringify(data);
    if (serialized.length > MAX_BYTES) throw new RangeError(`Temperature record store is limited to ${MAX_BYTES} characters`);
    try {
      root.localStorage.setItem(KEY, serialized);
    } catch (error) {
      throw new Error(`Unable to save temperature records: ${error.message}`);
    }
  }

  function makeId() {
    return `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function list(type = '') {
    if (type && !TYPES.has(type)) throw new RangeError('Unsupported temperature record type');
    return read().records.filter(record => !type || record.type === type).map(record => clone(record));
  }

  function get(id) {
    const found = read().records.find(record => record.id === id);
    return found ? clone(found) : null;
  }

  function save(type, data, id = '') {
    if (!TYPES.has(type)) throw new RangeError('Unsupported temperature record type');
    const nextData = clone(data);
    const store = read();
    const index = id ? store.records.findIndex(record => record.id === id) : -1;
    if (id && index < 0) throw new RangeError('Selected temperature record no longer exists');
    const timestamp = new Date().toISOString();
    const current = index < 0 ? null : store.records[index];
    const record = {
      id: current ? current.id : makeId(),
      type,
      createdAt: current ? current.createdAt : timestamp,
      updatedAt: timestamp,
      data: nextData
    };
    if (current) store.records[index] = record;
    else store.records.push(record);
    if (store.records.length > MAX_RECORDS) throw new RangeError(`Temperature record store is limited to ${MAX_RECORDS} records`);
    write(store);
    return clone(record);
  }

  function remove(id) {
    const store = read();
    const remaining = store.records.filter(record => record.id !== id);
    if (remaining.length === store.records.length) throw new RangeError('Selected temperature record no longer exists');
    store.records = remaining;
    write(store);
  }

  function exportData() {
    return { schema: SCHEMA, schemaVersion: 1, exportedAt: new Date().toISOString(), records: read().records };
  }

  function importData(data) {
    if (!data || data.schema !== SCHEMA || data.schemaVersion !== 1 || !Array.isArray(data.records)) {
      throw new RangeError('Unsupported temperature records backup');
    }
    if (data.records.length > MAX_RECORDS) throw new RangeError(`Import is limited to ${MAX_RECORDS} records`);
    const incomingIds = new Set();
    const incoming = data.records.map(record => {
      if (!record || typeof record.id !== 'string' || !record.id || incomingIds.has(record.id) ||
          !TYPES.has(record.type) || !record.data || typeof record.data !== 'object' || Array.isArray(record.data)) {
        throw new RangeError('Import contains an invalid or duplicate record');
      }
      incomingIds.add(record.id);
      return {
        id: record.id,
        type: record.type,
        createdAt: String(record.createdAt || new Date().toISOString()),
        updatedAt: String(record.updatedAt || record.createdAt || new Date().toISOString()),
        data: clone(record.data)
      };
    });
    const current = read();
    const byId = new Map(current.records.map(record => [record.id, record]));
    let skipped = 0;
    for (const record of incoming) {
      const existing = byId.get(record.id);
      if (existing) {
        if (existing.type !== record.type || JSON.stringify(existing.data) !== JSON.stringify(record.data)) {
          throw new RangeError(`Import conflicts with existing record "${record.id}"`);
        }
        skipped++;
      } else {
        byId.set(record.id, record);
      }
    }
    const merged = [...byId.values()];
    if (merged.length > MAX_RECORDS) throw new RangeError(`Temperature record store is limited to ${MAX_RECORDS} records`);
    if (merged.length !== current.records.length) write({ ...current, records: merged });
    return { added: merged.length - current.records.length, skipped };
  }

  const api = Object.freeze({ list, get, save, remove, exportData, importData });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EATemperatureData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
