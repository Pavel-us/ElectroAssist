/* Схемы подключения трёхфазного двигателя к однофазной сети.
 *
 * Модуль намеренно не зависит от DOM и от расчётного ядра: им пользуются
 * и карточка калькулятора, и офлайн-Wiki. Обмотки рисуются стандартным
 * символом индуктивности (ряд полуокружностей), а не прямоугольниками.
 *
 * Числовые параметры режимов (коэффициент K, отдача мощности, момент)
 * живут в расчётном ядре core.js. Здесь только представление и SVG.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.EAMotorSchemes=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const WIRE='currentColor',COIL='#2b7fa8',CAP='#c0392b',LINE_L='#c0392b',LINE_N='#1f4e9c',MUTED='#64748b';
 const TOPOLOGIES=[
  {id:'delta',title:'Треугольник (Δ)',connection:'U1–W2, V1–U2, W1–V2',
   purpose:'Базовый вариант для двигателей 220/380 В в сети 220/230 В.'},
  {id:'star',title:'Звезда (Y)',connection:'U2–V2–W2 (нейтраль)',
   purpose:'Двигатели 127/220 В в сети 230 В, 220/380 В в сети 400 В или неразборная звезда.'},
  {id:'delta_sym',title:'Симметрирующий «Треугольник» (Cр1+Cр2)',connection:'Δ + два рабочих конденсатора',
   purpose:'Снижение вибрации, гула и тока холостого хода в треугольнике.'},
  {id:'star_sym',title:'Симметрирующая «Звезда» (Cр1+Cр2)',connection:'Y + два рабочих конденсатора',
   purpose:'Улучшение симметрии поля при неразборной звезде.'},
  {id:'open_star',title:'Неполная звезда (V-схема)',connection:'U2–V2 → N, W свободна',
   purpose:'Тяжёлый пуск (компрессоры) в повторно-кратковременном режиме.'},
  {id:'half_delta',title:'Полутреугольник (открытый Δ)',connection:'U1–U2 + V1–V2 последовательно, W2 в центр',
   purpose:'Выше пусковой момент, чем у звезды, и ниже пусковой ток, чем у треугольника.'},
  {id:'star_delta',title:'Звезда (пуск) → Треугольник (работа)',connection:'Переключение Y → Δ за 2–5 с',
   purpose:'Мощные двигатели 2,2–5 кВт при слабой однофазной сети.'},
  {id:'smith',title:'Схема Смитта (автотрансформаторная)',connection:'Сдвиг отвода обмотки в Δ',
   purpose:'Максимальный КПД при точной настройке и доступе к отводу обмотки.'}
 ];
 const byId=Object.fromEntries(TOPOLOGIES.map(x=>[x.id,x]));
 const esc=x=>String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const line=(x1,y1,x2,y2,color=WIRE,w=2)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
 const path=(d,color=WIRE,w=2)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
 const dot=(x,y,r=3.2,color=WIRE)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
 const text=(x,y,s,size=11,color=WIRE,anchor='middle',weight='normal')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}">${esc(s)}</text>`;
 function coil(x1,y1,x2,y2,opt={}){
  const count=opt.n||4,r=opt.r||10,color=opt.color||COIL,width=opt.width||2.6,bulge=opt.bulge===undefined?1:opt.bulge;
  const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
  const coilLen=Math.min(2*r*count,len*.84),rr=coilLen/(2*count);
  const sx=x1+ux*(len-coilLen)/2,sy=y1+uy*(len-coilLen)/2;
  const ex=x1+ux*(len+coilLen)/2,ey=y1+uy*(len+coilLen)/2;
  let d=`M${sx.toFixed(2)} ${sy.toFixed(2)}`;
  for(let i=1;i<=count;i++){
   const px=sx+ux*coilLen*i/count,py=sy+uy*coilLen*i/count;
   d+=` A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 ${bulge>0?1:0} ${px.toFixed(2)} ${py.toFixed(2)}`;
  }
  return line(x1,y1,sx,sy,color,width)+path(d,color,width)+line(ex,ey,x2,y2,color,width);
 }
 function capV(x,y1,y2,opt={}){
  const gap=opt.gap||10,plate=opt.plate||26,color=opt.color||CAP,w=opt.width||3;
  const m=(y1+y2)/2;
  return line(x,y1,x,m-gap/2,WIRE,2)+line(x-plate/2,m-gap/2,x+plate/2,m-gap/2,color,w)+line(x-plate/2,m+gap/2,x+plate/2,m+gap/2,color,w)+line(x,m+gap/2,x,y2,WIRE,2);
 }
 function capH(cx,y,x1,x2,opt={}){
  const gap=opt.gap||10,plate=opt.plate||26,color=opt.color||CAP,w=opt.width||3;
  return line(x1,y,cx-gap/2,y,WIRE,2)+line(cx-gap/2,y-plate/2,cx-gap/2,y+plate/2,color,w)+line(cx+gap/2,y-plate/2,cx+gap/2,y+plate/2,color,w)+line(cx+gap/2,y,x2,y,WIRE,2);
 }
 function parallelCaps(x1,x2,ytop,ybot){
  return line(x1,ytop,x2,ytop)+line(x1,ytop,x1,ybot)+line(x2,ytop,x2,ybot)+capV(x1,ytop,ybot)+capV(x2,ytop,ybot)+line(x1,ybot,x2,ybot);
 }
 function supply(x1,y,x2,label,color){
  return line(x1,y,x2,y,color,2.4)+text(x1-8,y-8,label,11,color,'end','bold');
 }
 function capLabels(x1,x2,y,both=true){
  return text(x1,y,'Cр',11,CAP)+text(x2,y,both?'Cп':'',11,CAP);
 }
 function frame(body,id,opt={}){
  const top=byId[id]||TOPOLOGIES[0];
  const label=opt.label||`Схема подключения: ${top.title}. ${top.connection}.`;
  /* В карточке калькулятора SVG ужимается до ~410 px, поэтому подписи
   * немного крупнее координатной сетки — иначе они читаются хуже схемы. */
  const scaled=body.replace(/font-size="11"/g,'font-size="12.5"').replace(/font-size="10"/g,'font-size="11.5"').replace(/font-size="9"/g,'font-size="10.5"');
  return `<svg viewBox="0 0 560 350" width="100%" style="max-width:720px" role="img" aria-label="${esc(label)}"><title>${esc(top.title)}</title><g font-family="sans-serif">${scaled}</g></svg>`;
 }

 function delta(){
  const A=[180,80],B=[180,250],C=[380,165];
  let b=supply(70,80,A[0],'L',LINE_L)+supply(70,250,B[0],'N',LINE_N);
  b+=coil(...A,...B,{n:4,r:11,bulge:1})+coil(...A,...C,{n:4,r:11,bulge:1})+coil(...B,...C,{n:4,r:11,bulge:-1});
  b+=line(A[0],A[1],A[0],35)+line(A[0],35,270,35)+parallelCaps(270,330,35,95)+line(330,95,460,95)+line(460,95,460,C[1])+line(460,C[1],C[0],C[1]);
  b+=dot(...A)+dot(...B)+dot(...C);
  b+=text(A[0]+9,A[1]-14,'A (U1+W2)',11,WIRE,'start');
  b+=text(B[0]+9,B[1]+19,'B (V1+U2)',11,WIRE,'start');
  b+=text(C[0]+11,C[1]+21,'C (W1+V2)',11,WIRE,'start');
  b+=text(228,160,'U1–U2',10,COIL)+text(292,105,'W2–W1',10,COIL)+text(292,238,'V1–V2',10,COIL);
  b+=capLabels(270,330,27);
  b+=text(80,330,'Реверс: Cр → B',9,MUTED,'start');
  return frame(b,'delta');
 }
 function star(){
  const U=[180,80],V=[180,250],O=[310,165],W=[440,165];
  let b=supply(70,80,U[0],'L',LINE_L)+supply(70,250,V[0],'N',LINE_N);
  b+=coil(...U,...O,{n:4,r:11,bulge:1})+coil(...V,...O,{n:4,r:11,bulge:-1})+coil(...O,...W,{n:4,r:11,bulge:1});
  b+=line(U[0],U[1],U[0],35)+line(U[0],35,280,35)+parallelCaps(280,340,35,95)+line(340,95,470,95)+line(470,95,470,W[1])+line(470,W[1],W[0],W[1]);
  b+=dot(...U)+dot(...V)+dot(...O)+dot(...W);
  b+=text(U[0]-9,U[1]-14,'U1',11,WIRE,'end')+text(V[0]-9,V[1]+20,'V1',11,WIRE,'end')+text(W[0]+10,W[1]+18,'W1',11,WIRE,'start');
  b+=text(O[0],O[1]+27,'O (U2+V2+W2)',10,MUTED);
  b+=text(235,160,'U',10,COIL)+text(235,238,'V',10,COIL)+text(380,158,'W',10,COIL);
  b+=capLabels(280,340,27);
  return frame(b,'star');
 }
 function deltaSym(){
  const A=[180,80],B=[180,250],C=[380,165];
  let b=supply(70,80,A[0],'L',LINE_L)+supply(70,250,B[0],'N',LINE_N);
  b+=coil(...A,...B,{n:4,r:11,bulge:1})+coil(...A,...C,{n:4,r:11,bulge:1})+coil(...B,...C,{n:4,r:11,bulge:-1});
  b+=line(A[0],A[1],A[0],35)+line(A[0],35,260,35)+parallelCaps(260,320,35,95)+line(320,95,460,95)+line(460,95,460,C[1])+line(460,C[1],C[0],C[1]);
  b+=line(B[0],B[1],B[0],305)+line(B[0],305,250,305)+capH(310,305,180,420)+line(420,305,500,305)+line(500,305,500,C[1])+line(500,C[1],C[0],C[1]);
  b+=dot(...A)+dot(...B)+dot(...C);
  b+=text(A[0]+9,A[1]-14,'A',11,WIRE,'start','bold')+text(B[0]+9,B[1]+19,'B',11,WIRE,'start','bold')+text(C[0]+11,C[1]+4,'C',11,WIRE,'start','bold');
  b+=text(228,160,'U',10,COIL)+text(292,105,'W',10,COIL)+text(292,238,'V',10,COIL);
  b+=text(260,27,'Cр1',11,CAP)+text(320,27,'Cп',11,CAP);
  b+=text(310,287,'Cр2 = 0,4·Cр1',10,CAP);
  return frame(b,'delta_sym');
 }
 function starSym(){
  const U=[180,80],V=[180,250],O=[310,165],W=[440,165];
  let b=supply(70,80,U[0],'L',LINE_L)+supply(70,250,V[0],'N',LINE_N);
  b+=coil(...U,...O,{n:4,r:11,bulge:1})+coil(...V,...O,{n:4,r:11,bulge:-1})+coil(...O,...W,{n:4,r:11,bulge:1});
  b+=line(U[0],U[1],U[0],35)+line(U[0],35,260,35)+parallelCaps(260,320,35,95)+line(320,95,470,95)+line(470,95,470,W[1])+line(470,W[1],W[0],W[1]);
  b+=line(V[0],V[1],V[0],305)+line(V[0],305,250,305)+capH(310,305,180,420)+line(420,305,500,305)+line(500,305,500,W[1])+line(500,W[1],W[0],W[1]);
  b+=dot(...U)+dot(...V)+dot(...O)+dot(...W);
  b+=text(U[0]-9,U[1]-14,'U1',11,WIRE,'end')+text(V[0]-9,V[1]+20,'V1',11,WIRE,'end')+text(W[0]+10,W[1]+18,'W1',11,WIRE,'start');
  b+=text(O[0],O[1]+27,'O (U2+V2+W2)',10,MUTED);
  b+=text(235,160,'U',10,COIL)+text(235,238,'V',10,COIL)+text(380,158,'W',10,COIL);
  b+=text(260,27,'Cр1',11,CAP)+text(320,27,'Cп',11,CAP);
  b+=text(310,287,'Cр2 = 0,4·Cр1',10,CAP);
  return frame(b,'star_sym');
 }
 function openStar(){
  const U1=[180,80],U2=[180,250],V1=[340,80],V2=[340,250];
  let b=supply(60,80,U1[0],'L',LINE_L)+supply(60,250,U2[0],'N',LINE_N);
  b+=coil(...U1,...U2,{n:4,r:11,bulge:1})+coil(...V1,...V2,{n:4,r:11,bulge:1});
  b+=line(U2[0],U2[1],V2[0],V2[1])+dot(...U2)+dot(...V2);
  b+=line(100,80,100,35)+line(100,35,220,35)+parallelCaps(220,280,35,95)+line(280,95,340,95)+line(340,95,V1[0],V1[1]);
  b+=dot(100,80)+dot(...U1)+dot(...V1);
  b+=coil(470,110,470,240,{n:4,r:10,bulge:1,color:'#94a3b8',width:2});
  b+=text(U1[0]-9,U1[1]-14,'U1',11,WIRE,'end')+text(V1[0]+9,V1[1]-14,'V1',11,WIRE,'start');
  b+=text(260,276,'U2 + V2 (нейтраль N)',10,MUTED);
  b+=text(205,165,'U',10,COIL)+text(365,165,'V',10,COIL);
  b+=text(460,104,'W1',9,MUTED,'end')+text(460,254,'W2',9,MUTED,'end')+text(460,278,'W свободна',9,MUTED);
  b+=capLabels(220,280,27);
  b+=text(80,330,'Рабочий ток выше номинального на 50–75 %; режим S2/S3',9,MUTED,'start');
  return frame(b,'open_star');
 }
 function halfDelta(){
  const U1=[180,70],J=[180,165],V2=[180,260],W1=[420,165];
  let b=supply(70,70,U1[0],'L',LINE_L)+supply(70,260,V2[0],'N',LINE_N);
  b+=coil(...U1,...J,{n:3,r:10,bulge:1})+coil(...J,...V2,{n:3,r:10,bulge:1})+coil(...J,...W1,{n:4,r:11,bulge:1});
  b+=line(100,70,100,35)+line(100,35,250,35)+parallelCaps(250,310,35,95)+line(310,95,420,95)+line(420,95,W1[0],W1[1]);
  b+=dot(...U1)+dot(...J)+dot(...V2)+dot(...W1)+dot(100,70);
  b+=text(U1[0]-9,U1[1]-14,'U1',11,WIRE,'end')+text(V2[0]-9,V2[1]+20,'V2',11,WIRE,'end');
  b+=text(J[0]+12,J[1]+24,'U2 + V1 + W2',9,WIRE,'start')+text(W1[0]+10,W1[1]+18,'W1',11,WIRE,'start');
  b+=text(220,145,'U',10,COIL,'end')+text(220,220,'V',10,COIL,'end')+text(330,150,'W',10,COIL);
  b+=capLabels(250,310,27);
  return frame(b,'half_delta');
 }
 function starDelta(){
  let b='';
  b+=text(160,24,'Пуск: Y, 2–5 с',11,WIRE,'middle','bold')+text(440,24,'Работа: Δ',11,WIRE,'middle','bold');
  b+=path('M280 55V310',MUTED,1.2)+'<path d="M280 55V310" stroke="'+MUTED+'" stroke-width="1" stroke-dasharray="6 5" fill="none"/>';
  const U=[90,95],V=[90,255],O=[175,175],W=[255,175];
  b+=supply(35,95,U[0],'L',LINE_L)+supply(35,255,V[0],'N',LINE_N);
  b+=coil(...U,...O,{n:3,r:7,bulge:1})+coil(...V,...O,{n:3,r:7,bulge:-1})+coil(...O,...W,{n:3,r:7,bulge:1});
  b+=line(U[0],U[1],U[0],55)+line(U[0],55,175,55)+capH(190,55,90,255)+line(255,55,W[0],W[1]);
  b+=dot(...U)+dot(...V)+dot(...O)+dot(...W);
  b+=text(U[0]-7,U[1]-9,'U1',9,WIRE,'end')+text(V[0]-7,V[1]+15,'V1',9,WIRE,'end')+text(W[0]+8,W[1]+14,'W1',9,WIRE,'start')+text(O[0],O[1]+18,'O',9,MUTED);
  b+=text(170,48,'Cр',9,CAP);
  const A=[370,95],B=[370,255],C=[470,175];
  b+=supply(315,95,A[0],'L',LINE_L)+supply(315,255,B[0],'N',LINE_N);
  b+=coil(...A,...B,{n:3,r:7,bulge:1})+coil(...A,...C,{n:3,r:7,bulge:1})+coil(...B,...C,{n:3,r:7,bulge:-1});
  b+=line(C[0],C[1],C[0],55)+line(C[0],55,470,55)+capH(425,55,370,470)+line(370,55,A[0],A[1]);
  b+=dot(...A)+dot(...B)+dot(...C);
  b+=text(A[0]-7,A[1]-9,'A',9,WIRE,'end','bold')+text(B[0]-7,B[1]+15,'B',9,WIRE,'end','bold')+text(C[0]+8,C[1]+14,'C',9,WIRE,'start','bold');
  b+=text(425,48,'Cр',9,CAP);
  b+=path('M288 175H306',WIRE,2)+'<path d="M306 175l-8 -4v8Z" fill="'+WIRE+'"/>';
  b+=text(292,158,'QS',10,WIRE,'middle','bold')+text(292,200,'2–5 с',9,MUTED);
  return frame(b,'star_delta');
 }
 function smith(){
  const A=[180,80],B=[180,250],C=[380,165],T=[260,114];
  let b=supply(70,80,A[0],'L',LINE_L)+supply(70,250,B[0],'N',LINE_N);
  b+=coil(...A,...T,{n:2,r:9,bulge:1})+coil(...T,...C,{n:3,r:10,bulge:1})+coil(...A,...B,{n:4,r:11,bulge:1})+coil(...B,...C,{n:4,r:11,bulge:-1});
  b+=line(T[0],T[1],T[0],35)+line(T[0],35,300,35)+parallelCaps(300,360,35,95)+line(360,95,470,95)+line(470,95,470,C[1])+line(470,C[1],C[0],C[1]);
  b+=dot(...A)+dot(...B)+dot(...C)+dot(...T);
  b+=text(A[0]+9,A[1]-14,'A (U1+W2)',11,WIRE,'start')+text(B[0]+9,B[1]+19,'B (V1+U2)',11,WIRE,'start')+text(C[0]+11,C[1]+21,'C (W1+V2)',11,WIRE,'start');
  b+=text(228,160,'U1–U2',10,COIL)+text(340,132,'W1–W2',10,COIL)+text(292,238,'V1–V2',10,COIL);
  b+=text(T[0]+8,T[1]-8,'отвод W',9,CAP,'start');
  b+=capLabels(300,360,27);
  return frame(b,'smith');
 }
 const DRAW={delta,star,delta_sym:deltaSym,star_sym:starSym,open_star:openStar,half_delta:halfDelta,star_delta:starDelta,smith};
 function svg(id){return (DRAW[id]||delta)()}
 function label(id){return (byId[id]||TOPOLOGIES[0]).title}
 function info(id){return byId[id]||TOPOLOGIES[0]}
 return {TOPOLOGIES,svg,label,info};
});
