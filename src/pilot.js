(function(){
const $=s=>document.querySelector(s),C=window.APP_CONFIG||{},L=C.links||{},REPO='https://github.com/'+(C.repo||''),ISS=L.issues||REPO+'/issues/new/choose',DISCUSS=L.discussions||REPO+'/discussions';
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const isApp=!!(window.__TAURI__&&window.__TAURI__.core);
const isAndroid=!!window.EA_ANDROID_APP||(isApp&&/Android/i.test(navigator.userAgent));
const canUpdateDesktop=isApp&&!isAndroid&&window.__TAURI__.core&&typeof window.__TAURI__.core.invoke==='function';
const canUpdateAndroid=isApp&&isAndroid&&typeof window.fetch==='function';
const canUpdate=canUpdateDesktop||canUpdateAndroid;
let pendingUpdate=null,updateBusy=false;
function versionParts(value){const m=String(value||'').trim().replace(/^v/i,'').match(/^(\d+)\.(\d+)\.(\d+)/);return m?[Number(m[1]),Number(m[2]),Number(m[3])]:null}
function isNewerVersion(candidate,current){const a=versionParts(candidate),b=versionParts(current);if(!a||!b)return false;for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i]}return false}
async function checkAndroidUpdate(){
 const res=await window.fetch('https://api.github.com/repos/'+C.repo+'/releases/latest',{headers:{Accept:'application/vnd.github+json'},cache:'no-store'});
 if(!res.ok)throw new Error('GitHub ответил '+res.status);
 const data=await res.json();
 const version=String(data&&data.tag_name||'').trim().replace(/^v/i,'');
 if(!isNewerVersion(version,C.version))return null;
 const asset=(Array.isArray(data.assets)?data.assets:[]).find(a=>a&&a.name==='ElectroAssist-Android-arm64-release.apk');
 const assetUrl=asset&&/^https:\/\/github\.com\//.test(String(asset.browser_download_url||''))?asset.browser_download_url:'';
 const apkUrl=assetUrl||('https://github.com/'+C.repo+'/releases/latest/download/ElectroAssist-Android-arm64-release.apk');
 return {version,currentVersion:C.version,notes:data&&data.body?String(data.body):'',apkUrl};
}
function fallback(t){$('#panel').insertAdjacentHTML('beforeend','<p class="th">Скопируйте текст вручную:</p><textarea readonly style="width:100%;height:170px">'+esc(t)+'</textarea>');$('#app').classList.add('open')}
function copy(t,b,done){const fin=()=>{if(b){const o=b.textContent;b.textContent=done;setTimeout(()=>b.textContent=o,2000)}};
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(fin,()=>fallback(t));else fallback(t)}
function updateStatusText(){return pendingUpdate?'Доступно обновление '+esc(pendingUpdate.version):'Проверить наличие обновлений'}
function updateBanner(info){
 if(!document.body||document.querySelector('#updateBanner'))return;
 const banner=document.createElement('div');banner.id='updateBanner';banner.className='update-banner';banner.setAttribute('role','status');
 const action=canUpdateAndroid?'Скачать APK':'Обновить';
 banner.innerHTML='<span>Доступно обновление ElectroAssist '+esc(info.version)+'</span><button type="button" id="updInstall" class="p">'+action+'</button><button type="button" id="updDismiss" aria-label="Скрыть уведомление" title="Скрыть">×</button>';
 document.body.appendChild(banner);
}
async function checkUpdates(manual){
 if(!canUpdate){const st=$('#updateStatus');if(st)st.textContent='Обновления недоступны для этой платформы';return}
 if(updateBusy)return;
 updateBusy=true;
 const st=$('#updateStatus');if(st)st.textContent='Проверка обновлений…';
 try{
  const info=canUpdateAndroid?await checkAndroidUpdate():await window.__TAURI__.core.invoke('check_update');
  if(info){pendingUpdate=info;updateBanner(info);const curSt=$('#updateStatus');if(curSt)curSt.innerHTML=updateStatusText();const installBtn=$('#updInstallInAbout');if(installBtn){installBtn.hidden=false;installBtn.textContent=(canUpdateAndroid?'Скачать APK ':'Установить ')+info.version}}
  else{pendingUpdate=null;const curSt=$('#updateStatus');if(curSt)curSt.textContent='Установлена последняя версия';const installBtn=$('#updInstallInAbout');if(installBtn){installBtn.hidden=true}}
 }catch(e){const curSt=$('#updateStatus');if(curSt)curSt.textContent=(manual?'Не удалось проверить обновления: ':'Проверка обновлений недоступна')+(e&&e.message?e.message:'')}
 finally{updateBusy=false}
}
async function installUpdate(b){
 if(!canUpdate||updateBusy)return;
 if(canUpdateAndroid){
  const url=pendingUpdate&&pendingUpdate.apkUrl;
  if(url)openExternalUrl(url);
  return;
 }
 updateBusy=true;
 const st=$('#updateStatus');if(st)st.textContent='Загрузка обновления, установка и перезапуск…';
 if(b){b.disabled=true;b.textContent='Обновление…'}
 try{await window.__TAURI__.core.invoke('install_update')}
 catch(e){updateBusy=false;if(b){b.disabled=false;b.textContent='Обновить'}const curSt=$('#updateStatus');if(curSt)curSt.textContent='Не удалось установить обновление: '+(e&&e.message?e.message:'')}
}
function about(){const diag=T.filter(t=>t.s==='faults').length,calc=T.length-diag;$('#panel').innerHTML='<h2 style="margin:0 0 10px;font-size:18px">ElectroAssist '+esc(C.version)+'</h2><div class="res"><div class="row"><span>Платформа</span><b>'+(isAndroid?'Android':isApp?'десктоп':'веб')+'</b></div><div class="row"><span>Расчётных инструментов</span><b>'+calc+'</b></div><div class="row"><span>Диагностических сценариев</span><b>'+diag+'</b></div><div class="row"><span>Всего инструментов</span><b>'+T.length+'</b></div>'+ (canUpdate?'<div class="row"><span>Обновления</span><b id="updateStatus">'+updateStatusText()+'</b></div>':'') +'<div class="row"><span>Репозиторий</span><b><a href="'+esc(REPO)+'" target="_blank" rel="noopener noreferrer">Открыть репозиторий на GitHub</a></b></div><div class="row"><span>Обсуждения</span><b><a href="'+esc(DISCUSS)+'" target="_blank" rel="noopener noreferrer">Открыть GitHub Discussions</a></b></div><div class="row"><span>Ошибки и предложения</span><b><a href="'+esc(ISS)+'" target="_blank" rel="noopener noreferrer">Создать обращение</a></b></div></div><p class="th">Офлайн-набор расчётов для электриков, КИПиА, АСУ ТП и электронщиков. Результаты ориентировочные и не заменяют проект, нормативы и проверку квалифицированным специалистом. Кнопка «Самотест» проверяет расчёты на эталонных примерах. Нашли ошибку в расчёте: кнопка ⚑ копирует готовый текст для обращения.</p><p><button id="abWiki" class="p">Открыть Wiki программы</button> <button id="st" title="Самотест по эталонным примерам">Самотест</button> <button id="cpl">Скопировать ссылку на обращения</button>'+ (canUpdate?' <button id="updCheck">Проверить обновления</button> <button id="updInstallInAbout" class="p"'+(pendingUpdate?'':' hidden')+'>'+(pendingUpdate?(canUpdateAndroid?'Скачать APK ':'Установить ')+esc(pendingUpdate.version):(canUpdateAndroid?'Скачать APK':'Установить обновление'))+'</button>':'') +'</p>';$('#app').classList.add('open')}
function note(t){const r=$('#res')||$('#panel');r.insertAdjacentHTML('afterend','<div class="th">'+t+'</div>')}
function nodeText(n){
 if(!n)return '';
 if(n.nodeType===3)return String(n.nodeValue||n.textContent||'');
 if(n.nodeType!==1)return '';
 if(n.tagName==='SELECT'){
  const opt=(n.options&&n.options[n.selectedIndex])||(n.querySelector&&n.querySelector('option[selected]'));
  return opt?String(opt.textContent||opt.value||''):'';
 }
 if(n.tagName==='OPTION')return '';
 let out='';
 for(const c of n.childNodes||[]){
  const piece=nodeText(c);
  if(!piece)continue;
  if(out&&!/\s$/.test(out)&&!/^\s/.test(piece))out+=' ';
  out+=piece;
 }
 return out;
}
function inputLines(cur){
 const API=window.EAFieldApplicability;
 const visible=k=>typeof fieldVisible==='function'?fieldVisible(cur,k):true;
 const active=k=>API&&typeof API.isActive==='function'?API.isActive(cur,cur.v||{},k):visible(k);
 return (cur.f||[]).filter(([k])=>active(k)).map(([k,l,,u,op])=>{
  const label=API&&typeof API.labelFor==='function'?API.labelFor(cur,k):l;
  let value=API&&typeof API.displayValue==='function'?API.displayValue(cur,cur.v||{},k):cur.v[k];
  if(!(API&&typeof API.displayValue==='function')&&Array.isArray(op)){
   const hit=op.find(o=>String(o[0])===String(value));
   if(hit)value=hit[1];
  }
  return '- '+label+(u?' ('+u+')':'')+': '+value;
 }).join('\n');
}
function resultLines(root){
 const scope=root||document;
 return [...scope.querySelectorAll('#res .row')].map(x=>'- '+nodeText(x).replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
}
function report(b){if(typeof cur==='undefined'||!cur)return;
 const inp=inputLines(cur);
 const out=resultLines(document);
 const t='### Ошибка в расчёте\n**Инструмент:** '+cur.n+' ('+cur.id+')\n**Версия:** '+C.version+', '+(isApp?'десктоп':'веб')+'\n**Система:** '+navigator.userAgent+'\n\n**Ввод:**\n'+inp+'\n\n**Результат программы:**\n'+out+'\n\n**Ожидалось и источник (формула, норматив, ручной расчёт):**\n';
 copy(t,b,'Скопировано');note('Текст скопирован. Вставьте его в новое обращение: '+esc(ISS))}
window.EAErrorReport={nodeText,inputLines,resultLines};
function resultCopyText(){
 if(typeof cur==='undefined'||!cur)return '';
 const statusEl=document.querySelector('#res .result-status-badge'),countsEl=document.querySelector('#res .result-counts'),sourceEl=document.querySelector('#res .result-source-badge'),summaryEl=document.querySelector('#res .result-summary');
 const status=[statusEl?String(statusEl.textContent||'').trim():'',countsEl?'('+String(countsEl.textContent||'').trim()+')':''].filter(Boolean).join(' ');
 const lines=['### Результат расчёта','**Инструмент:** '+cur.n+' ('+cur.id+')','**Статус:** '+(status||'—')];
 if(sourceEl&&String(sourceEl.textContent||'').trim())lines.push('**Источник:** '+String(sourceEl.textContent||'').trim());
 lines.push('','**Ввод:**',inputLines(cur));
 const summaryText=summaryEl?String(summaryEl.textContent||'').replace(/\s+/g,' ').trim():'';
 if(summaryText)lines.push('','**Итог:**',summaryText);
 lines.push('','**Результат:**',resultLines(document)||'—');
 return lines.join('\n')+'\n';
}
function copyResult(b){const text=resultCopyText();if(!text)return;copy(text,b,'Скопировано')}
window.EAResultCopy={buildText:resultCopyText,copyResult};
function miss(b){const q=($('#q').value||'').trim();copy('Нужна тема или инструмент: '+q+'\nВерсия: '+C.version+'\nЗачем нужна и пример данных:\n',b,'Скопировано');b.insertAdjacentHTML('afterend',' <span class="th">Вставьте в новое обращение: '+esc(ISS)+'</span>')}
function openExternalUrl(url){
 const invoke=isApp&&window.__TAURI__&&window.__TAURI__.core&&typeof window.__TAURI__.core.invoke==='function'?window.__TAURI__.core.invoke.bind(window.__TAURI__.core):null;
 if(!invoke)return false;
 Promise.resolve(invoke('open_external_url',{url})).catch(error=>{try{alert('Не удалось открыть ссылку в браузере: '+(error&&error.message?error.message:error))}catch(_){}});
 return true;
}
window.EAExternalLinks={open:openExternalUrl,repo:REPO,links:{site:L.site||'',releases:L.releases||REPO+'/releases',issues:ISS,discussions:DISCUSS}};
document.addEventListener('click',e=>{
 const a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
 if(!a)return;
 const href=a.getAttribute('href')||'';
 if(!/^https?:\/\//i.test(href))return;
 if(openExternalUrl(href)&&e.preventDefault)e.preventDefault();
},true);
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='ab')about();else if(b.id==='abWiki'){if(window.EAWiki)window.EAWiki.open({type:'home'})}else if(b.id==='rp')report(b);else if(b.id==='resCopy')copyResult(b);else if(b.id==='ms')miss(b);else if(b.id==='cpl')copy(ISS,b,'Скопировано');else if(b.id==='updCheck')checkUpdates(true);else if(b.id==='updInstallInAbout')installUpdate(b);else if(b.id==='updInstall')installUpdate(b);else if(b.id==='updDismiss'){const el=document.querySelector('#updateBanner');if(el)el.remove()}});
if(canUpdate)setTimeout(function(){checkUpdates(false)},2500);
})();
