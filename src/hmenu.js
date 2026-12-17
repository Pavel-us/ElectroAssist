/* Мобильное меню в шапке: открытие по ⋯, закрытие по клику вне панели и Escape.
 * Вынесено из index.html, чтобы страница не содержала встроенных скриптов
 * и работала под CSP script-src 'self'. */
(function(){
  var h = document.querySelector('body>header');
  var b = document.getElementById('hmenu');
  if (!h || !b) return;
  function set(open){
    h.classList.toggle('menu-open', !!open);
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  b.addEventListener('click', function(e){
    e.stopPropagation();
    set(!h.classList.contains('menu-open'));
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
    if (e.key === 'Escape') set(false);
  });
})();
