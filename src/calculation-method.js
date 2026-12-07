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
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACalculationMethod = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(){
  'use strict';

  const CONCLUSION = {
    ok: 'Соответствует выбранному критерию',
    fail: 'Не соответствует выбранному критерию',
    missing: 'Недостаточно исходных данных',
    preliminary: 'Предварительный результат',
    notApplicable: 'Выбранная методика неприменима'
  };

  const STATUS = { ok: 'ok', fail: 'bad', missing: 'bad', preliminary: 'warn', notApplicable: 'bad' };

  /* Rows that describe how the result was obtained. */
  function methodRows(method){
    if (!method) return [];
    const rows = [];
    if (method.formula) rows.push(['Методика', String(method.formula), '']);
    if (method.basis) rows.push(['Нормативная основа', String(method.basis), '']);
    if (method.domain) rows.push(['Область применимости', String(method.domain), '']);
    if (method.sources && method.sources.length) rows.push(['Источники', method.sources.map(String).join('; '), '']);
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
