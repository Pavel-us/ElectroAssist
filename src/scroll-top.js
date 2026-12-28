/* Полупрозрачная кнопка «Наверх» для мобильных устройств: показывается после
 * прокрутки длинного отчёта и плавно возвращает к началу страницы. */
(function(){
  var btn=document.getElementById('toTop');
  if(!btn)return;
  var MOBILE='(max-width:760px), (max-height:560px) and (max-width:1024px) and (orientation:landscape)';
  var REDUCE='(prefers-reduced-motion: reduce)';
  var mobile=window.matchMedia?window.matchMedia(MOBILE):null;
  var reduce=window.matchMedia?window.matchMedia(REDUCE):null;
  var threshold=500,ticking=false;
  function scrollY(){
    return Number(window.scrollY||window.pageYOffset||(document.documentElement&&document.documentElement.scrollTop)||0);
  }
  function isMobile(){return !mobile||mobile.matches}
  function sync(){btn.hidden=!(isMobile()&&scrollY()>=threshold)}
  function onScroll(){
    if(ticking)return;
    ticking=true;
    var raf=typeof window.requestAnimationFrame==='function'?window.requestAnimationFrame:function(fn){return setTimeout(fn,16)};
    raf(function(){ticking=false;sync()});
  }
  function listen(media,fn){
    if(!media)return;
    if(media.addEventListener)media.addEventListener('change',fn);
    else if(media.addListener)media.addListener(fn);
  }
  btn.addEventListener('click',function(){
    var behavior=reduce&&reduce.matches?'auto':'smooth';
    try{window.scrollTo({top:0,left:0,behavior:behavior})}
    catch(_){window.scrollTo(0,0)}
  });
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',sync);
  listen(mobile,sync);
  sync();
})();
