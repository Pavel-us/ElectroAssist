/* Russian number and date formatting shared by the interface. */
(function(root){
  'use strict';

  const numberFormats = Object.create(null);

  function text(value){
    return String(value == null ? '' : value);
  }
  function numberFormat(digits){
    const key = String(digits);
    if (!numberFormats[key]) {
      numberFormats[key] = new Intl.NumberFormat('ru-RU', {
        maximumFractionDigits: digits,
        minimumFractionDigits: 0
      });
    }
    return numberFormats[key];
  }
  function number(value, digits){
    const precision = digits == null ? 2 : digits;
    if (typeof value === 'number' && Number.isFinite(value)) {
      if (value !== 0 && precision >= 0 && Math.abs(value) < Math.pow(10, -precision)) {
        const decimals = Math.min(100, Math.max(precision, -Math.floor(Math.log10(Math.abs(value))) + 2));
        return numberFormat(decimals).format(value);
      }
      return numberFormat(precision).format(value);
    }
    if (typeof value === 'number') return '—';
    return String(value);
  }
  function asDate(value){
    if (value instanceof Date) return value;
    const date = new Date(value == null ? Date.now() : value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  function formatDate(value, options){
    const parsed = asDate(value);
    return parsed ? new Intl.DateTimeFormat('ru-RU', options).format(parsed) : text(value);
  }

  const api = {
    number: number,
    date: function(value){ return formatDate(value, { year: 'numeric', month: '2-digit', day: '2-digit' }); },
    time: function(value){ return formatDate(value, { hour: '2-digit', minute: '2-digit' }); },
    dateTime: function(value){
      return formatDate(value, {
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
      });
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EAFormat = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
