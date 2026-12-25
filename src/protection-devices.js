/* ElectroAssist — API базы аппаратов защиты.
 *
 * Собственная база программы (data/protection-devices/protection_devices_db.json).
 * Модуль не знает про DOM: читает EAProtectionDevicesData и отдаёт выборки и
 * строки результата в формате расчётов ([подпись, значение, единица, тон]).
 * Данные подключаются лениво (protection-devices-data.js) или передаются в load().
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAProtectionDevices = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';
  let state = null;

  const STATUS = {
    verified: {label: 'подтверждено', tone: 'ok', rank: 3},
    partially_verified: {label: 'подтверждено частично', tone: 'warn', rank: 2},
    not_confirmed: {label: 'не подтверждено', tone: 'bad', rank: 1},
    reference_only: {label: 'справочно', tone: 'warn', rank: 1},
    classification_only: {label: 'классификация', tone: 'warn', rank: 1},
    engineering_guideline: {label: 'инженерное правило', tone: 'warn', rank: 1},
    calculated: {label: 'расчёт по формуле', tone: 'ok', rank: 2},
    requires_verification: {label: 'требует проверки', tone: 'warn', rank: 1},
    transcribed: {label: 'перенесено из источника', tone: 'ok', rank: 3}
  };

  function num(value){ return typeof value === 'number' && isFinite(value) ? value : NaN; }
  function pos(value){ const x = num(value); return isFinite(x) && x > 0; }
  function fmt(value, digits){
    const x = num(value);
    if (!isFinite(x)) return '—';
    const d = digits == null ? 3 : digits;
    return String(Number(x.toFixed(d))).replace('.', ',');
  }
  function norm(value){
    return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function row(label, value, unit, tone){ return [label, value, unit == null ? '' : unit, tone || '']; }

  function load(data){
    if (!data) throw new Error('ProtectionDevices: данные не переданы');
    const catalogs = data.catalogs || {};
    const thermal = catalogs.thermal_relays || {};
    const ranges = thermal.ranges || [];
    const entries = [];
    const byRange = new Map();
    ranges.forEach(function(item){
      byRange.set(item.id, item);
      (item.models || []).forEach(function(entry){
        entries.push({
          rowId: item.id, minA: item.min_a, maxA: item.max_a,
          manufacturer: entry.manufacturer, model: entry.model,
          baseModel: entry.base_model || entry.model,
          status: entry.status, range: entry.range_a || null,
          rangeBasis: entry.range_basis || null, rowFit: entry.row_fit || null,
          note: entry.note || null, lifecycle: entry.lifecycle || null,
          replacements: entry.replacements || null,
          sourceKey: entry.source_key || null, verificationDate: entry.verification_date || null,
          evidence: entry.evidence || null, article: entry.catalog_article || null,
          trippingClass: entry.catalog_tripping_class || null,
          discontinuedDate: entry.discontinued_date || null
        });
      });
    });
    state = {
      data: data,
      reference: data.reference || {},
      thermal: thermal,
      ranges: ranges,
      byRange: byRange,
      entries: entries,
      mpcb: catalogs.mpcb || {},
      contactors: catalogs.contactors || {},
      coordination: catalogs.coordination_tables || {},
      vfd: data.variable_frequency_drives || {},
      peripherals: data.vfd_peripherals || {},
      gapClosure: data.gap_closure || {},
      summary: thermal.summary || {},
      mpcbSummary: (catalogs.mpcb || {}).summary || {}
    };
    return state;
  }

  function ensure(){
    if (state) return state;
    let data = root && root.EAProtectionDevicesData;
    if (!data && typeof require === 'function') {
      require('./protection-devices-data.js');
      data = root && root.EAProtectionDevicesData;
    }
    if (!data) throw new Error('ProtectionDevices: загрузите protection-devices-data.js');
    return load(data);
  }
  function loaded(){ return !!state; }
  function ready(){ return !!(root && root.EAProtectionDevicesData); }

  function info(){
    const s = ensure();
    return {
      schemaVersion: s.data.schema_version,
      module: s.data.module,
      ranges: s.ranges.length,
      entries: s.entries.length,
      uniqueModels: s.summary.unique_models_count || null,
      statuses: s.summary.statuses || null,
      rowFit: s.summary.row_fit_summary || null,
      sources: (s.thermal.sources || []).map(function(item){ return item.key; }),
      mpcb: {families: (s.mpcb.families || []).length, ranges: (s.mpcb.ranges || []).length},
      vfd: {
        voltageClasses: (s.vfd.voltage_classes || []).length,
        referenceRows: ((s.vfd.generic_selection_reference || {}).rows || []).length,
        families: ((s.vfd.manufacturer_catalogs || {}).families || []).length,
        catalogRows: ((s.vfd.manufacturer_catalogs || {}).catalog_ranges || []).length
      },
      peripherals: {
        brakeResistors: ((s.peripherals.brake_resistors || {}).total_rows) || 0,
        chokesAndFilters: ((s.peripherals.chokes_and_filters || {}).total_rows) || 0,
        totalRows: (((s.peripherals.brake_resistors || {}).total_rows) || 0) + (((s.peripherals.chokes_and_filters || {}).total_rows) || 0),
        accessories: buildAccessories().length
      }
    };
  }

  function statusMeta(status){
    const key = String(status || '');
    return STATUS[key] || {label: key || 'статус не указан', tone: 'warn', rank: 0};
  }
  function statusLabel(status){ return statusMeta(status).label; }

  /* -------------------------------------------------------- тепловые реле */

  function relayEntries(){ return ensure().entries.slice(); }

  function relayRows(){
    const s = ensure();
    return s.ranges.map(function(item){
      return {
        id: item.id, minA: item.min_a, maxA: item.max_a,
        powerKw: item.approx_power_380_kw, tripClass: item.trip_classes || [],
        models: item.models_by_manufacturer || {}
      };
    });
  }

  function selectRelays(currentA, options){
    const s = ensure();
    const o = options || {};
    if (!pos(currentA)) return {ok: false, error: 'Номинальный ток двигателя должен быть больше нуля', candidates: []};
    const factor = o.factor == null ? 1.05 : num(o.factor);
    if (!isFinite(factor) || factor < 1 || factor > 1.3) return {ok: false, error: 'Коэффициент уставки должен быть в пределах 1,0…1,3', candidates: []};
    const mode = o.status == null ? 'verified' : String(o.status);
    const allow = mode === 'all' ? ['verified', 'partially_verified', 'not_confirmed']
      : mode === 'partially_verified' ? ['verified', 'partially_verified']
      : mode === 'verified' ? ['verified'] : null;
    if (!allow) return {ok: false, error: 'Неизвестный фильтр статуса: допустимо verified, partially_verified или all', candidates: []};
    const mfr = o.manufacturer == null || o.manufacturer === 'all' ? null : String(o.manufacturer);
    const setting = Math.round(currentA * factor * 1000) / 1000;
    const row = s.ranges.find(function(item){ return currentA >= item.min_a && currentA <= item.max_a; }) || null;
    const found = s.entries.filter(function(entry){
      if (!entry.range || allow.indexOf(entry.status) < 0) return false;
      if (mfr && entry.manufacturer !== mfr) return false;
      return entry.range[0] <= setting && entry.range[1] >= setting;
    }).map(function(entry){ return Object.assign({}, entry, {covers: 'setting', width: entry.range[1] - entry.range[0]}); });
    const loose = s.entries.filter(function(entry){
      if (!entry.range || allow.indexOf(entry.status) < 0) return false;
      if (mfr && entry.manufacturer !== mfr) return false;
      if (entry.range[0] <= setting && entry.range[1] >= setting) return false;
      return entry.range[0] <= currentA && entry.range[1] >= currentA;
    }).map(function(entry){ return Object.assign({}, entry, {covers: 'current', width: entry.range[1] - entry.range[0]}); });
    const sorted = found.concat(loose).sort(function(a, b){
      const ra = statusMeta(a.status).rank, rb = statusMeta(b.status).rank;
      if (ra !== rb) return rb - ra;
      const da = a.lifecycle === 'discontinued' ? 1 : 0, db = b.lifecycle === 'discontinued' ? 1 : 0;
      if (da !== db) return da - db;
      if (a.covers !== b.covers) return a.covers === 'setting' ? -1 : 1;
      if (a.width !== b.width) return a.width - b.width;
      return (a.manufacturer + a.model).localeCompare(b.manufacturer + b.model, 'ru');
    });
    /* limit: 0 или null означает «без ограничения» — нужно для окна «Показать ещё». */
    const rawLimit = o.limit == null ? 5 : Number(o.limit);
    const limit = rawLimit === 0 ? Infinity : Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 5);
    const candidates = Number.isFinite(limit) ? sorted.slice(0, limit) : sorted;
    return {ok: true, current: currentA, factor: factor, setting: setting, row: row, candidates: candidates,
      total: found.length + loose.length, exact: found.length};
  }

  function relayResultRows(currentA, options){
    const o = options || {};
    const result = selectRelays(currentA, o);
    if (!result.ok) return [row('Ошибка ввода', result.error, '', 'bad')];
    const rows = [
      row('Ток двигателя', currentA, 'А'),
      row('Требуемая уставка ' + fmt(result.factor, 2) + '·Iном', result.setting, 'А'),
      row('Строка матрицы', result.row ? result.row.id + ' А' : 'вне диапазонов матрицы', '', result.row ? '' : 'warn'),
      row('Найдено моделей', result.total, '')
    ];
    if (!result.candidates.length){
      rows.push(row('Подбор', 'в каталогах нет записи с подтверждённым диапазоном для этой уставки', '', 'warn'));
      rows.push(row('Что делать', 'проверьте ток шильдика, класс расцепления и диапазон по паспорту конкретного реле', '', 'warn'));
      return rows;
    }
    result.candidates.forEach(function(entry, index){
      const meta = statusMeta(entry.status);
      const range = fmt(entry.range[0], 3) + '…' + fmt(entry.range[1], 3) + ' А';
      const suffix = entry.covers === 'setting' ? '' : ' (диапазон покрывает только Iном)';
      const life = entry.lifecycle === 'discontinued' ? ' · снято с производства' : '';
      const article = entry.article ? ' · арт. ' + entry.article : '';
      rows.push(row('Вариант ' + (index + 1) + ': ' + entry.model,
        range + ' · ' + meta.label + life + article + suffix, '', meta.tone));
    });
    const best = result.candidates[0];
    rows.push(row('Статус данных', statusLabel(best.status) + (best.sourceKey ? ' · источник ' + best.sourceKey : ''), '', statusMeta(best.status).tone));
    if (best.note) rows.push(row('Примечание к записи', best.note, '', 'warn'));
    rows.push(row('Проверка', 'диапазон уставки и класс расцепления сверить с паспортом выбранного реле', '', 'warn'));
    const all = selectRelays(currentA, Object.assign({}, o, {limit: 0}));
    const mode = o.status == null ? 'verified' : String(o.status);
    const allow = mode === 'all' ? ['verified', 'partially_verified', 'not_confirmed']
      : mode === 'partially_verified' ? ['verified', 'partially_verified'] : ['verified'];
    const mfr = o.manufacturer == null || o.manufacturer === 'all' ? null : String(o.manufacturer);
    const eligible = relayEntries().filter(function(entry){
      if (!entry.range || allow.indexOf(entry.status) < 0) return false;
      if (mfr && entry.manufacturer !== mfr) return false;
      return true;
    });
    const covering = all.candidates.filter(function(entry){ return entry.covers === 'setting'; });
    const narrowest = covering.slice().sort(function(a, b){ return a.width - b.width; })[0] || null;
    const below = eligible.filter(function(entry){ return entry.range[1] < result.setting; });
    const nearestBelow = below.slice().sort(function(a, b){
      return (b.range[1] - a.range[1]) || (a.range[0] - b.range[0]);
    }).slice(0, 3);
    rows.push(row('Минимальная ширина диапазона уставки', narrowest
      ? fmt(narrowest.range[0], 3) + '…' + fmt(narrowest.range[1], 3) + ' А (' + fmt(narrowest.width, 3) + ' А, ' + narrowest.model + ')'
      : 'нет модели, покрывающей требуемую уставку', '', narrowest ? 'ok' : 'warn'));
    rows.push(row('Отклонённые меньшие диапазоны', below.length
      ? below.length + ' моделей с верхней границей диапазона ниже уставки ' + fmt(result.setting, 3) + ' А; ближайшие: ' + nearestBelow.map(function(entry){
          return entry.model + ' ' + fmt(entry.range[0], 3) + '…' + fmt(entry.range[1], 3) + ' А';
        }).join('; ')
      : 'нет моделей с диапазоном ниже требуемой уставки', ''));
    const bestRange = fmt(best.range[0], 3) + '…' + fmt(best.range[1], 3) + ' А';
    rows.push(row('Причина выбора диапазона и модели',
      'Требуемая уставка ' + fmt(result.factor, 2) + '·Iном = ' + fmt(result.setting, 3) + ' А. '
      + 'Подходящие записи: ' + result.exact + ' с диапазоном, включающим уставку, и ' + (result.total - result.exact) + ' только с диапазоном, включающим Iном. '
      + 'Принята первая по сортировке модель ' + best.model + ' (' + bestRange + ')'
      + (best.covers === 'setting' ? '' : ', диапазон покрывает только Iном и не покрывает уставку') + '. '
      + 'Сортировка: статус подтверждения → не снято с производства → покрытие уставки → минимальная ширина диапазона.',
      '', best.covers === 'setting' ? 'ok' : 'warn'));
    return rows;
  }

  /* ------------------------------------------------------ автоматы и кривые */

  function mcb(){
    const ref = ensure().reference;
    const cb = ref.circuit_breakers || {};
    const section = cb.mcb || {};
    const curves = section.trip_curves_reference || {};
    const list = [];
    ['B', 'C', 'D', 'K', 'Z'].forEach(function(key){
      const item = curves[key];
      if (!item) return;
      const match = String(item.magnetic_trip_multiplier_in || '').match(/(\d+(?:[.,]\d+)?)\s*[–\-—]\s*(\d+(?:[.,]\d+)?)/);
      list.push({
        curve: key,
        min: match ? Number(match[1].replace(',', '.')) : null,
        max: match ? Number(match[2].replace(',', '.')) : null,
        load: item.typical_load || '',
        status: curves.data_status || null,
        sourceKey: curves.source_key || null
      });
    });
    return {
      poles: section.poles || [], ratedCurrents: section.rated_currents_in_a || [], curves: list,
      breakingCapacity: section.breaking_capacity_kn_reference || [],
      conventionalTripping: section.conventional_tripping_reference || null,
      rules: cb.selection_rules || [], dataStatus: section.data_status || null,
      standard: section.standard || null, applicabilityNotice: cb.applicability_notice || '',
      series: section.manufacturer_series || [],
      mccbSeries: (cb.mccb && cb.mccb.manufacturer_series) || [],
      acbSeries: (cb.mccb && cb.mccb.acb_series) || []
    };
  }

  function mcbCurvesFor(kp, margin){
    const x = num(kp), m = margin == null ? 1.2 : num(margin);
    if (!pos(x) || !pos(m)) return [];
    return mcb().curves.filter(function(curve){
      return curve.min != null && curve.min * m <= x && x <= curve.max;
    });
  }

  /* ------------------------------------------------------------------ УЗО */

  function rcd(){
    const ref = ensure().reference;
    const section = ref.residual_current || {};
    return {
      types: section.types || [],
      sensitivities: section.sensitivities_ma || [],
      rules: section.selection_rules || [],
      applications: section.application_examples || [],
      series: section.manufacturer_series || [],
      verification: section.manufacturer_verification || null
    };
  }

  function rcdSelect(options){
    const o = options || {};
    const current = String(o.currentType || 'ac');
    const purpose = String(o.purpose || 'people');
    if (['ac', 'pulsating', 'smooth'].indexOf(current) < 0) return {ok: false, error: 'Неизвестная форма дифференциального тока'};
    if (['people', 'fire', 'equipment'].indexOf(purpose) < 0) return {ok: false, error: 'Неизвестное назначение защиты'};
    const type = current === 'ac' ? 'AC' : current === 'pulsating' ? 'A' : 'B';
    const data = rcd();
    const verifiedTypes = [];
    ((data.verification && data.verification.sources) || []).forEach(function(source){
      (source.types || []).forEach(function(t){ if (verifiedTypes.indexOf(t) < 0) verifiedTypes.push(t); });
    });
    const sensitivity = purpose === 'people' ? 30 : purpose === 'fire' ? 300 : 300;
    const confirmed = type === 'B' ? false : verifiedTypes.some(function(t){ return t === type || t.indexOf(type) === 0; });
    return {ok: true, type: type, sensitivity: sensitivity, purpose: purpose, currentType: current,
      selectivity: !!o.selectivity, verifiedTypes: verifiedTypes, confirmed: confirmed};
  }

  function rcdResultRows(options){
    const result = rcdSelect(options);
    if (!result.ok) return [row('Ошибка ввода', result.error, '', 'bad')];
    const rows = [
      row('Уставка IΔn', result.sensitivity, 'мА', result.purpose === 'people' ? 'ok' : ''),
      row('Тип УЗО', result.type, '', result.confirmed ? 'ok' : 'warn'),
      row('Подтверждение типа каталогом', result.confirmed
        ? 'тип ' + result.type + ' подтверждён: ' + result.verifiedTypes.join(', ')
        : 'тип ' + result.type + ' в базе только описан, каталогом не подтверждён — сверьте с паспортом',
        '', result.confirmed ? 'ok' : 'warn'),
      row('Назначение', result.purpose === 'people' ? 'защита от поражения током' : result.purpose === 'fire' ? 'защита от возгорания из-за токов утечки' : 'защита оборудования', '')
    ];
    if (result.purpose === 'people') rows.push(row('Условие', 'для розеточных цепей до 20 А — не более 30 мА; для особых помещений — 10 мА', '', 'warn'));
    if (result.selectivity) rows.push(row('Селективность', 'верхнее УЗО: большее IΔn и/или выдержка времени (тип S)', '', ''));
    rows.push(row('Проверка', 'ток утечки цепи не более 1/3 IΔn; тип — по фактическому преобразователю нагрузки', '', 'warn'));
    const currentLabel = result.currentType === 'ac' ? 'синусоидальный переменный (AC)'
      : result.currentType === 'pulsating' ? 'пульсирующий постоянный (A)' : 'сглаженный постоянный (B)';
    const rejectedTypes = result.currentType === 'ac'
      ? 'типы A, F, B не требуются для синусоидального переменного тока'
      : result.currentType === 'pulsating'
        ? 'тип AC не подходит для пульсирующего постоянного тока'
        : 'типы AC и A не подходят для сглаженного постоянного тока';
    const purposeLabel = result.purpose === 'people' ? 'защита людей (уставка 30 мА; для особых помещений — 10 мА)'
      : result.purpose === 'fire' ? 'защита от возгорания из-за токов утечки (уставка 300 мА)'
      : 'защита оборудования (уставка 300 мА)';
    rows.push(row('Отклонённые типы по форме тока', rejectedTypes, ''));
    rows.push(row('Причина выбора типа и уставки',
      'Форма дифференциального тока: ' + currentLabel + ' → тип ' + result.type + '; ' + purposeLabel + '. '
      + (result.confirmed ? 'Тип ' + result.type + ' подтверждён каталогами: ' + result.verifiedTypes.join(', ') + '.'
        : 'Тип ' + result.type + ' каталогом не подтверждён — требуется сверка с паспортом.')
      + (result.selectivity ? ' Учтена селективность с вышестоящим УЗО.' : ''),
      '', result.confirmed ? 'ok' : 'warn'));
    return rows;
  }

  /* ----------------------------------------------------------------- УЗИП */

  function spd(){
    const ref = ensure().reference;
    const section = ref.surge_protective || {};
    return {
      types: section.types || [],
      parameters: section.key_parameters_reference || null,
      ranges: section.reference_ranges || null,
      rules: section.selection_rules || [],
      series: section.manufacturer_series || [],
      multipoleAssemblies: section.multipole_assemblies || []
    };
  }

  function spdTypeFor(exposure){
    const key = String(exposure || '');
    if (key === 'direct') return 'Type 1';
    if (key === 'distribution') return 'Type 2';
    if (key === 'terminal') return 'Type 3';
    return null;
  }

  /* ----------------------------------------------------- АЗД / MPCB (каталог) */

  function mpcb(){
    const s = ensure();
    const section = s.mpcb || {};
    return {
      families: section.families || [],
      ranges: section.ranges || [],
      rules: section.selection_rules || [],
      count: (section.ranges || []).length
    };
  }

  function parseRange(text){
    const match = String(text || '').replace(',', '.').match(/(\d+(?:\.\d+)?)\s*[–\-—]\s*(\d+(?:\.\d+)?)/);
    return match ? [Number(match[1]), Number(match[2])] : null;
  }

  function selectMpcb(currentA, options){
    const o = options || {};
    if (!pos(currentA)) return {ok: false, error: 'Ток двигателя должен быть больше нуля', candidates: []};
    const section = mpcb();
    const mfr = o.manufacturer == null || o.manufacturer === 'all' ? null : String(o.manufacturer);
    const icu = o.icu == null ? null : num(o.icu);
    if (icu != null && !(isFinite(icu) && icu >= 0)) return {ok: false, error: 'Отключающая способность должна быть неотрицательным числом', candidates: []};
    const candidates = section.ranges.filter(function(item){
      const range = parseRange(item.setting_range_a);
      if (!range) return false;
      if (mfr && item.manufacturer !== mfr) return false;
      return range[0] <= currentA && range[1] >= currentA;
    }).map(function(item){
      const range = parseRange(item.setting_range_a);
      return {
        manufacturer: item.manufacturer, series: item.series, model: item.model,
        range: range, tripClass: item.tripping_class, icu: item.icu_400v_ka == null ? null : item.icu_400v_ka,
        ics: item.ics_400v_ka == null ? null : item.ics_400v_ka,
        article: item.article || null,
        status: item.status || 'requires_verification', sourceKey: item.source_key || null
      };
    }).filter(function(item){ return icu == null || item.icu == null || item.icu >= icu; })
      .sort(function(a, b){
        if (a.range[1] - a.range[0] !== b.range[1] - b.range[0]) return (a.range[1] - a.range[0]) - (b.range[1] - b.range[0]);
        return (a.manufacturer + a.model).localeCompare(b.manufacturer + b.model, 'ru');
      });
    return {ok: true, current: currentA, candidates: candidates, total: candidates.length, icu: icu};
  }

  function mpcbResultRows(currentA, options){
    const o = options || {};
    const result = selectMpcb(currentA, o);
    if (!result.ok) return [row('Ошибка ввода', result.error, '', 'bad')];
    const rows = [row('Ток двигателя', currentA, 'А'), row('Найдено в каталоге', result.total, '')];
    if (!result.candidates.length){
      rows.push(row('Подбор', 'в каталоге нет аппарата с диапазоном, включающим этот ток', '', 'warn'));
      return rows;
    }
    result.candidates.slice(0, 5).forEach(function(item, index){
      const meta = statusMeta(item.status);
      rows.push(row('Вариант ' + (index + 1) + ': ' + item.model,
        item.manufacturer + ' ' + item.series + ', ' + fmt(item.range[0], 2) + '…' + fmt(item.range[1], 2) + ' А, класс ' + (item.tripClass || '—')
        + (item.icu == null ? ', Icu не указан' : ', Icu ' + item.icu + ' кА') + (item.article ? ', арт. ' + item.article : '') + ' · ' + meta.label,
        '', meta.tone));
    });
    if (o.icu != null) rows.push(row('Проверка Icu', 'отключающая способность не ниже ожидаемого тока КЗ ' + fmt(o.icu, 2) + ' кА', '', 'warn'));
    rows.push(row('Проверка', 'диапазон уставки и класс расцепления сверить с паспортом аппарата; пусковой ток — по таблице производителя', '', 'warn'));
    return rows;
  }

  function selectivity(){
    return ensure().reference.selectivity || {};
  }
  function coordinationGuidelines(){
    return ensure().reference.motor_starter_guidelines || {};
  }

  function contactors(){
    return ensure().contactors || {};
  }
  function selectContactors(currentA, options){
    const o = options || {};
    if (!pos(currentA)) return {ok: false, error: 'Ток двигателя должен быть больше нуля', candidates: [], total: 0};
    const section = contactors();
    let list = (section.items || []).filter(function(item){
      if (!(item.rated_current_ac3_a >= currentA)) return false;
      if (o.series && item.series !== o.series) return false;
      if (o.coilVoltage != null) {
        const v = num(o.coilVoltage);
        if (!(item.coil_voltages_v || []).some(function(x){ return num(x) === v; })) return false;
      }
      return true;
    }).sort(function(a, b){
      return a.rated_current_ac3_a - b.rated_current_ac3_a
        || String(a.series).localeCompare(String(b.series), 'ru')
        || String(a.model).localeCompare(String(b.model), 'ru');
    });
    const total = list.length;
    const rawLimit = o.limit == null ? 5 : Number(o.limit);
    const limit = rawLimit === 0 ? Infinity : Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 5);
    const candidates = Number.isFinite(limit) ? list.slice(0, limit) : list;
    return {ok: true, current: currentA, candidates: candidates, total: total};
  }
  function coordinationTables(filter){
    const section = ensure().coordination || {};
    const f = filter || {};
    return (section.tables || []).filter(function(t){
      if (f.id && t.id !== f.id) return false;
      if (f.starterType && t.starter_type !== f.starterType) return false;
      return true;
    }).map(function(t){ return Object.assign({}, t, {sourceKeys: [t.source_key || '']}); });
  }

  /* ------------------------------------------------------------ ЧРП / VFD */

  const VFD_VOLTAGE_FIELDS = {220: 'motor_current_a_220v', 380: 'motor_current_a_380v', 400: 'motor_current_a_400v', 690: 'motor_current_a_690v'};
  function vfdSection(){ return ensure().vfd || {}; }
  function vfdVoltageClasses(){ return (vfdSection().voltage_classes || []).slice(); }
  function vfdReferenceRows(options){
    const o = options || {};
    const voltageV = Number(o.voltageV != null ? o.voltageV : (o.voltage != null ? o.voltage : 400));
    const field = VFD_VOLTAGE_FIELDS[voltageV];
    if (!field) return [];
    const rows = ((vfdSection().generic_selection_reference || {}).rows) || [];
    return rows.map(function(row){
      return Object.assign({}, row, {voltageV: voltageV, current_a: row[field]});
    });
  }
  function vfdFamilies(){
    return (((vfdSection().manufacturer_catalogs || {}).families) || []).slice();
  }
  function vfdCatalogRows(){
    return (((vfdSection().manufacturer_catalogs || {}).catalog_ranges) || []).slice();
  }
  function vfdSources(){
    return (((vfdSection().manufacturer_catalogs || {}).sources) || []).slice();
  }
  function vfdCatalogRow(row){
    const v = row.verification || {};
    return Object.assign({}, row, {
      status: row.data_status || 'verified',
      sourceKey: row.source_key || v.source_key || null,
      verificationDate: v.verification_date || null,
      evidence: v.evidence || null
    });
  }
  function vfdVoltageClass(voltageV){
    const v = Number(voltageV);
    if (!isFinite(v)) return null;
    if (v === 380 || v === 400) return '3~380/400';
    if (v === 220 || v === 230) return '220';
    return String(v);
  }
  function vfdVoltageMatch(rowVoltage, voltageV){
    const target = vfdVoltageClass(voltageV);
    if (!target) return false;
    return vfdVoltageClass(rowVoltage) === target;
  }
  function selectVfdCatalog(options){
    const o = options || {};
    const rows = vfdCatalogRows().map(vfdCatalogRow);
    const status = o.status == null ? 'verified' : String(o.status);
    const voltage = o.voltageV != null ? Number(o.voltageV) : null;
    const minCurrent = num(o.minCurrent != null ? o.minCurrent : o.currentA);
    const powerMin = num(o.powerMin), powerMax = num(o.powerMax);
    const q = norm(o.query);
    const manufacturer = norm(o.manufacturer);
    const series = norm(o.series);
    const list = rows.filter(function(row){
      if (status !== 'all' && row.status !== status) return false;
      if (voltage != null && !vfdVoltageMatch(row.supply_voltage_v, voltage)) return false;
      if (manufacturer && norm(row.manufacturer) !== manufacturer) return false;
      if (series && norm(row.series) !== series) return false;
      if (isFinite(minCurrent) && minCurrent > 0 && !(row.rated_output_current_a >= minCurrent - 1e-9)) return false;
      if (isFinite(powerMin) && powerMin > 0 && !(row.rated_power_kw >= powerMin - 1e-9)) return false;
      if (isFinite(powerMax) && powerMax > 0 && !(row.rated_power_kw <= powerMax + 1e-9)) return false;
      if (q) {
        const hay = norm([row.manufacturer, row.series, row.model, row.article, row.overload_mode, row.rated_power_kw, row.rated_output_current_a, row.supply_voltage_v].join(' '));
        if (!q.split(' ').filter(Boolean).every(function(part){ return hay.indexOf(part) >= 0; })) return false;
      }
      return true;
    }).sort(function(a, b){
      return Number(a.supply_voltage_v) - Number(b.supply_voltage_v)
        || Number(a.rated_power_kw) - Number(b.rated_power_kw)
        || Number(a.rated_output_current_a) - Number(b.rated_output_current_a)
        || String(a.manufacturer).localeCompare(String(b.manufacturer), 'ru')
        || String(a.overload_mode).localeCompare(String(b.overload_mode), 'ru');
    });
    return {ok: true, candidates: list, total: list.length, totalAll: rows.length};
  }
  function selectVfd(powerKw, options){
    const o = options || {};
    const S = num(powerKw);
    if (!isFinite(S) || S < 0.18 || S > 500) return {ok: false, error: 'Мощность ЧРП должна быть в диапазоне 0,18…500 кВт'};
    const voltageV = o.voltageV != null ? Number(o.voltageV) : 400;
    if (!VFD_VOLTAGE_FIELDS[voltageV]) return {ok: false, error: 'Напряжение сети должно быть 220, 380, 400 или 690 В'};
    const factor = o.factor != null ? num(o.factor) : 1.05;
    if (!(factor >= 1 && factor <= 1.3)) return {ok: false, error: 'Коэффициент запаса должен быть от 1,0 до 1,3'};
    const givenCurrent = o.currentA != null ? num(o.currentA) : NaN;
    if (o.currentA != null && !(givenCurrent > 0)) return {ok: false, error: 'Ток двигателя должен быть больше нуля'};
    const refRows = vfdReferenceRows({voltageV: voltageV});
    const ref = refRows.find(function(row){ return Math.abs(row.rated_power_kw - S) < 1e-9; })
      || refRows.find(function(row){ return row.rated_power_kw >= S; })
      || refRows[refRows.length - 1] || null;
    const motorCurrent = isFinite(givenCurrent) && givenCurrent > 0 ? givenCurrent : (ref ? ref.current_a : NaN);
    if (!isFinite(motorCurrent) || motorCurrent <= 0) return {ok: false, error: 'Нет расчётной строки для заданной мощности и напряжения'};
    const requiredCurrent = motorCurrent * factor;
    const catalog = selectVfdCatalog({
      voltageV: voltageV, minCurrent: requiredCurrent,
      manufacturer: o.manufacturer, series: o.series, status: o.status || 'verified'
    });
    return {
      ok: true, powerKw: S, referencePowerKw: ref ? ref.rated_power_kw : null, voltageV: voltageV,
      factor: factor, motorCurrentA: motorCurrent, requiredCurrentA: requiredCurrent,
      referenceRow: ref, candidates: catalog.candidates, total: catalog.total, catalogTotal: catalog.totalAll,
      currentSource: isFinite(givenCurrent) && givenCurrent > 0 ? 'motor_current_input' : 'reference_table',
      note: 'Расчётный ток ориентировочный (cos φ и КПД — инженерные допущения); подбор вести по каталогу привода с проверкой перегрузочного режима, дерейтинга и входной защиты.'
    };
  }
  function vfdResultRows(powerKw, options){
    const res = selectVfd(powerKw, options);
    if (!res.ok) return [['Ошибка ввода', res.error, '', 'bad']];
    const rows = [
      ['Мощность двигателя / ЧРП', res.powerKw, 'кВт'],
      ['Напряжение сети', res.voltageV, 'В'],
      ['Ориентировочный ток двигателя', res.motorCurrentA, 'А'],
      ['Коэффициент запаса k_I', res.factor, ''],
      ['Требуемый выходной ток ЧРП', res.requiredCurrentA, 'А', 'warn'],
      ['Подтверждённые позиции каталога', res.total ? (res.total + ' из ' + res.catalogTotal + ' по каталогу') : 'нет позиций с требуемым током и напряжением', '', res.total ? 'ok' : 'warn']
    ];
    if (res.total) {
      res.candidates.slice(0, 3).forEach(function(c, i){
        rows.push(['Каталог ' + (i + 1) + ': ' + c.manufacturer + ' ' + c.series, c.model + ' · ' + c.rated_power_kw + ' кВт · ' + c.rated_output_current_a + ' А · ' + c.supply_voltage_v + ' В · ' + c.overload_mode + (c.article ? ' · ' + c.article : ''), '', 'ok']);
      });
    }
    rows.push(['Ограничение', res.note, '', 'warn']);
    return rows;
  }
  function vfdDerating(){ return (vfdSection().derating_reference || {}).items || []; }

  /* ------------------------------------------ периферия ЧРП (v3.7.0) */

  let accessoriesCache = null;
  let accessoriesCacheSource = null;
  function vfdPeripheralSection(){ return ensure().peripherals || {}; }
  function vfdPeripherals(){ return vfdPeripheralSection(); }
  function vfdPeripheralMeta(row, group, extra){
    return Object.assign({
      group: group,
      sourceKey: row.source_key || null,
      status: row.data_status || 'verified',
      verificationDate: row.verification_date || null,
      evidence: row.evidence || null,
      raw: row
    }, extra || {});
  }
  function buildAccessories(){
    const sec = vfdPeripheralSection();
    if (accessoriesCacheSource === sec && accessoriesCache) return accessoriesCache;
    const out = [];
    const br = sec.brake_resistors || {};
    const cf = sec.chokes_and_filters || {};
    const rowsOf = (obj) => (obj && Array.isArray(obj.rows)) ? obj.rows : [];
    // KEB BR (RU)
    rowsOf(br.keb_br_ru).forEach(function(row, i){
      out.push(vfdPeripheralMeta(row, 'KEB BR (RU)', {
        id: 'keb_br_ru:' + i, layer: 'brakes', kind: 'brake_resistor', kindLabel: 'Тормозной резистор',
        manufacturer: 'KEB', series: row.series ? ('BR ' + row.series) : 'BR', model: row.article || ('BR #' + (i + 1)),
        article: row.article, resistance_ohm: row.resistance_ohm, continuous_power_w: row.continuous_power_w,
        pulse_power_w: row.pulse_power_w, drive_power_kw: row.drive_power_kw, modules_qty: row.modules_qty,
        voltage: row.supply_class || (row.working_voltage_vdc ? row.working_voltage_vdc + ' В DC' : ''),
        weight_kg: row.weight_kg, dimensions_mm: row.dimensions_mm, max_temp_c: row.max_temp_c
      }));
    });
    // KEB OHM-A/B (EN)
    rowsOf(br.keb_ohm_ab_en).forEach(function(row, i){
      out.push(vfdPeripheralMeta(row, 'KEB OHM-A/B', {
        id: 'keb_ohm_ab_en:' + i, layer: 'brakes', kind: 'brake_resistor', kindLabel: 'Тормозной резистор',
        manufacturer: 'KEB', series: row.housing || 'OHM-A/B', model: row.part_no || ('OHM #' + (i + 1)),
        article: row.part_no, resistance_ohm: row.resistance_ohm, continuous_power_w: row.continuous_power_w,
        pulse_power_w: row.pulse_power_w, voltage: row.voltage_class || ''
      }));
    });
    // INSTART LCI — подбор тормозных резисторов
    rowsOf(br.selection_instart_lci).forEach(function(row, i){
      const pw = row.resulting_power_kw != null ? num(row.resulting_power_kw) : NaN;
      out.push(vfdPeripheralMeta(row, 'INSTART LCI', {
        id: 'instart_brake:' + i, layer: 'brakes', kind: 'brake_selection', kindLabel: 'Подбор резисторов (привод)',
        manufacturer: 'INSTART', series: 'LCI', model: row.drive_model, drive_model: row.drive_model,
        duty: row.duty, braking_module: row.braking_module, resistance_ohm: row.resulting_resistance_ohm,
        continuous_power_w: isFinite(pw) ? pw * 1000 : null,
        resistor_qty: row.resistor_qty, resistor_ohm_each: row.resistor_ohm_each, resistor_kw_each: row.resistor_kw_each,
        application: row.application, note: row.resulting_power_kw_note || null
      }));
    });
    // ОВЕН ПЧВ — подбор тормозных резисторов
    rowsOf(br.selection_oven_pchv).forEach(function(row, i){
      out.push(vfdPeripheralMeta(row, 'ОВЕН ПЧВ (табл. 7.6)', {
        id: 'owen_brake:' + i, layer: 'brakes', kind: 'brake_selection', kindLabel: 'Подбор резисторов (привод)',
        manufacturer: 'ОВЕН', series: 'ПЧВ', model: row.drive_model, drive_model: row.drive_model,
        rb1_400ohm_200w_qty: row.rb1_400ohm_200w_qty, rb1_80ohm_1kw_qty: row.rb1_80ohm_1kw_qty,
        light_braking_rb3: row.light_braking_rb3, heavy_braking_rb4: row.heavy_braking_rb4,
        resistance_ohm: null, continuous_power_w: null
      }));
    });
    // INSTART LCI — дроссели и ЭМС-фильтры + индуктивности
    const ind = {};
    rowsOf(cf.instart_lci_inductance).forEach(function(row){
      if (row.line_choke_model) ind[row.line_choke_model] = row.line_inductance_mh;
      if (row.motor_choke_model) ind[row.motor_choke_model] = row.motor_inductance_mh;
    });
    rowsOf(cf.instart_lci_selection).forEach(function(row, i){
      if (row.line_choke_model) out.push(vfdPeripheralMeta(row, 'INSTART LCI', {
        id: 'instart_line:' + i, layer: 'filters', kind: 'line_reactor', kindLabel: 'Сетевой дроссель',
        manufacturer: 'INSTART', series: 'LCI', model: row.line_choke_model, inductance_mh: ind[row.line_choke_model] != null ? ind[row.line_choke_model] : null
      }));
      if (row.motor_choke_model) out.push(vfdPeripheralMeta(row, 'INSTART LCI', {
        id: 'instart_motor:' + i, layer: 'filters', kind: 'motor_reactor', kindLabel: 'Моторный дроссель',
        manufacturer: 'INSTART', series: 'LCI', model: row.motor_choke_model, inductance_mh: ind[row.motor_choke_model] != null ? ind[row.motor_choke_model] : null
      }));
      if (row.emc_filter_model) out.push(vfdPeripheralMeta(row, 'INSTART LCI', {
        id: 'instart_emc:' + i, layer: 'filters', kind: 'emc_filter', kindLabel: 'ЭМС-фильтр',
        manufacturer: 'INSTART', series: 'LCI', model: row.emc_filter_model
      }));
    });
    // ОВЕН ПЧВ — реакторы
    rowsOf(cf.oven_pchv_reactors).forEach(function(row, i){
      if (row.line_reactor) out.push(vfdPeripheralMeta(row, 'ОВЕН ПЧВ (табл. 7.7)', {
        id: 'owen_line:' + i, layer: 'filters', kind: 'line_reactor', kindLabel: 'Сетевой реактор',
        manufacturer: 'ОВЕН', series: 'РСО/РСТ', model: row.line_reactor, budget_model: row.line_reactor_budget,
        drive_model: row.drive_model, supply: row.supply
      }));
      if (row.motor_reactor) out.push(vfdPeripheralMeta(row, 'ОВЕН ПЧВ (табл. 7.7)', {
        id: 'owen_motor:' + i, layer: 'filters', kind: 'motor_reactor', kindLabel: 'Моторный реактор',
        manufacturer: 'ОВЕН', series: 'РМО/РМТ', model: row.motor_reactor, budget_model: row.motor_reactor_budget,
        drive_model: row.drive_model, supply: row.supply
      }));
    });
    // Schaffner — синус-фильтры
    rowsOf(cf.schaffner_sine_filters).forEach(function(row, i){
      out.push(vfdPeripheralMeta(row, 'Schaffner FN5040/5045', {
        id: 'schaffner_sine:' + i, layer: 'filters', kind: 'sine_filter', kindLabel: 'Синус-фильтр',
        manufacturer: 'Schaffner', series: row.series || 'FN 5040/5045', model: row.model,
        rated_current_a: row.rated_current_a_45c_50hz, rated_current_a_100hz: row.rated_current_a_45c_100hz,
        typical_drive_kw: row.typical_drive_kw, inductance_mh: row.nominal_inductance_mh,
        capacitance_uf: row.nominal_capacitance_uf, capacitance_connection: row.capacitance_connection,
        min_switching_freq_khz: row.min_switching_freq_khz, power_loss_w: row.typical_power_loss_w, weight_kg: row.weight_kg
      }));
    });
    // TDK/EPCOS — ЭМС-фильтры
    rowsOf(cf.tdk_emc_filters).forEach(function(row, i){
      out.push(vfdPeripheralMeta(row, 'TDK B84143A*R000', {
        id: 'tdk_emc:' + i, layer: 'filters', kind: 'emc_filter', kindLabel: 'ЭМС-фильтр',
        manufacturer: 'TDK/EPCOS', series: 'B84143A', model: row.ordering_code,
        rated_current_a: row.rated_current_a, voltage_ac: row.rated_voltage_vac,
        leakage_current_ma: row.leakage_current_ma, typical_resistance_mohm: row.typical_resistance_mohm,
        terminal_cross_section_mm2: row.terminal_cross_section_mm2, weight_kg: row.approx_weight_kg
      }));
    });
    accessoriesCache = out;
    accessoriesCacheSource = sec;
    return out;
  }
  function vfdAccessories(){ return buildAccessories().slice(); }
  function vfdAccessoryHay(item){
    return norm([item.layer, item.kind, item.kindLabel, item.manufacturer, item.series, item.model, item.article,
      item.drive_model, item.group, item.supply, item.voltage, item.duty, item.light_braking_rb3, item.heavy_braking_rb4,
      item.sourceKey].filter(function(x){ return x !== null && x !== undefined && x !== ''; }).join(' '));
  }
  function selectVfdAccessories(options){
    const o = options || {};
    const layer = o.layer === 'filters' ? 'filters' : (o.layer === 'brakes' ? 'brakes' : null);
    const kind = o.kind ? String(o.kind) : '';
    const manufacturer = norm(o.manufacturer);
    const query = norm(o.query);
    const currentMin = num(o.currentMin);
    const powerMin = num(o.powerMin);
    const resistanceMin = num(o.resistanceMin);
    const list = buildAccessories().filter(function(item){
      if (layer && item.layer !== layer) return false;
      if (kind && item.kind !== kind) return false;
      if (manufacturer && norm(item.manufacturer).indexOf(manufacturer) < 0) return false;
      if (isFinite(currentMin) && currentMin > 0 && !(item.rated_current_a >= currentMin - 1e-9)) return false;
      if (isFinite(powerMin) && powerMin > 0) {
        const p = item.continuous_power_w;
        if (!(p >= powerMin * 1000 - 1e-9)) return false;
      }
      if (isFinite(resistanceMin) && resistanceMin > 0 && !(item.resistance_ohm >= resistanceMin - 1e-9)) return false;
      if (query) {
        const hay = vfdAccessoryHay(item);
        if (!query.split(' ').filter(Boolean).every(function(part){ return hay.indexOf(part) >= 0; })) return false;
      }
      return true;
    }).sort(function(a, b){
      return String(a.layer).localeCompare(String(b.layer))
        || String(a.kind).localeCompare(String(b.kind))
        || String(a.manufacturer).localeCompare(String(b.manufacturer), 'ru')
        || String(a.series).localeCompare(String(b.series), 'ru')
        || Number(a.resistance_ohm || 0) - Number(b.resistance_ohm || 0)
        || String(a.model).localeCompare(String(b.model), 'ru');
    });
    return {ok: true, items: list, total: list.length, all: buildAccessories().length};
  }
  function vfdAccessoryKinds(layer){
    const l = layer === 'filters' ? 'filters' : 'brakes';
    const out = [];
    buildAccessories().forEach(function(item){
      if (item.layer === l && out.indexOf(item.kindLabel) < 0) out.push(item.kindLabel);
    });
    return out;
  }
  function gapClosure(){ return ensure().gapClosure || {}; }
  function thermalRelayAdditions(){ return ensure().thermal && ensure().thermal.additional_series ? ensure().thermal.additional_series : {}; }

  /* ------------------------------------------------------------ предохранители */

  function fuses(){
    const ref = ensure().reference;
    const section = ref.fuses || {};
    return {
      classes: section.classes || [], formFactors: section.form_factors || [],
      nhRows: section.nh_gg_reference_rows || [], nhAmRows: section.nh_am_series || [], rules: section.selection_rules || [],
      nhGGAmRows: section.nh_gG_aM_reference_rows || [], cylindricalRows: section.cylindrical_fuse_reference_rows || [],
      nhSizesDetailed: section.nh_sizes_detailed || [], amTable: !!section.am_table,
      nhAmTableReference: section.nh_am_table_reference || null,
      structure: section.iec_60269_structure || null,
      dataStatus: section.data_status || null, scope: section.scope || '',
      normativeBasis: section.normative_basis || []
    };
  }

  function fuseCableCheck(ib, inNominal, iz){
    const a = num(ib), b = num(inNominal), c = num(iz);
    if (!pos(a) || !pos(b) || !pos(c)) return {ok: false, error: 'Ток нагрузки, номинал вставки и допустимый ток кабеля должны быть больше нуля'};
    return {ok: true, passed: a <= b && b <= c, ib: a, in: b, iz: c};
  }

  function standards(){
    const ref = ensure().data.normative_references || {};
    return (ref.standards || []).concat(ref.installation_rules || []);
  }

  function search(query){
    const s = ensure();
    const q = norm(query);
    if (!q) return [];
    const parts = q.split(' ');
    return s.entries.filter(function(entry){
      const hay = norm([entry.model, entry.baseModel, entry.manufacturer, entry.rowId].join(' '));
      return parts.every(function(part){ return hay.indexOf(part) >= 0; });
    }).slice(0, 50);
  }

  return {
    load, loaded, ready, info, statusMeta, statusLabel, statuses: STATUS,
    relayEntries, relayRows, selectRelays, relayResultRows,
    mcb, mcbCurvesFor, rcd, rcdSelect, rcdResultRows, spd, spdTypeFor,
    mpcb, selectMpcb, mpcbResultRows, fuses, fuseCableCheck,
    vfdVoltageClasses, vfdReferenceRows, vfdFamilies, vfdCatalogRows, vfdCatalogRow, vfdSources,
    selectVfdCatalog, selectVfd, vfdResultRows, vfdDerating,
    vfdPeripherals, vfdAccessories, selectVfdAccessories, vfdAccessoryKinds, gapClosure, thermalRelayAdditions,
    selectivity, coordinationGuidelines, contactors, selectContactors, coordinationTables,
    standards, search, fmt
  };
});
