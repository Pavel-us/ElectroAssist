/* Справочник и расчёты обмотчика: единый каталог двигателей и 7 калькуляторов.
 *
 * Каталог — один реестр паспортных и обмоточных данных (файл motor-catalog-data.js).
 * Калькуляторы используют только введённые данные и формулы пересчёта обмотки:
 * нормативный предел для них не задаётся, поэтому инструменты объявлены
 * norm-free в normative.js и не получают нормативных таблиц.
 *
 * Модуль подключается до защитных обёрток core2.js, чтобы его инструменты
 * получили общую защиту от NaN/Infinity и общие строки нормативных ссылок.
 */
(function(root, factory){
  const core = (typeof module !== 'undefined' && typeof require === 'function') ? require('./core.js') : null;
  const registry = core ? core.T : (typeof T !== 'undefined' ? T : null);
  const data = (root && (root.EAMotorCatalogData || (root.window && root.window.EAMotorCatalogData)))
    || (core ? require('./motor-catalog-data.js') : null);
  const api = factory(registry, data);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAMotorCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(T, db){
  'use strict';

  const hostRoot = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : null);
  const pickApi = (hostRoot && hostRoot.EACatalogPick) || (typeof require === 'function' ? (() => { try { return require('./catalog-pick.js'); } catch (_) { return null; } })() : null);
  const picker = pickApi ? pickApi.create('motor_catalog', {
    visibleKeys: () => allDialog && allDialog.open
      ? allFound().slice(0, allState.limit).map(item => String(item.m))
      : filterItems(readFilters()).slice(0, 200).map(item => String(item.m))
  }) : null;

  const ITEMS = (db && Array.isArray(db.items)) ? db.items : [];
  const SERIES = (db && Array.isArray(db.series)) ? db.series : [];
  const WIRES = (db && Array.isArray(db.wires)) ? db.wires.slice() : [];
  const PI = Math.PI;
  const RHO20_CU = 0.0175;      // Ом·мм²/м — расчётное значение для меди
  const CU_DENSITY = 8.9e-3;    // кг на 1 м провода сечением 1 мм²

  const num = value => {
    if (typeof value === 'number') return value;
    if (value === null || value === undefined || value === '') return NaN;
    return Number(String(value).replace(',', '.'));
  };
  const fmt = (value, digits = 2) => (typeof value === 'number' && Number.isFinite(value))
    ? value.toLocaleString('ru', {maximumFractionDigits: digits})
    : '—';
  const error = message => [['Ошибка ввода', message, '', 'bad']];
  const inRange = (value, lo, hi) => Number.isFinite(value) && value >= lo && value <= hi;
  const round = value => Math.round(value);

  /* Серия проводов ГОСТ Р 51097: подбор ближайшего стандартного диаметра. */
  function nearestWire(diameter){
    if (!WIRES.length || !Number.isFinite(diameter) || diameter <= 0) return {value: null, second: null};
    let best = null, bestDelta = Infinity, second = null, secondDelta = Infinity;
    for (const wire of WIRES){
      const delta = Math.abs(wire - diameter);
      if (delta < bestDelta){
        second = best; secondDelta = bestDelta;
        best = wire; bestDelta = delta;
      } else if (delta < secondDelta){
        second = wire; secondDelta = delta;
      }
    }
    return {value: best, second};
  }
  function wireSection(diameter, strands){
    const d = num(diameter), n = num(strands);
    if (!(d > 0) || !(n > 0)) return NaN;
    return n * PI * d * d / 4;
  }
  function phaseVoltage(lineVoltage, connection){
    const u = num(lineVoltage);
    return String(connection) === 'D' ? u : u / Math.sqrt(3);
  }

  /* ---------------- 3.1. Замена сечения провода (параллельные жилы) --------- */
  function wireParallel(v){
    const d1 = num(v.d1), n1 = num(v.n1), n2 = num(v.n2);
    if (!inRange(d1, 0.05, 5)) return error('Диаметр исходного провода должен быть от 0,05 до 5 мм.');
    if (!inRange(n1, 1, 40) || !Number.isInteger(n1)) return error('Число параллельных жил в исходном проводе — целое от 1 до 40.');
    if (!inRange(n2, 1, 40) || !Number.isInteger(n2)) return error('Требуемое число параллельных жил — целое от 1 до 40.');
    const s1 = wireSection(d1, n1);
    const dTheory = Math.sqrt(4 * s1 / (PI * n2));
    const pick = nearestWire(dTheory);
    const s2 = pick.value === null ? NaN : wireSection(pick.value, n2);
    const deviation = (s2 - s1) / s1 * 100;
    const within = Math.abs(deviation) <= 5 + 1e-9;
    const rows = [
      ['Сечение исходного провода S₁', s1, 'мм²'],
      ['Теоретический диаметр при n₂ жилах d₂', dTheory, 'мм'],
      ['Выбранный стандартный диаметр', pick.value ?? '—', 'мм'],
      ['Сечение после замены S₂', s2, 'мм²'],
      ['Отклонение сечения', deviation, '%', within ? 'ok' : 'warn'],
      ['Число параллельных жил после замены', n2, 'шт'],
      ['Проверка допуска ±5 %', within ? 'сечение в допуске ±5 %' : 'сечение выходит за допуск ±5 %: проверьте раскладку и заполнение паза', '', within ? 'ok' : 'warn']
    ];
    return rows;
  }

  /* ---------------- 3.2. Коэффициент заполнения паза ------------------------ */
  function slotFill(v){
    const b1 = num(v.b1), b2 = num(v.b2), h = num(v.h), t = num(v.t), hk = num(v.hk), diz = num(v.diz), u = num(v.u);
    if (!inRange(b1, 0.5, 200)) return error('Ширина паза у воздушного зазора b₁ должна быть от 0,5 до 200 мм.');
    if (!inRange(b2, 0.5, 200)) return error('Ширина паза у спинки b₂ должна быть от 0,5 до 200 мм.');
    if (!inRange(h, 1, 500)) return error('Высота паза h должна быть от 1 до 500 мм.');
    if (!inRange(t, 0, 10)) return error('Односторонняя толщина изоляции t_из должна быть от 0 до 10 мм.');
    if (!inRange(hk, 0, 100)) return error('Высота клина h_к должна быть от 0 до 100 мм.');
    if (!inRange(diz, 0.05, 5)) return error('Диаметр провода по изоляции должен быть от 0,05 до 5 мм.');
    if (!inRange(u, 1, 2000) || !Number.isInteger(u)) return error('Число проводов в пазу — целое от 1 до 2000.');
    const width = ((b1 - 2 * t) + (b2 - 2 * t)) / 2;
    const height = h - 2 * t - hk;
    if (!(width > 0) || !(height > 0)) return error('Изоляция и клин не оставляют площади паза: уменьшите t_из или h_к.');
    const clean = width * height;
    const copper = u * diz * diz;
    const k = copper / clean;
    const status = k <= 0.72 ? ['Свободная укладка', 'ok'] : k <= 0.76 ? ['Плотная укладка', 'warn'] : ['Критично: укладка невыполнима', 'bad'];
    return [
      ['Площадь паза в свету S_чист', clean, 'мм²'],
      ['Коэффициент заполнения паза k_з', k, ''],
      ['Статус укладки', status[0], '', status[1]],
      ['Площадь проводов с изоляцией в пазу', copper, 'мм²'],
      ['Предел свободной укладки', '≤ 0,72', ''],
      ['Предел плотной укладки', '0,72…0,76', ''],
      ['Ширина паза в свету (средняя)', width, 'мм'],
      ['Высота паза в свету', height, 'мм']
    ];
  }

  /* ---------------- 3.3. Пересчёт на другое напряжение и частоту ------------- */
  function recalcVoltage(v){
    const U1 = num(v.U1), f1 = num(v.f1), w1 = num(v.w1), d1 = num(v.d1), n1 = num(v.n1);
    const U2 = num(v.U2), f2 = num(v.f2);
    if (!inRange(U1, 12, 15000)) return error('Линейное напряжение исходной обмотки должно быть от 12 до 15 000 В.');
    if (!inRange(U2, 12, 15000)) return error('Линейное напряжение новой обмотки должно быть от 12 до 15 000 В.');
    if (!inRange(f1, 5, 400)) return error('Частота исходной обмотки должна быть от 5 до 400 Гц.');
    if (!inRange(f2, 5, 400)) return error('Частота новой обмотки должна быть от 5 до 400 Гц.');
    if (!inRange(w1, 1, 100000)) return error('Число витков в фазе должно быть от 1 до 100 000.');
    if (!inRange(d1, 0.05, 5)) return error('Диаметр провода должен быть от 0,05 до 5 мм.');
    if (!inRange(n1, 1, 40) || !Number.isInteger(n1)) return error('Число параллельных жил — целое от 1 до 40.');
    const uf1 = phaseVoltage(U1, v.c1), uf2 = phaseVoltage(U2, v.c2);
    const w2 = round(w1 * (uf2 / uf1) * (f1 / f2));
    if (!(w2 >= 1)) return error('Расчётное число витков меньше одного: проверьте напряжения и частоты.');
    const s1 = wireSection(d1, n1);
    const s2 = s1 * (uf1 / uf2) * (f2 / f1);
    const dTheory = Math.sqrt(4 * s2 / (PI * n1));
    const pick = nearestWire(dTheory);
    const actual = pick.value === null ? NaN : wireSection(pick.value, n1);
    const deviation = (actual - s2) / s2 * 100;
    const connection = c => (String(c) === 'D' ? 'Δ' : 'Y');
    return [
      ['Фазное напряжение исходной обмотки', uf1, 'В'],
      ['Фазное напряжение новой обмотки', uf2, 'В'],
      ['Витков в фазе новой обмотки w₂', w2, 'вит'],
      ['Сечение исходного провода S₁', s1, 'мм²'],
      ['Требуемое сечение S₂', s2, 'мм²'],
      ['Теоретический диаметр d₂', dTheory, 'мм'],
      ['Стандартный диаметр', pick.value ?? '—', 'мм'],
      ['Соседний стандартный диаметр', pick.second ?? '—', 'мм'],
      ['Отклонение сечения от требуемого', deviation, '%', Math.abs(deviation) <= 5 + 1e-9 ? 'ok' : 'warn'],
      ['Схема соединения', `${connection(v.c1)} ${U1} В, ${fmt(f1, 0)} Гц → ${connection(v.c2)} ${U2} В, ${fmt(f2, 0)} Гц`, '']
    ];
  }

  /* ---------------- 3.4. Пересчёт при смене числа полюсов ------------------- */
  function recalcPoles(v){
    const w1 = num(v.w1), p1 = num(v.p1), p2 = num(v.p2), kw1 = num(v.kw1), kw2 = num(v.kw2), f = num(v.f);
    if (!inRange(w1, 1, 100000)) return error('Число витков в фазе должно быть от 1 до 100 000.');
    if (!inRange(p1, 2, 24) || p1 % 2 !== 0) return error('Исходное число полюсов 2p₁ — чётное от 2 до 24.');
    if (!inRange(p2, 2, 24) || p2 % 2 !== 0) return error('Новое число полюсов 2p₂ — чётное от 2 до 24.');
    if (!inRange(kw1, 0.3, 1) || !inRange(kw2, 0.3, 1)) return error('Обмоточные коэффициенты должны быть от 0,3 до 1.');
    if (!inRange(f, 5, 400)) return error('Частота должна быть от 5 до 400 Гц.');
    const w2 = round(w1 * (p2 / p1) * (kw1 / kw2));
    const fluxRatio = (w1 * kw1) / (w2 * kw2);
    const saturation = fluxRatio > 1.05 + 1e-9;
    return [
      ['Витков в фазе w₂', w2, 'вит'],
      ['Синхронная частота вращения при 2p₂', 120 * f / p2, 'об/мин'],
      ['Отношение потока на полюс Φ₂/Φ₁', fluxRatio, ''],
      ['Предупреждение о насыщении спинки статора', saturation ? 'да: поток вырос более чем на 5 %' : 'нет', '', saturation ? 'warn' : 'ok'],
      ['Отношение чисел полюсов 2p₂/2p₁', p2 / p1, ''],
      ['Витков на полюс и фазу после пересчёта', w2 / p2, 'вит']
    ];
  }

  /* ---------------- 3.5. Шаг обмотки и раскладка по пазам ------------------- */
  const ZONE_ORDER = ['A', 'Z', 'B', 'X', 'C', 'Y'];
  function pitchLayout(v){
    const Z = num(v.Z), p = num(v.p), layers = String(v.layers || '2');
    if (!inRange(Z, 6, 360) || !Number.isInteger(Z)) return error('Число пазов статора — целое от 6 до 360.');
    if (!inRange(p, 2, 24) || p % 2 !== 0) return error('Число полюсов 2p — чётное от 2 до 24.');
    if (Z % 3 !== 0) return error('Число пазов должно делиться на 3 (три фазы).');
    if (!['1', '2'].includes(layers)) return error('Число слоёв обмотки: 1 или 2.');
    const q = Z / (3 * p);
    const y0 = Z / p;
    if (!(y0 >= 1)) return error('Диаметральный шаг меньше одного паза: проверьте Z и 2p.');
    const y = round(0.82 * y0);
    const zoneAt = slot => ZONE_ORDER[Math.floor((slot - 1) / q) % 6];
    const zones = [];
    if (Number.isInteger(q)){
      for (let zone = 0; zone < 6; zone++){
        const first = zone * q + 1, last = first + q - 1;
        if (first > Z) break;
        zones.push(`${ZONE_ORDER[zone]}(${first}–${last})`);
      }
    }
    const slots = [];
    for (let slot = 1; slot <= Z; slot++) slots.push(zoneAt(slot));
    const qKind = Number.isInteger(q) ? 'целое' : 'дробное';
    const rows = [
      ['Число пазов на полюс и фазу q', q, ''],
      ['Диаметральный шаг y₀', y0, 'пазов'],
      ['Диаметральный шаг в пазах', `1–${y0 + 1}`, ''],
      ['Рекомендуемый шаг y = round(0,82·y₀)', y, 'пазов'],
      ['Рекомендуемый шаг в пазах', `1–${y + 1}`, ''],
      ['Раскладка зон (60°)', zones.length ? zones.join(', ') : 'q дробное: зоны не кратны целому числу пазов', ''],
      ['Раскладка по пазам', slots.join(' '), ''],
      ['Тип q', qKind, ''],
      ['Число слоёв обмотки', layers, '']
    ];
    return rows;
  }

  /* ---------------- 3.6. Длина, масса меди и R20 ---------------------------- */
  function lengthCopper(v){
    const lst = num(v.lst), Di = num(v.Di), hs = num(v.hs), Z = num(v.Z), y = num(v.y);
    const wf = num(v.wf), d = num(v.d), ns = num(v.ns), a = num(v.a), reserve = num(v.reserve);
    if (!inRange(lst, 5, 2000)) return error('Длина сердечника l_ст должна быть от 5 до 2000 мм.');
    if (!inRange(Di, 5, 3000)) return error('Внутренний диаметр статора Di должен быть от 5 до 3000 мм.');
    if (!inRange(hs, 0, 300)) return error('Высота паза должна быть от 0 до 300 мм.');
    if (!inRange(Z, 3, 360) || !Number.isInteger(Z)) return error('Число пазов статора — целое от 3 до 360.');
    if (!inRange(y, 1, Z)) return error('Шаг обмотки y должен быть от 1 до Z.');
    if (!inRange(wf, 1, 100000)) return error('Витков в фазе — от 1 до 100 000.');
    if (!inRange(d, 0.05, 5)) return error('Диаметр провода должен быть от 0,05 до 5 мм.');
    if (!inRange(ns, 1, 40) || !Number.isInteger(ns)) return error('Число параллельных жил — целое от 1 до 40.');
    if (!inRange(a, 1, 20) || !Number.isInteger(a)) return error('Число параллельных ветвей — целое от 1 до 20.');
    if (!inRange(reserve, 0, 50)) return error('Запас по длине должен быть от 0 до 50 %.');
    const tauY = PI * (Di + hs) * y / Z;
    const lAvg = 2 * lst + 2.4 * tauY + 40;
    const phaseLength = wf * lAvg / 1000;          // м
    const totalLength = 3 * phaseLength;           // три фазы
    const section = wireSection(d, ns);
    const mass = totalLength * section * CU_DENSITY * (1 + reserve / 100);
    const rPhase = RHO20_CU * phaseLength / (a * ns * section);
    const rLine = 2 * rPhase;
    return [
      ['Полюсное деление по средней линии паза τ_y', tauY, 'мм'],
      ['Средняя длина витка l_ср', lAvg, 'мм'],
      ['Общая длина провода L_общ', totalLength, 'м'],
      ['Масса меди m_Cu', mass, 'кг'],
      ['Сопротивление фазы R_ф при 20 °C', rPhase, 'Ом'],
      ['Сопротивление линии R_лин', rLine, 'Ом'],
      ['Сечение провода S', section, 'мм²'],
      ['Длина провода одной фазы', phaseLength, 'м']
    ];
  }

  /* ---------------- 3.7. Обмотка по размерам железа статора ----------------- */
  function fromGeometry(v){
    const Di = num(v.Di), lst = num(v.lst), p = num(v.p), U = num(v.U), f = num(v.f), Bd = num(v.Bd), kw = num(v.kw);
    if (!inRange(Di, 5, 3000)) return error('Внутренний диаметр статора Di должен быть от 5 до 3000 мм.');
    if (!inRange(lst, 5, 2000)) return error('Длина сердечника l_ст должна быть от 5 до 2000 мм.');
    if (!inRange(p, 2, 24) || p % 2 !== 0) return error('Число полюсов 2p — чётное от 2 до 24.');
    if (!inRange(U, 12, 15000)) return error('Линейное напряжение должно быть от 12 до 15 000 В.');
    if (!inRange(f, 5, 400)) return error('Частота должна быть от 5 до 400 Гц.');
    if (!inRange(Bd, 0.2, 1.4)) return error('Индукция в воздушном зазоре Bδ должна быть от 0,2 до 1,4 Тл.');
    if (!inRange(kw, 0.3, 1)) return error('Обмоточный коэффициент должен быть от 0,3 до 1.');
    const tau = PI * Di / p;                       // мм
    const flux = (2 / PI) * Bd * (tau / 1000) * (lst / 1000);   // Вб
    const uf = phaseVoltage(U, v.conn);
    const wf = round(uf / (4.44 * f * flux * kw));
    if (!(wf >= 1)) return error('Расчётное число витков меньше одного: проверьте размеры и индукцию.');
    const emf = 4.44 * f * flux * kw * wf;
    return [
      ['Полюсное деление τ', tau, 'мм'],
      ['Магнитный поток на полюс Φ', flux, 'Вб'],
      ['Фазное напряжение U_ф', uf, 'В'],
      ['Витков в фазе w_ф', wf, 'вит'],
      ['ЭДС при выбранном числе витков', emf, 'В'],
      ['Отклонение ЭДС от заданного напряжения', (emf - uf) / uf * 100, '%']
    ];
  }

  /* ---------------- Каталог: единый реестр ---------------------------------- */
  const FOLD_MAP = {'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X'};
  const fold = value => String(value ?? '').toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[–—]/g, '-')
    .replace(/[АВСЕНКМОРТХ]/g, ch => FOLD_MAP[ch]);

  const SERIES_LABEL = new Map(SERIES.map(item => [item.id, item.label]));

  /* Классы скорости заданы синхронной частотой вращения. Допуск ±10 %
   * покрывает номинальное скольжение: для класса 1500 это 1400…1480 об/мин,
   * для класса 750 — 700…735. */
  const SPEED_TOLERANCE = 0.10;
  const nearSpeed = (value, sync) => Number.isFinite(value) && value > 0
    && Math.abs(value - sync) / sync <= SPEED_TOLERANCE;
  /* Класс определяется паспортными оборотами, а если их нет — числом полюсов.
   * Обороты важнее полюсов: у двухскоростных двигателей (6/18) записанные
   * обороты относятся к одной из скоростей, а не к наибольшему 2p. */
  function speedMatches(item, sync){
    const speed = Number(item.n);
    if (Number.isFinite(speed) && speed > 0) return nearSpeed(speed, sync);
    if (item.k) return nearSpeed(6000 / Number(item.k), sync);
    return false;
  }
  const hasSpeed = item => Number(item.n) > 0 || Boolean(item.k);

  function filterItems(filters){
    const query = fold(filters.query);
    const series = String(filters.series || '');
    const poles = String(filters.poles || '');
    const speedRaw = String(filters.speed ?? '').trim();
    const speed = num(speedRaw);
    const useSpeed = speedRaw !== '' && Number.isFinite(speed) && speed > 0;
    /* Непустое, но недопустимое значение класса не должно молча показывать
     * весь каталог: возвращаем пустую выборку, как и для неизвестных полюсов. */
    if (speedRaw !== '' && !useSpeed) return [];
    const pmin = num(filters.Pmin), pmax = num(filters.Pmax);
    const hasMin = Number.isFinite(pmin) && pmin > 0;
    const hasMax = Number.isFinite(pmax) && pmax > 0;
    return ITEMS.filter(item => {
      if (series && item.s !== series) return false;
      if (poles && String(item.k) !== poles) return false;
      if (useSpeed && !speedMatches(item, speed)) return false;
      if (hasMin && !(Number(item.P) >= pmin)) return false;
      if (hasMax && !(Number(item.P) <= pmax)) return false;
      if (query && !fold(item.m).includes(query)) return false;
      return true;
    });
  }

  function catalogSummary(v){
    const speedRaw = String(v.speed ?? '').trim();
    if (speedRaw !== '' && !(num(speedRaw) > 0)) return error('Класс скорости выбирается из списка: 3000, 1500, 1000, 750, 600 или 500 об/мин.');
    const pmin = num(v.Pmin), pmax = num(v.Pmax);
    if (Number.isFinite(pmin) && pmin < 0) return error('Нижняя граница мощности не может быть отрицательной.');
    if (Number.isFinite(pmax) && pmax < 0) return error('Верхняя граница мощности не может быть отрицательной.');
    if (Number.isFinite(pmin) && Number.isFinite(pmax) && pmax > 0 && pmin > pmax) return error('Верхняя граница мощности меньше нижней.');
    const speed = num(v.speed);
    const useSpeed = Number.isFinite(speed) && speed > 0;
    const found = filterItems(v);
    const rows = [
      ['Двигателей в каталоге', ITEMS.length, 'шт'],
      ['Найдено по фильтру', found.length, 'шт']
    ];
    if (!found.length){
      rows.push(['Статус поиска', 'Ничего не найдено', '', 'warn']);
      rows.push(['Что изменить', 'Серия, число полюсов, класс скорости или диапазон мощности не дали совпадений.', '']);
      return rows;
    }
    const powers = found.map(item => Number(item.P)).filter(Number.isFinite);
    if (powers.length) rows.push(['Диапазон мощности в выборке', `${fmt(Math.min(...powers), 3)}…${fmt(Math.max(...powers), 3)} кВт`, '']);
    const seriesIn = [...new Set(found.map(item => item.s))];
    rows.push(['Серии в выборке', seriesIn.map(id => SERIES_LABEL.get(id) || id).join(', '), '']);
    if (useSpeed){
      const bySpeed = found.filter(item => Number(item.n) > 0).length;
      rows.push(['Класс скорости', `около ${fmt(speed, 0)} об/мин (допуск ±10 %)`, '']);
      rows.push(['Отобрано по оборотам / по числу полюсов', `${bySpeed} / ${found.length - bySpeed}`, '']);
      const noSpeed = found.length - found.filter(hasSpeed).length;
      if (noSpeed) rows.push(['Строки без оборотов и полюсов', `${noSpeed}: в выборку не попали — у них нет ни n, ни 2p`, '', 'warn']);
    }
    for (const item of found.slice(0, 25)){
      const parts = [`${fmt(item.P, 3)} кВт`];
      if (item.n) parts.push(`${fmt(item.n, 0)} об/мин`);
      if (item.I) parts.push(`${fmt(item.I, 2)} А`);
      if (item.Z) parts.push(`Z ${item.Z}`);
      if (item.y) parts.push(`y ${item.y}`);
      if (item.w) parts.push(`w ${item.w}`);
      if (item.d) parts.push(`d ${fmt(item.d, 3)}`);
      rows.push([item.m, parts.join(' · '), '']);
    }
    if (found.length > 25) rows.push(['Показаны первые 25 из ' + found.length, 'Уточните фильтр или используйте поиск по модели в панели каталога.', '']);
    return rows;
  }

  /* ---------------- Панель каталога и передача данных ----------------------- */
  const STYLE_ID = 'motorCatalogStyle';
  function ensureStyle(){
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.motor-catalog{margin-top:14px;border:1px solid var(--bd);border-radius:10px;padding:12px}'
      + '.motor-catalog h3{margin:0 0 6px;font-size:15px}'
      + '.motor-catalog .mc-scroll{max-height:420px;overflow:auto;margin-top:8px}'
      + '.motor-catalog table{width:100%;border-collapse:collapse;font-size:12px;table-layout:auto}'
      + '.motor-catalog th,.motor-catalog td{border-bottom:1px solid var(--bd);padding:3px 5px;text-align:left;vertical-align:top;overflow-wrap:anywhere}'
      /* Шапка закреплена по вертикали, колонка модели — по горизонтали: при
       * прокрутке узкой панели подпись столбца остаётся над своими значениями,
       * а строка не теряет модель. Фон закреплённых ячеек — фон панели (--sf),
       * а не страницы (--bg), иначе колонка выглядит темнее остальной таблицы. */
      + '.motor-catalog th{position:sticky;top:0;z-index:2;background:var(--sf,#fff);font-weight:600;white-space:nowrap}'
      + '.motor-catalog th.mc-num,.motor-catalog td.mc-num{text-align:right;white-space:nowrap}'
      /* Модель не переносится: иначе обозначение ломается по буквам и строка
       * вырастает втрое. Длинные значения в остальных столбцах переносятся. */
      + '.motor-catalog th:first-child,.motor-catalog td:first-child{position:sticky;left:0;z-index:1;background:var(--sf,#fff);box-shadow:1px 0 0 var(--bd);white-space:nowrap}'
      + '.motor-catalog td:nth-child(2),.motor-catalog td:nth-child(8){white-space:nowrap}'
      + '.motor-catalog th:first-child{z-index:3}'
      /* Кнопки компактные и не переносятся по словам: четыре кнопки в столбце
       * укладываются в две строки, а не растягивают строку таблицы вчетверо. */
      + '.motor-catalog th:nth-last-child(2),.motor-catalog td:nth-last-child(2){min-width:142px}'
      + '.motor-catalog .mc-actions{display:flex;gap:2px;flex-wrap:wrap}'
      + '.motor-catalog .mc-actions button{padding:0 4px;font-size:10px;line-height:1.5;white-space:nowrap}'
      + '.motor-catalog .mc-layout button{font-size:11px;padding:2px 8px}'
      /* Карточный вид: пары «подпись — значение» в две колонки. */
      + '.motor-catalog .mc-cards{display:grid;gap:8px;margin-top:8px}'
      + '.motor-catalog .mc-card{border:1px solid var(--bd);border-radius:9px;padding:8px 10px}'
      + '.motor-catalog .mc-card header{display:flex;gap:8px;align-items:baseline;justify-content:space-between;margin-bottom:6px}'
      + '.motor-catalog .mc-card header b{font-size:13px}'
      + '.motor-catalog .mc-card header span{color:var(--mu);font-size:11px;text-align:right}'
      + '.motor-catalog .mc-card-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:2px 10px}'
      + '.motor-catalog .mc-card-pair{display:flex;gap:6px;justify-content:space-between;font-size:11.5px;line-height:1.5}'
      + '.motor-catalog .mc-card-pair span{color:var(--mu)}'
      + '.motor-catalog .mc-card-pair b{font-weight:600;text-align:right;white-space:nowrap}'
      + '.motor-catalog .mc-card .mc-actions{margin-top:6px}'
      + '.motor-catalog .mc-card .mc-actions button{font-size:11px;padding:1px 6px}'
      + '.motor-catalog .mc-card-note{margin:6px 0 0;color:var(--mu);font-size:11px}'
      + '.motor-catalog .mc-layout{display:flex;gap:6px;justify-content:flex-end;margin:6px 0 0}'
      /* Окно «Показать всё»: таблица в модальном диалоге. Диалог — flex-колонка,
       * поэтому прокручивается только тело таблицы, а шапка и подвал остаются на
       * месте. Фон — --sf, как у ячеек закреплённой колонки. */
      + '.mc-dialog{width:min(1180px,97vw);height:min(88vh,900px);max-width:97vw;max-height:90vh;padding:0;border:1px solid var(--bd);border-radius:15px;background:var(--bg);color:var(--tx);box-shadow:0 24px 90px #0006;overflow:hidden;box-sizing:border-box}'
      + '.mc-dialog::backdrop{background:#101827bb;backdrop-filter:blur(3px)}'
      + '.mc-dialog-shell{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;min-height:0;background:var(--bg)}'
      + '.mc-dialog-head{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.mc-dialog-title{min-width:0;flex:1 1 auto}'
      + '.mc-dialog-title h2{margin:0;font-size:19px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.mc-dialog-title p{margin:3px 0 0;color:var(--mu);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.mc-dialog-close{flex:0 0 auto;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid var(--bd);border-radius:10px;background:var(--sf);color:var(--tx);font-size:16px;line-height:1;cursor:pointer}'
      + '.mc-dialog-close:hover{border-color:var(--ac)}'
      + '.mc-dialog-search{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid var(--bd);background:var(--sf)}'
      + '.mc-dialog-search input{width:100%;min-width:0;padding:10px 12px;border:1px solid var(--bd);border-radius:9px;background:var(--bg);color:var(--tx);font:inherit;font-size:14px}'
      + '.mc-dialog .mc-dialog-body{min-height:0;overflow:auto;margin:0;border:0;border-radius:0;padding:14px clamp(12px,2vw,20px) 20px;background:var(--bg)}'
      + '.mc-dialog .motor-catalog{margin:0;border:0;border-radius:0}'
      + '.mc-dialog .motor-catalog table{font-size:13px}'
      + '.mc-dialog .motor-catalog th,.mc-dialog .motor-catalog td{padding:8px 10px;vertical-align:top;border-bottom:1px solid var(--bd)}'
      + '.mc-dialog .motor-catalog th{background:var(--bg);color:var(--mu);font-weight:600}'
      + '.mc-dialog .motor-catalog th:first-child,.mc-dialog .motor-catalog td:first-child{background:var(--bg)}'
      + '.mc-dialog .motor-catalog tbody tr:last-child td{border-bottom:0}'
      + '.mc-dialog .motor-catalog .mc-actions{gap:4px}'
      + '.mc-dialog .motor-catalog .mc-actions button{font-size:11.5px;line-height:1.35;padding:3px 8px;border-radius:7px;white-space:nowrap}'
      + '.mc-dialog .mc-dialog-body .th{font-size:13px;line-height:1.5;padding:16px 2px}'
      + '.mc-dialog-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 16px;border-top:1px solid var(--bd);background:var(--sf);font-size:12px;color:var(--mu)}'
      + '.mc-dialog-foot button{font-size:12px;padding:7px 12px;border-radius:8px}'
      + '@media(max-width:700px){.mc-dialog{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}.mc-dialog-head{padding:10px 12px;gap:8px}.mc-dialog-title h2{font-size:17px}.mc-dialog-title p{display:none}.mc-dialog-close{margin-left:auto}.mc-dialog-search{padding:8px 10px}.mc-dialog-search input{padding:8px 10px}.mc-dialog .mc-dialog-body{padding:10px 10px 16px}.mc-dialog .motor-catalog th,.mc-dialog .motor-catalog td{padding:6px 7px;font-size:12px}.mc-dialog-foot{padding:8px 12px}}'
      /* Возврат из калькулятора в то же окно каталога. */
      + '.mc-return{position:fixed;right:14px;bottom:14px;z-index:60;font:inherit;font-size:12px;padding:6px 12px;border:1px solid var(--ac);border-radius:999px;background:var(--sf);color:var(--ac);box-shadow:0 8px 24px #0004;cursor:pointer}';
    document.head.appendChild(style);
  }

  function readFilters(){
    const read = key => {
      if (typeof document === 'undefined') return '';
      const field = document.querySelector('#panel [data-k="' + key + '"]');
      return field ? field.value : '';
    };
    return {query: read('query'), series: read('series'), poles: read('poles'), speed: read('speed'), Pmin: read('Pmin'), Pmax: read('Pmax')};
  }

  function esc(value){
    return String(value ?? '').replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  }

  function actionsHtml(item){
    return Object.keys(CALCULATOR_PREFILL)
      .filter(id => prefillFor(id, item))
      .map(id => `<button type="button" data-mc-open="${id}" data-mc-model="${esc(item.m)}">${CALCULATOR_LABEL[id]}</button>`)
      .join('');
  }

  function headHtml(){
    return '<thead><tr><th>Модель</th><th>Серия</th><th class="mc-num">P, кВт</th><th class="mc-num">n, об/мин</th><th class="mc-num">I, А</th><th class="mc-num">U, В</th><th class="mc-num">Z</th><th>y</th><th class="mc-num">w</th><th class="mc-num">d, мм</th><th>В калькуляторы</th><th class="catalog-pick-head" title="Включить строку в журнал и печать">В отчёт</th></tr></thead>';
  }

  function rowHtml(item){
    const pickKey = picker ? picker.remember(item.m, item) : '';
    return `<tr><td><b>${esc(item.m)}</b></td>`
      + `<td>${esc(SERIES_LABEL.get(item.s) || item.s)}</td>`
      + `<td class="mc-num">${fmt(item.P, 3)}</td>`
      + `<td class="mc-num">${item.n ? fmt(item.n, 0) : '—'}</td>`
      + `<td class="mc-num">${item.I ? fmt(item.I, 2) : '—'}</td>`
      + `<td class="mc-num">${item.U ? fmt(item.U, 0) : '—'}</td>`
      + `<td class="mc-num">${item.Z ?? '—'}</td>`
      + `<td>${esc(item.y || '—')}</td>`
      + `<td class="mc-num">${item.w ?? '—'}</td>`
      + `<td class="mc-num">${item.d ? fmt(item.d, 3) : '—'}</td>`
      + `<td><span class="mc-actions">${actionsHtml(item) || '—'}</span></td>`
      + `<td class="catalog-pick-cell">${picker ? picker.input(pickKey) : ''}</td></tr>`;
  }

  /* Вид каталога: таблица для широкой панели, карточки для узкой. Одиннадцать
   * столбцов в узкой панели не читаются, поэтому карточки включаются сами;
   * переключатель позволяет выбрать вид вручную. Ширина берётся у самой панели,
   * а не у окна: при открытом списке расчётов панель вдвое уже окна. */
  let layout = 'auto';
  const CARD_WIDTH = 560;
  function autoCards(){
    if (typeof document !== 'undefined'){
      const host = document.getElementById('motorCatalogTable');
      if (host && host.clientWidth > 0) return host.clientWidth < CARD_WIDTH;
    }
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width:760px)').matches;
  }
  function useCards(){
    if (layout === 'cards') return true;
    if (layout === 'table') return false;
    return autoCards();
  }

  /* Пары «подпись — значение» в карточке: те же поля, что в таблице, плюс
   * данные, нужные калькуляторам обмотки. Прочерк означает, что поле в
   * источнике отсутствует, а не что оно равно нулю. */
  function cardHtml(item){
    const pairs = [
      ['Мощность', item.P ? `${fmt(item.P, 3)} кВт` : '—'],
      ['Обороты', item.n ? `${fmt(item.n, 0)} об/мин` : '—'],
      ['Ток', item.I ? `${fmt(item.I, 2)} А` : '—'],
      ['Напряжение', item.U ? `${fmt(item.U, 0)} В` : '—'],
      ['Полюса 2p', item.k ? String(item.k) : '—'],
      ['Пазы Z', item.Z ?? '—'],
      ['Шаг y', item.y || '—'],
      ['Витки w', item.w ?? '—'],
      ['Провод d', item.d ? `${fmt(item.d, 3)} мм` : '—'],
      ['Жил p', item.p ?? '—'],
      ['Ветви a', item.a ?? '—'],
      ['Сердечник L', item.L ? `${fmt(item.L, 0)} мм` : '—']
    ];
    const body = pairs.map(([label, value]) =>
      `<div class="mc-card-pair"><span>${esc(label)}</span><b>${esc(String(value))}</b></div>`).join('');
    const actions = actionsHtml(item);
    const pickKey = picker ? picker.remember(item.m, item) : '';
    const pick = picker ? picker.label(pickKey) : '';
    return `<article class="mc-card" data-mc-model-card="${esc(item.m)}">`
      + `<header><b>${esc(item.m)}</b><span>${esc(SERIES_LABEL.get(item.s) || item.s)}</span></header>`
      + `<div class="mc-card-grid">${body}</div>`
      + `<div class="mc-actions">${pick}${actions}</div>`
      + (actions ? '' : '<p class="mc-card-note">Обмоточных данных в источнике нет: доступен только паспорт.</p>')
      + '</article>';
  }

  function cardsHtml(found, limit){
    const cards = found.slice(0, limit).map(cardHtml).join('');
    return `<div class="mc-cards">${cards}</div>`;
  }

  function tableHtml(){
    const filters = readFilters();
    const found = filterItems(filters);
    const limit = 200;
    if (!found.length) return `<p class="th">Ни одного двигателя не найдено. Измените фильтры выше.</p>`;
    const note = found.length > limit ? `<p class="th">Показаны первые ${limit} из ${found.length}. Откройте «Показать всё» или уточните фильтр.</p>` : '';
    const speed = num(filters.speed);
    const bySpeed = Number.isFinite(speed) && speed > 0 ? found.filter(item => Number(item.n) > 0).length : 0;
    const speedNote = Number.isFinite(speed) && speed > 0
      ? ` Класс ${fmt(speed, 0)} об/мин: по паспортным оборотам ${bySpeed}, по числу полюсов ${found.length - bySpeed}. Прочерк в столбце n — в источнике обороты не указаны.`
      : '';
    const pickTools = picker ? `<span class="catalog-pick-summary" data-catalog-pick-count="motor_catalog">Выбрано: ${picker.size()}</span>`
      + '<button type="button" data-catalog-pick-all="motor_catalog">Выбрать видимые</button>'
      + '<button type="button" data-catalog-pick-clear="motor_catalog">Снять выбор</button>' : '';
    const toggle = `<p class="mc-layout">${pickTools}<button type="button" data-mc-layout="${useCards() ? 'table' : 'cards'}">${useCards() ? 'Показать таблицей' : 'Показать карточками'}</button>`
      + '<button type="button" data-mc-all>Показать всё</button></p>';
    const intro = `<p class="th">Найдено: ${found.length}. Кнопки передают паспортные данные в калькуляторы обмотчика.${speedNote}</p>${note}`;
    if (useCards()) return `${intro}${toggle}${cardsHtml(found, limit)}`;
    const rows = found.slice(0, limit).map(rowHtml).join('');
    return `${intro}${toggle}<div class="mc-scroll"><table>${headHtml()}<tbody>${rows}</tbody></table></div>`;
  }

  /* ---------------- Окно «Показать всё» ----------------------------------- */
  /* Окно показывает то же, что панель: найденное по фильтрам расчёта, а когда
   * фильтры не заданы — весь каталог. Внутри есть свой поиск по модели и тот же
   * предел в 200 строк с кнопкой «Показать ещё», чтобы окно открывалось быстро. */
  const ALL_LIMIT = 200;
  const allState = {search: '', limit: ALL_LIMIT, scroll: 0};
  let allDialog = null;

  function allFound(){
    const found = filterItems(readFilters());
    const query = fold(allState.search);
    return query ? found.filter(item => fold(item.m).includes(query)) : found;
  }

  function allBodyHtml(){
    const found = allFound();
    if (!found.length){
      return allState.search.trim()
        ? '<p class="th">По этому запросу ничего не найдено. Очистите поиск в окне.</p>'
        : '<p class="th">Ни одного двигателя не найдено. Измените фильтры в панели расчёта.</p>';
    }
    const rows = found.slice(0, allState.limit).map(rowHtml).join('');
    return `<table>${headHtml()}<tbody>${rows}</tbody></table>`;
  }

  function allFootText(){
    const found = allFound();
    if (!found.length) return '';
    const shown = Math.min(allState.limit, found.length);
    return `Показаны ${shown} из ${found.length}`;
  }

  function paintAll(){
    if (!allDialog) return;
    const body = allDialog.querySelector('#mcAllBody');
    const foot = allDialog.querySelector('#mcAllFoot');
    const count = allDialog.querySelector('#mcAllCount');
    const more = allDialog.querySelector('[data-mc-more]');
    const found = allFound().length;
    if (body) body.innerHTML = allBodyHtml();
    if (picker) picker.sync();
    if (foot) foot.textContent = allFootText();
    if (count) count.textContent = `Найдено моделей: ${found} · серии АИР, 4А, 5А, 6А, АИРЕ, АИМ, МТ/МТК/МТФ, ЭЦВ, лифтовые, двухскоростные`;
    if (more) more.hidden = found <= allState.limit;
  }

  function openAll(){
    if (typeof document === 'undefined') return;
    ensureStyle();
    if (!allDialog){
      allDialog = document.createElement('dialog');
      allDialog.id = 'mcAllDialog';
      allDialog.className = 'mc-dialog';
      allDialog.innerHTML = '<div class="mc-dialog-shell">'
        + '<div class="mc-dialog-head">'
        + '<div class="mc-dialog-title"><h2>Каталог двигателей: паспорт и обмотка</h2><p id="mcAllCount"></p></div>'
        + '<button type="button" class="mc-dialog-close" data-mc-close aria-label="Закрыть окно каталога">✕</button>'
        + '</div>'
        + '<div class="mc-dialog-search">'
        + '<input type="search" id="mcAllSearch" placeholder="Поиск по модели в окне" autocomplete="off" aria-label="Поиск по модели в окне каталога">'
        + '</div>'
        + '<div class="motor-catalog mc-dialog-body" id="mcAllBody"></div>'
        + '<div class="mc-dialog-foot"><span id="mcAllFoot"></span><span class="catalog-pick-summary" data-catalog-pick-count="motor_catalog"></span><button type="button" data-mc-more>Показать ещё</button></div>'
        + '</div>';
      document.body.appendChild(allDialog);
      allDialog.querySelector('#mcAllSearch').addEventListener('input', event => {
        allState.search = event.target.value;
        allState.limit = ALL_LIMIT;
        const body = allDialog.querySelector('#mcAllBody');
        if (body) body.scrollTop = 0;
        paintAll();
      });
    }
    const search = allDialog.querySelector('#mcAllSearch');
    if (search) search.value = allState.search;
    paintAll();
    hideReturn();
    if (!allDialog.open) allDialog.showModal();
    const body = allDialog.querySelector('#mcAllBody');
    if (body) body.scrollTop = allState.scroll || 0;
  }

  /* Кнопка возврата из калькулятора в то же окно каталога: без неё переход по
   * кнопке «Шаг и зоны» закрывал бы окно насовсем. */
  function showReturn(){
    if (typeof document === 'undefined' || !document.body) return;
    let button = document.getElementById('mcReturnButton');
    if (!button){
      button = document.createElement('button');
      button.id = 'mcReturnButton';
      button.type = 'button';
      button.className = 'mc-return';
      button.setAttribute('data-mc-return', '');
      document.body.appendChild(button);
    }
    button.textContent = '← Вернуться в каталог';
    button.hidden = false;
  }
  function hideReturn(){
    const button = typeof document !== 'undefined' ? document.getElementById('mcReturnButton') : null;
    if (button) button.hidden = true;
  }

  function renderTable(){
    if (typeof document === 'undefined') return;
    const host = document.getElementById('motorCatalogTable');
    if (!host) return;
    host.innerHTML = tableHtml();
    if (picker) picker.sync();
  }

  function panelHtml(){
    return `<section class="motor-catalog" id="motorCatalogPanel">`
      + '<h3>Каталог двигателей: паспорт и обмотка</h3>'
      + '<p class="th">Единый реестр паспортных и обмоточных данных. Фильтры задаются полями расчёта; таблица показывает найденные двигатели и передаёт параметры в калькуляторы. Класс скорости отбирает по паспортным оборотам, а при их отсутствии — по числу полюсов.</p>'
      + '<div id="motorCatalogTable"></div>'
      + '</section>';
  }

  function mount(tool){
    if (typeof document === 'undefined') return;
    if (!tool || tool.id !== 'motor_catalog') { if (picker) picker.clear(); return; }
    ensureStyle();
    bindEvents();
    /* Открытие каталога обычным путём снимает кнопку возврата: возвращаться
     * уже некуда, окно каталога закрыто. */
    hideReturn();
    const results = document.querySelector('#res');
    if (!results) return;
    const old = document.getElementById('motorCatalogPanel');
    if (old) old.remove();
    results.insertAdjacentHTML('afterend', panelHtml());
    renderTable();
  }

  const CALCULATOR_PREFILL = {
    winding_length_copper_r20: item => ({model: item.m, lst: item.L, Z: item.Z, Di: item.Di, y: item.Y, wf: item.w, d: item.d, a: item.a}),
    winding_recalc_voltage: item => ({model: item.m, w1: item.w, d1: item.d, U1: item.U}),
    winding_pitch_layout: item => ({model: item.m, Z: item.Z, p: item.k === null || item.k === undefined ? null : String(item.k)}),
    winding_from_stator_geometry: item => ({model: item.m, Di: item.Di, lst: item.L, p: item.k === null || item.k === undefined ? null : String(item.k), U: item.U})
  };
  const CALCULATOR_LABEL = {
    winding_length_copper_r20: 'Длина и R₂₀',
    winding_recalc_voltage: 'U и f',
    winding_pitch_layout: 'Шаг и зоны',
    winding_from_stator_geometry: 'По железу'
  };
  /* Кнопка показывается только когда в строке каталога есть все поля,
   * которые калькулятор принимает: иначе он открывался бы с пустыми данными. */
  function prefillFor(id, item){
    const build = CALCULATOR_PREFILL[id];
    if (!build) return null;
    const values = build(item);
    for (const value of Object.values(values)){
      if (value === null || value === undefined || value === '') return null;
    }
    return values;
  }

  function openFromCatalog(button){
    if (typeof document === 'undefined') return;
    const id = button.getAttribute('data-mc-open');
    const model = button.getAttribute('data-mc-model');
    const item = ITEMS.find(entry => entry.m === model);
    const prefill = item ? prefillFor(id, item) : null;
    if (!prefill) return;
    /* Переход из окна: запоминаем позицию, закрываем окно и оставляем кнопку
     * возврата, чтобы к каталогу можно было вернуться одним нажатием. */
    if (allDialog && allDialog.open){
      const body = allDialog.querySelector('#mcAllBody');
      allState.scroll = body ? body.scrollTop : 0;
      allDialog.close();
      showReturn();
    }
    if (typeof window !== 'undefined' && typeof window.openTool === 'function') window.openTool(id, prefill);
  }

  /* Обработчики вешаются один раз при первом монтировании панели: в Node
   * модуль загружается до появления document, поэтому регистрация при загрузке
   * не сработала бы. */
  let listening = false;
  function bindEvents(){
    if (listening || typeof document === 'undefined' || !document.addEventListener) return;
    listening = true;
    document.addEventListener('click', event => {
      if (!event.target || !event.target.closest) return;
      if (event.target.closest('[data-mc-return]')){
        event.preventDefault();
        hideReturn();
        openAll();
        return;
      }
      if (event.target.closest('[data-mc-close]')){
        event.preventDefault();
        if (allDialog) allDialog.close();
        return;
      }
      if (event.target.closest('[data-mc-more]')){
        event.preventDefault();
        allState.limit += ALL_LIMIT;
        paintAll();
        return;
      }
      if (event.target.closest('[data-mc-all]')){
        event.preventDefault();
        openAll();
        return;
      }
      /* Выбор другого расчёта в списке делает возврат в каталог бессмысленным. */
      if (event.target.closest('[data-o],.card')) hideReturn();
      const layoutButton = event.target.closest('[data-mc-layout]');
      if (layoutButton){
        event.preventDefault();
        layout = layoutButton.getAttribute('data-mc-layout') === 'cards' ? 'cards' : 'table';
        renderTable();
        return;
      }
      const button = event.target.closest('[data-mc-open]');
      if (!button) return;
      event.preventDefault();
      openFromCatalog(button);
    });
    const filterSelector = '#panel [data-k="query"],#panel [data-k="series"],#panel [data-k="poles"],#panel [data-k="speed"],#panel [data-k="Pmin"],#panel [data-k="Pmax"]';
    /* Фильтры панели действуют и на открытое окно: оно показывает ту же
     * выборку, поэтому после каждой правки перерисовываются оба вида. */
    const refresh = () => {
      renderTable();
      if (allDialog && allDialog.open){
        allState.limit = ALL_LIMIT;
        paintAll();
      }
    };
    document.addEventListener('input', event => {
      const target = event.target;
      if (!target || !target.matches || !target.matches(filterSelector)) return;
      refresh();
    });
    document.addEventListener('change', event => {
      const target = event.target;
      if (!target || !target.matches) return;
      if (!target.matches('#panel [data-k="series"],#panel [data-k="poles"],#panel [data-k="speed"]')) return;
      refresh();
    });
    /* Автоматический вид зависит от ширины панели: при изменении размера окна
     * или повороте экрана панель перерисовывается. Перерисовка отложена, иначе
     * 200 карточек собирались бы на каждый пиксель перетаскивания. */
    if (typeof window !== 'undefined' && window.addEventListener){
      let pending = 0;
      window.addEventListener('resize', () => {
        if (layout !== 'auto' || !document.getElementById('motorCatalogPanel')) return;
        clearTimeout(pending);
        pending = setTimeout(renderTable, 150);
      });
    }
  }

  /* ---------------- Регистрация инструментов ------------------------------- */
  const SERIES_OPTIONS = [['', 'Все серии']].concat(SERIES.map(item => [item.id, item.label]));
  /* Число полюсов от 2 до 24: в каталоге встречаются 14, 18, 20 и 22 (лифтовые,
   * двухскоростные, АОЛ2/АО2), поэтому список фильтра и списки в калькуляторах
   * должны совпадать с тем, что реально приходит из каталога. */
  const POLE_VALUES = Array.from({length: 12}, (unused, index) => 2 * (index + 1));
  const POLE_OPTIONS = [['', 'Любое число полюсов']].concat(POLE_VALUES.map(p => [String(p), String(p)]));
  /* Классы скорости: синхронная частота вращения при 50 Гц. Двухскоростные
   * двигатели попадают в класс той скорости, к которой относятся их обороты. */
  const SPEED_OPTIONS = [['', 'Любой класс скорости']].concat([
    [3000, 'около 3000 об/мин (2p = 2)'],
    [1500, 'около 1500 об/мин (2p = 4)'],
    [1000, 'около 1000 об/мин (2p = 6)'],
    [750, 'около 750 об/мин (2p = 8)'],
    [600, 'около 600 об/мин (2p = 10)'],
    [500, 'около 500 об/мин (2p = 12)']
  ].map(([value, label]) => [String(value), label]));
  const CONNECTION_OPTIONS = [['Y', 'Y — звезда (U_ф = U_л/√3)'], ['D', 'Δ — треугольник (U_ф = U_л)']];
  const POLE_CHOICES = POLE_VALUES.map(p => [String(p), String(p)]);

  const TOOLS = [
    {
      id: 'motor_catalog',
      s: 'mot',
      w: 1,
      n: 'Справочник обмотчика: каталог двигателей и паспорт обмотки',
      y: 'каталог обмотчика двигатели аир 4а 5а мт мтк аире эцв аим лифтовые двухскоростные паспорт обмотка пазы витки провод шаг справочник',
      f: [
        ['query', 'Поиск по модели', '', '', 't'],
        ['series', 'Серия двигателя', '', '', SERIES_OPTIONS],
        ['poles', 'Число полюсов 2p', '', '', POLE_OPTIONS],
        ['speed', 'Класс скорости', '', '', SPEED_OPTIONS],
        ['Pmin', 'Мощность от, кВт', 0, 'кВт'],
        ['Pmax', 'Мощность до, кВт (0 — без ограничения)', 0, 'кВт']
      ],
      fn: catalogSummary,
      th: 'Каталог собран из паспортных и обмоточных таблиц серий АИР, 4А, 5А, 6А, АИРЕ, АИМ, МТ/МТК/МТФ, лифтовых и двухскоростных двигателей. Для части серий обмоточные данные в доступных источниках отсутствуют: такие строки показывают паспорт без витков и провода. Совпадение модели с шильдиком проверяйте вручную: написание серии и индекса может отличаться.',
      t: [
        [{}, 1, 754, 0],
        [{query: 'АИР80В4'}, 1, 1, 0],
        [{query: 'аир80в4'}, 1, 1, 0],
        [{series: 'air'}, 1, 111, 0],
        [{query: 'нет такой модели'}, 2, 'Ничего не найдено', 0]
      ]
    },
    {
      id: 'winding_wire_parallel',
      s: 'mot',
      w: 2,
      n: 'Обмотка: замена провода на параллельные жилы',
      y: 'обмотка провод параллельные жилы замена сечения диаметр виток перемотка двигатель',
      f: [
        ['model', 'Модель двигателя (из каталога)', '', '', 't'],
        ['d1', 'Диаметр исходного провода, мм', 1.12, 'мм'],
        ['n1', 'Параллельных жил в исходном проводе', 1, 'шт'],
        ['n2', 'Требуемое число параллельных жил', 2, 'шт']
      ],
      fn: wireParallel,
      th: 'Сечение считается по геометрии круга: S = n·π·d²/4. Теоретический диаметр при новом числе жил d₂ = √(4·S₁/(π·n₂)); из ряда ГОСТ Р 51097 выбирается ближайший стандартный диаметр, отклонение суммарного сечения проверяется по допуску ±5 %. Допуск — инженерное правило пересчёта, а не нормативный предел: окончательно проверяйте заполнение паза и тепловой режим.',
      t: [
        [{d1: 1.12, n1: 1, n2: 2}, 0, 0.985, 0.002],
        [{d1: 1.12, n1: 1, n2: 2}, 1, 0.792, 0.003],
        [{d1: 1.12, n1: 1, n2: 2}, 2, 0.8, 1e-9],
        [{d1: 1.12, n1: 1, n2: 2}, 3, 1.005, 0.003],
        [{d1: 1.12, n1: 1, n2: 2}, 4, 2.04, 0.2],
        [{d1: 1.12, n1: 1, n2: 2}, 6, 'сечение в допуске ±5 %', 0]
      ]
    },
    {
      id: 'winding_slot_fill',
      s: 'mot',
      w: 3,
      n: 'Обмотка: коэффициент заполнения паза',
      y: 'обмотка паз заполнение коэффициент укладка трапеция изоляция клин перемотка',
      f: [
        ['model', 'Модель двигателя (из каталога)', '', '', 't'],
        ['b1', 'Ширина паза у зазора b₁, мм', 5.5, 'мм'],
        ['b2', 'Ширина паза у спинки b₂, мм', 7.5, 'мм'],
        ['h', 'Высота паза h, мм', 14, 'мм'],
        ['t', 'Толщина изоляции на сторону t_из, мм', 0.3, 'мм'],
        ['hk', 'Высота клина h_к, мм', 1.5, 'мм'],
        ['diz', 'Диаметр провода по изоляции, мм', 0.78, 'мм'],
        ['u', 'Проводов в пазу, шт', 68, 'шт']
      ],
      fn: slotFill,
      th: 'Площадь паза в свету для трапеции: S_чист = ((b₁ − 2·t_из) + (b₂ − 2·t_из))/2 · (h − 2·t_из − h_к). Коэффициент заполнения k_з = u·d_изол²/S_чист оценивает укладку по квадрату диаметра провода с изоляцией. Границы 0,72 и 0,76 — инженерные ориентиры практики перемотки, а не требование стандарта; фактическая укладка зависит от формы паза, изоляции и натяжения.',
      t: [
        [{b1: 5.5, b2: 7.5, h: 14, t: 0.3, hk: 1.5, diz: 0.78, u: 68}, 0, 70.21, 0.01],
        [{b1: 5.5, b2: 7.5, h: 14, t: 0.3, hk: 1.5, diz: 0.78, u: 68}, 1, 0.589, 0.001],
        [{b1: 5.5, b2: 7.5, h: 14, t: 0.3, hk: 1.5, diz: 0.78, u: 68}, 2, 'Свободная укладка', 0],
        [{b1: 5.5, b2: 7.5, h: 14, t: 0.3, hk: 1.5, diz: 0.78, u: 100}, 2, 'Критично: укладка невыполнима', 0]
      ]
    },
    {
      id: 'winding_recalc_voltage',
      adv: ["w1","d1","n1"],
      s: 'mot',
      w: 4,
      n: 'Обмотка: пересчёт на другое напряжение и частоту',
      y: 'обмотка пересчёт напряжение частота витки сечение звезда треугольник перемотка двигатель',
      f: [
        ['model', 'Модель двигателя (из каталога)', '', '', 't'],
        ['U1', 'Линейное напряжение исходной обмотки, В', 380, 'В'],
        ['c1', 'Схема исходной обмотки', 'Y', '', CONNECTION_OPTIONS],
        ['f1', 'Частота исходной обмотки, Гц', 50, 'Гц'],
        ['w1', 'Витков в фазе исходной обмотки', 68, 'вит'],
        ['d1', 'Диаметр провода исходной обмотки, мм', 0.71, 'мм'],
        ['n1', 'Параллельных жил', 1, 'шт'],
        ['U2', 'Линейное напряжение новой обмотки, В', 220, 'В'],
        ['c2', 'Схема новой обмотки', 'Y', '', CONNECTION_OPTIONS],
        ['f2', 'Частота новой обмотки, Гц', 50, 'Гц']
      ],
      fn: recalcVoltage,
      th: 'Витки пересчитываются по сохранению потока: w₂ = w₁·(U_ф2/U_ф1)·(f₁/f₂), сечение — обратно пропорционально: S₂ = S₁·(U_ф1/U_ф2)·(f₂/f₁). Фазное напряжение учитывает схему: Y — U_л/√3, Δ — U_л. Диаметр выбирается из ряда ГОСТ Р 51097 по ближайшему сечению. Расчёт не проверяет насыщение магнитопровода и нагрев: после перемотки контролируйте ток холостого хода и температуру.',
      t: [
        [{U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 220, c2: 'Y', f2: 50}, 2, 39, 0],
        [{U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 220, c2: 'Y', f2: 50}, 4, 0.684, 0.002],
        [{U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 220, c2: 'Y', f2: 50}, 6, 0.95, 1e-9],
        [{U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 440, c2: 'Y', f2: 60}, 2, 66, 0],
        [{U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 440, c2: 'Y', f2: 60}, 4, 0.410, 0.002],
        [{U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 440, c2: 'Y', f2: 60}, 6, 0.71, 1e-9],
        [{U1: 380, c1: 'Y', f1: 50, w1: 68, d1: 0.71, n1: 1, U2: 440, c2: 'Y', f2: 60}, 7, 0.75, 1e-9]
      ]
    },
    {
      id: 'winding_recalc_poles',
      s: 'mot',
      w: 5,
      n: 'Обмотка: пересчёт при смене числа полюсов',
      y: 'обмотка пересчёт число полюсов обороты витки насыщение спинка статора перемотка двигатель',
      f: [
        ['model', 'Модель двигателя (из каталога)', '', '', 't'],
        ['w1', 'Витков в фазе при исходном 2p₁', 176, 'вит'],
        ['p1', 'Исходное число полюсов 2p₁', '4', '', POLE_CHOICES],
        ['p2', 'Новое число полюсов 2p₂', '6', '', POLE_CHOICES],
        ['kw1', 'Обмоточный коэффициент k_w1', 0.96, ''],
        ['kw2', 'Обмоточный коэффициент k_w2', 0.96, ''],
        ['f', 'Частота сети, Гц', 50, 'Гц']
      ],
      fn: recalcPoles,
      th: 'Витки пересчитываются пропорционально числу полюсов: w₂ = w₁·(2p₂/2p₁)·(k_w1/k_w2). Синхронная частота n = 120·f/2p. Поток на полюс при неизменном напряжении и частоте зависит только от произведения w·k_w, поэтому предупреждение о насыщении спинки выдаётся при росте потока более 5 %. Пересчёт не заменяет проверку магнитной цепи: при смене полюсов меняются индукция в зубцах, пусковой момент и нагрев.',
      t: [
        [{w1: 176, p1: '4', p2: '6', kw1: 0.96, kw2: 0.96, f: 50}, 0, 264, 0],
        [{w1: 176, p1: '4', p2: '6', kw1: 0.96, kw2: 0.96, f: 50}, 1, 1000, 0],
        [{w1: 176, p1: '4', p2: '6', kw1: 0.96, kw2: 0.96, f: 50}, 2, 0.667, 0.002],
        [{w1: 176, p1: '4', p2: '6', kw1: 0.96, kw2: 0.96, f: 50}, 3, 'нет', 0]
      ]
    },
    {
      id: 'winding_pitch_layout',
      s: 'mot',
      w: 6,
      n: 'Обмотка: шаг и раскладка зон по пазам',
      y: 'обмотка шаг пазы раскладка зоны фаза полюсное деление q витки схема перемотка двигатель',
      f: [
        ['model', 'Модель двигателя (из каталога)', '', '', 't'],
        ['Z', 'Число пазов статора Z', 36, 'шт'],
        ['p', 'Число полюсов 2p', '4', '', POLE_CHOICES],
        ['layers', 'Число слоёв обмотки', '2', '', [['1', 'однослойная'], ['2', 'двухслойная']]]
      ],
      fn: pitchLayout,
      th: 'Число пазов на полюс и фазу q = Z/(3·2p), диаметральный шаг y₀ = Z/2p, рекомендуемый укороченный шаг y = round(0,82·y₀). Раскладка зон принята по 60-градусной схеме A–Z–B–X–C–Y, где Z, X, Y — обратные фазы C, A, B. Для дробного q зоны не кратны целому числу пазов: показан пофазный список пазов, а границы зон не строятся.',
      t: [
        [{Z: 36, p: '4', layers: '2'}, 0, 3, 0],
        [{Z: 36, p: '4', layers: '2'}, 1, 9, 0],
        [{Z: 36, p: '4', layers: '2'}, 2, '1–10', 0],
        [{Z: 36, p: '4', layers: '2'}, 3, 7, 0],
        [{Z: 36, p: '4', layers: '2'}, 4, '1–8', 0],
        [{Z: 36, p: '4', layers: '2'}, 5, 'A(1–3), Z(4–6), B(7–9), X(10–12), C(13–15), Y(16–18)', 0],
        [{Z: 24, p: '4', layers: '1'}, 0, 2, 0]
      ]
    },
    {
      id: 'winding_length_copper_r20',
      adv: ["hs","y","ns","a","reserve"],
      s: 'mot',
      w: 7,
      n: 'Обмотка: длина провода, масса меди и R₂₀',
      y: 'обмотка длина витка масса меди сопротивление фазы r20 перемотка двигатель провод',
      f: [
        ['model', 'Модель двигателя (из каталога)', '', '', 't'],
        ['lst', 'Длина сердечника l_ст, мм', 105, 'мм'],
        ['Di', 'Внутренний диаметр статора Di, мм', 87, 'мм'],
        ['hs', 'Высота паза, мм', 14, 'мм'],
        ['Z', 'Число пазов статора Z', 24, 'шт'],
        ['y', 'Шаг обмотки y, пазов', 5, 'пазов'],
        ['wf', 'Витков в фазе w_ф', 272, 'вит'],
        ['d', 'Диаметр провода, мм', 0.71, 'мм'],
        ['ns', 'Параллельных жил в витке', 1, 'шт'],
        ['a', 'Параллельных ветвей a', 1, 'шт'],
        ['reserve', 'Запас по длине, %', 5, '%']
      ],
      fn: lengthCopper,
      th: 'Полюсное деление по средней линии паза τ_y = π·(Di + h_паза)·y/Z; средняя длина витка l_ср = 2·l_ст + 2,4·τ_y + 40 мм; общая длина L_общ = 3·w_ф·l_ср. Масса меди m_Cu = L_общ·S·8,9·10⁻³·(1 + запас), сопротивление фазы R_ф = 0,0175·L_ф/(a·n_жил·S) при 20 °C, сопротивление линии R_лин = 2·R_ф. Формулы эмпирические: фактическая длина зависит от лобовых частей, натяжения и способа укладки.',
      t: [
        [{lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5}, 0, 66.10, 0.01],
        [{lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5}, 1, 408.65, 0.02],
        [{lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5}, 2, 333.46, 0.02],
        [{lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5}, 3, 1.234, 0.002],
        [{lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5}, 4, 4.913, 0.002],
        [{lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5}, 5, 9.827, 0.005],
        [{lst: 105, Di: 87, hs: 14, Z: 24, y: 5, wf: 272, d: 0.71, ns: 1, a: 1, reserve: 5}, 6, 0.396, 0.001]
      ]
    },
    {
      id: 'winding_from_stator_geometry',
      adv: ["Bd","kw"],
      s: 'mot',
      w: 8,
      n: 'Обмотка: расчёт по размерам железа статора',
      y: 'обмотка расчёт размеры железа статора поток полюс витки индукция зазор перемотка двигатель',
      f: [
        ['model', 'Модель двигателя (из каталога)', '', '', 't'],
        ['Di', 'Внутренний диаметр статора Di, мм', 87, 'мм'],
        ['lst', 'Длина сердечника l_ст, мм', 105, 'мм'],
        ['p', 'Число полюсов 2p', '4', '', POLE_CHOICES],
        ['U', 'Линейное напряжение, В', 380, 'В'],
        ['conn', 'Схема соединения', 'Y', '', CONNECTION_OPTIONS],
        ['f', 'Частота, Гц', 50, 'Гц'],
        ['Bd', 'Индукция в зазоре Bδ, Тл', 0.75, 'Тл'],
        ['kw', 'Обмоточный коэффициент k_w', 0.92, '']
      ],
      fn: fromGeometry,
      th: 'Полюсное деление τ = π·Di/2p; поток на полюс Φ = (2/π)·Bδ·τ·l_ст; витки фазы w_ф = round(U_ф/(4,44·f·Φ·k_w)). Индукция в зазоре принимается по типовым значениям для машины данного исполнения и должна подтверждаться расчётом магнитной цепи. Результат ориентировочный: он не учитывает насыщение зубцов и спинки, падение напряжения в обмотке и выбор плотности тока.',
      t: [
        [{Di: 87, lst: 105, p: '4', U: 380, conn: 'Y', f: 50, Bd: 0.75, kw: 0.92}, 0, 68.33, 0.01],
        [{Di: 87, lst: 105, p: '4', U: 380, conn: 'Y', f: 50, Bd: 0.75, kw: 0.92}, 1, 0.003426, 1e-6],
        [{Di: 87, lst: 105, p: '4', U: 380, conn: 'Y', f: 50, Bd: 0.75, kw: 0.92}, 2, 219.39, 0.01],
        [{Di: 87, lst: 105, p: '4', U: 380, conn: 'Y', f: 50, Bd: 0.75, kw: 0.92}, 3, 314, 0]
      ]
    }
  ];

  if (Array.isArray(T)){
    const known = new Set(T.map(tool => tool && tool.id));
    for (const tool of TOOLS) if (!known.has(tool.id)) T.push(tool);
  }

  function selectedCatalog(){
    if (!picker) return [];
    const entries = picker.entries();
    if (!entries.length) return [];
    const rows = entries.map(({payload: item}) => [
      item.m,
      SERIES_LABEL.get(item.s) || item.s || '—',
      fmt(item.P, 3),
      item.n ? fmt(item.n, 0) : '—',
      item.I ? fmt(item.I, 2) : '—',
      item.U ? fmt(item.U, 0) : '—',
      item.Z ?? '—',
      item.y || '—',
      item.w ?? '—',
      item.d ? fmt(item.d, 3) : '—'
    ]);
    return [{
      title: 'Каталог двигателей',
      summary: `Выбрано строк: ${rows.length}`,
      columns: ['Модель', 'Серия', 'P, кВт', 'n, об/мин', 'I, А', 'U, В', 'Z', 'y', 'w', 'd, мм'],
      rows
    }];
  }

  return {items: ITEMS, series: SERIES, wires: WIRES, filterItems, mount, tableHtml, selectedCatalog, selection: picker, tools: TOOLS.map(tool => tool.id)};
});
