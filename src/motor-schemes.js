/* Схемы подключения трёхфазного двигателя к однофазной сети.
 *
 * Модуль намеренно не зависит от DOM и от расчётного ядра: им пользуются
 * и карточка калькулятора, и офлайн-Wiki. Оформление — лаконичные
 * принципиальные схемы: питание слева, ортогональные провода, обмотки
 * дугами, конденсаторы двумя пластинами, ключ SA у пускового Cп.
 *
 * Обозначения выводов: ГОСТ IEC 60034-8 (U1/U2, V1/V2, W1/W2); в скобках
 * дана старая маркировка ГОСТ 26772 (C1…C6): C1=U1, C2=V1, C3=W1,
 * C4=U2, C5=V2, C6=W2.
 *
 * Рабочий конденсатор Cр включён постоянно; пусковой Cп подключается
 * параллельно ему только на время пуска ключом SA (2–3 с). В симметрирующих
 * схемах второй рабочий конденсатор Cр2 включён между N и третьим узлом
 * двигателя, а не между L и N.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.EAMotorSchemes=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 /* Цвета берутся из CSS-переменных темы, чтобы схема читалась на тёмном фоне;
  * запасные значения сохраняют светлую палитру для печати и экспорта. */
 const WIRE='var(--tx,#1f2937)',COIL='var(--ac,#2b7fa8)',CAP='var(--er,#c0392b)',LINE_L='var(--er,#c0392b)',LINE_N='var(--ac,#1f4e9c)',MUTED='var(--mu,#64748b)';
 const TOPOLOGIES=[
  {id:'delta',title:'Треугольник (Δ)',connection:'U1–W2, V2–W1, V1–U2',
   purpose:'Базовый вариант для двигателей 220/380 В в сети 220/230 В.'},
  {id:'star',title:'Звезда (Y)',connection:'U2–V2–W2 (нейтраль)',
   purpose:'Двигатели 127/220 В в сети 230 В, 220/380 В в сети 400 В или неразборная звезда.'},
  {id:'delta_sym',title:'Симметрирующий «Треугольник» (Cр1+Cр2)',connection:'Δ + Cр2 между N и узлом U1+W2',
   purpose:'Снижение вибрации, гула и тока холостого хода в треугольнике.'},
  {id:'star_sym',title:'Симметрирующая «Звезда» (Cр1+Cр2)',connection:'Y + Cр2 между N и U1',
   purpose:'Улучшение симметрии поля при неразборной звезде.'},
  {id:'open_star',title:'Неполная звезда (V-схема)',connection:'U1 — L; U2–V1 — N; V2–W2 — нейтраль; Cр: L → W1',
   purpose:'Обмотка U включена напрямую на L–N, обмотки W и V — последовательно через Cр.'},
  {id:'half_delta',title:'Полутреугольник (открытый Δ)',connection:'U1–W1 — L; V1 — N; V2–W2 — нейтраль; Cр: U2 → N',
   purpose:'Ветвь W+V последовательно на L–N, ветвь U — через Cр; напряжение на обмотках понижено.'},
  {id:'star_delta',title:'Звезда (пуск) → Треугольник (работа)',connection:'Переключение Y → Δ контакторами за 2–5 с',
   purpose:'Мощные двигатели при ограниченной однофазной сети.'},
  {id:'smith',title:'Схема Смитта (автотрансформаторная)',connection:'Δ с отводом T обмотки W2–W1; Cр от T к W1',
   purpose:'Повышенный КПД при точной настройке отвода обмотки.'}
 ];
 const byId=Object.fromEntries(TOPOLOGIES.map(x=>[x.id,x]));
 const OLD={U1:'C1',U2:'C4',V1:'C2',V2:'C5',W1:'C3',W2:'C6'};
 const term=name=>`${name} (${OLD[name]})`;
 const esc=x=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const line=(x1,y1,x2,y2,color=WIRE,w=2)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
 const path=(d,color=WIRE,w=2)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
 const dot=(x,y,r=3,color=WIRE)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
 const text=(x,y,s,size=10,color=WIRE,anchor='middle',weight='normal')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}">${esc(s)}</text>`;
 function coil(x1,y1,x2,y2,opt={}){
  const count=opt.n||4,r=opt.r||10,color=opt.color||COIL,width=opt.width||2.4,bulge=opt.bulge===undefined?1:opt.bulge;
  const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const coilLen=Math.min(2*r*count,len*.84),rr=coilLen/(2*count);
  const sx=x1+ux*(len-coilLen)/2,sy=y1+uy*(len-coilLen)/2;
  const ex=x1+ux*(len+coilLen)/2,ey=y1+uy*(len+coilLen)/2;
  let d=`M${sx.toFixed(2)} ${sy.toFixed(2)}`;
  for(let i=1;i<=count;i++){
   const px=sx+ux*coilLen*i/count,py=sy+uy*coilLen*i/count;
   d+=` A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 ${bulge>0?1:0} ${px.toFixed(2)} ${py.toFixed(2)}`;
  }
  const html=`<line x1="${x1}" y1="${y1}" x2="${sx.toFixed(2)}" y2="${sy.toFixed(2)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/><line x1="${ex.toFixed(2)}" y1="${ey.toFixed(2)}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
  return opt.winding?`<g data-winding="${esc(opt.winding)}">${html}</g>`:html;
 }
 function capV(x,y1,y2,opt={}){
  const gap=opt.gap||9,plate=opt.plate||22,color=opt.color||CAP,w=opt.width||3,m=(y1+y2)/2;
  return line(x,y1,x,m-gap/2,WIRE,2)+line(x-plate/2,m-gap/2,x+plate/2,m-gap/2,color,w)+line(x-plate/2,m+gap/2,x+plate/2,m+gap/2,color,w)+line(x,m+gap/2,x,y2,WIRE,2);
 }
 function capH(x1,x2,y,opt={}){
  const gap=opt.gap||9,plate=opt.plate||22,color=opt.color||CAP,w=opt.width||3,m=(x1+x2)/2;
  return line(x1,y,m-gap/2,y,WIRE,2)+line(m-gap/2,y-plate/2,m-gap/2,y+plate/2,color,w)+line(m+gap/2,y-plate/2,m+gap/2,y+plate/2,color,w)+line(m+gap/2,y,x2,y,WIRE,2);
 }
 function supplyLeft(yL,yN,x=42){
  const mid=(yL+yN)/2;
  let b=line(x-4,yL+4,x+4,yL-4,LINE_L,1.5)+`<circle cx="${x}" cy="${yL}" r="4.5" fill="none" stroke="${LINE_L}" stroke-width="1.8"/>`;
  b+=line(x-4,yN+4,x+4,yN-4,LINE_N,1.5)+`<circle cx="${x}" cy="${yN}" r="4.5" fill="none" stroke="${LINE_N}" stroke-width="1.8"/>`;
  b+=text(x-10,yL+4,'L',11,LINE_L,'end','bold')+text(x-10,yN+4,'N',11,LINE_N,'end','bold');
  b+=text(12,mid+3,'~U',9,MUTED,'middle','bold');
  return b;
 }
 /* Контакт с кнопкой: разомкнутый рычаг и короткий толкатель. */
 function switchSA(x,yTop,yBot,label='SA'){
  const y1=yTop+10,y2=yBot-10,bx=x+11,by=y1+2;
  const mx=(x+bx)/2,my=(y2+by)/2;
  const dx=bx-x,dy=by-y2,len=Math.hypot(dx,dy)||1,px=-dy/len*4.2,py=dx/len*4.2;
  return line(x,yTop,x,y1,WIRE,2)+dot(x,y1,2.1,WIRE)
   +line(x,yBot,x,y2,WIRE,2)+dot(x,y2,2.1,WIRE)
   +line(x,y2,bx,by,WIRE,2)
   +line(mx,my,mx+px,my+py,WIRE,1.7)
   +text(x+14,yTop+21,label,9,WIRE,'start','bold');
 }
 function capBank(cx,yTop,yBot,opt={}){
  const x1=cx-30,x2=cx+30,work=opt.workLabel||'Cр',start=opt.startLabel||'Cп',mid=(yTop+yBot)/2;
  let b=line(x1,yTop,x2,yTop,WIRE,2)+line(x1,yBot,x2,yBot,WIRE,2);
  b+=`<g data-cap="${esc(work)}">${capV(x1,yTop,yBot)}</g>`;
  b+=text(x1-16,mid+4,work,10,CAP,'end','bold');
  const swBot=yTop+36;
  b+=`<g data-cap="${esc(start)}" data-switch="SA">${switchSA(x2,yTop,swBot)}${capV(x2,swBot,yBot)}</g>`;
  b+=text(x2+16,mid+9,start,10,CAP,'start','bold');
  b+=dot(x1,yTop,2.6)+dot(cx,yTop,2.6)+dot(x1,yBot,2.6)+dot(cx,yBot,2.6)+dot(x2,yBot,2.6);
  return b;
 }
 function frame(body,id,opt={}){
  const top=byId[id]||TOPOLOGIES[0];
  const label=opt.label||`Схема подключения: ${top.title}. ${top.connection}. Cр — рабочий конденсатор; Cп — пусковой конденсатор с ключом SA.`;
  const h=opt.height||320;
  const scaled=body.replace(/font-size="11"/g,'font-size="12"').replace(/font-size="10"/g,'font-size="11"').replace(/font-size="9"/g,'font-size="10"');
  return `<svg viewBox="0 0 560 ${h}" width="100%" style="max-width:720px" role="img" aria-label="${esc(label)}"><title>${esc(top.title)}</title><g font-family="sans-serif">${scaled}</g></svg>`;
 }
 function delta(opt={}){
  const sym=!!opt.sym;
  const B=[250,85],C=[165,235],A=[355,235];
  let b=supplyLeft(85,235);
  /* L — узел B (W1+V2), N — узел C (V1+U2); третий узел A (U1+W2) через Cр. */
  b+=line(42,85,440,85,WIRE,2.2)+line(42,235,C[0],C[1],WIRE,2.2);
  b+=coil(...B,...A,{n:4,r:10,bulge:1,winding:'W'});
  b+=coil(...C,...B,{n:4,r:10,bulge:-1,winding:'V'});
  b+=coil(...C,...A,{n:4,r:10,bulge:-1,winding:'U'});
  b+=capBank(470,85,235,{workLabel:sym?'Cр1':'Cр'});
  b+=line(A[0],A[1],440,235,WIRE,2.2);
  if(sym){
   /* Cр2 — между N (C) и узлом A (U1+W2), параллельно обмотке U. */
   b+=line(C[0],C[1],C[0],296,WIRE,2)+line(A[0],A[1],A[0],296,WIRE,2);
   b+=`<g data-cap="Cр2">${capH(C[0],A[0],296)}</g>`;
   b+=text(260,271,'Cр2 = 0,4·Cр1',9,CAP,'middle');
  }
  b+=dot(...B)+dot(...C)+dot(...A);
  b+=text(B[0],B[1]-14,`${term('W1')} + ${term('V2')}`,9,WIRE,'middle','bold');
  b+=text(C[0],C[1]+22,`${term('V1')} + ${term('U2')}`,9,WIRE,'middle','bold');
  b+=text(A[0],A[1]+22,`${term('U1')} + ${term('W2')}`,9,WIRE,'middle','bold');
  b+=text(322,156,'W',10,COIL,'start')+text(186,156,'V',10,COIL,'end')+text(260,220,'U',10,COIL);
  return frame(b,sym?'delta_sym':'delta');
 }
 function star(opt={}){
  const sym=!!opt.sym;
  const O=[265,185],W1=[125,100],V1=[125,265],U1=[385,185];
  let b=supplyLeft(100,265);
  /* L — W1, N — V1; общая точка O = U2+V2+W2; Cр от L к U1. */
  b+=line(42,100,430,100,WIRE,2.2)+line(42,265,V1[0],V1[1],WIRE,2.2);
  b+=coil(...W1,...O,{n:4,r:10,bulge:1,winding:'W'});
  b+=coil(...V1,...O,{n:4,r:10,bulge:-1,winding:'V'});
  b+=coil(...O,...U1,{n:4,r:10,bulge:-1,winding:'U'});
  b+=capBank(460,100,185,{workLabel:sym?'Cр1':'Cр'});
  b+=line(U1[0],U1[1],430,185,WIRE,2.2);
  if(sym){
   b+=line(V1[0],V1[1],415,265,WIRE,2.2);
   b+=`<g data-cap="Cр2">${capV(415,185,265)}</g>`;
   b+=text(430,229,'Cр2',10,CAP,'start','bold');
   b+=text(430,243,'Cр2 = 0,4·Cр1',9,CAP,'start');
  }
  b+=dot(...O)+dot(...W1)+dot(...V1)+dot(...U1);
  b+=text(W1[0],W1[1]-12,term('W1'),9,WIRE,'middle','bold');
  b+=text(V1[0],V1[1]+21,term('V1'),9,WIRE,'middle','bold');
  b+=text(U1[0],U1[1]-12,term('U1'),9,WIRE,'middle','bold');
  b+=text(O[0]+18,O[1]+25,'U2+V2+W2',9,MUTED,'middle');
  b+=text(O[0]+18,O[1]+36,'(C4+C5+C6)',8,MUTED,'middle');
  b+=text(184,132,'W',10,COIL,'end')+text(184,225,'V',10,COIL,'end')+text(325,174,'U',10,COIL);
  return frame(b,sym?'star_sym':'star');
 }
 function openStar(){
  const U1=[150,85],U2=[150,270],W1=[250,235],P=[340,175],V1=[430,270];
  let b=supplyLeft(85,270);
  /* U1 — L; U2+V1 — N; концы V2+W2 соединены в плавающей нейтрали P. */
  b+=line(42,85,U1[0],U1[1],WIRE,2.2);
  b+=line(42,270,U2[0],U2[1],WIRE,2.2)+line(U2[0],U2[1],V1[0],V1[1],WIRE,2.2);
  b+=coil(...U1,...U2,{n:4,r:10,bulge:1,winding:'U'});
  b+=coil(...W1,...P,{n:3,r:8,bulge:1,winding:'W'});
  b+=coil(...P,...V1,{n:3,r:8,bulge:-1,winding:'V'});
  b+=capBank(250,85,175,{workLabel:'Cр'})+line(250,175,W1[0],W1[1],WIRE,2.2);
  b+=dot(...U1)+dot(...U2)+dot(...W1)+dot(...P)+dot(...V1);
  b+=text(U1[0],U1[1]-12,term('U1'),9,WIRE,'middle','bold');
  b+=text(U2[0],U2[1]+21,term('U2'),9,WIRE,'middle','bold');
  b+=text(W1[0]-12,W1[1]+4,term('W1'),9,WIRE,'end','bold');
  b+=text(V1[0],V1[1]+21,term('V1'),9,WIRE,'middle','bold');
  b+=text(P[0],P[1]-12,`${term('V2')} + ${term('W2')}`,9,MUTED,'middle');
  b+=text(164,183,'U',10,COIL,'start')+text(280,222,'W',10,COIL,'end')+text(398,222,'V',10,COIL,'start');
  return frame(b,'open_star');
 }
 function halfDelta(){
  const U1=[170,80],U2=[170,160],W1=[430,80],P=[290,170],V1=[430,260];
  let b=supplyLeft(80,260);
  /* L — U1 и W1; N — V1 и нижний вывод Cр/Cп; V2+W2 — плавающая нейтраль P. */
  b+=line(42,80,W1[0],W1[1],WIRE,2.2);
  b+=line(42,260,V1[0],V1[1],WIRE,2.2);
  b+=coil(...U1,...U2,{n:3,r:8,bulge:1,winding:'U'});
  b+=capBank(170,160,260,{workLabel:'Cр'});
  b+=coil(...W1,...P,{n:3,r:8,bulge:1,winding:'W'});
  b+=coil(...P,...V1,{n:3,r:8,bulge:-1,winding:'V'});
  b+=dot(...U1)+dot(...U2)+dot(...W1)+dot(...P)+dot(...V1);
  b+=text(U1[0],U1[1]-12,term('U1'),9,WIRE,'middle','bold');
  b+=text(U2[0]-12,U2[1]+16,term('U2'),9,WIRE,'end','bold');
  b+=text(W1[0],W1[1]-12,term('W1'),9,WIRE,'middle','bold');
  b+=text(V1[0],V1[1]+21,term('V1'),9,WIRE,'middle','bold');
  b+=text(380,166,`${term('V2')} + ${term('W2')}`,9,MUTED,'middle');
  b+=text(184,125,'U',10,COIL,'start')+text(396,112,'W',10,COIL,'end')+text(396,224,'V',10,COIL,'start');
  return frame(b,'half_delta');
 }
 function starDelta(){
  let b='';
  /* Верхняя панель — пуск по схеме «звезда». */
  b+=text(280,22,'Пуск: звезда (Y)',11,WIRE,'middle','bold');
  const yO=[220,130],yW1=[110,70],yV1=[110,190],yU1=[360,130];
  b+=supplyLeft(70,190,40);
  b+=line(40,70,yW1[0],yW1[1],WIRE,2)+line(40,190,yV1[0],yV1[1],WIRE,2);
  b+=coil(...yW1,...yO,{n:3,r:7,bulge:1,winding:'W'});
  b+=coil(...yV1,...yO,{n:3,r:7,bulge:-1,winding:'V'});
  b+=coil(...yO,...yU1,{n:3,r:7,bulge:-1,winding:'U'});
  b+=line(yW1[0],yW1[1],yW1[0],48,WIRE,2)+line(yW1[0],48,440,48,WIRE,2);
  b+=capBank(470,48,130,{workLabel:'Cр',startLabel:'Cп'});
  b+=line(yU1[0],yU1[1],440,130,WIRE,2);
  b+=dot(...yO)+dot(...yW1)+dot(...yV1)+dot(...yU1);
  b+=text(98,84,'W1',9,WIRE,'end','bold');
  b+=text(yV1[0],yV1[1]+17,'V1',9,WIRE,'middle','bold');
  b+=text(yU1[0],yU1[1]-12,'U1',9,WIRE,'middle','bold');
  b+=text(240,154,'U2+V2+W2',9,MUTED,'middle')+text(240,166,'(C4+C5+C6)',9,MUTED,'middle');
  /* Разделитель и переключение контакторами. */
  b+=`<path d="M20 220H540" fill="none" stroke="${MUTED}" stroke-width="1" stroke-dasharray="6 5"/>`;
  b+=text(280,236,'KM1→KM2',9,WIRE,'middle','bold');
  /* Нижняя панель — работа по схеме «треугольник». */
  b+=text(280,255,'Работа: треугольник (Δ)',11,WIRE,'middle','bold');
  const B=[250,285],C=[165,390],A=[355,390];
  b+=supplyLeft(285,390,40);
  b+=line(40,285,440,285,WIRE,2)+line(40,390,C[0],C[1],WIRE,2);
  b+=coil(...B,...A,{n:3,r:8,bulge:1,winding:'W'});
  b+=coil(...C,...B,{n:3,r:8,bulge:-1,winding:'V'});
  b+=coil(...C,...A,{n:3,r:8,bulge:-1,winding:'U'});
  b+=capBank(470,285,390,{workLabel:'Cр',startLabel:'Cп'});
  b+=line(A[0],A[1],440,390,WIRE,2);
  b+=dot(...B)+dot(...C)+dot(...A);
  b+=text(B[0],B[1]-12,'W1+V2',9,WIRE,'middle','bold');
  b+=text(C[0],C[1]+19,'V1+U2',9,WIRE,'middle','bold');
  b+=text(A[0],A[1]+19,'U1+W2',9,WIRE,'middle','bold');
  return frame(b,'star_delta',{height:430});
 }
 function smith(){
  const A=[290,90],B=[180,235],C=[400,235],T=[345,163];
  let b=supplyLeft(90,235);
  /* L — узел A (U1+W2), N — узел B (V1+U2); Cр/Cп между отводом T и C (W1+V2). */
  b+=line(42,90,A[0],A[1],WIRE,2.2)+line(42,235,B[0],B[1],WIRE,2.2);
  b+=coil(...A,...T,{n:2,r:8,bulge:1,winding:'W'})+coil(...T,...C,{n:3,r:8,bulge:1,winding:'W'});
  b+=coil(...A,...B,{n:4,r:10,bulge:1,winding:'U'});
  b+=coil(...B,...C,{n:4,r:10,bulge:-1,winding:'V'});
  b+=line(T[0],T[1],450,T[1],WIRE,2)+capBank(480,163,235,{workLabel:'Cр'});
  b+=line(C[0],C[1],450,235,WIRE,2);
  b+=dot(...A)+dot(...B)+dot(...C)+dot(...T);
  b+=text(A[0],A[1]-13,`${term('U1')} + ${term('W2')}`,9,WIRE,'middle','bold');
  b+=text(B[0],B[1]+21,`${term('V1')} + ${term('U2')}`,9,WIRE,'middle','bold');
  b+=text(C[0],C[1]+21,`${term('W1')} + ${term('V2')}`,9,WIRE,'middle','bold');
  b+=text(T[0]-10,T[1]-12,'T — отвод W',8,CAP,'end','bold');
  b+=text(236,150,'U',10,COIL,'end')+text(380,116,'W',10,COIL,'start')+text(290,220,'V',10,COIL);
  return frame(b,'smith');
 }
 const DRAW={delta:()=>delta({}),star:()=>star({}),delta_sym:()=>delta({sym:true}),star_sym:()=>star({sym:true}),open_star:openStar,half_delta:halfDelta,star_delta:starDelta,smith};
 function svg(id){return (DRAW[id]||DRAW.delta)()}
 function label(id){return (byId[id]||TOPOLOGIES[0]).title}
 function info(id){return byId[id]||TOPOLOGIES[0]}
 return {TOPOLOGIES,svg,label,info};
});
