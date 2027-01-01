#!/usr/bin/env node
'use strict';
/* Сборка и проверка единого реестра нормативных привязок.
 *
 * Источники правды:
 *   data/normative/registry.json — привязки инструментов, тем, документов, ПУЭ,
 *                                  ПТЭЭП, методик и числовых групп;
 *   data/normative/tables.json   — числовые таблицы и карта соответствий профилей.
 *
 * Скрипт проверяет JSON-схемы, ссылки на инструменты, документы, пункты и
 * таблицы, затем генерирует клиентские модули src/normative-registry.js и
 * src/normative-tables.js.
 *
 *   node scripts/normative/build.js          — проверить и пересобрать
 *   node scripts/normative/build.js --check  — только проверить актуальность
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const REGISTRY_PATH = path.join(ROOT, 'data', 'normative', 'registry.json');
const TABLES_PATH = path.join(ROOT, 'data', 'normative', 'tables.json');
const REGISTRY_TARGET = path.join(ROOT, 'src', 'normative-registry.js');
const TABLES_TARGET = path.join(ROOT, 'src', 'normative-tables.js');
const STANDARDS_TARGET = path.join(ROOT, 'src', 'normative-standards.js');
const TABLES_DATA_TARGET = path.join(ROOT, 'data', 'normative', 'tables.json');
const EXTRA_TABLES_TARGET = path.join(ROOT, 'src', 'normative-extra-data.js');
const IEC_AMPACITY_JSON_TARGET = path.join(ROOT, 'src', 'iec-ampacity-db.json');
const IEC_AMPACITY_JS_TARGET = path.join(ROOT, 'src', 'iec-ampacity-db.js');
const IEC_CATALOG_JSON_TARGET = path.join(ROOT, 'src', 'iec-installation-catalog.json');
const IEC_CATALOG_JS_TARGET = path.join(ROOT, 'src', 'iec-installation-catalog.js');
const CHECK = process.argv.includes('--check');
const SELECTABLE = ['iec', 'pue'];
const REF_FIELDS = ['standard', 'clauses', 'scope', 'embedded'];

function fail(message) {
  console.error('normative:build: ' + message);
  process.exitCode = 1;
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function toolRegistry() {
  const store = new Map();
  global.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  global.window = global;
  for (const f of ['iec-ampacity-db', 'iec-installation-catalog', 'pue-normative-data']) {
    require(path.join(ROOT, 'src', f + '.js'));
  }
  return require(path.join(ROOT, 'src', 'core2.js')).T;
}

function resolveRef(rootSchema, ref) {
  if (!ref.startsWith('#/')) throw new Error('неподдерживаемая ссылка схемы: ' + ref);
  return ref.slice(2).split('/').reduce((node, part) => node && node[part], rootSchema);
}

function typeMatches(value, type) {
  if (type === 'null') return value === null;
  if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (type === 'array') return Array.isArray(value);
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === type;
}

/* Минимальный валидатор JSON Schema (draft-07 subset), достаточный для схем
 * реестра и таблиц: без внешних зависимостей и сетевых обращений. */
function validateSchema(value, schema, rootSchema, where) {
  if (!schema || typeof schema !== 'object') return;
  if (schema.$ref) return validateSchema(value, resolveRef(rootSchema, schema.$ref), rootSchema, where);
  if (Object.prototype.hasOwnProperty.call(schema, 'const') && value !== schema.const) {
    return fail(where + ': ожидается ' + JSON.stringify(schema.const));
  }
  if (schema.enum && !schema.enum.some(item => item === value)) {
    return fail(where + ': значение не входит в допустимый перечень');
  }
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(type => typeMatches(value, type))) {
      return fail(where + ': ожидается тип ' + types.join('|'));
    }
  }
  if (typeof value === 'string') {
    if (schema.minLength != null && value.length < schema.minLength) {
      fail(where + ': строка короче ' + schema.minLength);
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems != null && value.length < schema.minItems) {
      fail(where + ': элементов меньше ' + schema.minItems);
    }
    if (schema.uniqueItems && new Set(value.map(v => JSON.stringify(v))).size !== value.length) {
      fail(where + ': элементы должны быть уникальны');
    }
    if (schema.items) value.forEach((item, index) => validateSchema(item, schema.items, rootSchema, where + '[' + index + ']'));
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value);
    if (schema.minProperties != null && keys.length < schema.minProperties) {
      fail(where + ': свойств меньше ' + schema.minProperties);
    }
    for (const key of schema.required || []) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) fail(where + ': отсутствует поле ' + key);
    }
    if (schema.propertyNames) {
      for (const key of keys) validateSchema(key, schema.propertyNames, rootSchema, where + '.<ключ ' + key + '>');
    }
    for (const key of keys) {
      if (schema.properties && schema.properties[key]) {
        validateSchema(value[key], schema.properties[key], rootSchema, where + '.' + key);
      } else if (schema.additionalProperties === false) {
        fail(where + ': неизвестное поле ' + key);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        validateSchema(value[key], schema.additionalProperties, rootSchema, where + '.' + key);
      }
    }
  }
}

function validateReference(where, ref) {
  if (!ref || typeof ref !== 'object') return fail(where + ': ссылка должна быть объектом');
  for (const field of REF_FIELDS) {
    if (!ref[field] || !String(ref[field]).trim()) fail(where + ': не заполнено поле ' + field);
  }
  if (ref.url) fail(where + ': внешние URL в реестре запрещены');
}

function checkNoUrls(value, where) {
  if (typeof value === 'string') {
    if (/https?:\/\//i.test(value)) fail(where + ': внешние URL в нормативных данных запрещены');
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => checkNoUrls(item, where + '[' + i + ']'));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) checkNoUrls(item, where + '.' + key);
  }
}

function validateStandardsMap(registry, standards) {
  const rel = 'data/normative/standards-map.json';
  if (!fs.existsSync(path.join(ROOT, rel))) {
    fail(rel + ': файл не найден');
    return;
  }
  const map = readJson(rel);
  const schema = readJson('data/normative/schema/standards-map.schema.json');
  validateSchema(map, schema, schema, 'standardsMap');
  checkNoUrls(map, 'standardsMap');
  if (process.exitCode) return;
  const entries = map.entries || {};
  const cards = new Set(Object.keys(standards.standards || {}));
  const referenced = new Set();
  for (const tool of Object.values(registry.tools || {})) {
    for (const doc of tool.standardsDocs || []) referenced.add(doc);
  }
  for (const doc of [...referenced].sort()) {
    if (!Object.prototype.hasOwnProperty.call(entries, doc)) fail('standardsMap: нет записи для standardsDocs ' + doc);
  }
  for (const doc of Object.keys(entries).sort()) {
    if (!referenced.has(doc)) fail('standardsMap: лишняя запись ' + doc + ' (не входит в standardsDocs)');
  }
  for (const [doc, entry] of Object.entries(entries)) {
    const where = 'standardsMap.' + doc;
    if (entry.resolution === 'exact-card') {
      if (entry.card !== doc) fail(where + ': exact-card должен ссылаться на карточку с тем же id');
      if (!cards.has(entry.card)) fail(where + ': карточка ' + entry.card + ' отсутствует');
    } else if (entry.resolution === 'alias') {
      if (!entry.card) fail(where + ': alias должен указывать на существующую карточку');
      else if (entry.card === doc) fail(where + ': alias не должен ссылаться на самого себя');
      else if (!cards.has(entry.card)) fail(where + ': целевая карточка ' + entry.card + ' отсутствует');
    } else if (entry.resolution === 'missing-card') {
      if (entry.card !== null) fail(where + ': missing-card должен иметь card: null');
    }
    if (entry.kind === 'gost' && entry.gostAnalog) {
      fail(where + ': у ГОСТ-документа не может быть gostAnalog');
    }
    if (entry.gostAnalog) {
      if (!['iec', 'iso'].includes(entry.kind)) fail(where + ': gostAnalog допустим только для IEC/ISO');
      const analog = entry.gostAnalog;
      if (analog.card !== null && !cards.has(analog.card)) {
        fail(where + ': карточка ГОСТ-аналога ' + analog.card + ' отсутствует');
      }
      const analogEntry = entries[analog.id];
      if (!analogEntry) {
        fail(where + ': gostAnalog.id ' + analog.id + ' не входит в standardsDocs');
      } else if ((analogEntry.card || null) !== (analog.card || null)) {
        fail(where + ': gostAnalog.card не совпадает с карточкой записи ' + analog.id);
      }
    }
  }
}

function sortedUnique(values) {
  return Array.isArray(values) && new Set(values).size === values.length
    && values.every((x, i) => i === 0 || String(values[i - 1]).localeCompare(String(x), 'ru') <= 0);
}

function generatedModule(rootName, sourceFile, payload) {
  return '/* Сгенерировано scripts/normative/build.js из data/normative/' + sourceFile + '. Не редактировать вручную. */\n'
    + '(function(root){ root.' + rootName + ' = ' + JSON.stringify(payload)
    + '; })(typeof globalThis !== \'undefined\' ? globalThis : (typeof window !== \'undefined\' ? window : this));\n';
}

function safeRelative(value, where) {
  if (typeof value !== 'string' || !value.trim()) { fail(where + ': путь должен быть непустой строкой'); return false; }
  if (path.isAbsolute(value) || value.split(/[\\/]/).includes('..')) { fail(where + ': недопустимый путь ' + value); return false; }
  return true;
}

function loadModularStandards() {
  const aggregate = { schemaVersion: 1, profiles: {}, standards: {}, tableIndex: {}, extraTableIndex: {}, datasetIndex: {} };
  const profileSchema = readJson('data/normative/schema/profile.schema.json');
  const standardSchema = readJson('data/normative/schema/standard.schema.json');
  const tableSchema = readJson('data/normative/schema/table.schema.json');
  const templateSchema = readJson('data/normative/schema/template.schema.json');
  const ruleSchema = readJson('data/normative/schema/rule.schema.json');
  const extraTableSchema = readJson('data/normative/schema/extra-table.schema.json');
  const datasetSchema = readJson('data/normative/schema/dataset.schema.json');

  const profilesDir = path.join(ROOT, 'data', 'normative', 'profiles');
  if (fs.existsSync(profilesDir)) {
    for (const file of fs.readdirSync(profilesDir).filter(name => name.endsWith('.json')).sort()) {
      const profile = readJson('data/normative/profiles/' + file);
      const where = 'profile.' + file.replace(/\.json$/, '');
      validateSchema(profile, profileSchema, profileSchema, where);
      checkNoUrls(profile, where);
      if (process.exitCode) continue;
      if (aggregate.profiles[profile.id]) fail(where + ': дублирующийся id профиля ' + profile.id);
      aggregate.profiles[profile.id] = profile;
    }
  }

  const standardsDir = path.join(ROOT, 'data', 'normative', 'standards');
  if (fs.existsSync(standardsDir)) {
    const folders = fs.readdirSync(standardsDir).filter(name => fs.statSync(path.join(standardsDir, name)).isDirectory()).sort();
    for (const folder of folders) {
      const dir = path.join(standardsDir, folder);
      const manifestPath = path.join(dir, 'standard.json');
      if (!fs.existsSync(manifestPath)) { fail('standards.' + folder + ': отсутствует standard.json'); continue; }
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const where = 'standard.' + folder;
      validateSchema(manifest, standardSchema, standardSchema, where);
      checkNoUrls(manifest, where);
      if (process.exitCode) continue;
      if (manifest.id !== folder) fail(where + ': id должен совпадать с именем папки ' + folder);
      if (aggregate.standards[manifest.id]) fail(where + ': дублирующийся standard.id ' + manifest.id);
      if (!aggregate.profiles[manifest.profile]) fail(where + ': неизвестный профиль ' + manifest.profile);
      if (['verified', 'transcribed'].includes(manifest.status) && !String(manifest.verificationDate || '').trim()) {
        fail(where + ': для статуса ' + manifest.status + ' требуется verificationDate');
      }
      const parsed = Object.assign({}, manifest, { tablesData: {}, extraTablesData: {}, datasetsData: {}, templatesData: {}, rulesData: {} });
      for (const rel of manifest.tables || []) {
        const pathWhere = where + '.tables';
        if (!safeRelative(rel, pathWhere)) continue;
        const abs = path.join(dir, rel);
        if (!fs.existsSync(abs)) { fail(pathWhere + ': файл не найден ' + rel); continue; }
        const wrapper = JSON.parse(fs.readFileSync(abs, 'utf8'));
        if (wrapper.schemaVersion !== 1 || !wrapper.tables || typeof wrapper.tables !== 'object' || Array.isArray(wrapper.tables)) {
          fail(pathWhere + '.' + rel + ': ожидается {schemaVersion:1, tables:{...}}');
          continue;
        }
        checkNoUrls(wrapper, pathWhere + '.' + rel);
        for (const [tableId, table] of Object.entries(wrapper.tables)) {
          validateSchema(table, tableSchema, tableSchema, where + '.table.' + tableId);
          if (Object.prototype.hasOwnProperty.call(aggregate.tableIndex, tableId)) {
            fail(where + '.table.' + tableId + ': дублирующийся id таблицы (уже в ' + aggregate.tableIndex[tableId] + ')');
          } else {
            aggregate.tableIndex[tableId] = manifest.id;
            parsed.tablesData[tableId] = table;
          }
        }
      }
      for (const rel of manifest.extraTables || []) {
        const pathWhere = where + '.extraTables';
        if (!safeRelative(rel, pathWhere)) continue;
        const abs = path.join(dir, rel);
        if (!fs.existsSync(abs)) { fail(pathWhere + ': файл не найден ' + rel); continue; }
        const wrapper = JSON.parse(fs.readFileSync(abs, 'utf8'));
        if (wrapper.schemaVersion !== 1 || !wrapper.tables || typeof wrapper.tables !== 'object' || Array.isArray(wrapper.tables)) {
          fail(pathWhere + '.' + rel + ': ожидается {schemaVersion:1, tables:{...}}');
          continue;
        }
        checkNoUrls(wrapper, pathWhere + '.' + rel);
        for (const [tableId, table] of Object.entries(wrapper.tables)) {
          validateSchema(table, extraTableSchema, extraTableSchema, where + '.extraTable.' + tableId);
          if (Object.prototype.hasOwnProperty.call(aggregate.extraTableIndex, tableId)) {
            fail(where + '.extraTable.' + tableId + ': дублирующийся id таблицы (уже в ' + aggregate.extraTableIndex[tableId] + ')');
          } else {
            aggregate.extraTableIndex[tableId] = manifest.id;
            parsed.extraTablesData[tableId] = table;
          }
        }
      }
      for (const rel of manifest.datasets || []) {
        const pathWhere = where + '.datasets';
        if (!safeRelative(rel, pathWhere)) continue;
        const abs = path.join(dir, rel);
        if (!fs.existsSync(abs)) { fail(pathWhere + ': файл не найден ' + rel); continue; }
        const doc = JSON.parse(fs.readFileSync(abs, 'utf8'));
        validateSchema(doc, datasetSchema, datasetSchema, pathWhere + '.' + rel);
        checkNoUrls(doc, pathWhere + '.' + rel);
        if (process.exitCode) continue;
        if (Object.prototype.hasOwnProperty.call(aggregate.datasetIndex, doc.id)) {
          fail(where + '.dataset.' + doc.id + ': дублирующийся id набора данных (уже в ' + aggregate.datasetIndex[doc.id] + ')');
        } else {
          aggregate.datasetIndex[doc.id] = manifest.id;
          parsed.datasetsData[doc.id] = doc;
        }
      }
      for (const [kind, schema, key] of [['templates', templateSchema, 'templatesData'], ['rules', ruleSchema, 'rulesData']]) {
        for (const rel of manifest[kind] || []) {
          const pathWhere = where + '.' + kind;
          if (!safeRelative(rel, pathWhere)) continue;
          const abs = path.join(dir, rel);
          if (!fs.existsSync(abs)) { fail(pathWhere + ': файл не найден ' + rel); continue; }
          const doc = JSON.parse(fs.readFileSync(abs, 'utf8'));
          validateSchema(doc, schema, schema, pathWhere + '.' + rel);
          checkNoUrls(doc, pathWhere + '.' + rel);
          if (process.exitCode) continue;
          parsed[key][doc.id] = doc;
        }
      }
      aggregate.standards[manifest.id] = parsed;
    }
  }
  return aggregate;
}

function mergeCompatibilityTables(legacy, standards) {
  const merged = {
    schemaVersion: 1,
    profileMap: Object.assign({}, legacy.profileMap),
    tables: {},
    sectionSeries: legacy.sectionSeries,
    temperatureBases: legacy.temperatureBases
  };
  for (const [stdId, standard] of Object.entries(standards.standards || {})) {
    for (const [id, table] of Object.entries(standard.tablesData || {})) {
      if (Object.prototype.hasOwnProperty.call(merged.tables, id)) fail('tables.' + id + ': дублирующаяся таблица в стандарте ' + stdId);
      merged.tables[id] = table;
    }
  }
  for (const [id, table] of Object.entries(legacy.tables || {})) {
    if (Object.prototype.hasOwnProperty.call(merged.tables, id)) fail('tables.' + id + ': дублирующаяся таблица в legacy-tables.json');
    merged.tables[id] = table;
  }
  const sourceTemplates = {};
  for (const [stdId, standard] of Object.entries(standards.standards || {})) {
    for (const doc of Object.values(standard.templatesData || {})) {
      if (doc.kind !== 'sourceLabelTemplates') continue;
      for (const [key, value] of Object.entries(doc.templates || {})) {
        if (Object.prototype.hasOwnProperty.call(sourceTemplates, key)) fail('templates.' + key + ': дублирующийся шаблон стандарта ' + stdId);
        sourceTemplates[key] = value;
      }
    }
  }
  if (Object.keys(sourceTemplates).length) merged.sourceLabelTemplates = sourceTemplates;
  const minUses = {};
  for (const [stdId, standard] of Object.entries(standards.standards || {})) {
    for (const doc of Object.values(standard.rulesData || {})) {
      if (doc.kind !== 'minimum-sections') continue;
      for (const [key, value] of Object.entries((doc.rules && doc.rules.uses) || {})) {
        if (Object.prototype.hasOwnProperty.call(minUses, key)) fail('rules.minimum-sections.' + key + ': дублирующееся назначение в стандарте ' + stdId);
        minUses[key] = value;
      }
    }
  }
  if (Object.keys(minUses).length) merged.profileMap.pueMinUses = minUses;
  return merged;
}

function mergeCompatibilityExtra(legacyExtra, standards) {
  const merged = Object.assign({}, legacyExtra, { tables: {} });
  for (const [stdId, standard] of Object.entries(standards.standards || {})) {
    for (const [id, table] of Object.entries(standard.extraTablesData || {})) {
      if (Object.prototype.hasOwnProperty.call(merged.tables, id)) fail('extraTables.' + id + ': дублирующаяся таблица в стандарте ' + stdId);
      merged.tables[id] = table;
    }
  }
  for (const [id, table] of Object.entries(legacyExtra.tables || {})) {
    if (Object.prototype.hasOwnProperty.call(merged.tables, id)) fail('extraTables.' + id + ': дублирующаяся таблица в legacy-extra-tables.json');
    merged.tables[id] = table;
  }
  return merged;
}

function buildIecCompatibility(standards) {
  const docs = {};
  for (const [stdId, standard] of Object.entries(standards.standards || {})) {
    for (const [id, doc] of Object.entries(standard.datasetsData || {})) {
      if (Object.prototype.hasOwnProperty.call(docs, id)) fail('datasets.' + id + ': дублирующийся набор данных в ' + stdId);
      docs[id] = doc;
    }
  }
  const ampacityDoc = docs['iec-ampacity-db'], catalogDoc = docs['installation-catalog'];
  if (!ampacityDoc) fail('datasets.iec-ampacity-db: набор данных IEC B.52.x отсутствует');
  if (!catalogDoc) fail('datasets.installation-catalog: каталог способов прокладки IEC A.52.3 отсутствует');
  const ampacity = ampacityDoc ? ampacityDoc.data : {};
  const catalog = catalogDoc ? catalogDoc.data : {};
  return {
    ampacity,
    catalog,
    ampacityJson: JSON.stringify(ampacity),
    catalogJson: JSON.stringify(catalog),
    ampacityJs: '/* Сгенерировано scripts/normative/build.js из standards/iec-60364-5-52/datasets/iec-ampacity-db.json. Не редактировать вручную. */\n(function(){\'use strict\';const db=' + JSON.stringify(ampacity) + ';if(typeof window!==\'undefined\')window.EAIecAmpacityDB=db;else if(typeof global!==\'undefined\')global.EAIecAmpacityDB=db;})();\n',
    catalogJs: '/* Сгенерировано scripts/normative/build.js из standards/iec-60364-5-52/datasets/installation-catalog.json. Не редактировать вручную. */\nwindow.EAIecInstallationCatalog=' + JSON.stringify(catalog) + ';\n'
  };
}

function main() {
  const registry = readJson('data/normative/registry.json');
  const legacy = readJson('data/normative/legacy-tables.json');
  const legacyExtra = readJson('data/normative/legacy-extra-tables.json');
  const standards = loadModularStandards();
  for (const id of Object.keys(standards.tableIndex || {})) {
    if (Object.prototype.hasOwnProperty.call(standards.extraTableIndex || {}, id)) {
      fail('tables.' + id + ': id одновременно присутствует в основном и дополнительном реестре стандартов');
    }
  }
  const numericEntries = table => {
    if (!table || typeof table !== 'object') return 0;
    if (Array.isArray(table.rows)) return table.rows.length;
    if (table.rows && typeof table.rows === 'object') return Object.keys(table.rows).length;
    if (Array.isArray(table.points)) return table.points.length;
    if (table.factors && typeof table.factors === 'object') return Object.keys(table.factors).length;
    return 0;
  };
  for (const standard of Object.values(standards.standards || {})) {
    for (const [id, table] of Object.entries(Object.assign({}, standard.tablesData || {}, standard.extraTablesData || {}))) {
      if (!numericEntries(table)) fail('table.' + id + ': числовая таблица не содержит строк/точек/коэффициентов; удалите пустую запись');
    }
  }
  if (process.exitCode) return;
  const tables = mergeCompatibilityTables(legacy, standards);
  const extraTables = mergeCompatibilityExtra(legacyExtra, standards);
  const iec = buildIecCompatibility(standards);
  const registrySchema = readJson('data/normative/schema.json');
  const tablesSchema = readJson('data/normative/tables.schema.json');

  validateSchema(registry, registrySchema, registrySchema, 'registry');
  validateSchema(tables, tablesSchema, tablesSchema, 'tables');
  checkNoUrls(registry, 'registry');
  checkNoUrls(tables, 'tables');
  checkNoUrls(extraTables, 'extraTables');
  validateStandardsMap(registry, standards);

  const tools = toolRegistry();
  const toolIds = new Set(tools.map(t => t.id));
  if (registry.schemaVersion !== 1) fail('registry: ожидается schemaVersion: 1');
  if (tables.schemaVersion !== 1) fail('tables: ожидается schemaVersion: 1');

  const topics = registry.topics || {};
  const topicKeys = Object.keys(topics);
  for (const [key, topic] of Object.entries(topics)) {
    const seen = new Set();
    for (const id of topic.ids || []) {
      if (!toolIds.has(id)) fail('topics.' + key + ': неизвестный инструмент ' + id);
      if (seen.has(id)) fail('topics.' + key + ': дублирующийся инструмент ' + id);
      seen.add(id);
    }
  }

  for (const key of Object.keys(registry.topicReferences || {})) {
    if (!topics[key]) fail('topicReferences.' + key + ': тема отсутствует в topics');
  }
  for (const [key, refs] of Object.entries(registry.topicReferences || {})) {
    for (const profile of Object.keys(refs || {})) {
      if (!SELECTABLE.includes(profile)) fail('topicReferences.' + key + ': недоступный профиль ' + profile);
      validateReference('topicReferences.' + key + '.' + profile, refs[profile]);
    }
  }

  /* В публичной сборке полные тексты нормативов не поставляются; проверка
   * ссылок по корпусам выполняется только если локальный корпус присутствует. */
  const standardsSourcesPath = path.join(ROOT, 'data', 'standards', 'sources.json');
  const puePath = path.join(ROOT, 'data', 'pue', 'pue_db.json');
  const pteepPath = path.join(ROOT, 'data', 'pteep', 'pteep_db.json');
  let docIds = null, pueChapters = null, pueParagraphs = null, pueTables = null;
  let pteepChapters = null, pteepParagraphs = null, pteepTables = null;
  if (fs.existsSync(standardsSourcesPath)) {
    docIds = new Set((readJson('data/standards/sources.json').docs || []).map(d => d.id));
  }
  if (fs.existsSync(puePath)) {
    const pue = readJson('data/pue/pue_db.json');
    pueChapters = new Set((pue.chapters || []).map(c => c.id));
    pueParagraphs = new Set();
    pueTables = new Set();
    for (const ch of pue.chapters || []) {
      for (const b of ch.blocks || []) {
        if (b.type === 'paragraph' && b.n) pueParagraphs.add(String(b.n));
        if (b.type === 'table' && b.id) pueTables.add(String(b.id));
      }
    }
  }
  if (fs.existsSync(pteepPath)) {
    const pteepDb = readJson('data/pteep/pteep_db.json');
    pteepChapters = new Set((pteepDb.chapters || []).map(c => c.id));
    pteepParagraphs = new Set();
    pteepTables = new Set();
    for (const ch of pteepDb.chapters || []) {
      for (const b of ch.blocks || []) {
        if (b.type === 'paragraph') {
          if (b.id) pteepParagraphs.add(String(b.id));
          if (b.n) pteepParagraphs.add(String(b.n));
        }
        if (b.type === 'table' && b.id) pteepTables.add(String(b.id));
      }
    }
  }

  const tableIds = new Set(Object.keys(tables.tables || {}));
  const profileMap = tables.profileMap || {};
  for (const [fromId, mapped] of Object.entries(profileMap.pueToIec || {})) {
    if (!Array.isArray(mapped)) fail('tables.profileMap.pueToIec.' + fromId + ': ожидается массив');
    for (const id of mapped || []) if (!tableIds.has(id)) fail('tables.profileMap.pueToIec.' + fromId + ': неизвестная таблица ' + id);
  }
  const pueMinTable = (tables.tables || {})['PUE-2.1.1'];
  for (const [key, use] of Object.entries(profileMap.pueMinUses || {})) {
    if (!Array.isArray(use) || !use.length) {
      fail('tables.profileMap.pueMinUses.' + key + ': ожидается непустой массив');
      continue;
    }
    if (pueMinTable && Number(use[0]) >= pueMinTable.rows.length) {
      fail('tables.profileMap.pueMinUses.' + key + ': строка вне таблицы PUE-2.1.1');
    }
  }

  const seriesMap = tables.sectionSeries || {};
  for (const [id, table] of Object.entries(tables.tables || {})) {
    const app = table.applicability;
    if (!app) continue;
    if (app.sectionSeries != null && !Array.isArray(seriesMap[app.sectionSeries])) {
      fail('tables.' + id + '.applicability.sectionSeries: неизвестный ряд сечений');
    }
    if (!app.verificationDate || !String(app.verificationDate).trim()) {
      fail('tables.' + id + '.applicability.verificationDate: требуется дата сверки');
    }
    const scopes = Array.isArray(app.objectScope) ? app.objectScope : [];
    if (scopes.includes('wire') && !scopes.includes('cable') && !String(app.transferNote || '').trim()) {
      fail('tables.' + id + '.applicability.transferNote: для проводовой таблицы обязателен документированный перенос на кабель');
    }
  }
  const tempBases = tables.temperatureBases || {};
  if (tempBases.ampacity || tempBases.deltaU) {
    const a = tempBases.ampacity && tempBases.ampacity.PUE;
    if (!a || !tempBases.deltaU || tempBases.deltaU.XLPE == null) {
      fail('tables.temperatureBases: нужны раздельные базы токовой таблицы и R для ΔU');
    } else {
      const xlpe = typeof tempBases.deltaU.XLPE === 'object' ? tempBases.deltaU.XLPE.pue : tempBases.deltaU.XLPE;
      if (xlpe === a.conductorTempC) fail('tables.temperatureBases: база XLPE для ΔU не должна совпадать с базой токовой таблицы');
    }
  }

  for (const [key, group] of Object.entries(registry.numericTableGroups || {})) {
    for (const id of group.ids || []) {
      if (id === 'EXTRA-AMPACITY') continue;
      if (!tableIds.has(id)) fail('numericTableGroups.' + key + ': неизвестная таблица ' + id);
    }
  }

  for (const [id, rec] of Object.entries(registry.tools || {})) {
    if (!toolIds.has(id)) {
      fail('tools.' + id + ': неизвестный инструмент');
      continue;
    }
    if (rec.references) {
      for (const profile of Object.keys(rec.references)) {
        if (!SELECTABLE.includes(profile)) fail('tools.' + id + '.references: недоступный профиль ' + profile);
        validateReference('tools.' + id + '.references.' + profile, rec.references[profile]);
        if (!topicKeys.some(key => topics[key].ids.includes(id))) fail('tools.' + id + '.references: инструмент не входит ни в одну тему');
      }
    }
    if (rec.methodByProfile) {
      for (const [profile, variant] of Object.entries(rec.methodByProfile)) {
        if (!SELECTABLE.includes(profile)) fail('tools.' + id + '.methodByProfile: недоступный профиль ' + profile);
        if (variant.basis != null && !String(variant.basis).trim()) fail('tools.' + id + '.methodByProfile.' + profile + ': пустой basis');
        if (variant.sources != null && (!Array.isArray(variant.sources) || variant.sources.some(s => !String(s || '').trim()))) {
          fail('tools.' + id + '.methodByProfile.' + profile + ': пустые sources');
        }
        if (variant.basis == null && variant.sources == null) fail('tools.' + id + '.methodByProfile.' + profile + ': пустой вариант');
      }
    }
    if (rec.normFree) {
      if (!(registry.normFreeReasons || {})[rec.normFree]) fail('tools.' + id + ': неизвестная причина normFree');
      if (rec.references) fail('tools.' + id + ': norm-free инструмент не может иметь профильные ссылки');
    }
    if (rec.gap) {
      if (!rec.gap.topic || !topics[rec.gap.topic]) fail('tools.' + id + '.gap: тема отсутствует');
      if (!rec.gap.standard || !rec.gap.reason) fail('tools.' + id + '.gap: неполное описание');
    }
    if (rec.standardsDocs) {
      if (!sortedUnique(rec.standardsDocs)) fail('tools.' + id + '.standardsDocs: массив должен быть отсортирован без дублей');
      if (docIds) for (const docId of rec.standardsDocs) if (!docIds.has(docId)) fail('tools.' + id + ': неизвестный документ ' + docId);
    }
    if (rec.pue) {
      if (pueChapters) for (const c of rec.pue.chapters || []) if (!pueChapters.has(c)) fail('tools.' + id + '.pue: неизвестная глава ' + c);
      if (pueParagraphs) for (const p of rec.pue.paragraphs || []) if (!pueParagraphs.has(p)) fail('tools.' + id + '.pue: неизвестный пункт ' + p);
      if (pueTables) for (const t of rec.pue.tables || []) if (!pueTables.has(t)) fail('tools.' + id + '.pue: неизвестная таблица ' + t);
      if (pueTables) for (const t of rec.pue.implementedTables || []) {
        if (!pueTables.has(t)) fail('tools.' + id + '.pue.implementedTables: неизвестная таблица ' + t);
        if (!(rec.pue.tables || []).includes(t)) fail('tools.' + id + '.pue.implementedTables: таблица не входит в привязанные');
      }
      if (!pueTables) for (const t of rec.pue.implementedTables || []) {
        if (!(rec.pue.tables || []).includes(t)) fail('tools.' + id + '.pue.implementedTables: таблица не входит в привязанные');
      }
    }
    if (rec.pteep) {
      if (pteepChapters) for (const c of rec.pteep.chapters || []) if (!pteepChapters.has(c)) fail('tools.' + id + '.pteep: неизвестная глава ' + c);
      if (pteepParagraphs) for (const p of rec.pteep.paragraphs || []) if (!pteepParagraphs.has(p)) fail('tools.' + id + '.pteep: неизвестный пункт ' + p);
      if (pteepTables) for (const t of rec.pteep.tables || []) if (!pteepTables.has(t)) fail('tools.' + id + '.pteep: неизвестная таблица ' + t);
    }
    if (rec.numericGroups) {
      const known = registry.numericTableGroups || {};
      for (const group of rec.numericGroups) {
        if (!known[group]) fail('tools.' + id + '.numericGroups: неизвестная группа ' + group);
      }
    }
  }

  if (process.exitCode) return;

  const registryTarget = generatedModule('EANormativeRegistry', 'registry.json', registry);
  const tablesTarget = generatedModule('EANormativeTables', 'tables.json', tables);
  const standardsTarget = generatedModule('EANormativeStandards', 'standards', standards);
  const extraTablesTarget = generatedModule('EAExtraTablesData', 'legacy-extra-tables.json + standards', extraTables);
  const tablesDataTarget = JSON.stringify(tables, null, 2) + '\n';
  if (CHECK) {
    const currentRegistry = fs.existsSync(REGISTRY_TARGET) ? fs.readFileSync(REGISTRY_TARGET, 'utf8') : '';
    const currentTables = fs.existsSync(TABLES_TARGET) ? fs.readFileSync(TABLES_TARGET, 'utf8') : '';
    const currentStandards = fs.existsSync(STANDARDS_TARGET) ? fs.readFileSync(STANDARDS_TARGET, 'utf8') : '';
    const currentExtraTables = fs.existsSync(EXTRA_TABLES_TARGET) ? fs.readFileSync(EXTRA_TABLES_TARGET, 'utf8') : '';
    const currentTablesData = fs.existsSync(TABLES_DATA_TARGET) ? fs.readFileSync(TABLES_DATA_TARGET, 'utf8') : '';
    const currentAmpacityJson = fs.existsSync(IEC_AMPACITY_JSON_TARGET) ? fs.readFileSync(IEC_AMPACITY_JSON_TARGET, 'utf8') : '';
    const currentAmpacityJs = fs.existsSync(IEC_AMPACITY_JS_TARGET) ? fs.readFileSync(IEC_AMPACITY_JS_TARGET, 'utf8') : '';
    const currentCatalogJson = fs.existsSync(IEC_CATALOG_JSON_TARGET) ? fs.readFileSync(IEC_CATALOG_JSON_TARGET, 'utf8') : '';
    const currentCatalogJs = fs.existsSync(IEC_CATALOG_JS_TARGET) ? fs.readFileSync(IEC_CATALOG_JS_TARGET, 'utf8') : '';
    if (currentRegistry !== registryTarget) {
      fail('src/normative-registry.js устарел: выполните npm run normative:build');
      return;
    }
    if (currentTables !== tablesTarget) {
      fail('src/normative-tables.js устарел: выполните npm run normative:build');
      return;
    }
    if (currentStandards !== standardsTarget) {
      fail('src/normative-standards.js устарел: выполните npm run normative:build');
      return;
    }
    if (currentTablesData !== tablesDataTarget) {
      fail('data/normative/tables.json устарел: выполните npm run normative:build');
      return;
    }
    if (currentExtraTables !== extraTablesTarget) {
      fail('src/normative-extra-data.js устарел: выполните npm run normative:build');
      return;
    }
    if (currentAmpacityJson !== iec.ampacityJson) {
      fail('src/iec-ampacity-db.json устарел: выполните npm run normative:build');
      return;
    }
    if (currentAmpacityJs !== iec.ampacityJs) {
      fail('src/iec-ampacity-db.js устарел: выполните npm run normative:build');
      return;
    }
    if (currentCatalogJson !== iec.catalogJson) {
      fail('src/iec-installation-catalog.json устарел: выполните npm run normative:build');
      return;
    }
    if (currentCatalogJs !== iec.catalogJs) {
      fail('src/iec-installation-catalog.js устарел: выполните npm run normative:build');
      return;
    }
    console.log('Нормативный реестр: ' + Object.keys(registry.tools || {}).length + ' инструментов, '
      + tableIds.size + ' таблиц, ' + Object.keys(standards.profiles).length + ' профилей, '
      + Object.keys(standards.standards).length + ' стандартов, привязки согласованы — PASS');
    return;
  }
  fs.writeFileSync(REGISTRY_TARGET, registryTarget, 'utf8');
  fs.writeFileSync(TABLES_TARGET, tablesTarget, 'utf8');
  fs.writeFileSync(STANDARDS_TARGET, standardsTarget, 'utf8');
  fs.writeFileSync(TABLES_DATA_TARGET, tablesDataTarget, 'utf8');
  fs.writeFileSync(EXTRA_TABLES_TARGET, extraTablesTarget, 'utf8');
  fs.writeFileSync(IEC_AMPACITY_JSON_TARGET, iec.ampacityJson, 'utf8');
  fs.writeFileSync(IEC_AMPACITY_JS_TARGET, iec.ampacityJs, 'utf8');
  fs.writeFileSync(IEC_CATALOG_JSON_TARGET, iec.catalogJson, 'utf8');
  fs.writeFileSync(IEC_CATALOG_JS_TARGET, iec.catalogJs, 'utf8');
  console.log('written src/normative-registry.js', (registryTarget.length / 1024).toFixed(1) + ' KB');
  console.log('written src/normative-tables.js', (tablesTarget.length / 1024).toFixed(1) + ' KB');
  console.log('written src/normative-standards.js', (standardsTarget.length / 1024).toFixed(1) + ' KB');
  console.log('written data/normative/tables.json', (tablesDataTarget.length / 1024).toFixed(1) + ' KB');
  console.log('written src/normative-extra-data.js', (extraTablesTarget.length / 1024).toFixed(1) + ' KB');
  console.log('written src/iec-ampacity-db.json', (iec.ampacityJson.length / 1024).toFixed(1) + ' KB');
  console.log('written src/iec-installation-catalog.json', (iec.catalogJson.length / 1024).toFixed(1) + ' KB');
}

main();
