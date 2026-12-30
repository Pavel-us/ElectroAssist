/* Интерфейс генератора однолинейных схем: форма, предпросмотр, JSON,
 * SVG/PNG, печать и локальная загрузка GOST-шрифта пользователем. */
(function(root){
  'use strict';
  const DRAFT_KEY = 'ea.singleline.draft.v1';
  const FONT_KEY = 'ea.singleline.font.v1';
  const FONT_MODE_KEY = 'ea.singleline.fontMode.v1';
  const ASSETS_KEY = 'ea.singleline.assets.v1';
  const CUSTOM_FONT_FAMILY = 'EA Scheme Custom';
  const MAX_FONT_BYTES = 1536 * 1024;
  const MAX_ASSET_FILE_BYTES = 4 * 1024 * 1024;
  const SIGNATURE_ROLES = [
    ['developer', 'Разраб.'],
    ['checker', 'Пров.'],
    ['techControl', 'Т. контр.'],
    ['normControl', 'Н. контр.'],
    ['approver', 'Утв.']
  ];
  let scheme = null;
  let assets = { showSignatures: true, showStamp: true, stampAllPages: false, signatures: {}, stamp: '' };
  let font = null;
  let fontMode = 'gost';
  let previewSheet = 0;
  let previewPage = 0;
  let mobileView = 'preview';
  let previewZoom = 1;
  const PREVIEW_ZOOMS = [1, 1.5, 2, 3];
  let message = '';
  let messageError = false;

  function SL(){
    return root.EASingleLine;
  }
  function esc(value){
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function dialogEl(){
    return root.document ? root.document.getElementById('schemeDialog') : null;
  }
  function storage(){
    try { return root.localStorage || null; } catch (_) { return null; }
  }
  function saveDraft(){
    try {
      const s = storage();
      if (s && scheme) s.setItem(DRAFT_KEY, JSON.stringify(scheme));
    } catch (_) {}
  }
  function loadDraft(){
    try {
      const s = storage();
      const raw = s && s.getItem(DRAFT_KEY);
      if (raw) return SL().normalize(JSON.parse(raw));
    } catch (_) {}
    return SL().defaultScheme();
  }
  function activeProfile(){
    try {
      const pp = root.EAProtocolProfiles;
      return pp && typeof pp.active === 'function' ? pp.active() : null;
    } catch (_) { return null; }
  }
  function profileOrganization(profile){
    if (!profile) return '';
    const value = profile.lab_name || profile.company_name || profile.contractor_name || '';
    return String(value || '').trim().slice(0, 120);
  }
  function applyProfileDefaults(target){
    if (!target) return target;
    const p = activeProfile();
    if (!p) return target;
    const org = profileOrganization(p);
    if (org && !String(target.organization || '').trim()) target.organization = org;
    const surname = SL().surnameOnly ? SL().surnameOnly(p.engineer_name) : '';
    if (surname && target.signatures && target.signatures.developer && !String(target.signatures.developer.surname || '').trim()) {
      target.signatures.developer.surname = surname;
    }
    return target;
  }
  function profileImage(key){
    const p = activeProfile();
    const src = p && p.images && p.images[key];
    return isAssetDataUrl(src) ? src : '';
  }
  function effectiveSignatureSource(role){
    if (isAssetDataUrl(assets.signatures[role])) return { src: assets.signatures[role], own: true };
    if (role === 'developer') {
      const src = profileImage('engineer_signature');
      if (src) return { src: src, own: false };
    }
    return { src: '', own: false };
  }
  function effectiveStampSource(){
    if (isAssetDataUrl(assets.stamp)) return { src: assets.stamp, own: true };
    const src = profileImage('stamp_image');
    if (src) return { src: src, own: false };
    return { src: '', own: false };
  }
  function isAssetDataUrl(value){
    return typeof value === 'string' && value.length <= 2600000 && /^data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(value);
  }
  function defaultAssets(){
    return { showSignatures: true, showStamp: true, stampAllPages: false, signatures: {}, stamp: '' };
  }
  function normalizeAssets(raw){
    const out = defaultAssets();
    if (!raw || typeof raw !== 'object') return out;
    const legacyOff = raw.show === false;
    out.showSignatures = legacyOff ? false : (raw.showSignatures !== false);
    out.showStamp = legacyOff ? false : (raw.showStamp !== false);
    out.stampAllPages = raw.stampAllPages === true;
    if (isAssetDataUrl(raw.stamp)) out.stamp = raw.stamp;
    if (raw.signatures && typeof raw.signatures === 'object') {
      SIGNATURE_ROLES.forEach(function(role){
        if (isAssetDataUrl(raw.signatures[role[0]])) out.signatures[role[0]] = raw.signatures[role[0]];
      });
    }
    return out;
  }
  function loadAssets(){
    try {
      const s = storage();
      const raw = s && s.getItem(ASSETS_KEY);
      return raw ? normalizeAssets(JSON.parse(raw)) : defaultAssets();
    } catch (_) { return defaultAssets(); }
  }
  function saveAssets(){
    try {
      const s = storage();
      if (!s) return true;
      s.setItem(ASSETS_KEY, JSON.stringify(assets));
      return true;
    } catch (_) { return false; }
  }
  function schemeAssetsForRender(){
    if (!scheme || scheme.frame !== 'full' || !assets) return {};
    const signatureImages = {};
    if (assets.showSignatures) {
      SIGNATURE_ROLES.forEach(function(role){
        const src = effectiveSignatureSource(role[0]);
        if (src.src) signatureImages[role[0]] = src.src;
      });
    }
    const out = {};
    if (Object.keys(signatureImages).length) out.signatureImages = signatureImages;
    if (assets.showStamp) {
      const stampSrc = effectiveStampSource();
      if (stampSrc.src) {
        out.stampImage = stampSrc.src;
        out.stampAllPages = !!assets.stampAllPages;
      }
    }
    return out;
  }
  function renderOptions(withFontFace){
    const opts = { fontFamily: fontFamily() };
    if (withFontFace) opts.fontFaceCss = fontFaceCss();
    return Object.assign(opts, schemeAssetsForRender());
  }
  function resizeAssetFile(file, maxDim){
    return new Promise(function(resolve, reject){
      const reader = new root.FileReader();
      reader.onerror = function(){ reject(new Error('Не удалось прочитать файл изображения.')); };
      reader.onload = function(){
        const img = new root.Image();
        img.onerror = function(){ reject(new Error('Файл не является изображением.')); };
        img.onload = function(){
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale));
          const h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = root.document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { reject(new Error('Не удалось подготовить изображение.')); return; }
          ctx.drawImage(img, 0, 0, w, h);
          const isPng = /png|webp/i.test(file.type || '') || /\.(png|webp)$/i.test(file.name || '');
          resolve(canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.86));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function importAssetFile(kind, file){
    if (!scheme || !assets || !file) return;
    const validKind = kind === 'stamp' || (kind.indexOf('signature:') === 0 && SIGNATURE_ROLES.some(function(role){ return role[0] === kind.slice(10); }));
    if (!validKind) { setMessage('Неизвестное поле для изображения.', true); return; }
    const isImage = /^image\/(png|jpeg|webp)$/i.test(file.type || '') || /\.(png|jpe?g|webp)$/i.test(file.name || '');
    if (!isImage) { setMessage('Поддерживаются изображения PNG, JPG и WebP.', true); return; }
    if (file.size > MAX_ASSET_FILE_BYTES) { setMessage('Файл изображения слишком большой (максимум 4 МБ).', true); return; }
    const maxDim = kind === 'stamp' ? 520 : 360;
    resizeAssetFile(file, maxDim).then(function(dataUrl){
      if (!isAssetDataUrl(dataUrl)) throw new Error('Не удалось подготовить изображение.');
      const prev = JSON.parse(JSON.stringify(assets));
      if (kind === 'stamp') assets.stamp = dataUrl;
      else assets.signatures[kind.slice(10)] = dataUrl;
      if (kind === 'stamp') assets.showStamp = true;
      else assets.showSignatures = true;
      if (!saveAssets()) {
        assets = prev;
        setMessage('Не удалось сохранить изображение: локальное хранилище переполнено.', true);
        return;
      }
      renderDialog();
      setMessage(kind === 'stamp'
        ? 'Печать загружена и сохранена только на этом устройстве.'
        : 'Подпись загружена и сохранена только на этом устройстве.', false);
    }).catch(function(error){
      setMessage('Не удалось загрузить изображение: ' + (error.message || error), true);
    });
  }
  function clearAsset(kind){
    if (!assets) return;
    if (kind === 'all') { assets.signatures = {}; assets.stamp = ''; }
    else if (kind === 'stamp') assets.stamp = '';
    else if (kind.indexOf('signature:') === 0) delete assets.signatures[kind.slice(10)];
    else return;
    saveAssets();
    renderDialog();
    const fallback = kind === 'stamp' ? !!effectiveStampSource().src : (kind.indexOf('signature:') === 0 && !!effectiveSignatureSource(kind.slice(10)).src);
    setMessage(fallback ? 'Своё изображение удалено; используется изображение из профиля.' : 'Изображение удалено.', false);
  }
  function loadFontRecord(){
    try {
      const s = storage();
      const raw = s && s.getItem(FONT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.base64 !== 'string' || !parsed.base64 || typeof parsed.fileName !== 'string') return null;
      return parsed;
    } catch (_) { return null; }
  }
  function fontFormat(mime){
    if (mime === 'font/woff2') return 'woff2';
    if (mime === 'font/woff') return 'woff';
    if (mime === 'font/otf') return 'opentype';
    return 'truetype';
  }
  function loadFontMode(){
    try {
      const s = storage();
      const raw = s && s.getItem(FONT_MODE_KEY);
      return raw === 'system' || raw === 'custom' || raw === 'gost' ? raw : 'gost';
    } catch (_) { return 'gost'; }
  }
  function saveFontMode(){
    try { const s = storage(); if (s) s.setItem(FONT_MODE_KEY, fontMode); } catch (_) {}
  }
  function effectiveFontMode(){
    return fontMode === 'custom' && !font ? 'gost' : fontMode;
  }
  function fontFaceCss(){
    const mode = effectiveFontMode();
    if (mode === 'custom' && font) {
      return "@font-face{font-family:'" + CUSTOM_FONT_FAMILY + "';src:url(data:" + font.mime + ';base64,' + font.base64 + ") format('" + fontFormat(font.mime) + "');font-weight:400;font-style:normal;}";
    }
    if (mode === 'gost') {
      const g = root.EA_GOST_FONT;
      if (g && typeof g.regular === 'string' && g.regular) {
        const src = "url(data:font/woff;base64," + g.regular + ") format('woff')";
        return "@font-face{font-family:'EA GOST';src:" + src + ";font-weight:400;font-style:normal;}" +
          "@font-face{font-family:'EA GOST';src:" + src + ";font-weight:700;font-style:normal;}";
      }
    }
    return '';
  }
  function fontFamily(){
    const mode = effectiveFontMode();
    if (mode === 'custom' && font) return "'" + CUSTOM_FONT_FAMILY + "', 'EA GOST', 'EA Sans', Arial, sans-serif";
    if (mode === 'gost') return "'EA GOST', 'EA Sans', Arial, sans-serif";
    return "'EA Sans', Arial, sans-serif";
  }
  function applyFontFace(record){
    if (!record || typeof root.FontFace !== 'function' || !root.document || !root.document.fonts) return Promise.resolve(false);
    try {
      const face = new root.FontFace(CUSTOM_FONT_FAMILY, 'url(data:' + record.mime + ';base64,' + record.base64 + ')');
      return face.load().then(function(loaded){
        root.document.fonts.add(loaded);
        return true;
      }).catch(function(){ return false; });
    } catch (_) { return Promise.resolve(false); }
  }
  function isAndroidApp(){
    return !!(root.EA_ANDROID_APP || (root.__TAURI__ && root.navigator && /Android/i.test(root.navigator.userAgent || '')));
  }
  function updateMobileTabs(){
    const d = dialogEl();
    if (!d) return;
    const shell = d.querySelector('.scheme-shell');
    if (shell) shell.setAttribute('data-mobile-view', mobileView);
    d.querySelectorAll('[data-scheme-mobile-view]').forEach(function(btn){
      const active = btn.getAttribute('data-scheme-mobile-view') === mobileView;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  function setMobileView(view){
    mobileView = view === 'form' ? 'form' : 'preview';
    updateMobileTabs();
    if (mobileView === 'preview') {
      root.setTimeout(function(){
        setupMobileSections();
        applyPreviewZoom();
      }, 0);
    } else {
      setupMobileSections();
    }
  }
  function applyPreviewZoom(){
    const wrap = dEl('.scheme-sheet-wrap');
    const sheet = dEl('.scheme-sheet');
    if (!wrap || !sheet || !scheme) return;
    /* Диалог может быть ещё скрыт при первом рендере: не подменяем ширину
     * области шириной всего окна, иначе схема открывается «увеличенной». */
    const wrapWidth = wrap.clientWidth;
    if (!wrapWidth) return;
    const narrow = (root.innerWidth || 1024) <= 850;
    const avail = wrapWidth - 24;
    const base = narrow ? Math.max(260, avail) : Math.max(900, avail);
    const width = Math.max(220, Math.round(base * previewZoom));
    sheet.style.width = width + 'px';
    sheet.style.minWidth = width + 'px';
    sheet.style.maxWidth = 'none';
    const label = dEl('[data-scheme-zoom-label]');
    if (label) label.textContent = Math.round(previewZoom * 100) + '%';
  }
  function setupMobileSections(){
    const d = dialogEl();
    if (!d) return;
    const mobile = (root.innerWidth || 1024) <= 850;
    const sections = Array.prototype.slice.call(d.querySelectorAll('.scheme-form-scroll > .scheme-section'));
    sections.forEach(function(sec, idx){
      if (!mobile) {
        sec.classList.remove('mobile-accordion', 'mobile-collapsed');
        return;
      }
      const head = sec.querySelector(':scope > h3') || sec.querySelector(':scope > .scheme-section-head h3');
      if (!head) return;
      sec.classList.add('mobile-accordion');
      if (!sec.hasAttribute('data-mobile-init')) {
        sec.setAttribute('data-mobile-init', '1');
        sec.classList.toggle('mobile-collapsed', idx !== 0);
      }
      if (!head.hasAttribute('data-mobile-bound')) {
        head.setAttribute('data-mobile-bound', '1');
        head.setAttribute('role', 'button');
        head.setAttribute('tabindex', '0');
        const toggle = function(){
          const collapse = !sec.classList.contains('mobile-collapsed');
          if (!collapse) {
            sections.forEach(function(other){ if (other !== sec) other.classList.add('mobile-collapsed'); });
          }
          sec.classList.toggle('mobile-collapsed', collapse);
        };
        head.addEventListener('click', toggle);
        head.addEventListener('keydown', function(e){
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
        });
      }
    });
  }
  function ensureDialog(){
    let d = dialogEl();
    if (d) return d;
    d = root.document.createElement('dialog');
    d.id = 'schemeDialog';
    d.className = 'scheme-dialog';
    root.document.body.appendChild(d);
    d.addEventListener('click', function(e){
      if (e.target === d) { d.close(); return; }
      const b = e.target.closest && e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-scheme-close')) { d.close(); return; }
      if (b.hasAttribute('data-scheme-mobile-view')) { setMobileView(b.getAttribute('data-scheme-mobile-view')); return; }
      if (b.hasAttribute('data-scheme-zoom')) {
        const z = b.getAttribute('data-scheme-zoom');
        if (z === 'in') previewZoom = PREVIEW_ZOOMS[Math.min(PREVIEW_ZOOMS.length - 1, PREVIEW_ZOOMS.indexOf(previewZoom) + 1)] || 1;
        else if (z === 'out') previewZoom = PREVIEW_ZOOMS[Math.max(0, PREVIEW_ZOOMS.indexOf(previewZoom) - 1)] || 1;
        else previewZoom = 1;
        applyPreviewZoom();
        return;
      }
      if (b.hasAttribute('data-scheme-asset-clear')) { clearAsset(b.getAttribute('data-scheme-asset-clear')); return; }
      if (b.hasAttribute('data-scheme-delete-page')) { deleteSchemeSheet(Number(b.getAttribute('data-scheme-delete-page'))); return; }
      if (b.hasAttribute('data-scheme-sheet')) {
        if (b.hasAttribute('data-scheme-page')) {
          previewSheet = 0;
          previewPage = Number(b.getAttribute('data-scheme-page')) || 0;
        } else {
          previewSheet = b.getAttribute('data-scheme-sheet') === '1' ? 1 : 0;
        }
        updateSheetTabs();
        refreshPreview();
        return;
      }
      const action = b.getAttribute('data-scheme-action');
      if (action === 'add') addGroup();
      else if (action === 'export-json') exportJsonFile();
      else if (action === 'export-svg') exportSvgFile();
      else if (action === 'export-png') exportPngFile();
      else if (action === 'print') printScheme();
      else if (action === 'reset') resetScheme();
      else if (action === 'font-load') { const f = d.querySelector('#schemeFontFile'); if (f) { f.value = ''; f.click(); } }
      else if (action === 'font-remove') removeFont();
      else if (action === 'import-json') { const f = d.querySelector('#schemeImportFile'); if (f) { f.value = ''; f.click(); } }
      else if (b.hasAttribute('data-group-action')) handleGroupAction(b, b.getAttribute('data-group-action'));
    });
    d.addEventListener('input', function(e){
      const target = e.target;
      if (!target || !scheme) return;
      if (target.matches && target.matches('[data-scheme-field]')) {
        handleFieldInput(target);
      } else if (target.matches && target.matches('[data-group-field]')) {
        handleGroupField(target);
      }
    });
    d.addEventListener('change', function(e){
      const target = e.target;
      if (!target) return;
      if (target.id === 'schemeImportFile') { const file = target.files && target.files[0]; if (file) importSchemeFile(file); return; }
      if (target.id === 'schemeFontFile') { const file = target.files && target.files[0]; if (file) importFontFile(file); return; }
      if (target.matches && target.matches('[data-scheme-asset-file]')) {
        const file = target.files && target.files[0];
        if (file) importAssetFile(target.getAttribute('data-scheme-asset-file'), file);
        return;
      }
      if (target.matches && target.matches('[data-scheme-asset]')) {
        const key = target.getAttribute('data-scheme-asset');
        if (key === 'showSignatures' || key === 'showStamp' || key === 'stampAllPages') {
          assets[key] = !!target.checked;
          saveAssets();
          refreshPreview();
        }
        return;
      }
      if (target.id === 'schemeFontMode') {
        fontMode = target.value === 'system' || target.value === 'custom' ? target.value : 'gost';
        if (fontMode === 'custom' && !font) fontMode = 'gost';
        saveFontMode();
        refreshPreview();
        return;
      }
      if (target.matches && target.matches('[data-group-field]')) {
        handleGroupField(target);
        return;
      }
      if (target.matches && target.matches('[data-scheme-field]')) {
        handleFieldInput(target);
      }
    });
    return d;
  }

  function handleGroupField(target){
    if (!scheme || !target) return;
    const card = target.closest('.scheme-group');
    if (!card) return;
    const idx = Number(card.getAttribute('data-group-index'));
    const group = scheme.groups[idx];
    if (!group) return;
    const field = target.getAttribute('data-group-field');
    if (field === 'phases') {
      const phases = scheme.input.phases === 3 && Number(target.value) === 3 ? 3 : 1;
      if (group.phases === phases) return;
      group.phases = phases;
      group.phase = phases === 3 ? 'L1-L3' : SL().autoPhase(scheme.input.phases, idx);
      refreshGroups();
      return;
    }
    if (field === 'type') {
      const prevDefault = SL().defaultStandard(group.type);
      if (!group.standard || group.standard === prevDefault) {
        group.standard = SL().defaultStandard(target.value);
        const stdInput = card.querySelector('[data-group-field="standard"]');
        if (stdInput) stdInput.value = group.standard;
      }
    }
    group[field] = target.value;
    refreshPreview();
    saveDraft();
  }

  function defaultInputCable(phases, showN, showPE){
    const cores = (phases === 3 ? 3 : 1) + (showN ? 1 : 0) + (showPE ? 1 : 0);
    return 'ВВГнг(А)-LS ' + cores + '×' + (cores >= 4 ? '6' : '6');
  }
  function handleFieldInput(target){
    if (!scheme) return;
    const path = target.getAttribute('data-scheme-field');
    if (!path) return;
    const value = target.type === 'checkbox' ? !!target.checked : target.value;
    if (path === 'input.phases') {
      const oldPhases = scheme.input.phases;
      const phases = Number(value) === 1 ? 1 : 3;
      const oldVoltage = scheme.input.voltage;
      scheme.input.phases = phases;
      if (oldVoltage === '400' || oldVoltage === '230' || !oldVoltage || (oldPhases === 1 && oldVoltage === '230') || (oldPhases === 3 && oldVoltage === '400')) {
        scheme.input.voltage = phases === 1 ? '230' : '400';
        const v = dEl('#schemeInputVoltage');
        if (v) v.value = scheme.input.voltage;
      }
      const oldCable = scheme.input.cable;
      if (!oldCable || /^ВВГнг\(А\)-LS [345]×6$/.test(oldCable)) {
        scheme.input.cable = defaultInputCable(phases, scheme.input.showN, scheme.input.showPE);
        const cf = dEl('#schemeInputCable');
        if (cf) cf.value = scheme.input.cable;
      }
      if (phases === 1) {
        scheme.groups.forEach(function(g){ g.phases = 1; g.phase = 'L1'; });
      } else if (oldPhases === 1) {
        scheme.groups.forEach(function(g, i){ g.phase = SL().autoPhase(3, i); });
      }
      const host = dEl('#schemeGroups');
      if (host) host.innerHTML = groupsHtml();
    } else if (path === 'elementsSheet') {
      scheme.elementsSheet = value;
      if (!value) previewSheet = 0;
      const tabs = dEl('.scheme-sheet-tabs');
      if (tabs) tabs.hidden = !value;
    } else if (path === 'format') {
      const oldFormat = scheme.format;
      setPath(scheme, path, value);
      if (value === 'A4P') scheme.frame = 'full';
      else if (oldFormat === 'A4P' && value === 'A4' && scheme.frame === 'full') scheme.frame = 'compact';
      const frameSel = dEl('[data-scheme-field="frame"]');
      if (frameSel) {
        frameSel.value = scheme.frame;
        const compactOpt = frameSel.querySelector('option[value="compact"]');
        if (compactOpt) compactOpt.disabled = value === 'A4P';
      }
      updateGroupCount();
      updateForm1Ui();
    } else if (path === 'frame') {
      setPath(scheme, path, value);
      updateForm1Ui();
    } else if (path === 'input.breaker.type') {
      const prevDefault = SL().defaultStandard(scheme.input.breaker.type);
      if (!scheme.input.breaker.standard || scheme.input.breaker.standard === prevDefault) {
        scheme.input.breaker.standard = SL().defaultStandard(value);
        const stdInput = dEl('[data-scheme-field="input.breaker.standard"]');
        if (stdInput) stdInput.value = scheme.input.breaker.standard;
      }
      setPath(scheme, path, value);
    } else if (path === 'input.rcd.type') {
      const prevDefault = SL().defaultStandard(scheme.input.rcd.type);
      if (!scheme.input.rcd.standard || scheme.input.rcd.standard === prevDefault) {
        scheme.input.rcd.standard = SL().defaultStandard(value);
        const stdInput = dEl('[data-scheme-field="input.rcd.standard"]');
        if (stdInput) stdInput.value = scheme.input.rcd.standard;
      }
      const prevDesignation = SL().defaultRcdDesignation(scheme.input.rcd.type);
      if (!scheme.input.rcd.designation || scheme.input.rcd.designation === prevDesignation) {
        scheme.input.rcd.designation = SL().defaultRcdDesignation(value);
        const desigInput = dEl('[data-scheme-field="input.rcd.designation"]');
        if (desigInput) desigInput.value = scheme.input.rcd.designation;
      }
      if (/диф/i.test(value)) {
        if (!scheme.input.rcd.curve) scheme.input.rcd.curve = 'C';
        if (scheme.input.rcd.showInputBreaker === undefined) scheme.input.rcd.showInputBreaker = true;
      } else {
        scheme.input.rcd.curve = '';
        scheme.input.rcd.showInputBreaker = true;
      }
      const curveInput = dEl('[data-scheme-field="input.rcd.curve"]');
      if (curveInput) curveInput.value = scheme.input.rcd.curve || '';
      setPath(scheme, path, value);
    } else if (path === 'input.showN' || path === 'input.showPE') {
      setPath(scheme, path, value);
      const oldCable = scheme.input.cable;
      if (!oldCable || /^ВВГнг\(А\)-LS [12345]×6$/.test(oldCable)) {
        scheme.input.cable = defaultInputCable(scheme.input.phases, scheme.input.showN, scheme.input.showPE);
        const cf = dEl('#schemeInputCable');
        if (cf) cf.value = scheme.input.cable;
      }
    } else {
      setPath(scheme, path, value);
    }
    if (path.indexOf('input.rcd.') === 0) updateRcdUi();
    refreshPreview();
    saveDraft();
  }
  function updateForm1Ui(){
    if (!scheme) return;
    const compact = scheme.frame !== 'full';
    const box = dEl('.scheme-full-fields');
    if (box) box.hidden = compact;
    const signatures = dEl('.scheme-signature-fields');
    if (signatures) signatures.hidden = compact;
    const advanced = dEl('.scheme-advanced-section');
    if (advanced) advanced.hidden = compact;
  }
  function updateRcdUi(){
    if (!scheme || !scheme.input || !scheme.input.rcd) return;
    const rcd = scheme.input.rcd;
    const isDiff = /диф/i.test(rcd.type || '');
    const replaces = !!(rcd.show && isDiff && rcd.showInputBreaker === false);
    const diffOnly = dEl('.scheme-rcd-diff-only');
    if (diffOnly) diffOnly.hidden = !isDiff;
    const breakerFields = dEl('.scheme-input-breaker-fields');
    if (breakerFields) breakerFields.hidden = replaces;
    const hint = dEl('#schemeInputRcdHint');
    if (hint) {
      hint.hidden = !replaces;
      hint.textContent = 'Вводной аппарат — дифавтомат ' + (rcd.designation || 'QFD1') + ' (настраивается в разделе «УЗО / дифавтомат»).';
    }
    const cb = dEl('[data-scheme-field="input.rcd.showInputBreaker"]');
    if (cb) cb.checked = rcd.showInputBreaker !== false;
    const curveInput = dEl('[data-scheme-field="input.rcd.curve"]');
    if (curveInput && root.document.activeElement !== curveInput) curveInput.value = rcd.curve || '';
  }
  function dEl(selector){
    const d = dialogEl();
    return d ? d.querySelector(selector) : null;
  }
  function setPath(obj, path, value){
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }
  function getPath(obj, path){
    return path.split('.').reduce(function(acc, key){ return acc && acc[key] !== undefined ? acc[key] : ''; }, obj);
  }

  function groupsHtml(){
    if (!scheme) return '';
    if (!scheme.groups.length) return '<p class="scheme-groups-empty">Групп пока нет. Нажмите «+ Группа», чтобы добавить отходящую линию.</p>';
    const inputPhases = scheme.input.phases;
    return scheme.groups.map(function(g, i){
      const groupPhases = inputPhases === 3 && Number(g.phases) === 3 ? 3 : 1;
      const phaseOptions = inputPhases === 1
        ? '<option value="L1">L</option>'
        : (groupPhases === 3
          ? '<option value="L1-L3">L1-L3</option>'
          : SL().PHASES.map(function(p){ return '<option value="' + p + '"' + (g.phase === p ? ' selected' : '') + '>' + p + '</option>'; }).join(''));
      return '<div class="scheme-group" data-group-index="' + i + '">' +
        '<div class="scheme-group-head"><b>Группа ' + (i + 1) + '</b>' +
        '<div class="scheme-group-tools">' +
          '<button type="button" data-group-action="up" title="Выше" aria-label="Переместить группу выше"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" data-group-action="down" title="Ниже" aria-label="Переместить группу ниже"' + (i === scheme.groups.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" data-group-action="duplicate" title="Дублировать">⧉</button>' +
          '<button type="button" data-group-action="remove" title="Удалить">✕</button>' +
        '</div></div>' +
        '<div class="scheme-grid-3">' +
          '<label>Аппарат<input data-group-field="designation" maxlength="20" value="' + esc(g.designation) + '"></label>' +
          '<label>Тип<input data-group-field="type" maxlength="60" placeholder="ВА47-29" value="' + esc(g.type) + '"></label>' +
          '<label>Номинал, А<input data-group-field="rating" inputmode="decimal" maxlength="12" value="' + esc(g.rating) + '"></label>' +
        '</div>' +
        '<div class="scheme-grid-3">' +
          '<label>Хар-ка<input data-group-field="curve" maxlength="8" value="' + esc(g.curve) + '"></label>' +
          '<label>Фазы<select data-group-field="phases"' + (inputPhases === 1 ? ' disabled' : '') + '><option value="1"' + (groupPhases === 1 ? ' selected' : '') + '>1 фаза</option><option value="3"' + (groupPhases === 3 ? ' selected' : '') + (inputPhases === 1 ? ' disabled' : '') + '>3 фазы</option></select></label>' +
          '<label>Фаза<select data-group-field="phase"' + (inputPhases === 1 || groupPhases === 3 ? ' disabled' : '') + '>' + phaseOptions + '</select></label>' +
        '</div>' +
        '<div class="scheme-grid-3">' +
          '<label>№ по плану<input data-group-field="planNo" maxlength="12" value="' + esc(g.planNo) + '"></label>' +
          '<label>P, кВт<input data-group-field="powerKw" inputmode="decimal" maxlength="12" placeholder="0,80" value="' + esc(g.powerKw) + '"></label>' +
          '<label>cosφ<input data-group-field="cosφ" inputmode="decimal" maxlength="8" value="' + esc(g.cosφ) + '"></label>' +
        '</div>' +
        '<div class="scheme-grid-3">' +
          '<label>I, А (авто)<input data-group-field="currentA" inputmode="decimal" maxlength="12" placeholder="авто" value="' + esc(g.currentA) + '"></label>' +
          '<label>Длина L, м<input data-group-field="cableLength" inputmode="decimal" maxlength="12" value="' + esc(g.cableLength) + '"></label>' +
          '<label>Прокладка<input data-group-field="laying" maxlength="60" placeholder="В лотке" value="' + esc(g.laying) + '"></label>' +
        '</div>' +
        '<label>Кабель<input data-group-field="cable" maxlength="120" placeholder="Например, ВВГнг(А)-LS 3×2,5" value="' + esc(g.cable) + '"></label>' +
        '<label>Документ основания (ГОСТ / ТУ)<input data-group-field="standard" maxlength="120" placeholder="ГОСТ IEC 60898-1-2020" value="' + esc(g.standard) + '"></label>' +
        '<label>Нагрузка<input data-group-field="load" maxlength="120" placeholder="Например, розетки кухни" value="' + esc(g.load) + '"></label>' +
        '<label>Примечание<input data-group-field="note" maxlength="120" value="' + esc(g.note) + '"></label>' +
      '</div>';
    }).join('');
  }

  function formHtml(){
    const s = scheme;
    const rcdIsDiff = /диф/i.test(s.input.rcd.type || '');
    const inputRcdReplaces = SL().rcdReplacesInput(s);
    const android = isAndroidApp();
    function sigRow(role, label){
      const sig = s.signatures[role] || { surname: '', date: '' };
      return '<div class="scheme-grid-2">' +
        '<label>' + label + ' — фамилия<input data-scheme-field="signatures.' + role + '.surname" maxlength="40" placeholder="Фамилия" value="' + esc(sig.surname) + '"></label>' +
        '<label>Дата<input data-scheme-field="signatures.' + role + '.date" maxlength="10" placeholder="ДД.ММ.ГГГГ" value="' + esc(sig.date) + '"></label>' +
      '</div>';
    }
    function assetCell(kind, label){
      const eff = kind === 'stamp' ? effectiveStampSource() : effectiveSignatureSource(kind.slice(10));
      const own = eff.own;
      const src = eff.src;
      return '<div class="scheme-asset-cell">' +
        '<label>' + label + '<input type="file" accept="image/png,image/jpeg,image/webp" data-scheme-asset-file="' + kind + '"></label>' +
        (src
          ? '<div class="scheme-asset-preview"><img src="' + esc(src) + '" alt="' + esc(label) + '">' +
            (own ? '<button type="button" data-scheme-asset-clear="' + kind + '">Очистить</button>' : '<span class="scheme-asset-empty">из профиля</span>') +
            '</div>'
          : '<p class="scheme-asset-empty">не задано</p>') +
      '</div>';
    }
    return '<div class="scheme-form">' +
      '<div class="scheme-form-scroll">' +
        '<section class="scheme-section"><h3>Документ</h3>' +
          '<label>Наименование схемы<input data-scheme-field="title" maxlength="160" value="' + esc(s.title) + '"></label>' +
          '<div class="scheme-grid-2">' +
            '<label>Обозначение<input data-scheme-field="code" maxlength="60" value="' + esc(s.code) + '"></label>' +
            '<label>Формат<select data-scheme-field="format"><option value="A4"' + (s.format === 'A4' ? ' selected' : '') + '>A4 — 297×210 (альбом)</option><option value="A4P"' + (s.format === 'A4P' ? ' selected' : '') + '>A4 книжная — 210×297</option><option value="A3"' + (s.format === 'A3' ? ' selected' : '') + '>A3 — 420×297</option></select></label>' +
          '</div>' +
          '<label>Основная надпись<select data-scheme-field="frame"><option value="compact"' + (s.frame === 'compact' ? ' selected' : '') + (s.format === 'A4P' ? ' disabled' : '') + '>Компактная — форма 2а (185×15)</option><option value="full"' + (s.frame === 'full' ? ' selected' : '') + '>Полная — форма 1 (185×55)</option></select></label>' +
          (s.format === 'A4P' ? '<p class="scheme-hint">Книжная A4: рамка 20/5 мм, поле 185×287; схема с формой 1 (55 мм), ПЭ3 — с формой 2 (40 мм) на первом листе и 2а на продолжениях.</p>' : '') +
          '<label class="scheme-check"><input type="checkbox" data-scheme-field="elementsSheet"' + (s.elementsSheet ? ' checked' : '') + '> добавить отдельный документ «Перечень элементов» (ПЭ3, A4)</label>' +
          '<div class="scheme-full-fields"' + (s.frame === 'full' ? '' : ' hidden') + '>' +
            '<p class="scheme-hint">Реквизиты полной основной надписи (форма 1). Масса и масштаб для схем не задаются — в штампе выводятся «—».</p>' +
            '<label>Организация<input data-scheme-field="organization" maxlength="120" value="' + esc(s.organization) + '"></label>' +
            '<label>Лит.<input data-scheme-field="litera" maxlength="10" value="' + esc(s.litera) + '"></label>' +
          '</div>' +
        '</section>' +
        '<section class="scheme-section"><h3>Подписи</h3>' +
          '<p class="scheme-hint">Выводятся в форме 1 схемы и форме 2 ПЭ3; в компактной форме 2а места под ними нет. Поля Т. контр., Н. контр. и Утв. необязательны. Дата — ДД.ММ.ГГ или ДД.ММ.ГГГГ. Подпись в графе не рисуется — она ставится вручную.</p>' +
          '<div class="scheme-signature-fields"' + (s.frame === 'full' ? '' : ' hidden') + '>' +
            sigRow('developer', 'Разраб.') +
            sigRow('checker', 'Пров.') +
            '<details class="scheme-extra-signatures"><summary>Дополнительный контроль (Т. контр., Н. контр.)</summary>' +
              sigRow('techControl', 'Т. контр.') +
              sigRow('normControl', 'Н. контр.') +
            '</details>' +
            sigRow('approver', 'Утв.') +
          '</div>' +
        '</section>' +
        '<section class="scheme-section scheme-advanced-section"' + (s.frame === 'full' ? '' : ' hidden') + '>' +
          '<details class="scheme-advanced-details">' +
            '<summary>Расширенные: подписи и печать</summary>' +
            '<p class="scheme-hint">Изображения хранятся только на этом устройстве и не входят в JSON схемы. Если своё изображение не загружено, для «Разраб.» и печати используется активный профиль из настроек; загруженное здесь изображение его заменяет. Подписи вставляются в графу «Подп.» формы 1 и формы 2 ПЭ3, печать — поверх основной надписи. В компактной форме 2а не показываются.</p>' +
            '<div class="scheme-asset-toggles">' +
              '<label class="scheme-check"><input type="checkbox" data-scheme-asset="showSignatures"' + (assets.showSignatures ? ' checked' : '') + '> показывать подписи</label>' +
              '<label class="scheme-check"><input type="checkbox" data-scheme-asset="showStamp"' + (assets.showStamp ? ' checked' : '') + '> показывать печать</label>' +
              '<label class="scheme-check"><input type="checkbox" data-scheme-asset="stampAllPages"' + (assets.stampAllPages ? ' checked' : '') + '> печать на всех листах</label>' +
            '</div>' +
            '<div class="scheme-assets-grid">' +
              SIGNATURE_ROLES.map(function(role){ return assetCell('signature:' + role[0], role[1] + ' — подпись'); }).join('') +
              assetCell('stamp', 'Печать') +
            '</div>' +
            '<div class="scheme-asset-actions"><button type="button" data-scheme-asset-clear="all">Очистить все изображения</button></div>' +
          '</details>' +
        '</section>' +
        '<section class="scheme-section"><h3>Паспорт щита</h3>' +
          '<label class="scheme-check"><input type="checkbox" data-scheme-field="panel.show"' + (s.panel.show ? ' checked' : '') + '> показывать паспорт щита на листе</label>' +
          '<p class="scheme-hint">Необязательный блок. Pу, Pр и Iр считаются по мощностям групп, Кс и cosφ.</p>' +
          '<div class="scheme-grid-2">' +
            '<label>Обозначение<input data-scheme-field="panel.designation" maxlength="40" value="' + esc(s.panel.designation) + '"></label>' +
            '<label>Тип<input data-scheme-field="panel.type" maxlength="80" placeholder="ЩРн-36" value="' + esc(s.panel.type) + '"></label>' +
          '</div>' +
          '<div class="scheme-grid-2">' +
            '<label>Кс<input data-scheme-field="panel.demandFactor" inputmode="decimal" maxlength="8" value="' + esc(s.panel.demandFactor) + '"></label>' +
            '<label>cosφ<input data-scheme-field="panel.cosφ" inputmode="decimal" maxlength="8" value="' + esc(s.panel.cosφ) + '"></label>' +
          '</div>' +
        '</section>' +
        '<section class="scheme-section"><h3>Ввод</h3>' +
          '<p class="scheme-hint">Ввод 1–3 фаз. N и PE можно скрыть; род тока и шины перестроятся автоматически.</p>' +
          '<div class="scheme-grid-3">' +
            '<label>Фазы<select data-scheme-field="input.phases"><option value="3"' + (s.input.phases === 3 ? ' selected' : '') + '>3 фазы</option><option value="1"' + (s.input.phases === 1 ? ' selected' : '') + '>1 фаза</option></select></label>' +
            '<label>Напряжение, В<input id="schemeInputVoltage" data-scheme-field="input.voltage" maxlength="12" inputmode="decimal" value="' + esc(s.input.voltage) + '"></label>' +
            '<label>Частота, Гц<input data-scheme-field="input.frequency" maxlength="12" inputmode="decimal" value="' + esc(s.input.frequency) + '"></label>' +
          '</div>' +
          '<div class="scheme-inline-checks">' +
            '<label class="scheme-check"><input type="checkbox" data-scheme-field="input.showN"' + (s.input.showN ? ' checked' : '') + '> показать N</label>' +
            '<label class="scheme-check"><input type="checkbox" data-scheme-field="input.showPE"' + (s.input.showPE ? ' checked' : '') + '> показать PE</label>' +
          '</div>' +
          '<div class="scheme-input-breaker-fields"' + (inputRcdReplaces ? ' hidden' : '') + '>' +
            '<div class="scheme-grid-3">' +
              '<label>Аппарат<input data-scheme-field="input.breaker.designation" maxlength="20" value="' + esc(s.input.breaker.designation) + '"></label>' +
              '<label>Тип<input data-scheme-field="input.breaker.type" maxlength="60" placeholder="ВА47-29" value="' + esc(s.input.breaker.type) + '"></label>' +
              '<label>Номинал, А<input data-scheme-field="input.breaker.rating" maxlength="12" inputmode="decimal" value="' + esc(s.input.breaker.rating) + '"></label>' +
            '</div>' +
            '<div class="scheme-grid-2">' +
              '<label>Характеристика<input data-scheme-field="input.breaker.curve" maxlength="8" value="' + esc(s.input.breaker.curve) + '"></label>' +
              '<label>Документ основания (ГОСТ / ТУ)<input data-scheme-field="input.breaker.standard" maxlength="120" placeholder="ГОСТ IEC 60898-1-2020" value="' + esc(s.input.breaker.standard) + '"></label>' +
            '</div>' +
          '</div>' +
          '<p id="schemeInputRcdHint" class="scheme-hint"' + (inputRcdReplaces ? '' : ' hidden') + '>Вводной аппарат — дифавтомат ' + esc(s.input.rcd.designation || 'QFD1') + ' (настраивается в разделе «УЗО / дифавтомат»).</p>' +
          '<label>Кабель ввода<input id="schemeInputCable" data-scheme-field="input.cable" maxlength="120" placeholder="ВВГнг(А)-LS 5×6" value="' + esc(s.input.cable) + '"></label>' +
          '<label>Откуда (источник)<input data-scheme-field="input.source" maxlength="120" placeholder="От ВРУ-1" value="' + esc(s.input.source) + '"></label>' +
        '</section>' +
        '<section class="scheme-section"><h3>УЗО / дифавтомат</h3>' +
          '<label class="scheme-check"><input type="checkbox" data-scheme-field="input.rcd.show"' + (s.input.rcd.show ? ' checked' : '') + '> добавить УЗО или дифавтомат</label>' +
          '<p class="scheme-hint">Необязательный аппарат после QF1 или вместо него (дифавтомат). Дифференциальный ток — уставка IΔn.</p>' +
          '<div class="scheme-grid-3">' +
            '<label>Аппарат<input data-scheme-field="input.rcd.designation" maxlength="20" value="' + esc(s.input.rcd.designation) + '"></label>' +
            '<label>Тип<select data-scheme-field="input.rcd.type"><option value="УЗО"' + (s.input.rcd.type === 'УЗО' ? ' selected' : '') + '>УЗО</option><option value="Диф. автомат"' + (s.input.rcd.type === 'Диф. автомат' ? ' selected' : '') + '>Диф. автомат</option></select></label>' +
            '<label>Номинал, А<input data-scheme-field="input.rcd.rating" maxlength="12" inputmode="decimal" value="' + esc(s.input.rcd.rating) + '"></label>' +
          '</div>' +
          '<div class="scheme-rcd-diff-only"' + (rcdIsDiff ? '' : ' hidden') + '>' +
            '<label class="scheme-check"><input type="checkbox" data-scheme-field="input.rcd.showInputBreaker"' + (s.input.rcd.showInputBreaker !== false ? ' checked' : '') + '> показывать отдельный вводной автомат QF1</label>' +
            '<p class="scheme-hint">Снимите галочку, если дифавтомат сам является вводным аппаратом.</p>' +
            '<label>Характеристика<input data-scheme-field="input.rcd.curve" maxlength="8" value="' + esc(s.input.rcd.curve || '') + '"></label>' +
          '</div>' +
          '<div class="scheme-grid-2">' +
            '<label>Диф. ток, мА<input data-scheme-field="input.rcd.leakage" maxlength="12" inputmode="decimal" value="' + esc(s.input.rcd.leakage) + '"></label>' +
            '<label>Документ основания (ГОСТ / ТУ)<input data-scheme-field="input.rcd.standard" maxlength="120" placeholder="ТУ изготовителя" value="' + esc(s.input.rcd.standard) + '"></label>' +
          '</div>' +
        '</section>' +
        '<section class="scheme-section"><div class="scheme-section-head"><h3>Отходящие группы <span class="scheme-count" data-group-count="1"></span></h3><button type="button" class="p" data-scheme-action="add">+ Группа</button></div>' +
          '<div id="schemeGroups" class="scheme-groups">' + groupsHtml() + '</div>' +
          '<div class="scheme-section-head scheme-groups-foot"' + (s.groups.length ? '' : ' hidden') + '>' +
            '<h3>Отходящие группы <span class="scheme-count" data-group-count="1"></span></h3>' +
            '<button type="button" class="p" data-scheme-action="add">+ Группа</button>' +
          '</div>' +
          '<p id="schemeSheetInfo" class="scheme-hint"' + (s.groups.length ? '' : ' hidden') + '></p>' +
        '</section>' +
        '<section class="scheme-section"><h3>Шрифт схемы</h3>' +
          '<p class="scheme-hint">Встроен шрифт ГОСТ 2.304-81 (тип А, SIL OFL 1.1). Можно выбрать системный или загрузить свой TTF/OTF/WOFF — он сохранится только на этом устройстве.</p>' +
          '<label>Шрифт<select id="schemeFontMode">' +
            '<option value="gost"' + (effectiveFontMode() === 'gost' ? ' selected' : '') + '>ГОСТ 2.304-81 (тип А)</option>' +
            '<option value="system"' + (effectiveFontMode() === 'system' ? ' selected' : '') + '>Системный</option>' +
            '<option value="custom"' + (effectiveFontMode() === 'custom' ? ' selected' : '') + (font ? '' : ' disabled') + '>' + (font ? 'Свой: ' + esc(font.fileName) : 'Свой шрифт (не загружен)') + '</option>' +
          '</select></label>' +
          (font ? '<p class="scheme-hint">Свой шрифт загружен локально: <b>' + esc(font.fileName) + '</b>. Файл не входит в сборку и не отправляется в сеть.</p>' : '') +
          '<div class="scheme-font-actions">' +
            '<button type="button" data-scheme-action="font-load">' + (font ? 'Заменить свой шрифт' : 'Загрузить свой шрифт') + '</button>' +
            (font ? '<button type="button" data-scheme-action="font-remove">Удалить свой шрифт</button>' : '') +
            '<input type="file" id="schemeFontFile" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" hidden>' +
          '</div>' +
        '</section>' +
      '</div>' +
    '</div>' +
    '<section class="scheme-preview">' +
      '<div class="scheme-toolbar">' +
        '<div class="scheme-toolbar-group">' +
          '<button type="button" data-scheme-action="import-json">Открыть JSON</button>' +
          '<button type="button" data-scheme-action="export-json">Сохранить JSON</button>' +
          '<button type="button" data-scheme-action="export-svg">SVG</button>' +
          '<button type="button" data-scheme-action="export-png">PNG</button>' +
          (android ? '' : '<button type="button" class="p" data-scheme-action="print">Печать / PDF</button>') +
          '<button type="button" class="scheme-reset" data-scheme-action="reset">Сбросить схему</button>' +
          '<input type="file" id="schemeImportFile" accept=".json,application/json" hidden>' +
        '</div>' +
        '<div class="scheme-toolbar-meta">' +
          '<div class="scheme-zoom" role="group" aria-label="Масштаб предпросмотра">' +
            '<button type="button" data-scheme-zoom="out" aria-label="Уменьшить">−</button>' +
            '<button type="button" data-scheme-zoom="reset" data-scheme-zoom-label>100%</button>' +
            '<button type="button" data-scheme-zoom="in" aria-label="Увеличить">+</button>' +
          '</div>' +
          '<div id="schemeMessage" class="scheme-message" role="status"></div>' +
          (android ? '<div class="scheme-android-note">Печать/PDF на Android не поддерживается — сохраните SVG, PNG или JSON.</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="scheme-sheet-tabs" role="tablist" aria-label="Документы схемы"></div>' +
      '<div class="scheme-sheet-wrap"><div id="schemePreview" class="scheme-sheet"></div></div>' +
    '</section>';
  }

  function renderDialog(){
    const d = ensureDialog();
    const wasAdvancedOpen = !!(d.querySelector('.scheme-advanced-details') && d.querySelector('.scheme-advanced-details').open);
    const current = formHtml();
    const scrolling = d.querySelector('.scheme-form-scroll');
    const scrollTop = scrolling ? scrolling.scrollTop : 0;
    d.innerHTML = '<div class="scheme-shell" data-mobile-view="' + mobileView + '">' +
      '<div class="scheme-head"><div><h2>Однолинейные схемы</h2><p>Заполните данные щита — схема и таблица потребителей на листе; перечень элементов по ГОСТ 2.701 можно добавить отдельным документом ПЭ3 (A4).</p></div>' +
      '<div class="scheme-head-actions"><button type="button" class="wiki-help" data-wiki-guide="schemes" aria-label="Справка по однолинейным схемам" title="Как работает генератор схем">?</button><button type="button" class="scheme-close" data-scheme-close aria-label="Закрыть">✕</button></div></div>' +
      '<div class="scheme-mobile-tabs" role="tablist" aria-label="Режим работы схемы">' +
        '<button type="button" role="tab" data-scheme-mobile-view="preview">Схема</button>' +
        '<button type="button" role="tab" data-scheme-mobile-view="form">Данные</button>' +
      '</div>' +
      '<div class="scheme-body">' + current + '</div></div>';
    const nextScroll = d.querySelector('.scheme-form-scroll');
    if (nextScroll) nextScroll.scrollTop = scrollTop;
    const nextAdvanced = d.querySelector('.scheme-advanced-details');
    if (nextAdvanced && wasAdvancedOpen) nextAdvanced.open = true;
    updateRcdUi();
    updateForm1Ui();
    updateMobileTabs();
    setupMobileSections();
    refreshPreview();
    updateGroupCount();
    renderMessage();
  }
  function updateGroupCount(){
    if (!scheme) return;
    const text = scheme.groups.length ? '(' + scheme.groups.length + ')' : '';
    dialogEl().querySelectorAll('[data-group-count]').forEach(function(el){ el.textContent = text; });
    const foot = dEl('.scheme-groups-foot');
    if (foot) foot.hidden = !scheme.groups.length;
    const info = dEl('#schemeSheetInfo');
    if (info) {
      info.hidden = !scheme.groups.length;
      info.textContent = 'Листов схемы: ' + SL().schemePageCount(scheme) + ' · групп на лист: ' + (scheme.format === 'A3' ? 24 : (scheme.format === 'A4P' ? 8 : 9));
    }
  }
  function renderMessage(){
    const el = dEl('#schemeMessage');
    if (!el) return;
    el.textContent = message;
    el.className = 'scheme-message' + (messageError ? ' bad' : '');
  }
  function setMessage(text, isError){
    message = text || '';
    messageError = !!isError;
    renderMessage();
  }
  function updateSheetTabs(){
    const d = dialogEl();
    if (!d || !scheme) return;
    const tabs = d.querySelector('.scheme-sheet-tabs');
    if (!tabs) return;
    const pages = SL().schemePageCount(scheme);
    if (previewPage >= pages) previewPage = pages - 1;
    if (previewPage < 0) previewPage = 0;
    let html = '';
    for (let i = 0; i < pages; i++) {
      html += '<button type="button" role="tab" data-scheme-sheet="0" data-scheme-page="' + i + '">Схема и потребители' + (pages > 1 ? ' · лист ' + (i + 1) : '') + '</button>';
    }
    if (scheme.elementsSheet) html += '<button type="button" role="tab" data-scheme-sheet="1">Перечень элементов · ПЭ3 (A4)</button>';
    if (previewSheet === 0 && pages > 1) {
      const range = SL().schemeGroupRange(scheme, previewPage);
      const word = pluralRu(range.count, ['группа', 'группы', 'групп']);
      html += '<button type="button" class="scheme-sheet-delete" data-scheme-delete-page="' + previewPage + '">Удалить лист ' + (previewPage + 1) + ' (' + range.count + ' ' + word + ')</button>';
    }
    tabs.innerHTML = html;
    tabs.hidden = pages <= 1 && !scheme.elementsSheet;
    d.querySelectorAll('[data-scheme-sheet]').forEach(function(b){
      const sheet = b.getAttribute('data-scheme-sheet') === '1' ? 1 : 0;
      const active = previewSheet === 1
        ? sheet === 1
        : (sheet === 0 && Number(b.getAttribute('data-scheme-page') || 0) === previewPage);
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  function refreshPreview(){
    const host = dEl('#schemePreview');
    if (!host || !scheme) return;
    try {
      const opts = renderOptions(false);
      if (previewSheet === 1 && scheme.elementsSheet) {
        const pages = SL().renderElementListPages(scheme, opts);
        host.innerHTML = pages.map(function(svg){ return '<div class="scheme-list-page">' + svg + '</div>'; }).join('');
      } else {
        const pages = SL().renderSchemePages(scheme, opts);
        if (previewPage >= pages.length) previewPage = pages.length - 1;
        if (previewPage < 0) previewPage = 0;
        host.innerHTML = pages[previewPage];
      }
      updateSheetTabs();
      applyPreviewZoom();
      const errors = SL().validate(scheme);
      if (errors.length) setMessage('Проверьте схему: ' + errors.join(' '), true);
      else if (message && message.indexOf('Проверьте схему:') === 0) setMessage('', false);
    } catch (error) {
      host.innerHTML = '<p class="scheme-groups-empty">Не удалось построить схему: ' + esc(error && error.message ? error.message : String(error)) + '</p>';
    }
  }
  function refreshGroups(){
    const host = dEl('#schemeGroups');
    if (host) host.innerHTML = groupsHtml();
    updateGroupCount();
    refreshPreview();
    saveDraft();
  }

  function pluralRu(n, forms){
    const abs = Math.abs(Number(n) || 0) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (last > 1 && last < 5) return forms[1];
    if (last === 1) return forms[0];
    return forms[2];
  }
  function deleteSchemeSheet(pageIndex){
    if (!scheme) return;
    const page = Number(pageIndex);
    const range = SL().schemeGroupRange(scheme, page);
    if (!range.count) return;
    const removed = scheme.groups.slice(range.start, range.start + range.count);
    const first = removed[0] && removed[0].designation ? removed[0].designation : '';
    const last = removed[removed.length - 1] && removed[removed.length - 1].designation ? removed[removed.length - 1].designation : '';
    const names = removed.length === 1 ? first : (first + '…' + last);
    const word = pluralRu(removed.length, ['группа', 'группы', 'групп']);
    if (!root.confirm('Удалить лист ' + (page + 1) + ' вместе с группами ' + names + ' (' + removed.length + ' ' + word + ')? Следующие листы пересчитаются автоматически.')) return;
    scheme.groups.splice(range.start, range.count);
    const pages = SL().schemePageCount(scheme);
    if (previewPage >= pages) previewPage = Math.max(0, pages - 1);
    if (previewPage < 0) previewPage = 0;
    setMessage('Лист ' + (page + 1) + ' удалён вместе с группами (' + removed.length + ').', false);
    refreshGroups();
  }
  function resetScheme(){
    if (!scheme) return;
    if (!root.confirm('Вернуть схему к значениям по умолчанию? Все введённые группы, подписи, УЗО и настройки схемы будут потеряны.')) return;
    scheme = applyProfileDefaults(SL().defaultScheme());
    previewSheet = 0;
    previewPage = 0;
    saveDraft();
    renderDialog();
    setMessage('Схема сброшена к значениям по умолчанию.', false);
  }
  function addGroup(){
    const limit = SL().maxGroups(scheme.format, scheme.frame);
    if (scheme.groups.length >= limit) {
      setMessage('Достигнут максимум ' + limit + ' отходящих групп.', true);
      return;
    }
    const index = scheme.groups.length;
    const g = SL().defaultGroup(index, scheme.input.phases);
    g.designation = SL().nextDesignation(scheme.groups, 'QF');
    g.phase = SL().autoPhase(scheme.input.phases, index);
    g.planNo = String(index + 1);
    g.cable = '';
    g.load = 'Группа ' + (index + 1);
    g.powerKw = '';
    g.currentA = '';
    g.cableLength = '';
    g.laying = '';
    g.note = '';
    scheme.groups.push(g);
    setMessage('', false);
    refreshGroups();
    const cards = dialogEl().querySelectorAll('.scheme-group');
    if (cards.length) cards[cards.length - 1].scrollIntoView({ block: 'nearest' });
  }
  function handleGroupAction(button, action){
    const card = button.closest('.scheme-group');
    if (!card) return;
    const index = Number(card.getAttribute('data-group-index'));
    if (!scheme.groups[index]) return;
    if (action === 'remove') {
      const label = scheme.groups[index].designation || 'группу';
      if (!root.confirm('Удалить ' + label + '?')) return;
      scheme.groups.splice(index, 1);
    } else if (action === 'duplicate') {
      const limit = SL().maxGroups(scheme.format, scheme.frame);
      if (scheme.groups.length >= limit) { setMessage('Достигнут максимум ' + limit + ' отходящих групп.', true); return; }
      const copy = JSON.parse(JSON.stringify(scheme.groups[index]));
      copy.id = 'g-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      copy.designation = SL().nextDesignation(scheme.groups, 'QF');
      scheme.groups.splice(index + 1, 0, copy);
    } else if (action === 'up' && index > 0) {
      const tmp = scheme.groups[index - 1]; scheme.groups[index - 1] = scheme.groups[index]; scheme.groups[index] = tmp;
    } else if (action === 'down' && index < scheme.groups.length - 1) {
      const tmp = scheme.groups[index + 1]; scheme.groups[index + 1] = scheme.groups[index]; scheme.groups[index] = tmp;
    }
    setMessage('', false);
    refreshGroups();
  }

  function downloadBlobAnchor(name, blob){
    try {
      const url = root.URL.createObjectURL(blob);
      const a = root.document.createElement('a');
      a.href = url; a.download = name;
      root.document.body.appendChild(a); a.click(); a.remove();
      root.setTimeout(function(){ root.URL.revokeObjectURL(url); }, 1500);
      return true;
    } catch (error) {
      throw new Error('Не удалось запустить скачивание: ' + (error && error.message ? error.message : error));
    }
  }
  function saveFile(name, blob){
    return new Promise(function(resolve, reject){
      try {
        const tauri = root.__TAURI__ && root.__TAURI__.core && typeof root.__TAURI__.core.invoke === 'function' ? root.__TAURI__.core.invoke : null;
        if (tauri) {
          blob.arrayBuffer().then(function(buffer){
            return tauri('save_protocol_file', { filename: name, data: Array.from(new Uint8Array(buffer)), mime: blob.type || '' });
          }).then(function(path){
            resolve({ mode: 'native', path: String(path || '') });
          }).catch(reject);
          return;
        }
        const nav = root.navigator;
        if (isAndroidApp() && nav && typeof nav.share === 'function' && typeof root.File === 'function') {
          const file = new root.File([blob], name, { type: blob.type || 'application/octet-stream' });
          const canShare = typeof nav.canShare !== 'function' || nav.canShare({ files: [file] });
          if (canShare) {
            Promise.resolve(nav.share({ files: [file], title: name })).then(function(){ resolve({ mode: 'share' }); }).catch(function(error){
              if (error && error.name === 'AbortError') { resolve({ mode: 'abort' }); return; }
              try { downloadBlobAnchor(name, blob); resolve({ mode: 'download' }); } catch (e) { reject(e); }
            });
            return;
          }
        }
        downloadBlobAnchor(name, blob);
        resolve({ mode: 'download' });
      } catch (error) { reject(error); }
    });
  }
  function savedMessage(res, name){
    if (!res) return 'Файл «' + name + '» сформирован.';
    if (res.mode === 'native') return res.path ? 'Файл «' + name + '» сохранён: ' + res.path : 'Файл «' + name + '» сохранён.';
    if (res.mode === 'share') return 'Файл «' + name + '» передан в меню «Поделиться» — выберите, куда сохранить.';
    if (res.mode === 'abort') return 'Сохранение файла «' + name + '» отменено.';
    return 'Файл «' + name + '» отправлен в загрузки браузера.';
  }
  function batchSavedMessage(saved, label){
    if (!saved.length) return '';
    if (saved.length === 1) return savedMessage(saved[0].result, saved[0].name);
    const first = saved[0].result;
    if (first.mode === 'native' && first.path) {
      const dir = first.path.replace(/[\\/][^\\/]*$/, '');
      return 'Файлы ' + label + ' (' + saved.length + ' л.) сохранены' + (dir ? ': ' + dir : '') + '.';
    }
    if (first.mode === 'share') return 'Файлы ' + label + ' (' + saved.length + ' л.) переданы в меню «Поделиться».';
    if (first.mode === 'abort') return 'Сохранение файлов ' + label + ' отменено.';
    return 'Файлы ' + label + ' (' + saved.length + ' л.) отправлены в загрузки браузера.';
  }
  function saveBatch(items){
    const saved = [];
    return items.reduce(function(chain, item){
      return chain.then(function(){
        return saveFile(item.name, item.blob).then(function(res){ saved.push({ name: item.name, result: res }); });
      });
    }, Promise.resolve()).then(function(){ return saved; });
  }
  function stamp(){
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  function exportJsonFile(){
    try {
      const name = 'electroassist-scheme-' + stamp() + '.json';
      const errors = SL().validate(scheme);
      saveFile(name, new root.Blob([SL().exportJson(scheme)], { type: 'application/json;charset=utf-8' })).then(function(res){
        const base = savedMessage(res, name);
        setMessage(errors.length ? base + ' Есть замечания: ' + errors.join(' ') : base, errors.length > 0);
      }).catch(function(error){ setMessage('Не удалось сохранить JSON: ' + (error.message || error), true); });
    } catch (error) { setMessage('Не удалось сохранить JSON: ' + (error.message || error), true); }
  }
  function importSchemeFile(file){
    if (file.size > SL().MAX_FILE_BYTES) { setMessage('Файл схемы слишком большой (максимум 2 МБ).', true); return; }
    file.text().then(function(text){
      const res = SL().importJson(text);
      if (!res.ok) { setMessage(res.error || 'Не удалось открыть файл схемы.', true); return; }
      scheme = applyProfileDefaults(res.scheme);
      saveDraft();
      renderDialog();
      setMessage(res.errors && res.errors.length ? 'Схема открыта, но есть замечания: ' + res.errors.join(' ') : 'Схема открыта из файла.', !!(res.errors && res.errors.length));
    }).catch(function(error){ setMessage('Не удалось прочитать файл: ' + (error.message || error), true); });
  }
  function svgPagesForExport(targetSheet){
    const target = targetSheet === undefined ? previewSheet : targetSheet;
    const opts = renderOptions(true);
    if (target === 1 && scheme.elementsSheet) return SL().renderElementListPages(scheme, opts);
    return SL().renderSchemePages(scheme, opts);
  }
  function sheetSuffix(){ return previewSheet === 1 && scheme.elementsSheet ? '-pe3' : ''; }
  function exportSvgFile(){
    try {
      const pages = svgPagesForExport();
      const suffix = sheetSuffix();
      const stampVal = stamp();
      const items = pages.map(function(svg, idx){
        const name = 'electroassist-scheme-' + stampVal + suffix + (pages.length > 1 ? '-' + (idx + 1) : '') + '.svg';
        return { name: name, blob: new root.Blob([svg], { type: 'image/svg+xml;charset=utf-8' }) };
      });
      saveBatch(items).then(function(saved){
        setMessage(batchSavedMessage(saved, 'SVG ' + (previewSheet === 1 && scheme.elementsSheet ? 'перечня элементов (ПЭ3)' : 'схемы')), false);
      }).catch(function(error){ setMessage('Не удалось сохранить SVG: ' + (error.message || error), true); });
    } catch (error) { setMessage('Не удалось сохранить SVG: ' + (error.message || error), true); }
  }
  function renderPng(svg, fmt, done){
    const scale = 6;
    const blob = new root.Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = root.URL.createObjectURL(blob);
    const img = new root.Image();
    img.onload = function(){
      try {
        const canvas = root.document.createElement('canvas');
        canvas.width = Math.round(fmt.w * scale);
        canvas.height = Math.round(fmt.h * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(function(png){
          root.URL.revokeObjectURL(url);
          if (!png) { done(null, 'Не удалось сформировать PNG.'); return; }
          done(png, null);
        }, 'image/png');
      } catch (error) {
        root.URL.revokeObjectURL(url);
        done(null, 'Не удалось сформировать PNG: ' + (error.message || error));
      }
    };
    img.onerror = function(){
      root.URL.revokeObjectURL(url);
      done(null, 'Не удалось подготовить изображение для PNG.');
    };
    img.src = url;
  }
  function exportPngFile(){
    try {
      const pages = svgPagesForExport();
      const isList = previewSheet === 1 && scheme.elementsSheet;
      const listFmt = scheme.format === 'A4P' ? SL().FORMATS.A4P : SL().FORMATS.A4;
      const fmt = isList ? listFmt : (SL().FORMATS[scheme.format] || SL().FORMATS.A4);
      const suffix = sheetSuffix();
      const stampVal = stamp();
      const saved = [];
      let index = 0;
      function next(){
        if (index >= pages.length) {
          const label = 'PNG ' + (isList ? 'перечня элементов (ПЭ3)' : 'схемы');
          setMessage(batchSavedMessage(saved, label), false);
          return;
        }
        const pageIndex = index++;
        renderPng(pages[pageIndex], fmt, function(png, error){
          if (error) { setMessage(error, true); return; }
          const name = 'electroassist-scheme-' + stampVal + suffix + (pages.length > 1 ? '-' + (pageIndex + 1) : '') + '.png';
          saveFile(name, png).then(function(res){
            saved.push({ name: name, result: res });
            next();
          }).catch(function(saveError){ setMessage('Не удалось сохранить PNG: ' + (saveError.message || saveError), true); });
        });
      }
      next();
    } catch (error) { setMessage('Не удалось сохранить PNG: ' + (error.message || error), true); }
  }
  function printScheme(){
    if (isAndroidApp()) {
      setMessage('Печать/PDF на Android не поддерживается: сохраните SVG, PNG или JSON.', true);
      return;
    }
    try {
      const schemeSvgs = svgPagesForExport(0);
      const listSvgs = scheme.elementsSheet ? svgPagesForExport(1) : [];
      const fmt = SL().FORMATS[scheme.format] || SL().FORMATS.A4;
      const listFmt = scheme.format === 'A4P' ? SL().FORMATS.A4P : SL().FORMATS.A4;
      const frame = root.document.createElement('iframe');
      frame.style.position = 'fixed';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.width = '0';
      frame.style.height = '0';
      frame.style.border = '0';
      frame.setAttribute('aria-hidden', 'true');
      const listCss = listSvgs.length ? '@page list{size:' + listFmt.w + 'mm ' + listFmt.h + 'mm;margin:0}' : '';
      const html = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>' + esc(scheme.title || 'Схема') + '</title>' +
        '<style>@page{size:' + fmt.w + 'mm ' + fmt.h + 'mm;margin:0}@page scheme{size:' + fmt.w + 'mm ' + fmt.h + 'mm;margin:0}' + listCss +
        'html,body{margin:0;padding:0;background:#fff}svg{display:block}.sheet{break-after:page;page-break-after:always;overflow:hidden}.sheet:last-child{break-after:auto;page-break-after:auto}' +
        '.sheet-scheme{page:scheme;width:' + fmt.w + 'mm;height:' + fmt.h + 'mm}' +
        (listSvgs.length ? '.sheet-list{page:list;width:' + listFmt.w + 'mm;height:' + listFmt.h + 'mm}' : '') + '</style>' +
        '</head><body>' + schemeSvgs.map(function(svg){ return '<div class="sheet sheet-scheme">' + svg + '</div>'; }).join('') +
        listSvgs.map(function(svg){ return '<div class="sheet sheet-list">' + svg + '</div>'; }).join('') +
        '</body></html>';
      frame.onload = function(){
        root.setTimeout(function(){
          try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (_) {}
          root.setTimeout(function(){ frame.remove(); }, 30000);
        }, 80);
      };
      frame.srcdoc = html;
      root.document.body.appendChild(frame);
      const listNote = listSvgs.length ? ' и отдельный документ «Перечень элементов» (ПЭ3, A4' + (listSvgs.length > 1 ? ', ' + listSvgs.length + ' л.' : '') + ')' : '';
      const schemeNote = schemeSvgs.length > 1 ? 'схема (' + schemeSvgs.length + ' л.)' : 'схема';
      setMessage('Открыто окно печати: ' + schemeNote + listNote + '. Для PDF выберите «Сохранить как PDF».', false);
    } catch (error) { setMessage('Не удалось открыть печать: ' + (error.message || error), true); }
  }

  function importFontFile(file){
    const name = String(file.name || '').toLowerCase();
    const ext = name.slice(name.lastIndexOf('.') + 1);
    if (!['ttf', 'otf', 'woff', 'woff2'].includes(ext)) { setMessage('Поддерживаются шрифты TTF, OTF, WOFF и WOFF2.', true); return; }
    if (file.size > MAX_FONT_BYTES) { setMessage('Файл шрифта слишком большой (максимум 1,5 МБ).', true); return; }
    const mime = ext === 'otf' ? 'font/otf' : ext === 'woff' ? 'font/woff' : ext === 'woff2' ? 'font/woff2' : 'font/ttf';
    const reader = new root.FileReader();
    reader.onload = function(){
      try {
        const dataUrl = String(reader.result || '');
        const comma = dataUrl.indexOf(',');
        if (comma < 0) throw new Error('Не удалось прочитать файл шрифта.');
        const base64 = dataUrl.slice(comma + 1);
        const record = { fileName: file.name, mime: mime, base64: base64 };
        const s = storage();
        if (s) s.setItem(FONT_KEY, JSON.stringify(record));
        applyFontFace(record).then(function(ok){
          if (!ok) { setMessage('Шрифт сохранён, но не загружен: браузер не поддерживает FontFace или файл повреждён.', true); return; }
          font = record;
          fontMode = 'custom';
          saveFontMode();
          renderDialog();
          setMessage('Шрифт «' + file.name + '» загружен и сохранён только на этом устройстве.', false);
        });
      } catch (error) { setMessage('Не удалось сохранить шрифт: ' + (error.message || error), true); }
    };
    reader.onerror = function(){ setMessage('Не удалось прочитать файл шрифта.', true); };
    reader.readAsDataURL(file);
  }
  function removeFont(){
    font = null;
    if (fontMode === 'custom') fontMode = 'gost';
    saveFontMode();
    try { const s = storage(); if (s) s.removeItem(FONT_KEY); } catch (_) {}
    renderDialog();
    setMessage('Свой шрифт удалён; выбран встроенный ГОСТ 2.304-81.', false);
  }

  function open(){
    if (!SL()) { root.alert('Модуль однолинейных схем не загружен. Обновите страницу.'); return; }
    const d = ensureDialog();
    scheme = applyProfileDefaults(loadDraft());
    assets = loadAssets();
    font = null;
    previewSheet = 0;
    mobileView = 'preview';
    previewZoom = 1;
    fontMode = loadFontMode();
    message = '';
    messageError = false;
    const record = loadFontRecord();
    const start = record ? applyFontFace(record).then(function(ok){ if (ok) font = record; else if (fontMode === 'custom') fontMode = 'gost'; }) : Promise.resolve();
    if (fontMode === 'custom' && !record) fontMode = 'gost';
    start.then(function(){
      renderDialog();
      if (!d.open) d.showModal();
      root.setTimeout(function(){
        applyPreviewZoom();
        if (!d._schemeResizeBound) {
          d._schemeResizeBound = true;
          root.addEventListener('resize', function(){ if (d.open) applyPreviewZoom(); });
        }
      }, 0);
    });
  }

  root.EASingleLineUI = {
    open: open,
    DRAFT_KEY: DRAFT_KEY,
    FONT_KEY: FONT_KEY,
    FONT_MODE_KEY: FONT_MODE_KEY,
    ASSETS_KEY: ASSETS_KEY
  };
})(typeof window !== 'undefined' ? window : globalThis);
