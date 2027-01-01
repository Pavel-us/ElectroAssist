/* Центр справочников: темы, поиск, карточки, статья с оглавлением и связями
 * с расчётами. Работает офлайн, без внешних ссылок и растровых изображений. */
(function(root, factory){
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EARefHub = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function(root){
  'use strict';

  const CATEGORIES = [
    {id:'cables', title:'Кабели, проводка, заземление', note:'Маркировка, системы заземления, кабели и разъёмы', color:'#c58b24'},
    {id:'protection', title:'Защита и аппараты', note:'Автоматы, УЗО, УЗИП и защитные элементы', color:'#d94c4c'},
    {id:'motors', title:'Двигатели, нагрев, приводы', note:'Обмотки, ТЭНы и диагностика двигателей', color:'#d9691f'},
    {id:'lighting', title:'Освещение', note:'Нормы, источники света, схемы и документы', color:'#eab308'},
    {id:'electronics', title:'Измерения, датчики, электроника', note:'Датчики, маркировка и подключение компонентов', color:'#8e5bd6'},
    {id:'quality', title:'Качество электроэнергии', note:'Показатели качества и компенсация реактивной мощности', color:'#0f9d9a'}
  ];

  const META = {
    wires: {
      group:'cables',
      summary:'Цвета фаз, нуля, PE и PEN в сетях переменного и постоянного тока; шины по ПУЭ и отличия NEC/GB.',
      tools:['cable_sizing_full','cable_protect','busbarcalc','busbar']
    },
    earthing: {
      group:'cables',
      summary:'Системы TN-S, TN-C, TN-C-S, TT и IT: как устроены, где применяются и что проверять на вводе.',
      tools:['earth','earth_electrode_min_pue','loop','loop2','uzosel','vl_earthing_limit_pue','lightning_protection_screen']
    },
    coaxref: {
      group:'cables',
      summary:'Волновое сопротивление, затухание и разъёмы коаксиальных кабелей RG-58, RG-6, RG-59 и RG-213.',
      tools:['coax']
    },
    pinout: {
      group:'cables',
      summary:'Распиновки RJ45, RJ50/10P10C, USB, RS-232/485, UART, I²C, SPI, SWD/JTAG, HDMI и 3,5 мм.',
      tools:['rs485_modbus_timing','rs485_termination','instrument_cable_check','enc','measurement_circuit_design','emc_cable_guidance']
    },
    mcbref: {
      group:'protection',
      summary:'Кривые расцепления B, C, D, K, Z и MA, тепловая защита IEC 60898 и маркировка автоматических выключателей.',
      tools:['mcb','cablebybreaker','cable_protect','quick','selectivity_check','motor_mpcb_select']
    },
    rcd: {
      group:'protection',
      summary:'Типы УЗО AC, A, F, B и S/G, уставки 10–500 мА, правила подключения нуля и выбор дифавтоматов.',
      tools:['rcd_type_select','uzosel','uzotest','lighting_protect','selectivity_check']
    },
    surge: {
      group:'protection',
      summary:'Реле контроля напряжения, классы УЗИП 1/2/3, Uc и Up, координация ступеней и защита от импульсов.',
      tools:['spd_select','spd_check']
    },
    varistor: {
      group:'protection',
      summary:'Маркировка варисторов MOV, выбор по напряжению сети и правила подключения с термозащитой.',
      tools:['mov','movcode','coil_suppressor_select']
    },
    motor_winding_connections: {
      group:'motors',
      summary:'Клеммные панели трёхфазных двигателей: звезда, треугольник, Y/Δ, Dahlander и проверка перед пуском.',
      tools:['motor','start','motorstart','motor_starter_select','motor_reversing_starter','motor_star_delta_check','motor_current_power','motor_nec_430','cap1']
    },
    heating_elements: {
      group:'motors',
      summary:'Схемы соединения ТЭНов звездой и треугольником, 220/380 В, терморегулятор, контактор и проверка сопротивления.',
      tools:['heater','water','power','ssr_select']
    },
    motor_mcsa: {
      group:'motors',
      summary:'Диагностика асинхронного двигателя по спектру тока статора: обрыв стержней ротора, эксцентриситет и подшипники.',
      tools:['motor','motor_measurements','motor_speed_torque','motor_select']
    },
    lighting_norms: {
      group:'lighting',
      summary:'Нормируемая освещённость и показатели UGR, Kп и Ra для жилых, офисных, учебных и производственных помещений.',
      tools:['lighting_norm','lighting_flux','lighting_load','lighting_point','emergency_lighting']
    },
    lighting_sources: {
      group:'lighting',
      summary:'Световая отдача, индекс цветопередачи, срок службы и пульсации ламп, светодиодов и светильников.',
      tools:['lighting_flux','lighting_point','luminaire_check','lighting_load']
    },
    lighting_factors: {
      group:'lighting',
      summary:'Коэффициент эксплуатации MF, коэффициенты отражения потолка, стен и пола для светотехнического расчёта.',
      tools:['lighting_flux','lighting_point','luminaire_check']
    },
    lighting_params: {
      group:'lighting',
      summary:'Цветовая температура, Ra, угол раскрытия и степень защиты IP светильников при подборе.',
      tools:['luminaire_check','lighting_point','lighting_flux']
    },
    lighting_schemes: {
      group:'lighting',
      summary:'Схемы подключения освещения: проходные выключатели, импульсные реле, датчики, аварийный свет и LED-лента.',
      tools:['lighting_load','lighting_protect','led_strip','emergency_lighting']
    },
    lighting_docs: {
      group:'lighting',
      summary:'Нормативные документы и справочники по проектированию и проверке электрического освещения.',
      tools:['lighting_norm','lighting_flux','lighting_load','lighting_protect']
    },
    tempsens: {
      group:'electronics',
      summary:'Термометры сопротивления, термопары, термисторы и интегральные датчики: диапазоны, градуировки и выбор.',
      tools:['rtd','kty84','tc','ntc','ics','signal_scaling_diagnostics']
    },
    weighing: {
      group:'electronics',
      summary:'Тензорезисторы и мост Уитстона, 4/6-проводная схема, шунтовая калибровка, классы датчиков и весов, подбор, поверка и талевая система.',
      tools:['strain_gauge_bridge','load_cell_verify','load_cell_calibration','load_cell_select','weighing_scales_r76','scale_verification_check','hook_load_indicator']
    },
    diodes: {
      group:'electronics',
      summary:'Подключение диодов, диодных мостов и стабилитронов, падение напряжения и гашение самоиндукции.',
      tools:['bridge','zener','coil_suppressor_select']
    },
    markings: {
      group:'electronics',
      summary:'Маркировка конденсаторов, индуктивностей, SMD-резисторов и диодов: коды, допуски и напряжения.',
      tools:['color','cap_marking','indcol','smdr','e24']
    },
    led: {
      group:'electronics',
      summary:'Цвета и прямое напряжение светодиодов, расчёт токоограничивающего резистора и последовательное включение.',
      tools:['led','led_strip','led_strip_drop','emergency_lighting']
    },
    power_quality: {
      group:'quality',
      summary:'Нормы ГОСТ 32144 и ГОСТ 29322 по отклонению напряжения, частоте, несимметрии, гармоникам и провалам.',
      tools:['power_quality_check','voltage_imbalance','current_imbalance','harmonics_thd','phasebalance','neutral']
    },
    power_quality_compensation: {
      group:'quality',
      summary:'Компенсация реактивной мощности конденсаторными батареями: перекомпенсация, резонанс и защита от гармоник.',
      tools:['comp','capacitor_kvar','harmonics_thd','power_quality_check','phasebalance']
    }
  };

  const DOCS = [];

  const BY_TOOL = (function(){
    const map = {};
    for (const refId of Object.keys(META)) {
      for (const toolId of META[refId].tools || []) {
        if (!map[toolId]) map[toolId] = [];
        if (map[toolId].indexOf(refId) < 0) map[toolId].push(refId);
      }
    }
    return map;
  })();

  let view = 'none';
  let hubState = {category:'all', query:'', relatedToolId:'', scrollY:0};
  let hubParent = {type:'none'};
  let articleParent = {type:'none'};
  let activeArticleId = '';
  let articleSearchQuery = '';

  function esc(value){
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fold(value){
    let s = String(value == null ? '' : value).toLowerCase()
      .replace(/ё/g, 'е').replace(/,/g, '.');
    try { if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (_) {}
    return s.replace(/\s+/g, ' ').trim();
  }
  function tokens(query){
    const t = fold(query);
    return t ? t.split(' ').filter(Boolean) : [];
  }
  function matchesText(text, words){
    return words.every(function(w){ return text.indexOf(w) >= 0; });
  }
  function refEntries(){ return (root.REF || []).filter(function(r){ return r && r.id; }); }
  function entry(id){ return refEntries().find(function(r){ return r.id === id; }) || null; }
  function meta(id){ return META[id] || {group:'', summary:'', tools:[]}; }
  function category(id){ return CATEGORIES.find(function(c){ return c.id === id; }) || null; }
  function toolList(){
    try { if (typeof T !== 'undefined' && Array.isArray(T)) return T; } catch (_) {}
    if (root && Array.isArray(root.T)) return root.T;
    return [];
  }
  function toolName(id){
    const list = toolList();
    const t = list.find(function(x){ return x && x.id === id; });
    return t ? t.n : '';
  }
  function refsForTool(toolId){
    const ids = BY_TOOL[toolId] || [];
    return ids.map(function(id){
      const r = entry(id); if (!r) return null;
      const m = meta(id);
      return {id:id, title:r.t, t:r.t, summary:m.summary, group:m.group};
    }).filter(Boolean);
  }
  function availableInCurrentProfile(id){
    const E = root && root.EAEstimate;
    return !E || typeof E.isAvailable !== 'function' || E.isAvailable(id);
  }
  function toolsForRef(refId){
    const m = meta(refId);
    const list = toolList();
    if (!list.length) return (m.tools || []).map(function(id){ return {id:id, name:id}; });
    return (m.tools || []).map(function(id){
      const t = list.find(function(x){ return x && x.id === id; });
      return t && availableInCurrentProfile(t.id) ? {id:t.id, name:t.n} : null;
    }).filter(Boolean);
  }
  function refSearchText(id){
    const r = entry(id); if (!r) return '';
    const m = meta(id), cat = category(m.group);
    const names = toolsForRef(id).map(function(t){ return t.name; }).join(' ');
    return fold([r.t, r.y || '', m.summary || '', cat ? cat.title : '', names].join(' '));
  }
  function docItem(doc){
    return {kind:'doc', id:doc.key, title:doc.title, summary:doc.summary, group:doc.group, attr:doc.attr, search:fold([doc.title, doc.summary, doc.keywords].join(' '))};
  }
  function refItem(id){
    const r = entry(id); if (!r) return null;
    const m = meta(id);
    return {kind:'ref', id:id, title:r.t, summary:m.summary || '', group:m.group, search:refSearchText(id)};
  }
  function allItems(){
    return refEntries().map(function(r){ return refItem(r.id); }).filter(Boolean).concat(DOCS.map(docItem));
  }
  function itemsForCategory(catId){
    return refEntries().filter(function(r){ return meta(r.id).group === catId; }).map(function(r){ return refItem(r.id); }).filter(Boolean);
  }
  function count(query){
    const words = tokens(query);
    if (!words.length) return allItems().length;
    return allItems().filter(function(it){ return matchesText(it.search, words); }).length;
  }
  function countCategory(catId){
    if (catId === 'all') return allItems().length;
    return itemsForCategory(catId).length;
  }
  function groupItems(items){
    const groups = [];
    for (const cat of CATEGORIES) {
      const list = items.filter(function(it){ return it.group === cat.id; });
      if (list.length) groups.push({cat:cat, items:list});
    }
    return groups;
  }
  function visibleGroups(state){
    const words = tokens(state.query);
    if (words.length) return groupItems(allItems().filter(function(it){ return matchesText(it.search, words); }));
    if (state.relatedToolId) {
      const allowed = {};
      refsForTool(state.relatedToolId).forEach(function(r){ allowed[r.id] = true; });
      return groupItems(allItems().filter(function(it){ return it.kind === 'ref' && allowed[it.id]; }));
    }
    if (state.category && state.category !== 'all') {
      const cat = category(state.category);
      const items = itemsForCategory(state.category);
      return cat && items.length ? [{cat:cat, items:items}] : [];
    }
    return CATEGORIES.map(function(cat){ return {cat:cat, items:itemsForCategory(cat.id)}; }).filter(function(g){ return g.items.length; });
  }

  function decorateHeadings(html){
    const headings = [];
    const out = String(html || '').replace(/<h3([^>]*)>([\s\S]*?)<\/h3>/gi, function(match, attrs, inner){
      const text = String(inner).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text) return match;
      const id = 'ref-sec-' + (headings.length + 1);
      headings.push({id:id, text:text});
      const cleanAttrs = String(attrs || '').replace(/\sid="[^"]*"/gi, '');
      return '<h3' + cleanAttrs + ' id="' + id + '">' + inner + '</h3>';
    });
    return {html:out, headings:headings};
  }

  function tocHtml(headings){
    if (headings.length < 2) return '';
    return '<details class="ref-toc" id="refToc" open><summary>Содержание (' + headings.length + ')</summary><ol>' +
      headings.map(function(h){ return '<li><button type="button" data-ref-toc="' + esc(h.id) + '">' + esc(h.text) + '</button></li>'; }).join('') +
      '</ol></details>';
  }

  function relatedToolsHtml(id){
    const tools = toolsForRef(id);
    if (!tools.length) return '';
    return '<section class="ref-related-block ref-related-calcs" data-ref-related-tools><h3>Связанные расчёты</h3>' +
      '<div class="ref-related-buttons">' +
      tools.map(function(t){ return '<button type="button" class="ref-tool-link" data-ref-tool="' + esc(t.id) + '">' + esc(t.name) + '</button>'; }).join('') +
      '</div><p class="ref-related-note">Откроется калькулятор с начальными значениями — проверьте исходные данные и единицы.</p></section>';
  }

  function moreRefsHtml(id){
    const m = meta(id), cat = category(m.group);
    if (!cat) return '';
    const siblings = refEntries().filter(function(r){ return r.id !== id && meta(r.id).group === m.group; });
    if (!siblings.length) return '';
    return '<section class="ref-related-block ref-related-refs"><h3>Ещё по теме: ' + esc(cat.title) + '</h3>' +
      '<div class="ref-related-buttons">' +
      siblings.map(function(r){ return '<button type="button" class="ref-neighbor-link" data-ref-open="' + esc(r.id) + '">' + esc(r.t) + '</button>'; }).join('') +
      '<button type="button" class="ref-neighbor-link ref-all-link" data-ref-all>Все справочники →</button>' +
      '</div></section>';
  }

  function backLabelFor(parent){
    if (parent && parent.type === 'tool' && parent.snapshot) {
      const title = parent.snapshot.title || parent.snapshot.id || '';
      return '← К расчёту «' + title + '»';
    }
    if (parent && parent.type === 'hub') return '← К справочникам';
    return '← Назад';
  }

  function articleHtml(id, opts){
    const r = entry(id);
    if (!r) return '<div class="row bad"><span>Справочник не найден</span><b>Обновите список справочников</b></div>';
    const m = meta(id), cat = category(m.group);
    const decorated = decorateHeadings(r.b || '');
    const figure = root.EARefSvg && typeof root.EARefSvg.forRef === 'function' ? (root.EARefSvg.forRef(id) || '') : '';
    const backLabel = opts && opts.backLabel ? opts.backLabel : '← Назад';
    const toolBackLabel = opts && opts.toolBackLabel ? String(opts.toolBackLabel) : '';
    const toolBack = toolBackLabel ? '<button type="button" class="ref-tool-return-btn" data-ref-back-tool title="' + esc(toolBackLabel) + '">' + esc(toolBackLabel) + '</button>' : '';
    const toc = tocHtml(decorated.headings);
    const bottom = decorated.headings.length >= 2 ? '<div class="ref-back-bottom"><button type="button" class="ref-link-btn" data-ref-toc-top>↑ К содержанию</button></div>' : '';
    return '<div class="ref-article" data-ref-article="' + esc(id) + '">' +
      '<div class="ref-head ref-article-head">' +
        '<button type="button" class="back ref-back-btn" data-ref-back aria-label="Назад" title="' + esc(backLabel) + '">' + esc(backLabel) + '</button>' +
        '<div class="ref-head-main">' +
          '<div class="ref-crumb"><button type="button" class="ref-link-btn" data-ref-all>Справочники</button>' +
            (cat ? '<span> / ' + esc(cat.title) + '</span>' : '') + '</div>' +
          '<h2>' + esc(r.t) + '</h2>' +
          '<p class="ref-summary">' + esc(m.summary || '') + '</p>' + toolBack +
        '</div>' +
      '</div>' +
      '<div class="ref-article-main">' + toc +
        '<div class="ref">' + figure + decorated.html + '</div>' +
        '<div class="th">Справочный материал краткий; точные значения берите из действующих нормативов и документации производителя.</div>' +
        relatedToolsHtml(id) + moreRefsHtml(id) + bottom +
      '</div>' +
    '</div>';
  }

  function cardHtml(item){
    const cat = category(item.group);
    if (item.kind === 'doc') {
      return '<button type="button" class="ref-card ref-card-doc" ' + item.attr + ' style="--c:#6b7280">' +
        '<span class="ref-card-meta">Нормативный документ</span><b>' + esc(item.title) + '</b>' +
        '<span class="ref-card-desc">' + esc(item.summary) + '</span></button>';
    }
    return '<button type="button" class="ref-card" data-ref-open="' + esc(item.id) + '" style="--c:' + (cat && cat.color || '#6b7280') + '">' +
      '<span class="ref-card-meta">' + esc(cat ? cat.title : 'Справочник') + '</span><b>' + esc(item.title) + '</b>' +
      '<span class="ref-card-desc">' + esc(item.summary) + '</span></button>';
  }

  function gridHtml(state){
    const groups = visibleGroups(state);
    if (!groups.length) {
      return '<div class="ref-hub-empty"><b>Ничего не найдено</b><p>Попробуйте изменить запрос или открыть все справочники.</p>' +
        '<button type="button" class="ref-link-btn" data-ref-hub-clear>Сбросить поиск и фильтры</button></div>';
    }
    return groups.map(function(group){
      const cat = group.cat;
      return '<section class="ref-hub-section" data-ref-group="' + esc(cat.id) + '">' +
        '<div class="ref-hub-section-head"><h3>' + esc(cat.title) + '</h3><span>' + group.items.length + '</span>' +
          (cat.note ? '<span>' + esc(cat.note) + '</span>' : '') + '</div>' +
        '<div class="ref-hub-grid">' + group.items.map(cardHtml).join('') + '</div></section>';
    }).join('');
  }

  function chipsHtml(state){
    const active = !tokens(state.query).length && !state.relatedToolId ? (state.category || 'all') : '';
    const chip = function(id, title, count){
      return '<button type="button" class="ref-hub-cat' + (active === id ? ' on' : '') + '" data-ref-cat="' + esc(id) + '" aria-pressed="' + (active === id ? 'true' : 'false') + '">' +
        esc(title) + ' <b>' + count + '</b></button>';
    };
    return chip('all', 'Все', countCategory('all')) +
      CATEGORIES.map(function(cat){ return chip(cat.id, cat.title, countCategory(cat.id)); }).join('');
  }

  function contextHtml(state){
    if (!state.relatedToolId || tokens(state.query).length) return '';
    const name = toolName(state.relatedToolId) || state.relatedToolId;
    return '<div class="ref-hub-context-banner" role="status"><b>Справочники по теме расчёта «' + esc(name) + '»</b>' +
      '<span>Показаны материалы, связанные с этим калькулятором.</span>' +
      '<button type="button" class="ref-link-btn" data-ref-show-all>Показать все справочники</button></div>';
  }

  function hubHtml(state, opts){
    opts = opts || {};
    const backLabel = opts.backLabel || '← Назад';
    const total = allItems().length;
    return '<div class="ref-hub" data-ref-hub-view>' +
      '<div class="ref-hub-head">' +
        '<button type="button" class="back ref-back-btn" data-ref-hub-back aria-label="Назад" title="' + esc(backLabel) + '">' + esc(backLabel) + '</button>' +
        '<div class="ref-hub-head-main"><h2>Справочники</h2>' +
          '<p class="ref-hub-lead">' + total + ' справочных статей по темам: выберите категорию, найдите статью поиском или перейдите из расчёта по теме. Полные тексты нормативов в публичную версию не входят.</p>' +
        '</div>' +
      '</div>' +
      '<div class="ref-hub-search-row">' +
        '<input id="refHubSearch" type="search" value="' + esc(state.query || '') + '" placeholder="Поиск по справочникам: автомат, УЗО, заземление, освещение…" autocomplete="off" aria-label="Поиск по справочникам">' +
        '<button type="button" class="ref-hub-clear" data-ref-hub-clear>Очистить</button>' +
      '</div>' +
      '<div class="ref-hub-cats" id="refHubCats" role="group" aria-label="Темы справочников">' + chipsHtml(state) + '</div>' +
      '<div id="refHubContext">' + contextHtml(state) + '</div>' +
      '<div id="refHubGrid" class="ref-hub-grid-wrap">' + gridHtml(state) + '</div>' +
    '</div>';
  }

  function leftListHtml(query){
    const q = String(query == null ? '' : query);
    root.__refQuery = q;
    const words = tokens(q);
    if (words.length) {
      const refs = refEntries().filter(function(r){ return matchesText(refSearchText(r.id), words); });
      const docs = DOCS.filter(function(d){ return matchesText(docItem(d).search, words); });
      if (!refs.length && !docs.length) return '';
      let out = '<div class="sec">Справочник</div>';
      out += refs.map(function(r){
        const m = meta(r.id);
        return '<button type="button" class="card ref-list-item" data-ref-open="' + esc(r.id) + '"><span>' + esc(r.t) + '<small>' + esc(m.summary || 'справочник') + '</small></span></button>';
      }).join('');
      out += docs.map(function(d){
        return '<button type="button" class="card ref-list-item" ' + d.attr + '><span>' + esc(d.title) + '<small>' + esc(d.summary) + '</small></span></button>';
      }).join('');
      return out;
    }
    let out = '<div class="sec">Справочник</div>';
    out += '<button type="button" class="card ref-hub-entry" data-ref-hub><span>Все справочники<small>' +
      refEntries().length + ' статей по темам · поиск и быстрый переход</small></span></button>';
    out += '<div class="ref-cat-links">' + CATEGORIES.map(function(cat){
      return '<button type="button" class="ref-cat-link" data-ref-hub data-ref-cat="' + esc(cat.id) + '"><span>' + esc(cat.title) + '</span><b>' + countCategory(cat.id) + '</b></button>';
    }).join('') + '</div>';
    return out;
  }

  function panel(){
    return root.document && typeof root.document.querySelector === 'function' ? root.document.querySelector('#panel') : null;
  }
  function appRoot(){
    return root.document && typeof root.document.querySelector === 'function' ? root.document.querySelector('#app') : null;
  }
  function scrollValue(){
    try { return (root && Number.isFinite(root.scrollY)) ? root.scrollY : 0; } catch (_) { return 0; }
  }
  function scrollToTop(y){
    try { root.scrollTo(0, y || 0); } catch (_) {}
  }
  function snapshotCurrent(){
    const ui = root.EAUi;
    if (ui && typeof ui.currentToolSnapshot === 'function') {
      try { return ui.currentToolSnapshot(); } catch (_) {}
    }
    return null;
  }
  function originToolParent(){
    if (view === 'article') {
      if (articleParent.type === 'tool' && articleParent.snapshot) return articleParent;
      if (articleParent.type === 'hub' && articleParent.hubParent && articleParent.hubParent.type === 'tool' && articleParent.hubParent.snapshot) return articleParent.hubParent;
    }
    if (view === 'hub' && hubParent.type === 'tool' && hubParent.snapshot) return hubParent;
    return null;
  }
  function originSnapshot(){
    const parent = originToolParent();
    return parent ? parent.snapshot : null;
  }
  function restoreCurrentToolIfAny(){
    const snap = snapshotCurrent();
    return snap ? restoreParent({type:'tool', snapshot:snap}) : null;
  }
  function copyHubState(state){
    return {category:state.category || 'all', query:state.query || '', relatedToolId:state.relatedToolId || '', scrollY:state.scrollY || 0};
  }
  function openPanel(){
    const app = appRoot();
    if (app && app.classList) app.classList.add('open');
  }

  function paintHub(p){
    if (!p) return;
    p.innerHTML = hubHtml(hubState, {backLabel:backLabelFor(hubParent)});
    openPanel();
  }
  function paintHubParts(p){
    if (!p || typeof p.querySelector !== 'function') return;
    const cats = p.querySelector('#refHubCats');
    if (cats) cats.innerHTML = chipsHtml(hubState);
    const ctx = p.querySelector('#refHubContext');
    if (ctx) ctx.innerHTML = contextHtml(hubState);
    const grid = p.querySelector('#refHubGrid');
    if (grid) grid.innerHTML = gridHtml(hubState);
  }
  function paintArticle(p, id){
    const backLabel = backLabelFor(articleParent);
    const parentTool = articleParent.type === 'hub' && articleParent.hubParent && articleParent.hubParent.type === 'tool' && articleParent.hubParent.snapshot ? articleParent.hubParent : null;
    const toolBackLabel = parentTool ? backLabelFor(parentTool) : '';
    p.innerHTML = articleHtml(id, {backLabel:backLabel, toolBackLabel:toolBackLabel});
    openPanel();
    const body = typeof p.querySelector === 'function' ? p.querySelector('.ref') : null;
    const articleApi = root.EARefArticle;
    if (body && articleApi && typeof articleApi.prepareRefTables === 'function') articleApi.prepareRefTables(body);
    if (id === 'pinout' && root.EAPinoutHub && typeof root.EAPinoutHub.mount === 'function' && typeof p.querySelector === 'function') {
      root.EAPinoutHub.mount(p, articleSearchQuery || root.__refQuery || '');
      if (body && articleApi && typeof articleApi.prepareRefTables === 'function') articleApi.prepareRefTables(body);
    }
  }

  function openHub(opts){
    opts = opts || {};
    const p = panel(); if (!p) return;
    if (opts.parent) hubParent = opts.parent;
    else if (view !== 'hub') {
      const snap = snapshotCurrent();
      hubParent = snap ? {type:'tool', snapshot:snap} : {type:'none'};
    } else if (hubParent.type === 'none') {
      const snap = snapshotCurrent();
      if (snap) hubParent = {type:'tool', snapshot:snap};
    }
    hubState = {category:opts.category || 'all', query:opts.query || '', relatedToolId:opts.relatedToolId || '', scrollY:0};
    view = 'hub'; activeArticleId = '';
    paintHub(p);
    scrollToTop(0);
  }

  function openArticle(id, opts){
    if (!entry(id)) return;
    const p = panel(); if (!p) return;
    opts = opts || {};
    if (view === 'hub') {
      hubState.scrollY = scrollValue();
      articleParent = {type:'hub', state:copyHubState(hubState), hubParent:hubParent};
      articleSearchQuery = hubState.query || '';
    } else if (view === 'article') {
      /* Переход по соседнему справочнику сохраняет тот же путь возврата. */
    } else if (opts.parent) {
      articleParent = opts.parent;
      articleSearchQuery = root.__refQuery || '';
    } else {
      const snap = snapshotCurrent();
      articleParent = snap ? {type:'tool', snapshot:snap} : {type:'none'};
      articleSearchQuery = root.__refQuery || '';
    }
    view = 'article'; activeArticleId = id;
    paintArticle(p, id);
    scrollToTop(0);
  }

  function restoreParent(parent){
    if (!parent) return false;
    if (parent.type === 'tool' && parent.snapshot) {
      const snap = parent.snapshot;
      reset();
      const ui = root.EAUi;
      if (ui && typeof ui.restoreToolSnapshot === 'function') { ui.restoreToolSnapshot(snap); return true; }
      if (typeof root.openTool === 'function') { root.openTool(snap.id, snap.v, {restore:true, snapshot:snap}); return true; }
    }
    return false;
  }

  function closeToCatalog(){
    view = 'none'; activeArticleId = ''; hubParent = {type:'none'}; articleParent = {type:'none'};
    const ui = root.EAUi;
    if (ui && typeof ui.closeReference === 'function') { ui.closeReference(); return; }
    const app = appRoot();
    if (app && app.classList) app.classList.remove('open');
  }

  function hubBack(){
    if (restoreParent(hubParent)) return;
    if (restoreCurrentToolIfAny()) return;
    closeToCatalog();
  }

  function articleBack(){
    const parent = articleParent;
    if (parent.type === 'hub') {
      const p = panel(); if (!p) return;
      hubState = copyHubState(parent.state || {});
      hubParent = parent.hubParent || {type:'none'};
      view = 'hub'; activeArticleId = '';
      paintHub(p);
      scrollToTop(hubState.scrollY || 0);
      return;
    }
    if (restoreParent(parent)) return;
    if (restoreCurrentToolIfAny()) return;
    closeToCatalog();
  }

  function articleToHub(){
    const p = panel(); if (!p) return;
    const parent = articleParent;
    if (parent.type === 'hub') {
      hubState = copyHubState(parent.state || {});
      hubParent = parent.hubParent || {type:'none'};
    } else {
      hubParent = parent.type === 'tool' && parent.snapshot ? {type:'tool', snapshot:parent.snapshot} : {type:'none'};
      hubState = {category:'all', query:'', relatedToolId:'', scrollY:0};
    }
    view = 'hub'; activeArticleId = '';
    paintHub(p);
    scrollToTop(hubState.scrollY || 0);
  }

  function clearHub(){
    const p = panel(); if (!p) return;
    hubState.query = ''; hubState.category = 'all'; hubState.relatedToolId = ''; hubState.scrollY = 0;
    if (view !== 'hub') return;
    const input = typeof p.querySelector === 'function' ? p.querySelector('#refHubSearch') : null;
    if (input) input.value = '';
    paintHubParts(p);
  }
  function setCategory(catId){
    const p = panel(); if (!p || view !== 'hub') return;
    hubState.category = catId || 'all'; hubState.query = ''; hubState.relatedToolId = '';
    const input = typeof p.querySelector === 'function' ? p.querySelector('#refHubSearch') : null;
    if (input) input.value = '';
    paintHub(p);
    scrollToTop(0);
  }
  function openToolRefs(toolId){
    const list = refsForTool(toolId);
    if (list.length === 1) { openArticle(list[0].id); return; }
    openHub({relatedToolId:toolId, category:'all', query:''});
  }
  function scrollToElement(id){
    const p = panel();
    const node = p && typeof p.querySelector === 'function' ? p.querySelector('#' + id) : null;
    if (node && typeof node.scrollIntoView === 'function') {
      try { node.scrollIntoView({behavior:'smooth', block:'start'}); return; } catch (_) {}
    }
    if (root.document && typeof root.document.getElementById === 'function') {
      const el = root.document.getElementById(id);
      if (el && typeof el.scrollIntoView === 'function') { try { el.scrollIntoView(); } catch (_) {} }
    }
  }
  function reset(){
    view = 'none'; activeArticleId = ''; articleSearchQuery = '';
    hubState = {category:'all', query:'', relatedToolId:'', scrollY:0};
    hubParent = {type:'none'}; articleParent = {type:'none'};
  }
  function currentView(){
    return {view:view, articleId:activeArticleId, hubState:copyHubState(hubState), hubParent:hubParent, articleParent:articleParent};
  }

  function onClick(e){
    const target = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('button') : null;
    if (!target) return;
    const d = target.dataset || {};
    if (d.refHub !== undefined) { openHub({category:d.refCat || 'all', query:d.refQuery || ''}); return; }
    if (d.refOpen !== undefined) { openArticle(d.refOpen); return; }
    if (d.toolRefs !== undefined) { openToolRefs(d.toolRefs); return; }
    if (d.refBack !== undefined) { articleBack(); return; }
    if (d.refBackTool !== undefined) { if (!restoreParent(originToolParent())) restoreCurrentToolIfAny(); return; }
    if (d.refHubBack !== undefined) { hubBack(); return; }
    if (d.refHubClear !== undefined) { clearHub(); return; }
    if (d.refShowAll !== undefined) {
      hubState.relatedToolId = ''; hubState.category = 'all'; hubState.query = '';
      const p = panel(); if (p && view === 'hub') { const input = p.querySelector && p.querySelector('#refHubSearch'); if (input) input.value = ''; paintHubParts(p); }
      return;
    }
    if (d.refCat !== undefined && view === 'hub') { setCategory(d.refCat); return; }
    if (d.refToc !== undefined) { scrollToElement(d.refToc); return; }
    if (d.refTocTop !== undefined) { scrollToElement('refToc'); return; }
    if (d.refAll !== undefined) { articleToHub(); return; }
    if (d.refTool !== undefined) {
      if (typeof root.openTool === 'function') {
        const snap = originSnapshot();
        root.openTool(d.refTool, {}, snap ? {returnSnapshot:snap} : {});
      }
      return;
    }
  }

  function onInput(e){
    if (!e || !e.target || e.target.id !== 'refHubSearch') return;
    const p = panel(); if (!p || view !== 'hub') return;
    hubState.query = String(e.target.value || '');
    hubState.category = 'all';
    hubState.relatedToolId = '';
    paintHubParts(p);
  }

  function injectStyle(){
    const doc = root.document;
    if (!doc || typeof doc.createElement !== 'function' || !doc.head || typeof doc.head.appendChild !== 'function') return;
    if (root.__EARefHubStyle) return;
    root.__EARefHubStyle = true;
    const st = doc.createElement('style');
    st.textContent = [
      '.ref-hub,.ref-article{max-width:100%;min-width:0}',
      '.ref-hub-head{display:flex;gap:10px;align-items:flex-start;margin:0 0 10px;min-width:0}',
      '.ref-hub-head-main{min-width:0;flex:1 1 auto}',
      '.ref-hub-head h2{margin:0;font-size:20px;line-height:1.25}',
      '.ref-hub-lead{margin:4px 0 0;font-size:13px;line-height:1.45;color:var(--mu)}',
      '.ref-back-btn{display:inline-flex;align-items:center;flex:0 0 auto;max-width:min(100%,290px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}',
      '.ref-hub-search-row{display:flex;gap:8px;margin:10px 0;flex-wrap:wrap}',
      '#refHubSearch{flex:1 1 260px;min-width:0;padding:10px 12px;border:1px solid var(--bd);border-radius:10px;background:var(--bg);color:var(--tx);font:inherit;font-size:14px}',
      '.ref-hub-clear{flex:0 0 auto}',
      '.ref-hub-cats{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 12px}',
      '.ref-hub-cat{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;border:1px solid var(--bd);background:var(--bg);font-size:12px;line-height:1.25;white-space:normal;margin:0}',
      '.ref-hub-cat.on{background:var(--ac);border-color:var(--ac);color:#fff}',
      '.ref-hub-cat b{font-size:11px;font-weight:700;opacity:.85}',
      '.ref-hub-context-banner{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:0 0 12px;padding:9px 11px;border:1px solid var(--bd);border-left:4px solid var(--ac);border-radius:9px;background:var(--sf);font-size:12.5px;line-height:1.4}',
      '.ref-hub-context-banner span{color:var(--mu);flex:1 1 220px}',
      '.ref-hub-section{margin:0 0 18px}',
      '.ref-hub-section-head{display:flex;align-items:baseline;gap:8px;margin:0 0 8px;flex-wrap:wrap}',
      '.ref-hub-section-head h3{margin:0;font-size:15px}',
      '.ref-hub-section-head span{font-size:12px;color:var(--mu)}',
      '.ref-hub-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:9px}',
      '.ref-card{display:flex;flex-direction:column;align-items:flex-start;gap:0;text-align:left;padding:11px 12px;border-radius:10px;border:1px solid var(--bd);border-left:4px solid var(--c,#6b7280);background:var(--bg);min-width:0;white-space:normal;margin:0;box-shadow:none}',
      '.ref-card:hover{border-color:var(--ac);transform:translateY(-1px)}',
      '.ref-card-meta{font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--mu);margin-bottom:3px}',
      '.ref-card b{font-size:13.5px;line-height:1.35;overflow-wrap:anywhere}',
      '.ref-card-desc{margin-top:4px;font-size:12px;line-height:1.4;color:var(--mu);overflow-wrap:anywhere}',
      '.ref-hub-empty{padding:16px;border:1px dashed var(--bd);border-radius:10px;color:var(--mu);font-size:13px}',
      '.ref-article-head .ref-head-main{min-width:0;flex:1 1 auto}',
      '.ref-crumb{font-size:12px;color:var(--mu);margin:0 0 2px}',
      '.ref-summary{margin:4px 0 0;font-size:13px;line-height:1.45;color:var(--mu)}',
      '.ref-tool-return-btn{margin:8px 0 0;padding:6px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg);color:var(--ac);font:inherit;font-size:12px;line-height:1.3;cursor:pointer;text-align:left;white-space:normal}',
      '.ref-toc{margin:0 0 12px;border:1px solid var(--bd);border-radius:10px;padding:8px 11px;background:var(--bg);font-size:12.5px}',
      '.ref-toc>summary{cursor:pointer;font-weight:600;color:var(--ac)}',
      '.ref-toc ol{margin:6px 0 0;padding-left:20px}',
      '.ref-toc li{margin:3px 0}',
      '.ref-toc button{border:0;background:transparent;color:var(--tx);padding:2px 0;text-align:left;font:inherit;line-height:1.35;cursor:pointer;text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--ac) 45%,transparent)}',
      '.ref-related-block{margin:14px 0 0;padding:11px 12px;border:1px solid var(--bd);border-radius:10px;background:var(--bg)}',
      '.ref-related-block h3{margin:0 0 8px;font-size:14.5px}',
      '.ref-related-buttons{display:flex;flex-wrap:wrap;gap:6px}',
      '.ref-tool-link,.ref-neighbor-link{font-size:12px;padding:6px 9px;border-radius:8px;white-space:normal;text-align:left;line-height:1.3}',
      '.ref-related-note{margin:8px 0 0;font-size:11.5px;color:var(--mu)}',
      '.ref-back-bottom{margin:14px 0 0}',
      '.ref-link-btn{border:0;background:transparent;color:var(--ac);padding:2px 0;font:inherit;cursor:pointer;text-decoration:underline}',
      '.ref-hub-entry small{display:block;color:var(--mu);font-size:11.5px;line-height:1.35}',
      '.ref-cat-links{display:flex;flex-direction:column;gap:4px;margin:6px 4px 2px}',
      '.ref-cat-link{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:transparent;font-size:12.5px;line-height:1.3;margin:0}',
      '.ref-cat-link b{font-size:11px;color:var(--mu);font-weight:600}',
      '.ref-cat-link:hover{border-color:var(--ac)}',
      '.result-refs{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:10px 0 0;padding:8px 10px;border:1px solid var(--bd);border-radius:9px;background:var(--sf);font-size:12.5px;line-height:1.4}',
      '.result-refs .result-ref-link{font-size:11.5px;padding:5px 8px;border-radius:7px;text-align:left;white-space:normal;line-height:1.3}',
      '.tool-ref-btn{font-size:12px;padding:6px 10px;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}',
      '@media(max-width:700px){.ref-hub-head h2{font-size:18px}.ref-hub-lead{font-size:12px}.ref-hub-grid{grid-template-columns:1fr}.ref-hub-head{gap:8px}.ref-hub-section-head h3{font-size:14px}.ref-back-btn{max-width:160px}}'
    ].join('');
    doc.head.appendChild(st);
  }

  function init(){
    injectStyle();
    if (root && root.document && typeof root.document.addEventListener === 'function') {
      root.document.addEventListener('click', onClick);
      root.document.addEventListener('input', onInput);
    }
  }
  init();

  return {
    CATEGORIES: CATEGORIES,
    META: META,
    DOCS: DOCS,
    meta: meta,
    category: category,
    refsForTool: refsForTool,
    toolsForRef: toolsForRef,
    count: count,
    countCategory: countCategory,
    leftListHtml: leftListHtml,
    hubHtml: hubHtml,
    gridHtml: gridHtml,
    articleHtml: articleHtml,
    openHub: openHub,
    openArticle: openArticle,
    openToolRefs: openToolRefs,
    reset: reset,
    currentView: currentView
  };
});
