'use strict';
const routes=[
 [[86,24],[86,37]], [[89,30],[106,30]], [[114.3,35],[114.3,24]], [[-78,-19],[-60,-19]]
];
let route,routeDraft=null,sectionLift=false,plotArea,routeCamera;
let cursorU=.52,cursorV=.38;
const atlas=document.createElement('canvas'),routeBase=document.createElement('canvas');
function xyz([x,y]){
 const c=Math.cos(y*D);
 return [c*Math.cos(x*D),c*Math.sin(x*D),Math.sin(y*D)];
}
// A great circle parameterized by arc length. Its tangent projected onto the
// local east/north basis gives the along-section component at each sample.
function greatCircle(a,b){
 const start=xyz(a),end=xyz(b);
 const dot=start.reduce((sum,v,i)=>sum+v*end[i],0);
 let dir=end.map((v,i)=>v-dot*start[i]),len=Math.hypot(...dir);
 const angle=Math.atan2(len,dot);
 if(angle<1e-10)return null;
 if(len<1e-10){ // At antipodes choose the eastbound semicircle.
  dir=[-Math.sin(a[0]*D),Math.cos(a[0]*D),0];len=1;
 }
 dir=dir.map(v=>v/len);
 function at(u){
  const c=Math.cos(angle*u),s=Math.sin(angle*u);
  const p=start.map((v,i)=>v*c+dir[i]*s),t=start.map((v,i)=>dir[i]*c-v*s);
  const x=Math.atan2(p[1],p[0]),y=Math.asin(clamp(p[2],-1,1));
  const east=-Math.sin(x)*t[0]+Math.cos(x)*t[1];
  const north=t[2]*Math.cos(y)-Math.sin(y)*(Math.cos(x)*t[0]+Math.sin(x)*t[1]);
  // Eliminate roundoff at exact grid meridians and parallels.
  const lng=+((x/D).toFixed(10)),lat=+((y/D).toFixed(10));
  return {x:lng,y:lat,east,north,h:elevation(lng,lat)};
 }
 return {a,b,at,km:angle*6371};
}
function setRoute(a,b,fit=true,example='custom'){
 const next=greatCircle(a,b);
 if(!next){
  $('locateHint').textContent='两点重合，请另选终点 B';return;
 }
 route=next;routeDraft=null;
 ['aLon','aLat','bLon','bLat'].forEach((id,i)=>$(id).value=[...a,...b][i]);
 $('examples').value=example;
 $('flightLength').textContent='A → B　'+route.km.toLocaleString('en-US',{maximumFractionDigits:1})+' km';
 $('locateHint').textContent='点选 A、B · 拖动平移';
 if(fit){
  const mid=route.at(.5);
  let ex=0,ey=0;
  for(let i=0;i<=64;i++){
   const q=route.at(i/64);
   ex=Math.max(ex,Math.abs(wrap(q.x-mid.x)));
   ey=Math.max(ey,Math.abs(q.y-mid.y));
  }
  routeCamera={x:mid.x,y:mid.y,span:clamp(Math.max(ey*3.3,ex*1.3),6,180)};
 }
 renderSection();
}
function sizeCanvas(canvas){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 const g=canvas.getContext('2d');g.scale(dpr,dpr);
 return {g,w,h};
}
function makeAtlas(){
 atlas.width=1440;atlas.height=720;
 const g=atlas.getContext('2d'),im=g.createImageData(1440,720);
 for(let y=0;y<720;y++)for(let x=0;x<1440;x++){
  const lon=(x+.5)/4-180,lat=90-(y+.5)/4,z=elevation(lon,lat);
  const start=4*(y*3*4320+x*3);
  let shadow=0;
  for(let j=0;j<3;j++)for(let i=0;i<3;i++)shadow+=relief[start+4*(j*4320+i)];
  shadow/=9;
  const sea=shadow<55&&z<30;
  const color=sea?[9,32,56]:landTint(z);
  const light=sea?1:clamp(.81+(shadow-160)/230,.46,1.24);
  const n=(y*1440+x)*4;
  for(let k=0;k<3;k++)im.data[n+k]=light*color[k];
  im.data[n+3]=255;
 }
 g.putImageData(im,0,0);
}
function mapXY(x,y){
 const {w,h,x:cx,y:cy,s}=routeCamera;
 return [w/2+wrap(x-cx)*s,h/2+(cy-y)*s];
}
function mapBase(){
 if(atlas.width!==1440)makeAtlas();
 const {g,w,h}=sizeCanvas($('routeSurface')),cam=routeCamera;
 const s=Math.min(w/360,h/180)*180/cam.span;
 cam.y=clamp(cam.y,-Math.max(0,90-h/(2*s)),Math.max(0,90-h/(2*s)));
 Object.assign(cam,{s,w,h});
 const left=w/2-(180+cam.x)*s,top=h/2-(90-cam.y)*s;
 g.fillStyle='#08182b';g.fillRect(0,0,w,h);
 for(let i=-2;i<=2;i++)g.drawImage(atlas,left+i*360*s,top,360*s,180*s);
 g.strokeStyle='#dffbff2b';g.lineWidth=.7;g.beginPath();
 const step=cam.span<12?2:cam.span<40?5:cam.span<95?15:30;
 for(let x=-180;x<180;x+=step){
  const [a]=mapXY(x,0);g.moveTo(a,top);g.lineTo(a,top+180*s);
 }
 for(let y=-90;y<=90;y+=step){
  const [,b]=mapXY(0,y);g.moveTo(0,b);g.lineTo(w,b);
 }
 g.stroke();
 g.font='11px sans-serif';g.lineWidth=3;g.strokeStyle='#031523cc';g.fillStyle='#d7e9f8';
 const placed=[];
 for(const [name,x,y] of stations){
  const [a,b]=mapXY(x,y);
  if(a<4||b<12||a>w-42||b>h-10||placed.some(([i,j])=>Math.abs(a-i)<64&&Math.abs(b-j)<20))continue;
  placed.push([a,b]);g.fillRect(a-1,b-1,3,3);g.strokeText(name,a+5,b+4);g.fillText(name,a+5,b+4);
 }
 if(!routeDraft){
  g.beginPath();let prev;
  for(let i=0;i<=320;i++){
   const p=route.at(i/320),[a,b]=mapXY(p.x,p.y);
   if(prev===undefined||Math.abs(a-prev)>180*s)g.moveTo(a,b);else g.lineTo(a,b);
   prev=a;
  }
  g.lineWidth=5;g.strokeStyle='#031522';g.stroke();
  g.lineWidth=2.4;g.strokeStyle='#8df6ee';g.stroke();
 }
 routeBase.width=g.canvas.width;routeBase.height=g.canvas.height;
 routeBase.getContext('2d').drawImage(g.canvas,0,0);
 mapCursor();
}
function mapCursor(){
 const g=$('routeSurface').getContext('2d'),{w,h}=routeCamera;
 g.drawImage(routeBase,0,0,w,h);
 function dot(point,label,color){
  const [x,y]=mapXY(...point);
  g.fillStyle=color;g.strokeStyle='#07172b';g.lineWidth=2;
  g.beginPath();g.arc(x,y,label?10:5,0,7);g.fill();g.stroke();
  g.fillStyle='#07172b';g.textAlign='center';g.font='bold 12px Arial';g.fillText(label,x,y+4);
 }
 dot(routeDraft||route.a,'A','#61f4e2');
 if(!routeDraft){
  dot(route.b,'B','#ffbe7a');
  const q=route.at(cursorU);dot([q.x,q.y],'','#fff');
 }
}
function initRouteMap(){
 const map=$('routeSurface');
 let drag;
 function zoomBy(f){
  routeCamera.span=clamp(routeCamera.span*f,1,180);
  mapBase();
 }
 $('routePlus').onclick=()=>zoomBy(.65);
 $('routeMinus').onclick=()=>zoomBy(1/.65);
 $('routeWorld').onclick=()=>{routeCamera={x:0,y:0,span:180};mapBase()};
 map.onwheel=e=>{e.preventDefault();zoomBy(Math.exp(clamp(e.deltaY,-160,160)*.002))};
 map.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  map.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,lon:routeCamera.x,lat:routeCamera.y};
 };
 map.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const u=e.clientX-drag.x,v=e.clientY-drag.y;
  if(Math.hypot(u,v)<4&&!drag.moved)return;
  drag.moved=true;
  routeCamera.x=wrap(drag.lon-u/routeCamera.s);
  routeCamera.y=drag.lat+v/routeCamera.s;
  mapBase();
 };
 map.onlostpointercapture=map.onpointercancel=()=>{drag=null};
 map.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId||drag.moved)return;
  const {w,h,s,x,y}=routeCamera;
  const point=[+wrap(x+(e.offsetX-w/2)/s).toFixed(4),+(y-(e.offsetY-h/2)/s).toFixed(4)];
  if(Math.abs(point[1])>90)return;
  if(routeDraft)setRoute(routeDraft,point,false);
  else{
   routeDraft=point;
   $('aLon').value=point[0];$('aLat').value=point[1];
   $('examples').value='custom';
   $('locateHint').textContent='已选 A · 再点终点 B 更新剖面';
   mapBase();
  }
 };
}
// Sample the original model components. No terrain-induced velocity is added.
function sectionSample(q,z,out){
 if(z<q.h)return null;
 const ok=volumeWind(q.x,q.y,z,out);
 return {speed:ok?Math.hypot(out[0],out[1]):NaN,
  along:ok?q.east*out[0]+q.north*out[1]:NaN,w:verticalAt(q.x,q.y,z)};
}
function sectionPalette(){
 const palette=sectionLift?liftPalette:globePalette;
 const colors=palette.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
 const table=Array.from({length:1025},(_,i)=>{
  const x=i*(colors.length-1)/1024,j=Math.min(colors.length-2,x|0);
  return colors[j].map((v,k)=>v+(colors[j+1][k]-v)*(x-j));
 });
 const limit=plotArea.z===50000?100:plotArea.z===8000?48:80;
 const index=v=>sectionLift?.5+.5*Math.sign(v)*Math.sqrt(Math.abs(v)/liftLimit):v/limit;
 $('sectionBar').style.background='linear-gradient(90deg,'+Array.from({length:81},(_,i)=>{
  const n=sectionLift?index((i-40)*liftLimit/40):i/80;
  return 'rgb('+table[Math.round(n*1024)].map(Math.round).join(',')+')';
 }).join(',')+')';
 $('sectionTicks').innerHTML=Array.from({length:5},(_,i)=>{
  const v=(sectionLift?(i-2)*liftLimit/2:i*limit/4)*unit;
  return '<span>'+((sectionLift&&v>0)?'+':'')+(+v.toFixed(sectionLift?2:1))+(i===4?' '+$('unit').value:'')+'</span>';
 }).join('');
 return v=>Number.isFinite(v)?table[Math.round(clamp(index(v),0,1)*1024)]:[76,86,102];
}
function plotSection(){
 const {g,w,h}=sizeCanvas($('plot'));sizeCanvas($('cross'));
 const left=39,top=23,width=w-left-16,height=h-top-32,z=+$('ceiling').value*1000;
 plotArea={left,top,width,height,z};
 const color=sectionPalette(),nx=Math.ceil(width),ny=Math.ceil(height);
 const sheet=document.createElement('canvas');sheet.width=nx;sheet.height=ny;
 const c=sheet.getContext('2d'),im=c.createImageData(nx,ny),wind=[0,0];
 const land=new Path2D();
 for(let i=0;i<nx;i++){
  const q=route.at(i/(nx-1));
  land.lineTo(left+i*width/(nx-1),top+height*(1-clamp(q.h/z,0,1)));
  for(let j=0;j<ny;j++){
   const m=sectionSample(q,z*(1-(j+.5)/ny),wind);
   const rgb=m?color(sectionLift?m.w:m.speed):[13,34,49];
   const n=(j*nx+i)*4;
   for(let k=0;k<3;k++)im.data[n+k]=rgb[k];
   im.data[n+3]=255;
  }
 }
 c.putImageData(im,0,0);
 g.drawImage(sheet,left,top,width,height);
 g.fillStyle='#bad1e6';g.font='11px sans-serif';g.textAlign='left';g.fillText('海拔 km',0,13);
 g.strokeStyle='#e1fbff42';g.lineWidth=1;g.beginPath();
 for(let j=0;j<=8;j+=z===50000?2:1){
  const y=top+height*(1-j/8);
  g.moveTo(left,y);g.lineTo(left+width,y);
  g.textAlign='right';g.fillText(z/1000*j/8,left-9,y+4);
 }
 const count=w<550?3:6;
 for(let i=0;i<=count;i++){
  const x=left+width*i/count;
  g.moveTo(x,top);g.lineTo(x,top+height);
  g.textAlign=i===count?'right':i?'center':'left';
  const dist=route.km*i/count;
  g.fillText((!i?'A　':'')+dist.toFixed(route.km<10?2:0)+(i===count?' km　B':''),x,h-10);
 }
 g.stroke();
 if($('arrows').checked){
  const arrows=new Path2D();
  for(let x=16;x<width-7;x+=w<550?34:43)for(let y=14;y<height-7;y+=31){
   const m=sectionSample(route.at(x/width),z*(1-y/height),wind);
   if(!m||!Number.isFinite(m.w+m.along))continue;
   const mag=Math.hypot(m.along,m.w*100);
   if(mag<.35)continue;
   const vx=m.along/mag,vy=-m.w*100/mag,l=clamp(4+mag*.14,5,11);
   const a=left+x+l*vx,b=top+y+l*vy;
   arrows.moveTo(a-2*l*vx,b-2*l*vy);arrows.lineTo(a,b);
   for(const k of [-1,1]){arrows.moveTo(a,b);arrows.lineTo(a-4*vx+k*vy*2.7,b-4*vy-k*vx*2.7)}
  }
  g.strokeStyle='#04122088';g.lineWidth=3;g.stroke(arrows);
  g.strokeStyle='#fbfcffea';g.lineWidth=1.2;g.stroke(arrows);
 }
 g.strokeStyle='#bcece7';g.lineWidth=1.8;g.stroke(land);
 land.lineTo(left+width,top+height);land.lineTo(left,top+height);land.closePath();
 const rock=g.createLinearGradient(0,top+height*.25,0,top+height);
 rock.addColorStop(0,'#496678');rock.addColorStop(1,'#102638');g.fillStyle=rock;g.fill(land);
 plotCursor();
}
function plotCursor(){
 const g=$('cross').getContext('2d'),{left,top,width,height,z}=plotArea;
 const x=left+cursorU*width,y=top+cursorV*height;
 g.clearRect(0,0,W,H);g.beginPath();g.setLineDash([5,4]);
 g.moveTo(x,top);g.lineTo(x,top+height);g.moveTo(left,y);g.lineTo(left+width,y);
 g.strokeStyle='#021427aa';g.lineWidth=3;g.stroke();
 g.strokeStyle='white';g.lineWidth=1;g.stroke();g.setLineDash([]);
 g.beginPath();g.arc(x,y,5,0,7);g.fillStyle='#0c1e30';g.fill();g.lineWidth=2;g.stroke();
 const q=route.at(cursorU),alt=(1-cursorV)*z,m=sectionSample(q,alt,[0,0]);
 function reading(v,n){
  if(!m)return '地形以下';
  return Number.isFinite(v)?(v*unit).toFixed(n)+' '+$('unit').value:'无数据';
 }
 const loc=Math.abs(q.y).toFixed(2)+(q.y>=0?'°N ':'°S ')+Math.abs(q.x).toFixed(2)+(q.x>=0?'°E':'°W');
 const metrics=[['距 A '+(cursorU*route.km).toFixed(1)+' km',loc],['地形海拔',km(q.h)],['取值海拔',km(alt)],['水平风速',reading(m?.speed,1)],['沿线风 A → B',reading(m?.along,1)],['垂直速度 ↑ 正',reading(m?.w,3)]];
 $('sliceMetrics').innerHTML=metrics.map(([label,value])=>'<div><small>'+label+'</small><b>'+value+'</b></div>').join('');
 mapCursor();
}
function renderSection(){
 if(!$('slice').open)return;
 mapBase();plotSection();
}
function initSection(){
 initRouteMap();
 $('sectionOpen').onclick=()=>{
  $('slice').showModal();
  if(!route)setRoute(...routes[0],true,'0');
  else renderSection();
 };
 $('sliceClose').onclick=()=>$('slice').close();
 $('slice').onclose=()=>{if(routeDraft)setRoute(route.a,route.b,false);refresh()};
 $('routeForm').oninput=e=>{if(e.target.tagName==='INPUT')$('examples').value='custom'};
 $('routeForm').onsubmit=e=>{
  e.preventDefault();
  const [x,y,u,v]=['aLon','aLat','bLon','bLat'].map(id=>+$(id).value);
  setRoute([x,y],[u,v]);
 };
 $('swapAB').onclick=()=>setRoute(route.b,route.a,false);
 $('examples').onchange=e=>setRoute(...routes[e.target.value],true,e.target.value);
 $('ceiling').onchange=$('arrows').onchange=plotSection;
 for(const id of ['secWind','secLift'])$(id).onclick=()=>{
  sectionLift=id==='secLift';
  $('secWind').setAttribute('aria-pressed',!sectionLift);
  $('secLift').setAttribute('aria-pressed',sectionLift);
  plotSection();
 };
 $('cross').onpointerdown=$('cross').onpointermove=e=>{
  const {left,top,width,height}=plotArea;
  cursorU=clamp((e.offsetX-left)/width,0,1);
  cursorV=clamp((e.offsetY-top)/height,0,1);
  plotCursor();
 };
 window.addEventListener('resize',renderSection);
}
