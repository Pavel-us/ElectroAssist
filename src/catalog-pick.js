/* Единый выбор строк в каталогах для журнала и печати.
 * Панели каталогов используют общий picker: чекбокс «В отчёт» в таблице,
 * карточках и окне «Показать всё» синхронизируется по ключу строки.
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EACatalogPick = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const instances = new Map();
  let listening = false;
  let styleAdded = false;

  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
  }

  function ensureStyle(){
    if (styleAdded || typeof document === 'undefined' || !document.head) return;
    styleAdded = true;
    const style = document.createElement('style');
    style.id = 'catalogPickStyle';
    style.textContent = 'th.catalog-pick-head,td.catalog-pick-cell{width:1%!important;min-width:0!important;text-align:right!important;white-space:nowrap;padding-left:6px!important;padding-right:6px!important}'
      + '.catalog-pick{width:16px;height:16px;cursor:pointer;accent-color:var(--ac);vertical-align:middle}'
      + '.catalog-pick-label{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--mu);cursor:pointer;white-space:nowrap}'
      + 'tr.catalog-row-picked>td{background:color-mix(in srgb,var(--ac) 9%,var(--bg))}'
      + '.cc-card.catalog-row-picked,.mc-card.catalog-row-picked,.tr-card.catalog-row-picked,.vfd-card.catalog-row-picked,.va-card.catalog-row-picked{border-color:var(--ac);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ac) 55%,transparent)}'
      + '.catalog-pick-summary{font-size:11px;color:var(--mu);margin-right:auto;align-self:center}'
      + '.catalog-pick-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}';
    document.head.appendChild(style);
  }

  function ensureGlobalListeners(){
    if (listening || typeof document === 'undefined' || !document.addEventListener) return;
    listening = true;
    document.addEventListener('change', event => {
      const input = event.target && event.target.closest ? event.target.closest('input[data-catalog-pick]') : null;
      if (!input) return;
      const picker = instances.get(input.getAttribute('data-catalog-pick'));
      if (!picker) return;
      picker.set(input.getAttribute('data-catalog-pick-key'), !!input.checked);
    });
    document.addEventListener('click', event => {
      const target = event.target && event.target.closest ? event.target : null;
      if (!target) return;
      const clearButton = target.closest('[data-catalog-pick-clear]');
      if (clearButton) {
        const picker = instances.get(clearButton.getAttribute('data-catalog-pick-clear'));
        if (picker) { event.preventDefault(); picker.clear(); }
        return;
      }
      const allButton = target.closest('[data-catalog-pick-all]');
      if (allButton) {
        const picker = instances.get(allButton.getAttribute('data-catalog-pick-all'));
        if (picker) { event.preventDefault(); picker.selectVisible(); }
      }
    });
  }

  function create(id, options){
    const opts = options || {};
    const selected = new Set();
    const store = new Map();
    let visibleProvider = typeof opts.visibleKeys === 'function' ? opts.visibleKeys : null;

    const picker = {
      id: id,
      remember(key, payload){
        const value = String(key === null || key === undefined ? '' : key);
        if (value) store.set(value, payload);
        return value;
      },
      input(key){
        const value = String(key === null || key === undefined ? '' : key);
        ensureStyle();
        return `<input type="checkbox" class="catalog-pick" data-catalog-pick="${esc(id)}" data-catalog-pick-key="${esc(value)}"${selected.has(value) ? ' checked' : ''} aria-label="Включить строку в журнал и печать" title="Включить строку в журнал и печать">`;
      },
      label(key){
        return `<label class="catalog-pick-label">${picker.input(key)} В отчёт</label>`;
      },
      has(key){ return selected.has(String(key)); },
      set(key, on){
        const value = String(key === null || key === undefined ? '' : key);
        if (!value) return;
        if (on) selected.add(value); else selected.delete(value);
        picker.sync();
      },
      clear(){
        selected.clear();
        picker.sync();
      },
      selectVisible(){
        if (!visibleProvider) return;
        let keys = [];
        try { keys = visibleProvider() || []; } catch (_) { keys = []; }
        keys.forEach(key => {
          const value = String(key === null || key === undefined ? '' : key);
          if (value && store.has(value)) selected.add(value);
        });
        picker.sync();
      },
      setVisibleKeys(provider){ visibleProvider = typeof provider === 'function' ? provider : null; },
      entries(){
        return Array.from(selected).map(key => ({key, payload: store.get(key)})).filter(entry => entry.payload !== undefined);
      },
      keys(){ return Array.from(selected); },
      size(){ return selected.size; },
      sync(){
        if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
        document.querySelectorAll(`input[data-catalog-pick="${id}"]`).forEach(input => {
          const key = input.getAttribute('data-catalog-pick-key') || '';
          const on = selected.has(key);
          input.checked = on;
          const host = input.closest ? input.closest('tr,article') : null;
          if (host) host.classList.toggle('catalog-row-picked', on);
        });
        document.querySelectorAll(`[data-catalog-pick-count="${id}"]`).forEach(el => {
          el.textContent = 'Выбрано: ' + selected.size;
        });
      }
    };
    instances.set(id, picker);
    ensureGlobalListeners();
    return picker;
  }

  return {create, esc};
});
