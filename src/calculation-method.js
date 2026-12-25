/* Method, source and conclusion blocks for calculation results.
 *
 * Clause 9 of the technical specification requires every result to show the
 * applied formula or method, the normative basis, the limitations and a clear
 * conclusion. This module gives the registry one way to declare that data and
 * turns it into the standard result rows:
 *
 *   ['Методика', …]              — the formula or the measured quantity
 *   ['Нормативная основа', …]   — document, clause and edition, or the reason
 *                                   why no standard applies
 *   ['Область применимости', …] — where the method is valid and where it is not
 *   ['Источники', …]             — the documents the values were checked against
 *   ['Заключение', …]            — one of the fixed conclusions
 *
 * The conclusion vocabulary is closed on purpose: a user must always see
 * whether the result satisfies the selected criterion, does not satisfy it,
 * lacks data, is preliminary, or the selected method does not apply at all.
 */
(function(root, factory){
  if (typeof module !== 'undefined' && module.exports && typeof require === 'function' && !root.EANormativeRegistry) {
    try { require('./normative-registry.js'); } catch (_) {}
  }
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACalculationMethod = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const CONCLUSION = {
    ok: 'Соответствует выбранному критерию',
    fail: 'Не соответствует выбранному критерию',
    missing: 'Недостаточно исходных данных',
    preliminary: 'Предварительный результат',
    notApplicable: 'Выбранная методика неприменима'
  };

  const STATUS = { ok: 'ok', fail: 'bad', missing: 'bad', preliminary: 'warn', notApplicable: 'bad' };

  function activeProfileId(){
    const g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : null);
    const tp = g && g.EANormativeToolProfiles;
    if (tp && tp.activeProfile) return tp.activeProfile;
    const n = g && g.EANormative;
    return (n && n.state && n.state.profile) || 'iec';
  }

  /* Rows that describe how the result was obtained. The declared `sources`
   * identifiers stay unchanged for the source registry; profile-specific
   * wording comes from data/normative/registry.json (methodByProfile), so a
   * calculation shows the documents of the selected normative profile instead
   * of a standard from another system. */
  function methodRows(method, profileId){
    if (!method) return [];
    const profile = profileId || activeProfileId();
    const toolId = typeof method === 'string' ? method : method.id;
    const rec = toolId && root && root.EANormativeRegistry && root.EANormativeRegistry.tools
      ? root.EANormativeRegistry.tools[toolId] : null;
    const byProfile = (method && method.byProfile) || (rec && rec.methodByProfile) || null;
    const variant = (byProfile && (byProfile[profile] || byProfile.iec)) || {};
    const rows = [];
    const formula = typeof method === 'string' ? '' : method.formula;
    const domain = typeof method === 'string' ? '' : method.domain;
    const baseSources = typeof method === 'string' ? null : method.sources;
    if (formula) rows.push(['Методика', String(formula), '']);
    if (variant.basis || (method && method.basis)) rows.push(['Нормативная основа', String(variant.basis || method.basis), '']);
    if (domain) rows.push(['Область применимости', String(domain), '']);
    const sources = variant.sources || baseSources;
    if (sources && sources.length) rows.push(['Источники', sources.map(String).join('; '), '']);
    return rows;
  }

  /* The conclusion row plus an optional explanation row. The wording of the
   * conclusion itself is fixed; the explanation is a dynamic text with the
   * numbers of the calculation. */
  function conclusion(kind, detail){
    const text = CONCLUSION[kind] || CONCLUSION.preliminary;
    const rows = [['Заключение', text, '', STATUS[kind] || 'warn']];
    if (detail) rows.push(['Пояснение', String(detail), '']);
    return rows;
  }

  return { CONCLUSION: CONCLUSION, STATUS: STATUS, methodRows: methodRows, conclusion: conclusion };
});
