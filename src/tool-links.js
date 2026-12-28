/* Связанные расчёты: общий механизм переноса исходных данных между инструментами.
 * Правило описывает, из какого инструмента и в какой можно перейти, какие поля
 * подставить и какое пояснение показать пользователю в целевом расчёте.
 * В transfer передаются (values, context), где context.resultRows — строки
 * текущего результата, если правилу нужно взять из них выбранное сечение и т. п. */
(function(root, factory){
  'use strict';
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAToolLinks = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const rules = [];
  const LD = typeof require === 'function' ? require('./lighting-data.js') : (root && root.EALightingData);
  const fmt = (value, digits) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return String(value == null ? '' : value);
    const d = digits == null ? 3 : digits;
    if (root && root.EAFormat && typeof root.EAFormat.number === 'function') return root.EAFormat.number(n, d);
    return n.toLocaleString('ru-RU', {maximumFractionDigits: d});
  };
  function pick(values, keys){
    const out = {};
    for (const key of keys) if (values && values[key] !== undefined && values[key] !== null && values[key] !== '') out[key] = values[key];
    return out;
  }
  function findRow(rows, pattern){
    if (!Array.isArray(rows)) return null;
    for (const row of rows) if (Array.isArray(row) && pattern.test(String(row[0] || ''))) return row;
    return null;
  }
  function rowNumber(rows, pattern){
    const row = findRow(rows, pattern);
    if (!row) return null;
    const n = Number(String(row[1]).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  function validPositive(value){ const n = Number(value); return Number.isFinite(n) && n > 0 ? n : null; }
  function validNonNegative(value){ const n = Number(value); return Number.isFinite(n) && n >= 0 ? n : null; }
  function roundTo(value, digits){
    const n = Number(value);
    return Number.isFinite(n) ? Number(n.toFixed(digits)) : value;
  }
  function resultLimitationItems(rows){
    const out = [], seen = new Set();
    const add = (code, text) => {
      const message = String(text || '').trim(), id = String(code || '') + '|' + message;
      if (!message || seen.has(id)) return;
      seen.add(id); out.push({ code: String(code || ''), text: message });
    };
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!Array.isArray(row)) continue;
      const meta = row[4];
      if (!meta || typeof meta !== 'object' || meta.kind !== 'limitation') continue;
      if (Array.isArray(meta.structuredLimitations) && meta.structuredLimitations.length) {
        for (const item of meta.structuredLimitations) if (item) add(item.code, item.text);
      } else if (meta.code) add(meta.code, meta.limitationText || row[1] || '');
      else add('', meta.limitationText || row[1] || '');
    }
    return out;
  }
  function resultLimitations(rows){
    return resultLimitationItems(rows).map(item => item.text);
  }
  const LIMITATIONS_HANDLED_BY_TARGET = {
    loop: new Set(['protection.mcb.loop_check', 'protection.mcb.icu_check', 'protection.mcb.selectivity_check', 'protection.mcb.i2t_check'])
  };
  function mappedInsulation(value){
    const s = String(value || '').toLowerCase();
    return s === 'pvc' || s === 'xlpe' ? s : null;
  }
  function commonLine(values, extras){
    const keys = ['U','ph','mat','L','cos','du','insul','xkm'];
    const out = pick(values, keys);
    if (values && values.insul === 'custom') { if (values.condT !== undefined) out.condT = values.condT; }
    else if (values && values.condT !== undefined) out.condT = values.condT;
    for (const key of extras || []) if (values && values[key] !== undefined && values[key] !== null && values[key] !== '') out[key] = values[key];
    return out;
  }

  function register(rule){
    if (!rule || typeof rule.from !== 'string' || typeof rule.to !== 'string' || typeof rule.transfer !== 'function') return false;
    rules.push(rule);
    return true;
  }

  function forSource(fromId, values, context){
    const out = [];
    const ctx = context || {};
    for (const rule of rules) {
      if (rule.from !== fromId) continue;
      let payload = null;
      try { payload = rule.transfer(values || {}, ctx); } catch (error) { payload = null; }
      if (!payload) continue;
      const prefill = payload.values && typeof payload.values === 'object' ? payload.values : payload;
      const transferred = Array.isArray(payload.transferred) ? payload.transferred.slice() : Object.keys(prefill || {});
      const attention = Array.from(new Set([...(Array.isArray(payload.attention) ? payload.attention : []), ...(Array.isArray(rule.attention) ? rule.attention : [])]));
      const handled = LIMITATIONS_HANDLED_BY_TARGET[rule.to] || new Set();
      const sourceItems = resultLimitationItems(ctx.resultRows).filter(item => !handled.has(item.code));
      const payloadItems = Array.isArray(payload.limitationItems) ? payload.limitationItems : [];
      const allItems = [...payloadItems, ...sourceItems].filter(item => item && !handled.has(String(item.code || '')));
      const limitations = Array.from(new Set([...(Array.isArray(payload.limitations) ? payload.limitations : []), ...allItems.map(item => String(item.text || '').trim()).filter(Boolean)]));
      out.push({
        to: rule.to,
        label: payload.label || rule.label || 'Открыть расчёт',
        note: typeof payload.note === 'string' ? payload.note : (rule.note || ''),
        prefill,
        transferred,
        attention,
        assumptions: Array.isArray(payload.assumptions) ? payload.assumptions.slice() : [],
        limitations
      });
    }
    return out;
  }

  /* Мощность 1ф/3ф → Распределение нагрузки по фазам и перекос.
   * Равные напряжения фаз, cosφ и равные токи L1–L3 даются как стартовая точка:
   * пользователь сразу видит, какие фактические значения по фазам нужно заменить. */
  function powerToPhase(values){
    const v = values || {};
    const ph = Number(v.ph);
    if (ph !== 3) return null;
    const mode = String(v.mode || 'ui');
    const U = Number(v.U);
    const cos = Number(v.cos);
    const N = v.N === undefined || v.N === '' ? 1 : Number(v.N);
    if (!Number.isFinite(U) || U <= 0 || !Number.isFinite(cos) || cos <= 0 || cos > 1) return null;
    if (!Number.isFinite(N) || !Number.isInteger(N) || N < 1) return null;
    const uk = String(v.Ukind || 'line');
    if (!['line', 'phase'].includes(uk)) return null;
    let unitCurrent = 0;
    if (mode === 'ui') {
      unitCurrent = Number(v.I);
      if (!Number.isFinite(unitCurrent) || unitCurrent < 0) return null;
    } else if (mode === 'p') {
      const P = Number(v.P);
      if (!Number.isFinite(P) || P < 0) return null;
      const S = P / cos;
      unitCurrent = uk === 'line' ? S * 1000 / (Math.sqrt(3) * U) : S * 1000 / (3 * U);
    } else return null;
    const totalCurrent = roundTo(unitCurrent * N, 2);
    const Uph = roundTo(uk === 'line' ? U / Math.sqrt(3) : U, 2);
    const currentNote = mode === 'p' ? 'ток рассчитан по активной мощности P и cosφ' : (N > 1 ? `ток умножен на количество потребителей N = ${N}` : 'ток взят из расчёта мощности');
    return {
      label: 'Проверить перекос фаз',
      note: `Подставлены Uф = ${fmt(Uph, 2)} В, cosφ = ${fmt(cos, 3)} и равные токи L1–L3 = ${fmt(totalCurrent, 2)} А (${currentNote}) как стартовая точка. Замените напряжения и токи на фактические значения по фазам.`,
      values: {
        utype: 'phase',
        Uph,
        U1: Uph, U2: Uph, U3: Uph,
        I1: totalCurrent, I2: totalCurrent, I3: totalCurrent,
        cos1: cos, cos2: cos, cos3: cos
      },
      attention: ['Uph', 'U1', 'U2', 'U3', 'I1', 'I2', 'I3']
    };
  }

  /* Комплексный подбор кабеля → проверка согласования с защитой / автомат / петля. */
  function cableSizingBase(values){
    const v = values || {};
    const I = validNonNegative(v.I);
    if (I === null) return null;
    return {v, I};
  }
  function quickToCableSizing(values){
    const v = values || {};
    const P = validPositive(v.P), U = validPositive(v.U), L = validPositive(v.L), ph = Number(v.ph);
    const cos = ph === 0 ? 1 : Number(v.cos);
    if (P === null || U === null || L === null || ![0, 1, 3].includes(ph) || !Number.isFinite(cos) || cos <= 0 || cos > 1) return null;
    const I = P * 1000 / (ph === 3 ? Math.sqrt(3) * U * cos : U * cos);
    const out = {I, U, ph: ph === 3 ? '3' : '1', cos, L};
    if (['cu', 'al'].includes(String(v.mat))) out.mat = String(v.mat);
    const ins = mappedInsulation(v.insul);
    if (ins) out.insulation = ins === 'xlpe' ? 'XLPE' : ins === 'pvc' ? 'PVC' : ins.toUpperCase();
    if (ph === 0) out.currentType = 'dc';
    const kt = Number(v.kt);
    const manualKt = Number.isFinite(kt) && kt > 0 && Math.abs(kt - 1) > 1e-9 ? kt : null;
    if (manualKt !== null) out.kother = manualKt;
    const attention = ['install', 'normMethod', 'du'];
    if (manualKt !== null) attention.push('kother');
    const ktNote = manualKt !== null
      ? ` Ручная поправка на температуру kт = ${fmt(manualKt, 3)} перенесена в «Прочий коэффициент пользователя» (kother); сверьте её с фактической температурой и применимой таблицей, чтобы не применить поправку дважды.`
      : '';
    return {
      label: 'Уточнить в комплексном подборе кабеля',
      note: `Перенесены расчётный ток I = ${fmt(I, 2)} А, напряжение U = ${fmt(U, 2)} В, длина L = ${fmt(L, 2)} м, cosφ и материал/изоляция. Быстрый расчёт предполагает одиночный кабель в воздухе без группировки; здесь задайте фактический способ прокладки, число нагруженных жил, поправки, ток КЗ и требуемое ΔU.${ktNote}`,
      values: out,
      attention
    };
  }
  function cableSizingToProtect(values, context){
    const base = cableSizingBase(values);
    if (!base) return null;
    const v = base.v;
    const out = {Ib: base.I};
    if (v.t !== undefined && Number.isFinite(Number(v.t))) out.t = Number(v.t);
    if (v.k !== undefined && Number.isFinite(Number(v.k))) out.k = Number(v.k);
    const IkKA = validPositive(v.Ik);
    if (IkKA !== null) { out.Isc = IkKA * 1000; out.Ik = IkKA * 1000; }
    if (['cu','al'].includes(String(v.mat))) out.mat = String(v.mat);
    const ins = mappedInsulation(v.insulation);
    if (ins) out.insul = ins;
    if (['air','tray','pipe','ground'].includes(String(v.install))) out.install = String(v.install);
    else {
      const method = String(v.normMethod || v.method || '');
      const mappedInstall = /^pue-ground-|^(?:D1|D2)$/.test(method) ? 'ground'
        : /^pue-tray-|^(?:E|F)$/.test(method) ? 'tray'
        : /^pue-air-|^C$/.test(method) ? 'air'
        : /^pue-wire-|^B[12]?$/.test(method) ? 'pipe' : '';
      if (mappedInstall) out.install = mappedInstall;
    }
    if ([2,3,4].includes(Number(v.loaded))) out.cores = Number(v.loaded);
    const S = rowNumber(context && context.resultRows, /^Минимальное сечение по расчёту/);
    if (S !== null && S > 0) out.S = S;
    const Iz = rowNumber(context && context.resultRows, /^Допустимый ток после коэффициентов и параллельных жил/);
    if (Iz !== null && Iz > 0) out.Iz = Iz;
    const note = `Перенесены расчётный ток Ib = ${fmt(base.I, 2)} А${S ? `, сечение S = ${fmt(S, 2)} мм²` : ''}${Iz ? `, допустимый ток Iz = ${fmt(Iz, 2)} А` : ''} и параметры кабеля.${Iz ? ' Переданный Iz используется как приоритетный; при его очистке будет взята консервативная таблица профиля.' : ''} Проверьте номинал защиты In, Icu и допустимый ток Iz по выбранному аппарату и таблице.`;
    return {label: 'Проверить согласование с защитой', note, values: out};
  }
  function cableSizingToMcb(values, context){
    const base = cableSizingBase(values);
    if (!base) return null;
    const v = base.v;
    const out = {I: base.I};
    if (['cu','al'].includes(String(v.mat))) out.mat = String(v.mat);
    const S = rowNumber(context && context.resultRows, /^Минимальное сечение по расчёту/);
    if (S !== null && S > 0) out.S = S;
    const Iz = rowNumber(context && context.resultRows, /^Допустимый ток после коэффициентов и параллельных жил/);
    if (Iz !== null && Iz > 0) out.Iz = Iz;
    const conditions = [];
    const method = v.normMethod || v.install || v.method;
    if (method) conditions.push(`прокладка ${method}`);
    if (v.insulation) conditions.push(`изоляция ${v.insulation}`);
    if (v.loaded) conditions.push(`нагруженных жил ${v.loaded}`);
    if (v.ambientC !== undefined && v.ambientC !== '') conditions.push(`температура ${fmt(v.ambientC, 1)} °C`);
    if (v.group !== undefined && v.group !== '') conditions.push(`группировка ${fmt(v.group, 1)}`);
    if (v.parallel !== undefined && v.parallel !== '') conditions.push(`параллельных ${fmt(v.parallel, 1)}`);
    if (v.pueSoilRho !== undefined && String(method || '').startsWith('pue-ground')) conditions.push(`грунт ${fmt(v.pueSoilRho, 0)} см·К/Вт`);
    if (conditions.length) out.izConditions = conditions.join(', ');
    const note = `Перенесены ток нагрузки I = ${fmt(base.I, 2)} А${S ? `, сечение S = ${fmt(S, 2)} мм²` : ''}${Iz ? `, допустимый ток Iz = ${fmt(Iz, 2)} А` : ''}. ${Iz ? 'Перенесённый Iz используется как исходное значение и имеет приоритет над табличной оценкой; при очистке поля будет взята консервативная таблица профиля. ' : ''}Проверьте пусковой коэффициент kp.`;
    return {label: 'Подобрать автомат', note, values: out};
  }
  function cableSizingToLoop(values){
    const v = values || {};
    const U = validPositive(v.U);
    if (U === null) return null;
    const ph = Number(v.ph);
    if (ph === 1 && String(v.currentType || 'ac') === 'dc') return null;
    const Uph = ph === 3 ? U / Math.sqrt(3) : U;
    if (!Number.isFinite(Uph) || Uph <= 0) return null;
    return {
      label: 'Проверить петлю фаза–ноль',
      note: `Перенесено фазное напряжение Uф = ${fmt(Uph, 2)} В. Сопротивление петли Z и номинал автомата In задайте по измерению и выбранному аппарату; кривую отсечки выберите в целевом расчёте.`,
      values: {U: Uph}
    };
  }

  function mcbToLoop(values, context){
    const v = values || {};
    const rows = Array.isArray(context && context.resultRows) ? context.resultRows : [];
    const In = rowNumber(rows, /^Номинал автомата$/);
    if (In === null || In <= 0) return null;
    const curveRow = rows.find(row => Array.isArray(row) && String(row[0]) === 'Кривая');
    const curve = curveRow ? String(curveRow[1] || '').trim() : '';
    const curveN = {B: 5, C: 10, D: 20, K: 14, Z: 3}[curve] || null;
    const out = {In};
    if (curveN !== null) out.n = curveN;
    for (const key of ['deviceMaker', 'deviceModel', 'deviceNote', 'Icu', 'IkMax']) {
      const value = v[key];
      if (value !== undefined && value !== null && value !== '' && !(typeof value === 'number' && Number.isNaN(value))) out[key] = value;
    }
    if (v.breakType === 'icn') out.breakType = 'icn';
    const hasPassport = ['deviceMaker', 'deviceModel', 'deviceNote', 'Icu', 'IkMax'].some(key => out[key] !== undefined);
    return {
      label: 'Проверить петлю фаза–ноль',
      note: `Перенесены номинал автомата In = ${fmt(In, 2)} А${curveN !== null ? ` и верхняя граница кривой ${curve} (${curveN}·Iном)` : ''}.${hasPassport ? ' Перенесены паспортные данные проверяемого аппарата.' : ''} Выберите тип проверяемой петли (L–PE/L–PEN для защиты) и введите измеренное сопротивление петли Z — по нему будет проверено условие мгновенного отключения. Ток КЗ в петле относится к рассматриваемой точке и не равен току КЗ у защиты для термической проверки кабеля.`,
      values: out
    };
  }

  /* Кабельный кластер: кабель по автомату ↔ по сечению ↔ по падению напряжения. */
  function breakerToWire(values, context){
    const v = values || {};
    if (validPositive(v.In) === null) return null;
    const out = commonLine(v, ['temp','group','install']);
    const S = rowNumber(context && context.resultRows, /^Предварительное сечение/);
    if (S !== null && S > 0) out.S = S;
    const note = `Перенесены U, сеть, материал, длина, cosφ, ΔU и параметры трассы${S ? `; предварительное сечение S = ${fmt(S, 2)} мм² взято из результата` : ''}. Проверьте сечение по допустимому току и падению напряжения.`;
    return {label: 'Проверить по заданному сечению', note, values: out};
  }
  function breakerToDrop(values, context){
    const v = values || {};
    const In = validPositive(v.In);
    if (In === null) return null;
    const out = commonLine(v, []);
    delete out.condT;
    out.I = In;
    if (v.condT !== undefined) out.T = v.condT;
    const S = rowNumber(context && context.resultRows, /^Предварительное сечение/);
    if (S !== null && S > 0) out.S = S;
    const note = `Перенесены параметры линии и предварительное сечение${S ? ` S = ${fmt(S, 2)} мм²` : ''}; в качестве расчётного тока I подставлен номинал автомата In = ${fmt(In, 2)} А. Проверьте фактический ток нагрузки.`;
    return {label: 'Проверить падение напряжения', note, values: out, attention: ['I']};
  }
  function wireToDrop(values){
    const v = values || {};
    const out = commonLine(v, []);
    delete out.condT;
    if (v.condT !== undefined) out.T = v.condT;
    const section = validPositive(v.S);
    if (section !== null) out.S = section;
    return {
      label: 'Проверить падение напряжения',
      note: 'Перенесены сечение, материал, напряжение, длина, cosφ, ΔU и параметры изоляции. Расчётный ток нагрузки I не переносится — задайте его по фактической нагрузке.',
      values: out
    };
  }
  function dropToWire(values){
    const v = values || {};
    if (validPositive(v.S) === null) return null;
    const out = commonLine(v, []);
    if (v.T !== undefined) out.condT = v.T;
    out.S = Number(v.S);
    return {
      label: 'Проверить допустимый ток и автомат',
      note: 'Перенесены сечение S, материал, напряжение, длина, cosφ, ΔU и параметры изоляции. Проверьте допустимый ток кабеля и предварительный автомат по таблице.',
      values: out
    };
  }
  function dropToBreaker(values){
    const v = values || {};
    const I = validPositive(v.I);
    if (I === null) return null;
    const out = commonLine(v, []);
    out.In = I;
    return {
      label: 'Открыть подбор кабеля по автомату',
      note: `Перенесены параметры линии; номинал автомата In подставлен равным расчётному току I = ${fmt(I, 2)} А. Замените In на фактический номинал автомата, если он отличается.`,
      values: out,
      attention: ['In']
    };
  }
  function wireToBreaker(values, context){
    const v = values || {};
    if (validPositive(v.S) === null) return null;
    const out = commonLine(v, ['temp','group','install']);
    const In = rowNumber(context && context.resultRows, /^Автомат: предварительный верхний номинал/);
    if (In !== null && In > 0) out.In = In;
    return {
      label: 'Открыть подбор кабеля по автомату',
      note: `Перенесены сечение S = ${fmt(v.S, 2)} мм² и параметры линии${In !== null ? `; предварительный номинал автомата In = ${fmt(In, 2)} А взят из результата` : '. Номинал автомата In задайте по нагрузке и защите'}.`,
      values: out,
      attention: In !== null ? ['In'] : []
    };
  }

  /* Моторный кластер: ток/мощность двигателя → подбор двигателя, пускателя,
   * теплового реле и MPCB; подобранный двигатель → ЧРП; ЧРП → обвязка ЧРП. */
  function motorShaftPower(v, ctx){
    const fromRows = rowNumber(ctx && ctx.resultRows, /^Мощность на валу/);
    if (fromRows !== null) return fromRows;
    const mode = String(v.mode || 'shaft');
    if (mode === 'shaft') return validNonNegative(v.P);
    if (mode === 'input' && validPositive(v.eta) !== null) return validNonNegative(v.P) !== null ? Number(v.P) * Number(v.eta) : null;
    return null;
  }
  function motorCurrent(v, ctx){
    const fromRows = rowNumber(ctx && ctx.resultRows, /^Расчётный ток/);
    if (fromRows !== null) return fromRows;
    if (String(v.mode || '') === 'current') return validNonNegative(v.I);
    return null;
  }
  function motorAcValues(v){
    const ph = Number(v.ph);
    if (![1,3].includes(ph)) return null;
    const out = {ph};
    const U = validPositive(v.U); if (U !== null) out.U = U;
    if (v.cos !== undefined && Number(v.cos) > 0 && Number(v.cos) <= 1) out.cos = Number(v.cos);
    if (v.eta !== undefined && Number(v.eta) > 0 && Number(v.eta) <= 1) out.eta = Number(v.eta);
    return out;
  }
  function motorToSelect(values, context){
    const v = values || {};
    const ac = motorAcValues(v); if (!ac) return null;
    const P = motorShaftPower(v, context); if (P === null || P <= 0) return null;
    const out = Object.assign({Pload: P}, ac);
    return {
      label: 'Подобрать двигатель по нагрузке',
      note: `Перенесены мощность на валу P₂ = ${fmt(P, 3)} кВт, напряжение, число фаз, cosφ и КПД; проверьте коэффициент запаса/режим и выберите двигатель по каталогу изготовителя.`,
      values: out
    };
  }
  function motorToStarter(values, context){
    const v = values || {};
    const ac = motorAcValues(v); if (!ac) return null;
    const mode = String(v.mode || 'shaft');
    if (mode === 'current') {
      const I = motorCurrent(v, context); if (I === null || I <= 0) return null;
      return {
        label: 'Подобрать пускатель и тепловое реле',
        note: `Подставлен ток двигателя I = ${fmt(I, 2)} А, напряжение и число фаз; проверьте категорию AC-3, число пусков и напряжение катушки.`,
        values: Object.assign({mode: 'current', I}, ac)
      };
    }
    const P = motorShaftPower(v, context); if (P === null || P <= 0) return null;
    return {
      label: 'Подобрать пускатель и тепловое реле',
      note: `Перенесены мощность на валу P₂ = ${fmt(P, 3)} кВт, напряжение, число фаз, cosφ и КПД; проверьте категорию AC-3, число пусков и напряжение катушки.`,
      values: Object.assign({mode: 'power', P}, ac)
    };
  }
  function motorToRelay(values, context){
    const v = values || {};
    const I = motorCurrent(v, context);
    if (I === null || I <= 0) return null;
    return {
      label: 'Подобрать тепловое реле',
      note: `Подставлен расчётный ток двигателя I = ${fmt(I, 2)} А; проверьте коэффициент запаса уставки, производителя и класс срабатывания.`,
      values: {I}
    };
  }
  function motorToMpcb(values, context){
    const v = values || {};
    const I = motorCurrent(v, context);
    if (I === null || I <= 0) return null;
    return {
      label: 'Подобрать MPCB',
      note: `Подставлен расчётный ток двигателя I = ${fmt(I, 2)} А; проверьте пусковой множитель, число пусков, Icu и защиту от потери фазы.`,
      values: {I}
    };
  }
  function motorSelectToVfd(values, context){
    const v = values || {};
    const P = rowNumber(context && context.resultRows, /^Ближайшая стандартная мощность не ниже расчётной/);
    if (P === null || P <= 0) return null;
    const poles = Number(v.poles), f = validPositive(v.f);
    const out = {Pn: P};
    if (f !== null) out.fn = f;
    if (Number.isFinite(poles) && poles > 0 && Number.isInteger(poles / 2)) {
      out.p = poles / 2;
      if (f !== null) out.nn = Math.round(120 * f / poles * 0.98);
    }
    return {
      label: 'Открыть расчёт ЧРП',
      note: `Перенесены номинальная мощность двигателя Pн = ${fmt(P, 3)} кВт${f !== null ? `, частота ${fmt(f, 0)} Гц` : ''}${out.p ? `, число пар полюсов p = ${out.p}` : ''}. Обороты nн — ориентир 0,98·nсинх; проверьте по шильдику и задайте рабочую частоту.`,
      values: out,
      attention: out.nn ? ['nn'] : []
    };
  }
  function vfdToReactor(values, context){
    const v = values || {};
    const out = {};
    const P = validPositive(v.Pn); if (P !== null) out.motorP = P;
    const f = validPositive(v.fn); if (f !== null) out.motorF = f;
    return {
      label: 'Рассчитать дроссель и фильтры ЧРП',
      note: 'Перенесены номинальная мощность и частота двигателя. Линейное напряжение, ток ЧРП и длину кабеля проверьте по паспорту преобразователя и трассе.',
      values: out
    };
  }
  function vfdToFilter(values){
    const v = values || {};
    return {
      label: 'Проверить сетевой/моторный фильтр ЧРП',
      note: 'Прямых полей для переноса из расчёта ЧРП нет: задайте номинальный ток ЧРП, длину моторного кабеля, частоту ШИМ и категорию ЭМС по проекту.',
      values: {}
    };
  }
  function vfdToBrake(values, context){
    const v = values || {};
    const n1 = rowNumber(context && context.resultRows, /^Обороты под нагрузкой/);
    if (n1 === null || n1 <= 0) return null;
    return {
      label: 'Подобрать тормозной резистор',
      note: `Перенесены обороты двигателя под нагрузкой n1 = ${fmt(n1, 0)} об/мин как начальная скорость торможения; задайте момент инерции, время торможения и параметры DC-шины по паспорту ЧРП.`,
      values: {n1}
    };
  }
  function reactorToFilter(values){
    const v = values || {};
    const out = {};
    const I = validPositive(v.I); if (I !== null) out.I = I;
    const cable = validNonNegative(v.cable); if (cable !== null) out.L = cable;
    const pwm = validPositive(v.pwm); if (pwm !== null) out.carrier = pwm;
    return {
      label: 'Проверить фильтр ЧРП',
      note: 'Перенесены расчётный ток ЧРП, длина моторного кабеля и частота ШИМ; проверьте номинальный ток фильтра, категорию ЭМС и тип фильтра.',
      values: out
    };
  }
  function filterToReactor(values){
    const v = values || {};
    const out = {};
    const I = validPositive(v.I); if (I !== null) out.I = I;
    const L = validNonNegative(v.L); if (L !== null) out.cable = L;
    const carrier = validPositive(v.carrier); if (carrier !== null) out.pwm = carrier;
    return {
      label: 'Рассчитать дроссель/фильтры ЧРП',
      note: 'Перенесены номинальный ток ЧРП, длина моторного кабеля и частота ШИМ; проверьте линейное напряжение, тип дросселя/фильтра и параметры двигателя.',
      values: out
    };
  }

  /* УЗИП: подбор → проверка и обратно. */
  function spdToCheck(values){
    const v = values || {};
    const out = {};
    for (const key of ['Uc','Up','Uw','In','system','mode','wire','dist']) if (v[key] !== undefined && v[key] !== '') out[key] = v[key];
    return {
      label: 'Проверить параметры УЗИП',
      note: 'Перенесены Uc, Up, Uw, In, система заземления, вид подключения, длина выводов и расстояние. Проверьте Umax сети, категорию перенапряжений, требуемый разрядный ток и вид защищаемой линии.',
      values: out
    };
  }
  function checkToSpd(values){
    const v = values || {};
    if (String(v.kind || 'power') === 'signal') return null;
    const out = {};
    for (const key of ['Uc','Up','Uw','In','system','mode','wire','dist']) if (v[key] !== undefined && v[key] !== '') out[key] = v[key];
    const voltageMap = {'120/208': 120, '230/400': 230, '277/480': 277, '400/690': 400, '1000': 1000};
    const mappedU = voltageMap[String(v.sysVoltage || '')];
    if (mappedU !== undefined) out.U = mappedU;
    return {
      label: 'Подобрать УЗИП по параметрам',
      note: 'Перенесены Uc, Up, Uw, In, система заземления, вид подключения, длина выводов и расстояние. Проверьте число фаз, номинальное напряжение, тип УЗИП, место установки и воздействие молнии.',
      values: out
    };
  }

  /* Освещение → мощность/кабель/автомат и LED-лента → мощность/падение напряжения. */
  function lightingLoadData(values){
    const v = values || {};
    const n = Number(v.n), P = Number(v.P), cos = Number(v.cos), U = Number(v.U), ph = Number(v.ph), reserve = Number(v.reserve);
    if (!Number.isInteger(n) || n < 1 || ![P,cos,U,reserve].every(Number.isFinite) || P <= 0 || cos <= 0 || cos > 1 || U <= 0 || ![1,3].includes(ph) || reserve < 0 || reserve > 100) return null;
    const Ptotal = n * P / 1000, S = Ptotal / cos, k = ph === 3 ? Math.sqrt(3) : 1, I = S * 1000 / (k * U), Ir = I * (1 + reserve / 100);
    return {n, P, cos, U, ph, reserve, Ptotal, S, I, Ir};
  }
  function lightingLoadToPower(values){
    const d = lightingLoadData(values); if (!d) return null;
    return {
      label: 'Проверить мощность в расчёте 1ф/3ф',
      note: `Перенесены напряжение U = ${fmt(d.U, 0)} В, число фаз, cosφ = ${fmt(d.cos, 3)} и расчётный ток нагрузки I = ${fmt(d.I, 2)} А (без запаса ${fmt(d.reserve, 0)} %). Проверьте P, Q, S и при необходимости измените cosφ.`,
      values: {mode: 'ui', ph: d.ph, U: d.U, I: d.I, cos: d.cos}
    };
  }
  function lightingLoadToCable(values){
    const d = lightingLoadData(values); if (!d) return null;
    return {
      label: 'Подобрать кабель и проверить ΔU',
      note: `Перенесены расчётный ток с запасом I = ${fmt(d.Ir, 2)} А, U = ${fmt(d.U, 0)} В, число фаз и cosφ. Задайте длину линии, способ прокладки и материал жилы; проверьте падение напряжения и нормативный Iz.`,
      values: {I: d.Ir, U: d.U, ph: String(d.ph), cos: d.cos}
    };
  }
  function lightingLoadToMcb(values){
    const d = lightingLoadData(values); if (!d) return null;
    return {
      label: 'Подобрать автомат защиты',
      note: `Перенесён расчётный ток с запасом I = ${fmt(d.Ir, 2)} А. Задайте допустимый ток кабеля Iz, сечение и материал жилы; проверьте пусковой коэффициент и кривую автомата.`,
      values: {I: d.Ir}
    };
  }
  function ledStripData(values){
    const v = values || {};
    const L = Number(v.L), w = Number(v.w), U = Number(v.U), reserve = Number(v.reserve), eta = Number(v.eta), Uac = Number(v.Uac), cos = Number(v.cos), Lseg = Number(v.Lseg);
    if (![L,w,U,reserve,eta,Uac,cos,Lseg].every(Number.isFinite) || L <= 0 || w <= 0 || U <= 0 || reserve < 0 || reserve > 100 || eta <= 0 || eta > 1 || Uac <= 0 || cos <= 0 || cos > 1 || Lseg <= 0) return null;
    const Pstrip = L * w, Ppsu = Pstrip * (1 + reserve / 100), Istrip = Pstrip / U;
    return {L,w,U,reserve,eta,Uac,cos,Lseg,Pstrip,Ppsu,Istrip};
  }
  function ledStripToPower(values){
    const d = ledStripData(values); if (!d) return null;
    return {
      label: 'Проверить мощность и ток в расчёте 1ф/3ф',
      note: `Перенесены напряжение ленты U = ${fmt(d.U, 1)} В и ток ленты по стороне DC I = ${fmt(d.Istrip, 2)} А как постоянный ток; проверьте мощность и ток блока питания.`,
      values: {mode: 'ui', ph: 0, U: d.U, I: d.Istrip, cos: 1}
    };
  }
  function ledStripToCableDrop(values){
    const d = ledStripData(values); if (!d) return null;
    return {
      label: 'Проверить падение напряжения на подводе',
      note: `Перенесены напряжение ленты U = ${fmt(d.U, 1)} В, ток ленты I = ${fmt(d.Istrip, 2)} А и постоянный ток. Задайте длину и сечение подводящего проводника; проверьте ΔU до ленты.`,
      values: {I: d.Istrip, U: d.U, ph: 0, cos: 1}
    };
  }
  function lightingFluxData(values){
    const v = values || {};
    if (!LD) return null;
    const roomId = String(v.room || 'custom'), sizing = String(v.sizing || 'area'), etaMode = String(v.etaMode || 'manual'), lampId = String(v.lamp || 'custom');
    if (roomId !== 'custom' && !LD.room(roomId)) return null;
    if (!['area','room'].includes(sizing) || !['manual','table'].includes(etaMode)) return null;
    if (lampId !== 'custom' && !LD.LUMINAIRE_BY_ID[lampId]) return null;
    const roomInfo = roomId === 'custom' ? null : LD.room(roomId);
    const E = roomInfo ? roomInfo.E : Number(v.E);
    let S, index = null;
    if (sizing === 'area') S = Number(v.S);
    else {
      const L = Number(v.L), W = Number(v.W), H = Number(v.H), hp = Number(v.hp);
      if (![L,W,H,hp].every(Number.isFinite) || L <= 0 || W <= 0 || H <= 0 || hp < 0 || hp >= H) return null;
      S = L * W; index = S / ((H - hp) * (L + W));
    }
    const MF = Number(v.MF), z = Number(v.z);
    if (![E,S,MF,z].every(Number.isFinite) || E <= 0 || S <= 0 || MF <= 0 || MF > 1 || z <= 0) return null;
    let eta;
    if (etaMode === 'manual') eta = Number(v.eta);
    else {
      if (index === null) return null;
      eta = LD.utilization(String(v.lumType || ''), String(v.refl || ''), index);
    }
    if (!(eta > 0) || eta > 1) return null;
    let F, Pl;
    if (lampId === 'custom') { F = Number(v.F); Pl = Number(v.Pl); }
    else { const lamp = LD.LUMINAIRE_BY_ID[lampId]; F = lamp.F; Pl = lamp.Pl; }
    const Nset = Number(v.Nset);
    if (![F,Pl].every(Number.isFinite) || F <= 0 || Pl < 0 || !Number.isInteger(Nset) || Nset < 0) return null;
    const Nrec = Math.max(1, Math.ceil((E * S * z / (eta * MF)) / F - 1e-9)), Nuse = Nset > 0 ? Nset : Nrec;
    return {E,S,MF,z,F,eta,Pl,Nrec,Nuse};
  }
  function lightingFluxToLoad(values){
    const d = lightingFluxData(values); if (!d) return null;
    return {
      label: 'Посчитать нагрузку этих светильников',
      note: `Перенесены количество светильников N = ${d.Nuse} шт. и мощность одного светильника P = ${fmt(d.Pl, 1)} Вт. Проверьте напряжение, число фаз и cosφ группы.`,
      values: {n: d.Nuse, P: d.Pl}
    };
  }
  function lightingFluxToProtect(values){
    const d = lightingFluxData(values); if (!d) return null;
    return {
      label: 'Подобрать автомат и УЗО для этих светильников',
      note: `Перенесены количество светильников N = ${d.Nuse} шт. и мощность одного светильника P = ${fmt(d.Pl, 1)} Вт. Задайте напряжение, cosφ и паспортный ток утечки драйверов.`,
      values: {n: d.Nuse, P: d.Pl}
    };
  }
  function lightingNormToFlux(values){
    const room = LD && LD.room(String((values || {}).room || ''));
    if (!room) return null;
    return {
      label: 'Перейти к расчёту освещённости помещения',
      note: `Перенесён тип помещения «${room.label}» с нормируемой освещённостью E = ${room.E} лк. Задайте площадь или размеры помещения, MF, z и параметры светильника.`,
      values: {room: room.id}
    };
  }
  function lightingNormToPoint(values){
    const room = LD && LD.room(String((values || {}).room || ''));
    if (!room) return null;
    return {
      label: 'Проверить освещённость в точке',
      note: `Перенесена требуемая освещённость E = ${room.E} лк для помещения «${room.label}». Введите силу света Iα, высоту h и расстояние r до расчётной точки.`,
      values: {Ereq: room.E}
    };
  }
  function luminaireCheckToFlux(values){
    const v = values || {};
    const Fl = Number(v.Fl), P = Number(v.P);
    if (![Fl,P].every(Number.isFinite) || Fl <= 0 || P < 0) return null;
    return {
      label: 'Перейти к расчёту освещённости помещения',
      note: `Перенесены световой поток светильника F = ${fmt(Fl, 0)} лм и мощность P = ${fmt(P, 1)} Вт. Выберите тип помещения и задайте размеры или площадь.`,
      values: {lamp: 'custom', F: Fl, Pl: P, room: v.room && LD && LD.room(String(v.room)) ? String(v.room) : 'custom'}
    };
  }
  function ledStripDropData(values){
    const v = values || {};
    const U = Number(v.U), w = Number(v.w), L = Number(v.L);
    if (![U,w,L].every(Number.isFinite) || U <= 0 || w <= 0 || L <= 0) return null;
    return {U,w,L};
  }
  function ledStripToDrop(values){
    const v = values || {};
    const d = ledStripDropData({U: v.U, w: v.w, L: v.L});
    if (!d) return null;
    return {
      label: 'Проверить падение напряжения на ленте',
      note: `Перенесены напряжение ленты U = ${fmt(d.U, 1)} В, удельная мощность w = ${fmt(d.w, 2)} Вт/м и длина отрезка L = ${fmt(d.L, 2)} м. Задайте сечение дорожек, подводящий кабель и допустимое ΔU.`,
      values: d
    };
  }
  function ledStripDropToStrip(values){
    const d = ledStripDropData(values); if (!d) return null;
    return {
      label: 'Открыть расчёт блока питания ленты',
      note: `Перенесены U = ${fmt(d.U, 1)} В, w = ${fmt(d.w, 2)} Вт/м и длина ленты L = ${fmt(d.L, 2)} м. Проверьте мощность блока питания, запас и число отрезков.`,
      values: d
    };
  }
  function lightingProtectData(values){
    const v = values || {};
    const n = Number(v.n), P = Number(v.P), U = Number(v.U), cos = Number(v.cos), reserve = Number(v.reserve);
    if (!Number.isInteger(n) || n < 1 || ![P,U,cos,reserve].every(Number.isFinite) || P <= 0 || U <= 0 || cos <= 0 || cos > 1 || reserve < 0 || reserve > 100) return null;
    const Ptotal = n * P / 1000, S = Ptotal / cos, I = S * 1000 / U, Ir = I * (1 + reserve / 100);
    return {n,P,U,cos,reserve,Ptotal,S,I,Ir};
  }
  function protectToPower(values){
    const d = lightingProtectData(values); if (!d) return null;
    return {
      label: 'Проверить мощность в расчёте 1ф/3ф',
      note: `Перенесены U = ${fmt(d.U, 0)} В, cosφ = ${fmt(d.cos, 3)} и расчётный ток нагрузки I = ${fmt(d.I, 2)} А.`,
      values: {mode: 'ui', ph: 1, U: d.U, I: d.I, cos: d.cos}
    };
  }
  function protectToMcb(values){
    const d = lightingProtectData(values); if (!d) return null;
    return {
      label: 'Проверить автомат по допустимому току кабеля',
      note: `Перенесён расчётный ток с запасом I = ${fmt(d.Ir, 2)} А. Задайте допустимый ток кабеля Iz, сечение и материал жилы.`,
      values: {I: d.Ir}
    };
  }
  function protectToCable(values){
    const d = lightingProtectData(values); if (!d) return null;
    return {
      label: 'Подобрать кабель и проверить ΔU',
      note: `Перенесены расчётный ток с запасом I = ${fmt(d.Ir, 2)} А, U = ${fmt(d.U, 0)} В, одна фаза и cosφ. Задайте длину линии и способ прокладки.`,
      values: {I: d.Ir, U: d.U, ph: '1', cos: d.cos}
    };
  }

  /* Распределение нагрузки по фазам → несимметрия напряжений, токов и нейтраль. */
  function phaseToVoltageImbalance(values){
    const v = values || {};
    const utype = String(v.utype || 'phase');
    if (utype === 'line') {
      const U = [v.UL12, v.UL23, v.UL31].map(Number);
      if (!U.every(x => Number.isFinite(x) && x > 0)) return null;
      return {
        label: 'Проверить несимметрию напряжений',
        note: `Перенесены линейные напряжения ${fmt(U[0], 1)} / ${fmt(U[1], 1)} / ${fmt(U[2], 1)} В и критерий ГОСТ 32144-2013. Для фазорного метода введите измеренные углы.`,
        values: { utype: 'line', Uab: U[0], Ubc: U[1], Uca: U[2], mode: 'mag', norm: 'gost' }
      };
    }
    const U = [v.U1, v.U2, v.U3].map(Number);
    if (!U.every(x => Number.isFinite(x) && x > 0)) return null;
    return {
      label: 'Проверить несимметрию напряжений',
      note: `Перенесены фазные напряжения ${fmt(U[0], 1)} / ${fmt(U[1], 1)} / ${fmt(U[2], 1)} В и критерий ГОСТ 32144-2013. Для режима по фазорам введите измеренные углы.`,
      values: { utype: 'phase', Ua: U[0], Ub: U[1], Uc: U[2], mode: 'mag', norm: 'gost' }
    };
  }
  function phaseToCurrentImbalance(values){
    const v = values || {};
    const I = [v.I1, v.I2, v.I3].map(Number);
    if (!I.some(x => Number.isFinite(x) && x > 0)) return null;
    return {
      label: 'Проверить несимметрию токов',
      note: `Перенесены токи фаз ${fmt(I[0], 2)} / ${fmt(I[1], 2)} / ${fmt(I[2], 2)} А. Углы заданы номинальными 0/−120/+120°; для оценки I₂/I₁ по фактическим углам введите измеренные углы.`,
      values: { Ia: I[0], Ib: I[1], Ic: I[2], a1: 0, a2: -120, a3: 120, limit: 10 },
      attention: ['a1', 'a2', 'a3']
    };
  }
  function phaseToNeutral(values){
    const v = values || {};
    const I = [v.I1, v.I2, v.I3].map(Number);
    if (!I.some(x => Number.isFinite(x) && x > 0)) return null;
    return {
      label: 'Посчитать ток нейтрали',
      note: `Перенесены токи фаз ${fmt(I[0], 2)} / ${fmt(I[1], 2)} / ${fmt(I[2], 2)} А. Углы приняты номинальными; при наличии 3-й гармоники задайте её RMS-составляющую на фазу.`,
      values: { I1: I[0], I2: I[1], I3: I[2], a1: 0, a2: -120, a3: 120, I3h: 0 },
      attention: ['a1', 'a2', 'a3']
    };
  }
  function currentToPhase(values){
    const v = values || {};
    const I = [v.Ia, v.Ib, v.Ic].map(Number);
    if (!I.some(x => Number.isFinite(x) && x > 0)) return null;
    return {
      label: 'Открыть распределение нагрузки по фазам',
      note: `Перенесены токи фаз ${fmt(I[0], 2)} / ${fmt(I[1], 2)} / ${fmt(I[2], 2)} А. Проверьте напряжения, cosφ и загрузку ввода в полном расчёте.`,
      values: { I1: I[0], I2: I[1], I3: I[2] }
    };
  }
  register({from: 'power', to: 'phasebalance', label: 'Проверить перекос фаз', transfer: powerToPhase});
  register({from: 'phasebalance', to: 'voltage_imbalance', label: 'Проверить несимметрию напряжений', transfer: phaseToVoltageImbalance});
  register({from: 'phasebalance', to: 'current_imbalance', label: 'Проверить несимметрию токов', transfer: phaseToCurrentImbalance});
  register({from: 'phasebalance', to: 'neutral', label: 'Посчитать ток нейтрали', transfer: phaseToNeutral});
  register({from: 'current_imbalance', to: 'phasebalance', label: 'Открыть распределение нагрузки', transfer: currentToPhase});
  register({from: 'quick', to: 'cable_sizing_full', label: 'Уточнить в комплексном подборе кабеля', transfer: quickToCableSizing});
  register({from: 'cable_sizing_full', to: 'cable_protect', label: 'Проверить согласование с защитой', transfer: cableSizingToProtect});
  register({from: 'cable_sizing_full', to: 'mcb', label: 'Подобрать автомат', transfer: cableSizingToMcb});
  register({from: 'cable_sizing_full', to: 'loop', label: 'Проверить петлю фаза–ноль', transfer: cableSizingToLoop});
  register({from: 'mcb', to: 'loop', label: 'Проверить петлю фаза–ноль', transfer: mcbToLoop});
  register({from: 'cablebybreaker', to: 'cablebywire', label: 'Проверить по заданному сечению', transfer: breakerToWire});
  register({from: 'cablebybreaker', to: 'cablebydrop', label: 'Проверить падение напряжения', transfer: breakerToDrop});
  register({from: 'cablebywire', to: 'cablebydrop', label: 'Проверить падение напряжения', transfer: wireToDrop});
  register({from: 'cablebydrop', to: 'cablebywire', label: 'Проверить допустимый ток и автомат', transfer: dropToWire});
  register({from: 'cablebydrop', to: 'cablebybreaker', label: 'Открыть подбор кабеля по автомату', transfer: dropToBreaker});
  register({from: 'cablebywire', to: 'cablebybreaker', label: 'Открыть подбор кабеля по автомату', transfer: wireToBreaker});
  register({from: 'motor_current_power', to: 'motor_select', label: 'Подобрать двигатель по нагрузке', transfer: motorToSelect});
  register({from: 'motor_current_power', to: 'motor_starter_select', label: 'Подобрать пускатель и тепловое реле', transfer: motorToStarter});
  register({from: 'motor_current_power', to: 'thermal_relay_select', label: 'Подобрать тепловое реле', transfer: motorToRelay});
  register({from: 'motor_current_power', to: 'motor_mpcb_select', label: 'Подобрать MPCB', transfer: motorToMpcb});
  register({from: 'motor_select', to: 'vfd', label: 'Открыть расчёт ЧРП', transfer: motorSelectToVfd});
  register({from: 'vfd', to: 'vfdreactor', label: 'Рассчитать дроссель и фильтры ЧРП', transfer: vfdToReactor});
  register({from: 'vfd', to: 'vfd_filter_select', label: 'Проверить сетевой/моторный фильтр ЧРП', transfer: vfdToFilter});
  register({from: 'vfd', to: 'vfd_brake_resistor_select', label: 'Подобрать тормозной резистор', transfer: vfdToBrake});
  register({from: 'vfdreactor', to: 'vfd_filter_select', label: 'Проверить фильтр ЧРП', transfer: reactorToFilter});
  register({from: 'vfd_filter_select', to: 'vfdreactor', label: 'Рассчитать дроссель/фильтры ЧРП', transfer: filterToReactor});
  register({from: 'spd_select', to: 'spd_check', label: 'Проверить параметры УЗИП', transfer: spdToCheck});
  register({from: 'spd_check', to: 'spd_select', label: 'Подобрать УЗИП по параметрам', transfer: checkToSpd});
  register({from: 'lighting_load', to: 'power', label: 'Проверить мощность в расчёте 1ф/3ф', transfer: lightingLoadToPower});
  register({from: 'lighting_load', to: 'cable_sizing_full', label: 'Подобрать кабель и проверить ΔU', transfer: lightingLoadToCable});
  register({from: 'lighting_load', to: 'mcb', label: 'Подобрать автомат защиты', transfer: lightingLoadToMcb});
  register({from: 'led_strip', to: 'power', label: 'Проверить мощность и ток в расчёте 1ф/3ф', transfer: ledStripToPower});
  register({from: 'led_strip', to: 'cablebydrop', label: 'Проверить падение напряжения на подводе', transfer: ledStripToCableDrop});
  register({from: 'lighting_flux', to: 'lighting_load', label: 'Посчитать нагрузку этих светильников', transfer: lightingFluxToLoad});
  register({from: 'lighting_flux', to: 'lighting_protect', label: 'Подобрать автомат и УЗО', transfer: lightingFluxToProtect});
  register({from: 'lighting_norm', to: 'lighting_flux', label: 'Перейти к расчёту освещённости', transfer: lightingNormToFlux});
  register({from: 'lighting_norm', to: 'lighting_point', label: 'Проверить освещённость в точке', transfer: lightingNormToPoint});
  register({from: 'luminaire_check', to: 'lighting_flux', label: 'Перейти к расчёту освещённости', transfer: luminaireCheckToFlux});
  register({from: 'led_strip', to: 'led_strip_drop', label: 'Проверить падение напряжения на ленте', transfer: ledStripToDrop});
  register({from: 'led_strip_drop', to: 'led_strip', label: 'Открыть расчёт блока питания', transfer: ledStripDropToStrip});
  register({from: 'lighting_protect', to: 'power', label: 'Проверить мощность в расчёте 1ф/3ф', transfer: protectToPower});
  register({from: 'lighting_protect', to: 'mcb', label: 'Проверить автомат защиты', transfer: protectToMcb});
  register({from: 'lighting_protect', to: 'cable_sizing_full', label: 'Подобрать кабель и проверить ΔU', transfer: protectToCable});

  return {register, forSource, rules: () => rules.slice(), helpers: {pick, findRow, rowNumber}, _powerToPhase: powerToPhase};
});
