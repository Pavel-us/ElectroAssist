/* ElectroAssist catalog structure used by the interface and search.
 * Contains catalog metadata only; calculations and tool definitions remain in
 * their corresponding modules.
 */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACatalogStructure = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';
  const SECTIONS = Object.freeze([
    {key:"sil", title:"Силовая электрика", subsections:Object.freeze([
      {name:"Мощность, ток и быстрый подбор", ids:Object.freeze(["quick", "power"])},
      {name:"Нагрев и тепловые расчёты", ids:Object.freeze(["heater", "water"])},
      {name:"Компенсация реактивной мощности", ids:Object.freeze(["comp", "capacitor_kvar"])},
      {name:"Учёт энергии", ids:Object.freeze(["meter", "energy"])},
      {name:"Качество электроэнергии и распределение нагрузки", ids:Object.freeze(["phasebalance", "voltage_imbalance", "current_imbalance", "harmonics_thd", "neutral", "power_quality_check"])},
      {name:"Освещение и резервное питание", ids:Object.freeze(["emergency_lighting", "lighting_load", "lighting_flux", "lighting_norm", "lighting_point", "luminaire_check", "led_strip", "led_strip_drop", "lighting_protect"])}
    ])},
    {key:"mot", title:"Двигатели и электроприводы", subsections:Object.freeze([
      {name:"Электродвигатели: параметры и подбор", ids:Object.freeze(["motor", "cap1", "step", "motor_current_power", "motor_measurements", "motor_speed_torque", "motor_select"])},
      {name:"Приводы и ЧРП", ids:Object.freeze(["vfd_catalog", "vfd_accessories", "vfdreactor", "vfd", "accel", "vfd_brake_resistor_select", "vfd_filter_select"])},
      {name:"Пуск, пускатели и коммутация", ids:Object.freeze(["start", "motorstart", "motor_starter_select", "motor_reversing_starter", "motor_star_delta_check", "contactor_test_iec_60947_4"])},
      {name:"Защита и режимы работы двигателя", ids:Object.freeze(["motor_nec_430", "motor_duty_cycle_iec_60034_1", "motor_temp_rise_iec_60034_1", "overload_relay_iec_60947_4_1", "motor_losses_iec_60034_2_2"])},
      {name:"Справочник обмотчика", ids:Object.freeze(["motor_catalog", "winding_wire_parallel", "winding_slot_fill", "winding_recalc_voltage", "winding_recalc_poles", "winding_pitch_layout", "winding_length_copper_r20", "winding_from_stator_geometry"])}
    ])},
    {key:"trafo", title:"Трансформаторы", subsections:Object.freeze([
      {name:"Параметры и расчёт", ids:Object.freeze(["trafo", "trafoinrush", "transformer_winding", "transformer_turns"])},
      {name:"Потери, КПД и параллельная работа", ids:Object.freeze(["trafo_perf", "transformer_parallel_compat"])},
      {name:"Справочник трансформаторов", ids:Object.freeze(["transformer_catalog"])}
    ])},
    {key:"cab", title:"Кабели, провода и шины", subsections:Object.freeze([
      {name:"Комплексный подбор и проверка", ids:Object.freeze(["cable_catalog", "cablemulti", "cablebybreaker", "cablebywire", "cablebydrop", "cable_sizing_full", "cable_protect"])},
      {name:"Падение напряжения и параметры линии", ids:Object.freeze(["cablelength", "cableparams", "distributed"])},
      {name:"Ток КЗ и термическая стойкость", ids:Object.freeze(["cablesc", "cablethermal", "network_sc", "cable_max_length_ik"])},
      {name:"Прокладка, каналы, вводы и трассы", ids:Object.freeze(["conduitfill", "cable_gland_select", "cable_routing_planner"])},
      {name:"Шины и токопроводы", ids:Object.freeze(["busbarcalc", "busbar", "busbar_package_box_pue"])},
      {name:"Проводники: сопротивление, длина и сечение", ids:Object.freeze(["wirelengthr", "wiresectionr", "wireRls", "conductor_area_geometry"])},
      {name:"Кабели КИПиА и измерительные линии", ids:Object.freeze(["instrument_cable_check"])},
      {name:"Нагрев и перегрузка проводников", ids:Object.freeze(["conductor_heat"])},
      {name:"Допустимые токи и поправочные коэффициенты", ids:Object.freeze(["cable_ampacity_correct", "bare_wire_ampacity_pue", "bare_round_misc_ampacity_pue", "cable_overload_pue"])},
      {name:"Воздушные линии", ids:Object.freeze(["vl_min_section_pue", "vl_corona_diameter_pue"])}
    ])},
    {key:"prot", title:"Электрическая защита и безопасность", subsections:Object.freeze([
      {name:"УЗИП и защита от перенапряжений", ids:Object.freeze(["mov", "spd_select", "spd_check"])},
      {name:"Заземление и молниезащита", ids:Object.freeze(["earth", "lightning_protection_screen", "vl_earthing_limit_pue", "earth_electrode_min_pue", "nec_egc_250_122"])},
      {name:"Защита от поражения током: УЗО и петля КЗ", ids:Object.freeze(["loop", "loop2", "uzosel", "uzotest", "rcd_type_select"])},
      {name:"Аппараты защиты и координация", ids:Object.freeze(["mcb", "motor_mpcb_select", "motor_fuse_select", "motor_coordination_check", "selectivity_check", "mccb_calibration_csa_5_16", "thermal_relay_select"])},
      {name:"Электробезопасность и специальные зоны", ids:Object.freeze(["fire_zone_ip_pue"])}
    ])},
    {key:"kip", title:"КИПиА — датчики и измерения", subsections:Object.freeze([
      {name:"Исполнительные механизмы", ids:Object.freeze(["valve", "pump"])},
      {name:"Температура", ids:Object.freeze(["rtd", "kty84", "tc", "ntc", "ics"])},
      {name:"Уровень и гидравлика", ids:Object.freeze(["lvlvol", "lvlrange", "hydro", "pipe_sizing_flow"])},
      {name:"Расход", ids:Object.freeze(["flowpulse", "dpflow", "massflow", "gas_standard_conditions_full", "dpflow_iso5167_equation"])},
      {name:"Давление и поверка датчиков", ids:Object.freeze(["pcal", "vari"])},
      {name:"Весоизмерительные датчики и весы", ids:Object.freeze(["strain_gauge_bridge", "load_cell_verify", "load_cell_calibration", "load_cell_select", "weighing_scales_r76", "scale_verification_check", "hook_load_indicator"])},
      {name:"Сигналы, интерфейсы и ЭМС", ids:Object.freeze(["plc_sensor_compat", "signal_isolator_select", "emc_coupling_estimate", "signal_scaling_diagnostics", "loop_voltage_budget", "emc_cable_guidance"])},
      {name:"Искробезопасность", ids:Object.freeze(["intrinsic_safety_loop_check"])},
      {name:"Погрешность и градуировка канала", ids:Object.freeze(["kip_channel_error", "calibration_curve_points"])}
    ])},
    {key:"asu", title:"АСУ ТП и автоматизация", subsections:Object.freeze([
      {name:"Протоколы и обработка данных", ids:Object.freeze(["crc", "fl", "rs485_modbus_timing", "rs485_termination"])},
      {name:"Аналоговые входы и модули", ids:Object.freeze(["scale", "sieres"])},
      {name:"Шкафы, питание и коммутация", ids:Object.freeze(["cab", "asu_interposing_relay", "asu_psu_select", "control_transformer_select", "ssr_select", "coil_suppressor_select", "asu_redundant_psu", "asu_dc_ups_select", "asu_branch_protection", "terminal_distribution_check"])},
      {name:"Энкодеры и обратная связь", ids:Object.freeze(["enc"])},
      {name:"Регулирование и динамика", ids:Object.freeze(["process_step_response", "pid_zn_tuning", "process_second_order_smith", "smith_predictor_sim", "pid_closed_loop_sim"])}
    ])},
    {key:"el", title:"Электроника и электрические цепи", subsections:Object.freeze([
      {name:"Катушки и магнитные элементы", ids:Object.freeze(["coil"])},
      {name:"Законы Ома и расчёт цепей", ids:Object.freeze(["ohm", "div", "current_divider", "series_drop", "star_delta_res", "joule_heat"])},
      {name:"Полупроводники и компоненты", ids:Object.freeze(["led", "zener", "bridge", "voltage_capacitor"])},
      {name:"Реактивные и частотные цепи", ids:Object.freeze(["rc", "lc", "combo", "passive_component_network_select"])},
      {name:"Маркировка и номиналы", ids:Object.freeze(["e24", "color", "cap_marking", "movcode", "smdr", "indcol"])},
      {name:"Радиочастотные и сигнальные", ids:Object.freeze(["coax", "voltage_dbm"])},
      {name:"Измерительные цепи", ids:Object.freeze(["indmeas", "ammeter_burden_resistance", "measurement_circuit_design"])}
    ])},
    {key:"dg", title:"Поиск повреждений и изоляция", subsections:Object.freeze([
      {name:"Поиск места повреждения", ids:Object.freeze(["short", "open"])},
      {name:"Изоляция и испытания", ids:Object.freeze(["insul", "insnorm"])},
      {name:"Приборы и измерения при поиске повреждений", ids:Object.freeze(["microohm4w"])}
    ])},
    {key:"met", title:"Метрология", subsections:Object.freeze([
      {name:"Погрешность приборов", ids:Object.freeze(["mm", "redu", "rms", "tcorr"])},
      {name:"Поверка и калибровка", ids:Object.freeze(["cal"])},
      {name:"Мощность и качество измерений", ids:Object.freeze(["twowatt"])},
      {name:"Бюджет неопределённости", ids:Object.freeze(["metrology_error_budget_full"])},
      {name:"Температурные поправки", ids:Object.freeze(["resistance_temperature_correction", "resistance_tcr_two_point", "winding_temperature_resistance", "temperature_correction_expansion"])}
    ])},
    {key:"cv", title:"Конвертеры и прикладные пересчёты", subsections:Object.freeze([
      {name:"Базовые физические величины", ids:Object.freeze(["cv_temp", "cv_len", "cv_press", "cv_pow", "cv_energy", "cv_speed", "cv_flow", "cv_torque", "cv_force", "cv_mass", "cv_vol", "cv_time", "cv_area", "cv_freq", "cv_angle", "cv_lux", "cv_visc", "cv_dose"])},
      {name:"Электрические и магнитные величины", ids:Object.freeze(["cv_battery", "awg", "resconduct", "peak_rms", "swg_wire", "phi_trig", "gauss_tesla", "rpm_linear"])},
      {name:"Автономность и питание", ids:Object.freeze(["battery_runtime"])},
      {name:"Радиотехника и сигналы", ids:Object.freeze(["antenna_length"])},
      {name:"Данные, ИТ и системы", ids:Object.freeze(["cctv_storage", "data_units"])}
    ])},
    {key:"fot", title:"Волоконно-оптические технологии", subsections:Object.freeze([
      {name:"Оптические линии", ids:Object.freeze(["opt_att", "opt_loss_total", "opt_budget", "opt_splice_loss", "opt_length", "opt_margin"])},
      {name:"Пересчёт величин", ids:Object.freeze(["fot_dbm_mw", "fot_mw_dbm", "fot_nm_pm", "fot_pm_nm"])},
      {name:"ФБГ-датчики", ids:Object.freeze(["fbg_temp_wl", "fbg_strain_wl", "fbg_temp_comp", "fbg_temp_sens", "fbg_strain_sens", "fbg_error"])},
      {name:"Распределённые измерения", ids:Object.freeze([])},
      {name:"Справочник", ids:Object.freeze([])}
    ])}
  ]);
  const FAULTS = Object.freeze([
    {key:'faults', title:"Диагностика", subsections:Object.freeze([
      {name:'Поиск неисправностей', ids:Object.freeze(["fault_vfd", "fault_plc", "fault_kip", "fault_network", "fault_all"])}
    ])}
  ]);
  const FAULT_POSITION = SECTIONS.findIndex(section => section.key === 'asu') + 1;
  const ALL = Object.freeze(SECTIONS.slice(0, FAULT_POSITION).concat(FAULTS, SECTIONS.slice(FAULT_POSITION)));
  const BY_ID = Object.freeze((function(){
    const map = {};
    for (const section of ALL) {
      section.subsections.forEach(function(subsection, index){
        for (const id of subsection.ids) {
          if (map[id]) throw new Error('catalog-structure: duplicate id ' + id);
          map[id] = { section: section.key, sectionTitle: section.title, subsection: subsection.name, subsectionIndex: index };
        }
      });
    }
    return map;
  })());
  const CALCULATION_IDS = Object.freeze(SECTIONS.reduce(function(acc, section){
    section.subsections.forEach(function(subsection){ acc.push.apply(acc, subsection.ids); });
    return acc;
  }, []));
  function entry(id){ return BY_ID[id] || null; }
  function sectionOf(id){ const e = entry(id); return e ? e.section : null; }
  function sectionTitle(key){ const section = SECTIONS.find(function(s){ return s.key === key; }); return section ? section.title : key; }
  function subsectionOf(id){ const e = entry(id); return e ? e.subsection : null; }
  function subsectionsFor(key){ const section = SECTIONS.find(function(s){ return s.key === key; }); return section ? section.subsections : []; }
  function subsectionNames(key){ return subsectionsFor(key).map(function(subsection){ return subsection.name; }); }
  function idsForSection(key){ const out = []; subsectionsFor(key).forEach(function(subsection){ out.push.apply(out, subsection.ids); }); return out; }
  function subsectionIds(key, name){ const section = SECTIONS.find(function(s){ return s.key === key; }); if (!section) return []; const sub = section.subsections.find(function(x){ return x.name === name; }); return sub ? sub.ids.slice() : []; }
  function counts(){ const out = {}; SECTIONS.forEach(function(section){ out[section.key] = idsForSection(section.key).length; }); return out; }
  return {
    SECTIONS,
    FAULTS,
    ALL,
    BY_ID,
    CALCULATION_IDS,
    CALCULATION_COUNT: CALCULATION_IDS.length,
    FAULT_IDS: FAULTS[0].subsections[0].ids,
    entry,
    sectionOf,
    sectionTitle,
    subsectionOf,
    subsectionsFor,
    subsectionNames,
    subsectionIds,
    idsForSection,
    counts
  };
});
