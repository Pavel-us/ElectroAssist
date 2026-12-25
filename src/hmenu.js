/* Мобильное меню и раскрывающийся поиск в шапке.
 * Вынесено из index.html, чтобы страница не содержала встроенных скриптов
 * и работала под CSP script-src 'self'. */
(function(){
  var h = document.querySelector('body>header');
  if (!h) return;
  var b = document.getElementById('hmenu');
  var q = document.getElementById('q');
  var qToggle = document.getElementById('qToggle');
  var qBack = document.getElementById('qBack');
  var desktopPlaceholder = q ? (q.getAttribute('placeholder') || '') : '';
  function set(open){
    h.classList.toggle('menu-open', !!open);
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function syncPlaceholder(){
    if (!q) return;
    var mobile = !!(window.matchMedia && window.matchMedia('(max-width:760px), (max-height:560px) and (max-width:1024px) and (orientation:landscape)').matches);
    var ph = mobile ? 'Поиск…' : desktopPlaceholder;
    if (q.getAttribute('placeholder') !== ph) q.setAttribute('placeholder', ph);
  }
  function setSearch(open){
    if (!q) return;
    h.classList.toggle('search-open', !!open);
    if (qToggle) qToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      if (b && h.classList.contains('menu-open')) set(false);
      syncPlaceholder();
      setTimeout(function(){
        try { q.focus(); if (q.select) q.select(); } catch (_) {}
      }, 30);
    } else {
      try { q.blur(); } catch (_) {}
    }
  }
  if (b) b.addEventListener('click', function(e){
    e.stopPropagation();
    set(!h.classList.contains('menu-open'));
  });
  if (qToggle) qToggle.addEventListener('click', function(e){
    e.stopPropagation();
    setSearch(!h.classList.contains('search-open'));
  });
  if (qBack) qBack.addEventListener('click', function(e){
    e.stopPropagation();
    setSearch(false);
  });
  document.addEventListener('click', function(e){
    if (!h.classList.contains('menu-open')) return;
    var t = e.target;
    if (t && t.closest && t.closest('#hpanel button')) {
      setTimeout(function(){ set(false); }, 0);
      return;
    }
    if (!(t && t.closest && t.closest('#hpanel')) && t !== b) set(false);
  });
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Escape') return;
    if (h.classList.contains('search-open')) {
      setSearch(false);
      if (e.preventDefault) e.preventDefault();
    }
    set(false);
  });
  if (window.matchMedia) {
    try {
      var mq = window.matchMedia('(max-width:760px), (max-height:560px) and (max-width:1024px) and (orientation:landscape)');
      if (mq.addEventListener) mq.addEventListener('change', syncPlaceholder);
      else if (mq.addListener) mq.addListener(syncPlaceholder);
    } catch (_) {}
  }
  window.addEventListener('resize', syncPlaceholder);
  syncPlaceholder();
})();
