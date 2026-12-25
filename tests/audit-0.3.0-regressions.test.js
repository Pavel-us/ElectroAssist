const assert = require('node:assert/strict');
const core = require('../src/core.js');
require('../src/core2.js');

const T = core.T;
const get = id => {
  const tool = T.find(t => t.id === id);
  assert.ok(tool, `calculator ${id} exists`);
  return tool;
};
const close = (actual, expected, tolerance, message) => {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${message}: expected ${expected}, got ${actual}`);
};
const row = (rows, label, unit) => {
  const found = rows.find(r => r[0] === label && (unit === undefined || r[2] === unit));
  assert.ok(found, `row "${label}"${unit ? ` (${unit})` : ''} exists`);
  return found;
};
const value = (rows, label, unit) => row(rows, label, unit)[1];

/* ---------- High: Y–Δ start logic ---------- */
{
  const tool = get('motor_star_delta_check');
  assert.ok(tool.f.some(f => f[0] === 'kp'), 'star–delta exposes the Iп/Iн ratio');
  const defaults = core.vals(tool);
  assert.equal(defaults.kp, 6.5, 'default starting-current ratio is 6.5');

  const starts = tool.fn({ ...defaults, load: 0.2 });
  close(value(starts, 'Ток линии при пуске в Y (оценка)', 'А'), 18 * 6.5 / 3, 1e-9,
    'star line current comes from the starting current, not the rated current');
  close(value(starts, 'Ток прямого пуска DOL (оценка)', 'А'), 117, 1e-9,
    'DOL starting current is Iн·Iп/Iн');
  close(value(starts, 'Пусковой момент в звезде (идеальная оценка)', '% от DOL'), 100 / 3, 1e-9,
    'available star torque is one third of DOL');
  assert.equal(row(starts, 'Условие разгона в звезде')[3], 'ok', '20 % load can accelerate in star');
  assert.equal(row(starts, 'Требуемый момент нагрузки')[3], 'ok', '20 % load is below 1/3 DOL');

  const heavy = tool.fn({ ...defaults, load: 0.9 });
  assert.equal(row(heavy, 'Условие разгона в звезде')[3], 'bad', '90 % load cannot accelerate in star');
  assert.equal(row(heavy, 'Требуемый момент нагрузки')[3], 'bad', '90 % load exceeds 1/3 DOL');

  assert.equal(tool.fn({ ...defaults, kp: 0 })[0][3], 'bad', 'zero starting-current ratio is rejected');
}

/* ---------- High: voltage imbalance by three magnitudes ---------- */
{
  const tool = get('voltage_imbalance');
  const defaults = core.vals(tool);
  assert.ok(tool.f.some(f => f[0] === 'mode'), 'imbalance exposes an explicit calculation method');
  assert.equal(defaults.mode, 'mag', 'magnitude method is the default');

  const mild = tool.fn({ ...defaults, Uab: 400, Ubc: 395, Uca: 405 });
  close(value(mild, 'Коэффициент обратной последовательности U₂/U₁', '%'),
    (405 - 395) / (Math.sqrt(3) * 400) * 100, 1e-9,
    'magnitude method uses (Umax−Umin)/(√3·Uavg)');
  assert.equal(row(mild, 'Сравнение с выбранным критерием')[3], 'ok', '1.44 % is within the IEC 2 % limit');
  assert.equal(row(mild, 'Метод расчёта несимметрии')[1], 'по трём модулям (оценка U₂/U₁)',
    'result states the magnitude method');

  const strong = tool.fn({ ...defaults, Uab: 400, Ubc: 380, Uca: 420 });
  close(value(strong, 'Коэффициент обратной последовательности U₂/U₁', '%'),
    40 / (Math.sqrt(3) * 400) * 100, 1e-9,
    '400/380/420 V must not be underestimated by a factor of two');
  assert.equal(row(strong, 'Сравнение с выбранным критерием')[3], 'bad', '5.77 % exceeds the IEC 2 % limit');

  const phasor = tool.fn({ ...defaults, mode: 'phasor' });
  assert.equal(row(phasor, 'Метод расчёта несимметрии')[1], 'по фазорам (измеренные углы)',
    'phasor method remains available as an explicit option');
  assert.equal(tool.fn({ ...defaults, mode: 'unknown' })[0][3], 'bad', 'unknown method is rejected');
}

/* ---------- Medium: starter input power ---------- */
{
  const tool = get('motor_starter_select');
  const defaults = core.vals(tool);
  const result = tool.fn(defaults);
  close(value(result, 'Расчётная входная активная мощность', 'Вт'),
    7.5 * 1000 / 0.89, 1e-6,
    'input active power is shaft power divided by efficiency');
}

/* ---------- Medium: FBG units are microstrain ---------- */
{
  const ids = ['fbg_temp_wl', 'fbg_strain_wl', 'fbg_temp_comp', 'fbg_temp_sens', 'fbg_strain_sens', 'fbg_error'];
  for (const id of ids) {
    const tool = get(id);
    for (const field of tool.f) {
      assert.notEqual(field[3], 'мε', `${id}/${field[0]} must not use millistrain`);
    }
    for (const result of tool.fn(core.vals(tool))) {
      assert.notEqual(result[2], 'мε', `${id}/${result[0]} must not use millistrain`);
    }
  }
  const errorTool = get('fbg_error');
  assert.equal(errorTool.f.find(f => f[0] === 'K_ε')[3], 'пм/µε', 'strain sensitivity is pm/µε');
  const result = errorTool.fn(core.vals(errorTool));
  assert.equal(row(result, 'Погрешность деформации σ_ε')[2], 'µε', 'uncertainty is reported in µε');
  close(value(result, 'Погрешность деформации σ_ε'), 4.487637, 1e-3,
    'default FBG uncertainty is 4.49 µε, not 4490 µε');
}

/* ---------- Medium: ΔU at conductor operating temperature ---------- */
{
  const tempLabel = insul => insul === 'pvc' ? '70 °C (ПВХ)' : '90 °C (XLPE)';
  const insulationTests = [
    { id: 'quick', main: insul => `Падение напряжения при ${tempLabel(insul)}`, cold: 'Падение напряжения при 20 °C' },
    { id: 'cablebybreaker', main: insul => `Падение напряжения при ${tempLabel(insul)}`, cold: 'Падение напряжения при 20 °C' },
    { id: 'cablebywire', main: insul => `Падение напряжения при Iдоп, ${tempLabel(insul)}`, cold: 'Падение напряжения при 20 °C' },
    { id: 'cablebydrop', main: insul => `Падение напряжения при ${tempLabel(insul)}`, cold: 'Падение напряжения при 20 °C' }
  ];
  for (const { id, main, cold } of insulationTests) {
    const tool = get(id);
    const defaults = core.vals(tool);
    assert.equal(defaults.insul, 'pvc', `${id}: PVC is the default insulation`);
    const pvc = tool.fn({ ...defaults, insul: 'pvc' });
    const xlpe = tool.fn({ ...defaults, insul: 'xlpe' });
    const pvcMain = value(pvc, main('pvc'), '%');
    const pvcCold = value(pvc, cold, '%');
    assert.ok(pvcMain > pvcCold, `${id}: 70 °C drop must exceed the 20 °C reference`);
    assert.ok(value(xlpe, main('xlpe'), '%') > pvcMain, `${id}: XLPE at 90 °C gives a larger drop`);
    close(value(xlpe, cold, '%'), pvcCold, 1e-9, `${id}: 20 °C reference does not depend on insulation`);
    assert.equal(tool.fn({ ...defaults, insul: 'unknown' })[0][3], 'bad', `${id}: unknown insulation is rejected`);
  }

  for (const id of ['cablebybreaker', 'cablebywire', 'cablebydrop']) {
    const tool = get(id);
    const manual = id === 'cablebydrop' ? 'T' : 'condT';
    assert.deepEqual(tool.show && tool.show[manual], { field: 'insul', equals: 'custom' },
      `${id}: manual conductor temperature is shown only for the custom option`);
  }

  const wire = get('cablebywire');
  const wireDefaults = core.vals(wire);
  assert.equal(value(wire.fn({ ...wireDefaults, insul: 'pvc' }), 'Температура жилы для расчёта R'), 70,
    'PVC conductor temperature is displayed as 70 °C');
  assert.equal(value(wire.fn({ ...wireDefaults, insul: 'xlpe' }), 'Температура жилы для расчёта R'), 90,
    'XLPE conductor temperature is displayed as 90 °C');

  const drop = get('cablebydrop');
  const dropDefaults = core.vals(drop);
  const custom = drop.fn({ ...dropDefaults, insul: 'custom', T: 20 });
  close(value(custom, 'Падение напряжения при 20 °C (вручную)', '%'),
    value(drop.fn({ ...dropDefaults, insul: 'pvc' }), 'Падение напряжения при 20 °C', '%'), 1e-9,
    'custom 20 °C selection reproduces the 20 °C reference');
  assert.ok(!custom.some(r => r[0] === 'Падение напряжения при 20 °C'),
    'custom 20 °C does not duplicate the 20 °C reference row');

  /* cablemulti requires a normative ampacity table; use a deterministic one. */
  const previousWindow = global.window;
  const table = {};
  for (const section of [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630, 800, 1000]) table[section] = 1000;
  global.window = { EANormative: { ampacityTable: () => table } };
  try {
    const multi = get('cablemulti');
    const defaults = core.vals(multi);
    assert.equal(defaults.insul, 'pvc', 'cablemulti defaults to PVC');
    const pvc = multi.fn({ ...defaults, insul: 'pvc' });
    const xlpe = multi.fn({ ...defaults, insul: 'xlpe' });
    const pvcMain = value(pvc, 'Падение напряжения при 70 °C (ПВХ)', '%');
    const pvcCold = value(pvc, 'Падение напряжения при 20 °C', '%');
    assert.ok(pvcMain > pvcCold, 'cablemulti reports 70 °C drop above the 20 °C reference');
    assert.ok(value(xlpe, 'Падение напряжения при 90 °C (XLPE)', '%') > pvcMain, 'cablemulti raises ΔU for XLPE');
    close(value(xlpe, 'Падение напряжения при 20 °C', '%'), pvcCold, 1e-9,
      'cablemulti 20 °C reference does not depend on insulation');
  } finally {
    global.window = previousWindow;
  }
}

/* ---------- Medium: a single temperature-dependent resistivity helper ---------- */
{
  close(core.earho('cu', 20), 0.01724, 1e-12, 'copper resistivity at 20 °C');
  close(core.earho('al', 20), 0.0282, 1e-12, 'aluminium resistivity at 20 °C');
  close(core.earho('cu', 70), 0.01724 * (1 + 0.00393 * 50), 1e-12, 'copper resistivity at 70 °C');
  close(core.earho('al', 90), 0.0282 * (1 + 0.00403 * 70), 1e-12, 'aluminium resistivity at 90 °C');
}

/* ---------- Minor: strict ph comparison in cable_sizing_full ---------- */
{
  const tool = get('cable_sizing_full');
  const defaults = core.vals(tool);
  const asString = tool.fn({ ...defaults, ph: '3' });
  const asNumber = tool.fn({ ...defaults, ph: 3 });
  assert.deepEqual(asNumber, asString, 'numeric phase count 3 selects the same three-phase column as "3"');
}

/* ---------- Low: kip_channel_error formatting ---------- */
{
  const result = get('kip_channel_error').fn(core.vals(get('kip_channel_error')));
  const range = row(result, 'Погрешность RSS относительно нижнего предела')[1];
  assert.match(range, /^-?\d+([.,]\d{1,5})? … -?\d+([.,]\d{1,5})?$/u,
    'RSS range is formatted to at most five decimals');
  assert.ok(!/\.\d{6,}/.test(range), 'RSS range does not leak raw long decimals');
}

/* ---------- Low: calibration default date is today ---------- */
{
  const tool = get('cal');
  const now = new Date();
  const iso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  const defaults = core.vals(tool);
  assert.equal(defaults.last, iso, 'default calibration date is the current date');
  const result = tool.fn(defaults);
  assert.notEqual(row(result, 'Статус')[1], 'просрочена', 'a fresh default is not reported as overdue');
  assert.ok(value(result, 'Осталось дней') >= 0, 'remaining days are not negative on first run');
}

/* ---------- Low: Wheeler coefficients ---------- */
{
  const tool = get('coil');
  const result = tool.fn(core.vals(tool));
  const expected = 4 * 900 / (45.72 * 2 + 101.6 * 3);
  close(value(result, 'Индуктивность', 'мкГн'), expected, 1e-9, 'Wheeler uses 45.72 and 101.6');
  close(value(result, 'Индуктивность', 'мкГн'), 9.0854, 1e-4, 'default Wheeler result is 9.085 µH');
}

/* ---------- Low: VFD slip-based speed ---------- */
{
  const tool = get('vfd');
  const defaults = core.vals(tool);
  close(value(tool.fn(defaults), 'Обороты под нагрузкой', 'об/мин'), 889.027, 1e-3,
    'fan at 30 Hz runs near 889 rpm');
  close(value(tool.fn({ ...defaults, ld: 'c' }), 'Обороты под нагрузкой', 'об/мин'), 870, 1e-6,
    'constant torque at 30 Hz runs near 870 rpm');
  close(value(tool.fn({ ...defaults, ld: 'p' }), 'Обороты под нагрузкой', 'об/мин'), 847.995, 1e-3,
    'constant power at 30 Hz runs near 848 rpm');
}

/* ---------- Low: reactive-power compensation ---------- */
{
  const tool = get('comp');
  const defaults = core.vals(tool);
  assert.ok(['U', 'f', 'conn'].every(key => tool.f.some(f => f[0] === key)),
    'compensation exposes voltage, frequency and connection');
  const result = tool.fn(defaults);
  close(value(result, 'Мощность батареи Qc', 'квар'), 100 * (Math.tan(Math.acos(0.7)) - Math.tan(Math.acos(0.95))), 1e-9,
    'Qc = P·(tgφ1 − tgφ2)');
  close(value(result, 'Полная мощность до компенсации S₁', 'кВА'), 100 / 0.7, 1e-9, 'S₁ = P/cosφ1');
  close(value(result, 'Полная мощность после компенсации S₂', 'кВА'), 100 / 0.95, 1e-9, 'S₂ = P/cosφ2');
  assert.ok(value(result, 'Ток батареи', 'А') > 0, 'battery current is reported');
  assert.ok(value(result, 'Ёмкость на фазу', 'мкФ') > 0, 'capacitance per phase is reported');

  const star = tool.fn({ ...defaults, conn: 'star' });
  close(value(star, 'Ёмкость на фазу', 'мкФ'), 3 * value(result, 'Ёмкость на фазу', 'мкФ'), 1e-9,
    'star connection needs three times the per-phase capacitance of delta');

  assert.equal(tool.fn({ ...defaults, c1: 0 })[0][3], 'bad', 'cosφ = 0 is rejected');
  assert.equal(tool.fn({ ...defaults, c1: 1.2 })[0][3], 'bad', 'cosφ > 1 is rejected');
  assert.equal(tool.fn({ ...defaults, conn: 'zigzag' })[0][3], 'bad', 'unknown connection is rejected');

  const noBattery = tool.fn({ ...defaults, c1: 0.95, c2: 0.9 });
  assert.equal(value(noBattery, 'Мощность батареи Qc', 'квар'), 0, 'Qc is clamped at zero');
  assert.ok(noBattery.some(r => r[0] === 'Компенсация не требуется'), 'no-compensation case is explained');
}

/* ---------- Minor: MCCB standard attribution ---------- */
{
  const result = get('mccb_calibration_csa_5_16').fn(core.vals(get('mccb_calibration_csa_5_16')));
  const trip = row(result, 'Тип срабатывания (IEC 60898-1)');
  assert.match(trip[1], /Тип [BCD]/, 'trip type row is labelled with IEC 60898-1');
  assert.match(row(result, 'Основание')[1], /IEC 60947-2/,
    'calibration currents remain attributed to IEC 60947-2');
  assert.match(row(result, 'Основание')[1], /IEC 60898-1/,
    'trip types B/C/D are attributed to IEC 60898-1');
}

/* ---------- Minor: intrinsic safety cable C/L and status ---------- */
{
  const tool = get('intrinsic_safety_loop_check');
  assert.ok(['Lc', 'Ckm', 'Lkm'].every(key => tool.f.some(f => f[0] === key)),
    'intrinsic-safety check accepts cable length and per-km C/L');
  const defaults = core.vals(tool);
  const result = tool.fn(defaults);
  close(value(result, 'Ci кабеля (Cуд × L)', 'мкФ'), 0.01, 1e-12, 'cable capacitance is Cуд·L');
  close(value(result, 'Ci всего (прибор + кабель)', 'мкФ'), 0.04, 1e-12, 'total Ci includes the cable');
  close(value(result, 'Li кабеля (Lуд × L)', 'мГн'), 0.1, 1e-12, 'cable inductance is Lуд·L');
  close(value(result, 'Li всего (прибор + кабель)', 'мГн'), 1.1, 1e-12, 'total Li includes the cable');
  assert.equal(row(result, 'Статус')[3], 'warn', 'all checks passing is a preliminary pass, not red');

  const tooMuchCapacitance = tool.fn({ ...defaults, Ckm: 10 });
  assert.equal(row(tooMuchCapacitance, 'Ci кабеля+прибора ≤ Co')[3], 'bad',
    'total cable capacitance can fail the Ci ≤ Co check');
  assert.equal(row(tooMuchCapacitance, 'Статус')[3], 'bad', 'failed check makes the status red');
}

/* ---------- Minor: SPD Uc status, level labels, typos ---------- */
{
  const spd = get('spd_select');
  assert.equal(row(spd.fn(core.vals(spd)), 'Uc против номинального напряжения')[3], 'ok',
    'satisfied Uc check is reported as ok');

  const level = get('lvlvol');
  const result = level.fn(core.vals(level));
  assert.ok(result.some(r => r[0] === 'Уровень в СИ'), 'SI level row is named explicitly');
  assert.ok(result.some(r => r[0] === 'Уровень в выбранной единице'), 'converted level row is named explicitly');
  const levelLabels = result.filter(r => /^Уровень/.test(r[0])).map(r => r[0]);
  assert.equal(new Set(levelLabels).size, levelLabels.length, 'level rows have distinct labels');

  const optical = get('opt_length').fn(core.vals(get('opt_length')));
  assert.ok(!/Temperature/.test(row(optical, 'Ограничение')[1]), 'opt_length no longer contains the "Temperature" typo');

  const busbarTool = get('busbarcalc');
  const previousTables = global.EAExtraTablesData;
  global.EAExtraTablesData = { tables: { 'IEC-61439-1-Busbars-Cu': { rows: { '40x5': [0, 0, 0, 500, 25] } } } };
  try {
    const busbar = busbarTool.fn({ ...core.vals(busbarTool), normProfile: 'iec' });
    assert.ok(busbar.some(r => r[0] === 'Потери на одном метре шины'), 'busbar loss row is spelled correctly');
    assert.ok(!busbar.some(r => r[0] === 'Потери на одно метровой шинe'), 'old busbar typo is gone');
  } finally {
    global.EAExtraTablesData = previousTables;
  }
}

/* ---------- Deliberate non-change: NEC/CSA tool IDs ---------- */
{
  assert.ok(T.some(t => t.id === 'motor_nec_430'), 'motor_nec_430 is kept for compatibility');
  assert.ok(T.some(t => t.id === 'nec_egc_250_122'), 'nec_egc_250_122 is kept for compatibility');
}

console.log('Аудит 0.3.0: регрессии по Y–Δ, несимметрии, ΔU, ФБГ, пускателю, форматированию, датам, катушке, ЧРП, компенсации, MCCB, Ex i, УЗИП, уровню и опечаткам — PASS');
