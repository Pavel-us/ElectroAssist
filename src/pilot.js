(function(){
const $=s=>document.querySelector(s),C=window.APP_CONFIG||{},ISS='https://github.com/'+(C.repo||'')+'/issues/new/choose',DISCUSS='https://github.com/'+(C.repo||'')+'/discussions';
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const isApp=!!(window.__TAURI__&&window.__TAURI__.core);
function fallback(t){$('#panel').insertAdjacentHTML('beforeend','<p class="th">Скопируйте текст вручную:</p><textarea readonly style="width:100%;height:170px">'+esc(t)+'</textarea>');$('#app').classList.add('open')}
function copy(t,b,done){const fin=()=>{if(b){const o=b.textContent;b.textContent=done;setTimeout(()=>b.textContent=o,2000)}};
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(fin,()=>fallback(t));else fallback(t)}
function about(){const diag=T.filter(t=>t.s==='faults').length,calc=T.length-diag;$('#panel').innerHTML='<h2 style="margin:0 0 10px;font-size:18px">ElectroAssist '+esc(C.version)+'</h2><div class="res"><div class="row"><span>Платформа</span><b>'+(isApp?'десктоп':'веб')+'</b></div><div class="row"><span>Расчётных инструментов</span><b>'+calc+'</b></div><div class="row"><span>Диагностических сценариев</span><b>'+diag+'</b></div><div class="row"><span>Всего инструментов</span><b>'+T.length+'</b></div><div class="row"><span>Обсуждения</span><b><a href="'+esc(DISCUSS)+'" target="_blank" rel="noopener noreferrer">Открыть GitHub Discussions</a></b></div><div class="row"><span>Ошибки и предложения</span><b><a href="'+esc(ISS)+'" target="_blank" rel="noopener noreferrer">Создать обращение</a></b></div></div><p class="th">Бесплатный офлайн-набор расчётов для электриков, КИПиА, АСУ ТП и электронщиков. Результаты ориентировочные и не заменяют проект, нормативы и проверку квалифицированным специалистом. Кнопка «Самотест» проверяет расчёты на эталонных примерах. Нашли ошибку в расчёте: кнопка ⚑ копирует готовый текст для обращения.</p><p><button id="abWiki" class="p">Открыть Wiki программы</button> <button id="st" title="Самотест по эталонным примерам">Самотест</button> <button id="cpl">Скопировать ссылку на обращения</button></p>';$('#app').classList.add('open')}
function note(t){const r=$('#res')||$('#panel');r.insertAdjacentHTML('afterend','<div class="th">'+t+'</div>')}
function report(b){if(typeof cur==='undefined'||!cur)return;
 const inp=cur.f.map(([k,l,,u])=>'- '+l+(u?' ('+u+')':'')+': '+cur.v[k]).join('\n');
 const out=[...document.querySelectorAll('#res .row')].map(x=>'- '+x.textContent.replace(/\s+/g,' ').trim()).join('\n');
 const t='### Ошибка в расчёте\n**Инструмент:** '+cur.n+' ('+cur.id+')\n**Версия:** '+C.version+', '+(isApp?'десктоп':'веб')+'\n**Система:** '+navigator.userAgent+'\n\n**Ввод:**\n'+inp+'\n\n**Результат программы:**\n'+out+'\n\n**Ожидалось и источник (формула, норматив, ручной расчёт):**\n';
 copy(t,b,'Скопировано');note('Текст скопирован. Вставьте его в новое обращение: '+esc(ISS))}
function miss(b){const q=($('#q').value||'').trim();copy('Нужна тема или инструмент: '+q+'\nВерсия: '+C.version+'\nЗачем нужна и пример данных:\n',b,'Скопировано');b.insertAdjacentHTML('afterend',' <span class="th">Вставьте в новое обращение: '+esc(ISS)+'</span>')}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='ab')about();else if(b.id==='abWiki'){if(window.EAWiki)window.EAWiki.open({type:'home'})}else if(b.id==='rp')report(b);else if(b.id==='ms')miss(b);else if(b.id==='cpl')copy(ISS,b,'Скопировано')});
})();
