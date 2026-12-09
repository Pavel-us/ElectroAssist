/* Curated cross-section relations for the offline Wiki.
 *
 * relatedTools() used to keep only tools from the same top-level section. After
 * the approved Stage 2A moves several meaningful pairs cross section borders,
 * so the pairs below are explicit and symmetric. Every ID is a registered
 * calculator; a test verifies the map against the live registry.
 */
(function(root, factory){
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACatalogRelations = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';
  const PAIRS = Object.freeze([
    /* Moved tools: the links that used to be implicit inside one section. */
    ['mov', 'movcode'],
    ['loop', 'cablelength'],
    ['loop', 'cablesc'],
    ['loop2', 'cablelength'],
    ['loop2', 'cablesc'],
    ['wirelengthr', 'microohm4w'],
    ['wiresectionr', 'microohm4w'],
    ['wireRls', 'microohm4w'],
    ['conductor_area_geometry', 'wiresectionr'],
    ['conductor_area_geometry', 'awg'],
    ['conductor_heat', 'insul'],
    ['conductor_heat', 'insnorm'],
    ['enc', 'vfd'],
    ['vl_earthing_limit_pue', 'vl_min_section_pue'],
    ['temperature_correction_expansion', 'rtd'],
    ['temperature_correction_expansion', 'tc'],
    ['temperature_correction_expansion', 'ntc'],
    ['spd_check', 'spd_select'],
    /* Pairs kept in one section and pairs documented as close in purpose. */
    ['pump', 'valve'],
    ['conductor_heat', 'cablethermal'],
    ['cablesc', 'network_sc'],
    ['cablemulti', 'cable_sizing_full'],
    ['kip_channel_error', 'metrology_error_budget_full'],
    ['signal_scaling_diagnostics', 'scale'],
    ['wirelengthr', 'wiresectionr'],
    ['wiresectionr', 'wireRls'],
    ['massflow', 'gas_standard_conditions_full'],
    ['busbarcalc', 'busbar'],
    ['measurement_circuit_design', 'ammeter_burden_resistance'],
    /* Practical chains used by the Wiki workflows. */
    ['motor', 'start'],
    ['motor', 'vfd'],
    ['vfd', 'vfdreactor'],
    ['vfd', 'vfd_brake_resistor_select'],
    ['vfd', 'vfd_filter_select'],
    ['cable_sizing_full', 'cable_protect'],
    ['cable_sizing_full', 'mcb'],
    ['cable_protect', 'loop'],
    ['earth', 'earth_electrode_min_pue'],
    ['fire_zone_ip_pue', 'vl_earthing_limit_pue'],
    ['nec_egc_250_122', 'earth']
  ]);
  const BY_ID = Object.freeze((function(){
    const map = {};
    for (const [a, b] of PAIRS) {
      if (a === b) continue;
      (map[a] || (map[a] = [])).push(b);
      (map[b] || (map[b] = [])).push(a);
    }
    for (const id of Object.keys(map)) {
      map[id] = Object.freeze(map[id].filter(function(value, index, list){ return list.indexOf(value) === index; }));
    }
    return map;
  })());
  const EMPTY = Object.freeze([]);
  function related(id){ return BY_ID[id] || EMPTY; }
  function has(id){ return Object.prototype.hasOwnProperty.call(BY_ID, id); }
  return { PAIRS, BY_ID, related, has };
});
