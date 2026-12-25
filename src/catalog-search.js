/* ElectroAssist catalog search: one matching model for the calculator list and Wiki.
 *
 * The module is deliberately independent from the DOM. It combines the tool
 * name and description with its stable ID, approved section/subsection and the
 * controlled tag vocabulary, so search results stay consistent after Stage 2A
 * moves. Filters use the same metadata and never alter calculation data.
 */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EACatalogSearch = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';
  function optional(name){
    try { return typeof require === 'function' ? require(name) : null; } catch (error) { return null; }
  }
  const structure = root.EACatalogStructure || optional('./catalog-structure.js');
  const tags = root.EAToolTags || optional('./tool-tags.js');
  const aliases = root.EAToolAliases || optional('./tool-aliases.js');
  const textCache = new Map();

  function normalize(value){
    return String(value == null ? '' : value).toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
  }
  function tokens(query){
    return normalize(query).split(/\s+/).filter(Boolean);
  }
  function textFor(tool){
    if (!tool || !tool.id) return '';
    if (textCache.has(tool.id)) return textCache.get(tool.id);
    const entry = structure && structure.entry(tool.id);
    const fieldLabels = (tool.f || []).map(function(field){ return field && field[1] ? field[1] : ''; }).join(' ');
    const tagText = tags ? tags.textFor(tool.id) : '';
    const parts = [
      tool.id,
      tool.n || '',
      tool.y || '',
      fieldLabels,
      tool.s || '',
      entry ? entry.sectionTitle : '',
      entry ? entry.subsection : '',
      tagText,
      aliases && aliases.searchTerms ? aliases.searchTerms(tool.id) : ''
    ];
    const text = normalize(parts.join(' '));
    textCache.set(tool.id, text);
    return text;
  }
  function matches(tool, query, filters){
    if (!tool) return false;
    const active = filters || {};
    if (active.section && tool.s !== active.section) return false;
    const entry = structure && structure.entry(tool.id);
    if (active.subsection && (!entry || entry.subsection !== active.subsection)) return false;
    const selectedTags = active.tags || [];
    if (selectedTags.length && !(tags && selectedTags.every(function(tag){ return tags.hasTag(tool.id, tag); }))) return false;
    const words = tokens(query);
    if (!words.length) return true;
    const text = textFor(tool);
    return words.every(function(word){ return text.indexOf(word) >= 0; });
  }
  function filterTools(tools, query, filters){
    return (tools || []).filter(function(tool){ return matches(tool, query, filters); });
  }
  function invalidate(){ textCache.clear(); }

  return {
    normalize,
    tokens,
    textFor,
    searchText: textFor,
    matches,
    filterTools,
    invalidate
  };
});
