'use strict';
/* Мобильная кнопка «Наверх»: полупрозрачная, fixed в правом нижнем углу,
 * появляется после прокрутки, учитывает safe-area и reduced-motion. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(ROOT, 'src', 'scroll-top.js'), 'utf8');

assert.match(html, /<button id="toTop" class="to-top" type="button" aria-label="Наверх" title="Наверх" hidden>↑<\/button>/, 'scroll-to-top button is present and starts hidden');
assert.match(html, /<script src="scroll-top\.js" defer><\/script>/, 'scroll-to-top script is loaded');
assert.ok(html.includes('.to-top{position:fixed;right:calc(14px + env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px))'), 'button is fixed in bottom-right with safe-area offsets');
assert.ok(html.includes('backdrop-filter:blur(8px)') && html.includes('opacity:.62'), 'button is semi-transparent');
assert.ok(html.includes('.to-top[hidden]{display:none!important}'), 'hidden state cannot be overridden by the mobile display rule');
assert.ok(html.includes('@media(max-width:760px), (max-height:560px) and (max-width:1024px) and (orientation:landscape){.to-top{display:inline-flex}'), 'button is mobile-only including landscape phones');
assert.ok(html.includes('@media(prefers-reduced-motion:reduce){.to-top{transition:none}}'), 'reduced-motion preference is respected');

function run(opts) {
  const {mobile = true, reduce = false} = opts || {};
  const winListeners = {};
  const btnListeners = {};
  const scrollCalls = [];
  const btn = {hidden: true, addEventListener(type, fn) { btnListeners[type] = fn; }};
  const sandbox = {
    console, setTimeout,
    document: {
      getElementById(id) { return id === 'toTop' ? btn : null; },
      documentElement: {scrollTop: 0}
    },
    pageYOffset: 0,
    scrollY: 0,
    matchMedia(query) {
      return {matches: query.includes('prefers-reduced-motion') ? reduce : mobile, addEventListener() {}};
    },
    addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
    requestAnimationFrame(fn) { fn(); return 1; },
    scrollTo(...args) { scrollCalls.push(args); }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox, {filename: 'scroll-top.js'});
  const scroll = y => {
    sandbox.scrollY = y;
    (winListeners.scroll || []).forEach(fn => fn());
  };
  return {sandbox, btn, btnListeners, scrollCalls, scroll, winListeners};
}

{
  const page = run({mobile: true});
  assert.equal(page.btn.hidden, true, 'button is hidden at the top');
  page.scroll(499);
  assert.equal(page.btn.hidden, true, 'button stays hidden before the threshold');
  page.scroll(500);
  assert.equal(page.btn.hidden, false, 'button appears after scrolling down');
  page.btnListeners.click();
  assert.equal(JSON.stringify(page.scrollCalls[0][0]), JSON.stringify({top: 0, left: 0, behavior: 'smooth'}), 'click smoothly scrolls to the top');
  page.scroll(0);
  assert.equal(page.btn.hidden, true, 'button hides again near the top');
}

{
  const page = run({mobile: true, reduce: true});
  page.scroll(900);
  page.btnListeners.click();
  assert.equal(JSON.stringify(page.scrollCalls[0][0]), JSON.stringify({top: 0, left: 0, behavior: 'auto'}), 'reduced-motion uses instant scroll');
}

{
  const page = run({mobile: false});
  page.scroll(900);
  assert.equal(page.btn.hidden, true, 'button does not appear on desktop');
}

console.log('Кнопка «Наверх»: мобильная, полупрозрачная, порог прокрутки, safe-area и reduced-motion — PASS');
