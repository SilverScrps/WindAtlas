'use strict';
const $=id=>document.getElementById(id), icons={
 vertical:'<path d="M8 21V3M3 8l5-5 5 5M16 3v18M11 16l5 5 5-5"/>',
 globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.4" ry="9.5"/><path d="M3 9h18M3 15h18"/>',
 stack:'<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
 layers:'<path d="m2 8 10-5 10 5-10 5zM2 13l10 5 10-5M4 18l8 4 8-4"/>',
 wind:'<path d="M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M4 16h9a2.8 2.8 0 1 1-2.8 2.8"/>',
 contour:'<path d="M3 19C2 11 9 15 8 8S15 1 20 3M7 22c0-7 6-3 6-10s5-6 9-5M14 21c4-3 0-10 8-9"/>',
 pin:'<path d="M19.5 10c0 5.2-7.5 12-7.5 12S4.5 15.2 4.5 10a7.5 7.5 0 1 1 15 0z"/><circle cx="12" cy="10" r="2.6"/>',
 grid:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18m6 0V3M3 9h18M3 15h18"/>',
 info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.5v.2" stroke-width="2.2"/>',
 full:'<path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/>',
 exit:'<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
 target:'<circle cx="12" cy="12" r="7.6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
 mouse:'<rect x="5.5" y="2" width="13" height="20" rx="6.5"/><path d="M12 6v4"/>',
 pause:'<path d="M9 6v12m6-12v12" stroke-width="3.5"/>',play:'<path d="M7 5v14l12-7z" fill="currentColor"/>',
 x:'<path d="m6 6 12 12M6 18 18 6"/>'
};
function icon(k,size=18){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>'}
document.querySelectorAll('[data-i]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.i,e.closest('header,.tools')?21:18)));
const D=Math.PI/180,clamp=(a,b,c)=>Math.min(c,Math.max(b,a)),wrap=a=>a-360*Math.floor((a+180)/360);
const N=360*181;
const feet=z=>Math.round(z/.3048).toLocaleString('en-US')+' ft';
const km=z=>+(z*.001).toFixed(2)+' km';
const heightText=z=>km(z)+' / '+feet(z);
const speedUnits={'m/s':1,'km/h':3.6,'kt':3600/1852};
function unpack(raw){const bytes=atob(raw),a=new Uint8Array(bytes.length);for(let i=0;i<a.length;i++)a[i]=bytes.charCodeAt(i);return new Int16Array(a.buffer)}
const data=unpack(rawWind),coast=unpack(shores),fields=meta.heights.map((h,i)=>{
 const [u,v,p]=[0,1,2].map(j=>data.subarray((i*3+j)*N,(i*3+j+1)*N)),sc=meta.scales[i];
 const sort=p.slice().sort(), start=sort.findIndex(n=>n!==-32768),med=sort[(start+N)>>1]/sc;
 return {factor:1,u,v,p,sc,med,name:heightText(h),interval:[5,5,5,5,5,5,5,3,2,0.5,0.2,0.05][i]};
});
const map=$('map'),ctx=map.getContext('2d'),ink=$('labels').getContext('2d'),flow=$('flow').getContext('2d');
let W,H,cx,cy,R,baseR,dpr,compact,relief,mode=0,level=6,lon=112,lat=30,zoom=1,pitch=21,yaw=-17,stackZoom=1;

let selected=null,playing=true,rate=1,unit=1,ready=false,dirty=true,fast=false,qualityTimer;
const opts={vertical:true,particles:true,pressure:true,cities:true,grid:false},stations=[
['北京',116.4,39.9],['东京',139.69,35.68],['上海',121.47,31.23],['新德里',77.2,28.61],['新加坡',103.82,1.3],['曼谷',100.5,13.76],['首尔',126.98,37.57],['乌兰巴托',106.91,47.92],['马尼拉',120.98,14.6],['拉萨',91.13,29.65],['雅加达',106.8,-6.2],['阿拉木图',76.9,43.24],['悉尼',151.2,-33.86],['珀斯',115.86,-31.95],['莫斯科',37.62,55.75],['迪拜',55.27,25.2],['新西伯利亚',82.93,55.03],['雅库茨克',129.7,62.03],['堪察加',158.65,53.01],['达尔文',130.84,-12.46],['开罗',31.23,30.04],['伦敦',-.13,51.5],['巴黎',2.35,48.86],['罗马',12.5,41.9],['奥斯陆',10.75,59.9],['伊斯坦布尔',28.97,41.01],['马德里',-3.7,40.42],['内罗毕',36.82,-1.28],['拉各斯',3.38,6.52],['开普敦',18.42,-33.92],['达喀尔',-17.45,14.72],['纽约',-74,40.72],['洛杉矶',-118.24,34.05],['芝加哥',-87.63,41.88],['温哥华',-123.12,49.28],['墨西哥城',-99.13,19.43],['檀香山',-157.86,21.31],['安克雷奇',-149.9,61.22],['利马',-77.04,-12.05],['圣保罗',-46.63,-23.55],['布宜诺斯艾利斯',-58.38,-34.6],['波哥大',-74.07,4.71],['马瑙斯',-60.02,-3.12],['努克',-51.74,64.18],['奥克兰',174.76,-36.85],['苏瓦',178.45,-18.14],['台北',121.56,25.03],['香港',114.16,22.3],['成都',104.07,30.67],['哈尔滨',126.64,45.76],['乌鲁木齐',87.62,43.83],['西安',108.94,34.34],['武汉',114.3,30.6],['河内',105.85,21.03],['大阪',135.5,34.69],['加德满都',85.32,27.72],['孟买',72.88,19.08],['重庆',106.55,29.56],['广州',113.26,23.13],['札幌',141.35,43.06],['吉隆坡',101.69,3.14]
];
const globePalette=['#111c51','#173f92','#136db1','#0ab4bb','#35d6a4','#a3df6a','#ffda57','#ff8845','#ed415f','#c32d88','#964bcc','#e39cf4'];
let lut=new Uint8Array(2001*3),maxSpeed,tick;
function colors(){
 const limits=[24,32,32,40,48,72,80,72,40,80,112,128];
 const palette=mode?volumePalette:globePalette;
 maxSpeed=mode?(upper<=3?40:upper<=8?64:upper<=30?80:96):limits[level];tick=maxSpeed/4;
 for(let i=0;i<=2000;i++){
  const p=Math.min(i/20/maxSpeed,.999999)*(palette.length-1),j=Math.floor(p);
  for(let k=0;k<3;k++){const ch=n=>parseInt(palette[n].slice(1+2*k,3+2*k),16);lut[i*3+k]=Math.round(ch(j)+(p-j)*(ch(j+1)-ch(j)))}
 }
 $('bar').style.background='linear-gradient(90deg,'+palette.join(',')+')';
 $('ticks').innerHTML=Array.from({length:5},(_,i)=>'<span style="left:'+i*25+'%">'+(+((i*tick*unit).toFixed(1)))+(i===4?'+':'')+'</span>').join('');
 prepareCloudColors();showLiftScale();
}
function sample(f,x,y,out){
 const factor=f.factor,w=360*factor;
 x=(x-360*Math.floor(x/360))*factor;y=clamp((90-y)*factor,0,180*factor-1e-6);
 let j=x|0,k=y|0,a=j+w*k,b=j===w-1?a-w+1:a+1;
 x-=j;y-=k;
 const q=(1-x)*(1-y),r=x*(1-y),s=(1-x)*y,t=x*y;
 const u=f.u,v=f.v,p=f.p;
 if(u[a]===-32768||u[b]===-32768||u[a+w]===-32768||u[b+w]===-32768)return false;
 out[0]=(q*u[a]+r*u[b]+s*u[a+w]+t*u[b+w])*.1;
 out[1]=(q*v[a]+r*v[b]+s*v[a+w]+t*v[b+w])*.1;
 if(out.length===3)out[2]=(q*p[a]+r*p[b]+s*p[a+w]+t*p[b+w])/f.sc;
 return true;
}
const uv=[0,0];
const maskColor=[47,58,76],airColor=[80,180,255];
function pixel(f,x,y,buf,n,depth){
 const valid=sample(f,x,y,uv),idx=3*Math.min(2000,Math.sqrt(uv[0]*uv[0]+uv[1]*uv[1])*20|0);
 const th=relief[(clamp((90-y)*12|0,0,2159)*4320+clamp((x+180)*12|0,0,4319))*4];
 const land=th>55,detail=land?(th-160)*.28:0,edge=(1-depth)**3;
 const light=(.74+.23*depth)*(land?1:.89);
 for(let k=0;k<3;k++){
  const c=valid?lut[idx+k]:maskColor[k];
  buf[n+k]=(c*light+detail+(land?6:0))*(1-edge*.55)+airColor[k]*edge*.85;
 }buf[n+3]=255;
}
const surface=document.createElement('canvas'),surfaceCtx=surface.getContext('2d');
let sl,cl;
function project(x,y){
 const t=(x-lon)*D,c=Math.cos(y*D),a=Math.sin(y*D),b=c*Math.cos(t);
 return [cx+R*c*Math.sin(t),cy-R*(a*cl-b*sl),a*sl+b*cl];
}
function inverse(px,py){
 const x=(px-cx)/R,y=(cy-py)/R,z=Math.sqrt(1-x*x-y*y);
 if(!Number.isFinite(z))return null;
 return [wrap(lon+Math.atan2(x,z*cl-y*sl)/D),Math.asin(clamp(z*sl+y*cl,-1,1))/D];
}
function globeTexture(){
 if(volumeGL)volumeGL.drawGlobe();
 else{
  const f=fields[level],res=fast?Math.min(.68,430/baseR):Math.min(dpr,1.7);
  const x0=Math.floor(Math.max(0,cx-R)),y0=Math.floor(Math.max(0,cy-R)),w=Math.ceil((Math.min(W,cx+R)-x0)*res),h=Math.ceil((Math.min(H,cy+R)-y0)*res);
  if(surface.width!==w||surface.height!==h||!surface.pixels){
   surface.width=w;surface.height=h;surface.pixels=surfaceCtx.createImageData(w,h);
  }else surface.pixels.data.fill(0);
  const img=surface.pixels,buf=img.data;
  for(let j=0,n=0;j<h;j++){
   const y=(cy-y0-(j+.5)/res)/R;
   for(let i=0;i<w;i++,n+=4){
    const x=(x0-cx+(i+.5)/res)/R,r=1-x*x-y*y;
    if(r<0)continue;
    const z=Math.sqrt(r);
    pixel(f,wrap(lon+Math.atan2(x,z*cl-y*sl)/D),Math.asin(clamp(y*cl+z*sl,-1,1))/D,buf,n,z);
   }
  }
  surfaceCtx.putImageData(img,0,0);
  ctx.drawImage(surface,x0,y0,w/res,h/res);
 }
 const haze=ctx.createRadialGradient(cx,cy,R*.99,cx,cy,R*1.29);
 for(const [p,c] of [[0,'#77d8ffcc'],[.055,'#419dfa77'],[.16,'#2375fd33'],[.45,'#1765c312'],[1,'#185aba00']])haze.addColorStop(p,c);
 ctx.fillStyle=haze;ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.moveTo(cx+R,cy);ctx.arc(cx,cy,R,0,2*Math.PI);ctx.clip("evenodd");ctx.fillRect(0,0,W,H);ctx.restore();
 ctx.beginPath();ctx.arc(cx,cy,R,0,2*Math.PI);ctx.strokeStyle='#9eeaffbf';ctx.lineWidth=1.3;ctx.stroke();
}
function linework(g,pr,lev,stacked=false){
 g.save();
 if(opts.grid){
  g.beginPath();
  function sweep(x,y,dx,dy,n){let last=false;for(let i=0;i<=n;i++){
   const p=pr(x+i*dx,y+i*dy);
   if(p[2]>0){if(last)g.lineTo(...p.slice(0,2));else g.moveTo(p[0],p[1])}last=p[2]>0;
  }}
  for(let a=-180;a<180;a+=15)sweep(a,-90,0,1,180);
  for(let a=-75;a<=75;a+=15)sweep(-180,a,1,0,360);
  g.strokeStyle='#d9f4ff40';g.lineWidth=.75;g.stroke();
 }
 g.beginPath();let last=false;
 for(let i=0;i<coast.length;i+=2){
  if(coast[i]===-32768){last=false;continue}
  // Cull distant vertices before projecting. Keep the same margins as the
  // volume camera, including wrapped longitudes at the date line.
  const y=coast[i+1]/100,x=coast[i]/100;
  if(stacked&&(Math.abs(y-areaY)>range*.54||Math.abs(wrap(x-areaX))>span*.53)){
   last=false;continue;
  }
  const p=pr(x,y);
  if(p[2]>0){if(last)g.lineTo(p[0],p[1]);else g.moveTo(p[0],p[1])}last=p[2]>0;
 }
 g.lineWidth=stacked?1:.9;g.strokeStyle='#031637a1';g.stroke();
 g.lineWidth=stacked?.8:.65;g.strokeStyle='#d6f6ffb8';g.stroke();
 g.restore();
}
function drawNames(){
 ink.clearRect(0,0,W,H);
 const occupied=[];
 visibleCurves=[];pressureLabels=[];
 if(opts.pressure&&!fast)visibleCurves=pressurePaths(ink,fields[level],project);
 function fits(x,y,w,h){
  if(occupied.some(b=>Math.abs(b[0]-x)<w+b[2]&&Math.abs(b[1]-y)<h+b[3]))return false;
  occupied.push([x,y,w,h]);return true;
 }
 ink.save();ink.textBaseline='middle';ink.lineJoin='round';
 if(selected) {const [x,y]=project(...selected);occupied.push([x,y,14,14])}
 if(opts.cities){
  ink.font='500 '+(compact?11:13)+'px "PingFang SC",sans-serif';
  for(const [name,x,y] of stations){
   const [px,py,z]=project(x,y),w=ink.measureText(name).width;
   if(z<.26||Math.hypot(px+w+10-cx,py-cy)>R-6||!fits(px+w/2+6,py,w/2+18,compact?11:15))continue;
   ink.beginPath();ink.arc(px,py,2.35,0,7);
   ink.strokeStyle='#081e38aa';ink.lineWidth=2;ink.stroke();ink.fillStyle='#fff';ink.fill();
   ink.lineWidth=3.7;ink.strokeStyle='#06183299';ink.strokeText(name,px+7,py);ink.fillText(name,px+7,py);
  }
 }
 if(visibleCurves.length)pressureLabels=labelIsobars(ink,visibleCurves,occupied);
 ink.restore();
 if(selected){const [x,y,z]=project(...selected);if(z>0)marker(x,y)}
}
function marker(x,y){
 ink.beginPath();ink.arc(x,y,8,0,7);ink.lineWidth=2;ink.fillStyle='#071325cc';ink.fill();ink.strokeStyle='white';ink.stroke();
 ink.beginPath();ink.arc(x,y,3,0,7);ink.fillStyle='#5aefdf';ink.fill();
}
// Lagrangian particle positions are tracked in lon/lat. Recent positions form tapered trails.
let clouds=[],clock=0;
const trail=10;
function seed(p){
  const t=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*.9999;
  const q=inverse(cx+R*Math.cos(t)*r,cy+R*Math.sin(t)*r);
  p.x=q[0];p.y=q[1];
 p.life=28+Math.random()*86;p.n=0;
}
function advect(p,f,dt){
 if(p.life<=0)seed(p);
 if(!sample(f,p.x,p.y,uv)){p.life=0;p.n=0;return}
 const speed=Math.hypot(uv[0],uv[1]), pix=1.48*(.23+Math.sqrt(speed/maxSpeed)*1.52)*dt;
 const s=pix/(Math.min(R,baseR*2.7)*D)/Math.max(.4,speed);
 p.x=wrap(p.x+uv[0]*s/Math.max(.05,Math.cos(p.y*D)));p.y+=uv[1]*s;
 if(Math.abs(p.y)>=89.92){p.life=0;p.n=0;return}
 p.lon.copyWithin(1,0,trail);p.lat.copyWithin(1,0,trail);
 p.lon[0]=p.x;p.lat[0]=p.y;p.n=Math.min(trail+1,p.n+1);p.life-=dt;
}
function initFlow(){
 clouds=[level].map((lev,i)=>{
  const count=clamp(Math.PI*baseR**2/98*zoom,1600,11500);
  return Array.from({length:Math.floor(count)},()=>{
   const p={lon:new Float32Array(trail+1),lat:new Float32Array(trail+1),life:0,n:0,fade:Math.random()*.55+.45};
   for(let j=0;j<=trail;j++)advect(p,fields[lev],1);
   p.life*=Math.random();return p;
  });
 });
}
function lines(dt){
 flow.clearRect(0,0,W,H);
 if(!opts.particles)return;
 flow.lineCap='round';
 for(let k=0;k<clouds.length;k++){
  const f=fields[level],paths=Array.from({length:12},()=>new Path2D());
  flow.save();
  const drawn=fast?Math.min(1300,clouds[k].length):clouds[k].length;
  for(let i=0;i<drawn;i++){
   const p=clouds[k][i];
   if(dt)advect(p,f,dt);
   if(p.n<2)continue;
   let prev=project(p.x,p.y);
   if(prev[2]<=0){if(!mode&&dt)p.life=0;continue}
   const alpha=p.fade*clamp(Math.min(p.life/12,prev[2]*4),0,1);
   for(let j=1;j<p.n;j+=fast?5:2){
    const n=Math.min(p.n-1,j+(fast?4:1)),next=project(p.lon[n],p.lat[n]);
    if(next[2]<=0)break;
    const path=paths[Math.min(11,Math.floor((trail-j+1)*1.19*alpha))];
    path.moveTo(prev[0],prev[1]);path.lineTo(next[0],next[1]);prev=next;
   }
  }
  paths.forEach((p,i)=>{flow.strokeStyle='rgba(241,254,255,'+(.075+.077*i)+')';flow.lineWidth=.55+i*.076;flow.stroke(p)});
  flow.restore();
 }
}
function stars(){
 const g=$('stars').getContext('2d');let seed=49;
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 for(let i=0;i<W*H/670;i++){
  const x=rnd()*W,y=rnd()*H,r=rnd()**4*1+.24;
  g.fillStyle='rgba(169,211,255,'+(.12+rnd()*.51)+')';g.beginPath();g.arc(x,y,r,0,7);g.fill();
  if(r>1.15){const glow=g.createRadialGradient(x,y,0,x,y,5);glow.addColorStop(0,'#81cbff42');glow.addColorStop(1,'#599eff00');g.fillStyle=glow;g.fillRect(x-5,y-5,10,10)}
 }
}
function resize(){
 W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 compact=matchMedia('(max-width:800px),(max-height:610px)').matches;
 const top=document.querySelector('header').offsetHeight;
 cx=compact?W/2:W*.5-58;cy=compact?(H+27)/2:(H+top-68)/2;
 baseR=Math.min(compact?W*.465:Math.min(cx-66,W-cx-283),compact?Math.max(90,(H-170)/2):(H-top-133)/2);
 for(const el of document.querySelectorAll('#scene canvas')){el.width=W*dpr;el.height=H*dpr;if(el.id!=='volumeGL')el.getContext('2d').scale(dpr,dpr)}
 stars();refresh(true);
}
let reseed=true;
function refresh(reset=false,drag=false){
 dirty=true;reseed||=reset;fast=drag;
 clearTimeout(qualityTimer);if(drag)qualityTimer=setTimeout(()=>{dirty=true;fast=false;reseed||=!mode},125);
}
function render(){
 clearHighlight();ctx.clearRect(0,0,W,H);R=baseR*zoom;sl=Math.sin(lat*D);cl=Math.cos(lat*D);
 if(!mode){globeTexture();if(!fast)linework(ctx,project,level);drawNames()}
 else{if(volumeGL)flow.clearRect(0,0,W,H);volumeBase()}
 if(reseed&&opts.particles){if(mode)initCloud();else initFlow()}
 reseed=false;dirty=false;
}
function frame(t){
 if(ready&&!$('slice').open&&(dirty||playing&&opts.particles&&t-clock>=(mode&&volumeGL?14:30))){
  const dt=playing?clamp((t-clock)/33,0,2)*rate:0;
  if(dirty)render();
  if(mode)cloudFrame(dt);else lines(dt);clock=t;
 }
 requestAnimationFrame(frame);
}
const fmt=(n)=>n>=100?Math.round(n):+n.toFixed(n>=10?1:2);
function choose(i){
 level=i;colors();
 if(mode&&selected){
  if(i===0){selectedZ=null}
  else{
   selectedZ=meta.heights[i];
   if(selectedZ<lower*1000||selectedZ>upper*1000)setBand(0,50);
  }
 }
 document.querySelectorAll('#levels button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.level===i));
 $('mobile').innerHTML=icon('layers')+(mode?'云设置':'<span>'+km(meta.heights[level])+'<small>/ '+feet(meta.heights[level])+'</small></span>');
 probe();refresh(true);
}
function probe(){
 $('probe').hidden=!selected;
 syncProbeControls();
 if(!selected){$('readout').replaceChildren();return}
 const [x,y]=selected,wind=[0,0,0];
 $('coord').textContent=Math.abs(y).toFixed(2)+'°'+(y>=0?'N':'S')+'　'+Math.abs(x).toFixed(2)+'°'+(x>=0?'E':'W');
 let html='';
 const atHeight=mode&&selectedZ!==null;
 const probeZ=atHeight?selectedZ:meta.heights[level];
 if(atHeight?volumeWind(x,y,selectedZ,wind):sample(fields[level],x,y,wind)){
  const [u,v,p]=wind,speed=Math.hypot(u,v),bearing=Math.round(Math.atan2(-u,-v)/D+360)%360,dir=['北','东北','东','东南','南','西南','西','西北'][Math.round(bearing/45)%8];
  html='<div class="alt">'+(atHeight||level?'':'离地 ')+heightText(probeZ)+'<small class="probeGrid">'+(activeLow&&probeZ<10000?(probeZ<=9000?'0.25°':'过渡层'):'1°')+'</small></div>'+'<strong>'+(speed*unit).toFixed(1)+'</strong> '+$('unit').value+' <small>水平风速</small>'+
   '<p>风向<span>'+(speed<.1?'静风':dir+'风 · '+bearing+'°')+'</span></p><p>'+(atHeight||level?'气压':'海平面气压')+'<span>'+fmt(p)+' hPa</span></p>'+liftReading(atHeight||level?verticalAt(x,y,probeZ):NaN);
 }else html='<div class="alt">'+heightText(probeZ)+'</div><p>此高度受地形遮挡，请调高取值高度</p>';
 if(mode){
  const ground=elevation(x,y),agl=atHeight?probeZ-ground:10;
  html+='<div class="groundInfo">地形 '+km(ground)+' · '+(agl>=0?'离地 '+km(agl):'地形以下')+'</div>';
 }
 const profile=fields.map(f=>sample(f,x,y,wind)?Math.hypot(wind[0],wind[1]):null);
 const peak=Math.max(...profile,1);
 $('readout').innerHTML=html+'<b>水平风速剖面　由低到高</b><div class="profile">'+profile.map((s,i)=>{
  const n=Math.min(2000,s*20|0)*3,desc=fields[i].name+' · '+(s==null?'地形遮挡':(s*unit).toFixed(1)+' '+$('unit').value);
  return '<button data-level="'+i+'" aria-pressed="'+(atHeight?i>0&&selectedZ===meta.heights[i]:i===level)+'" title="'+desc+'" aria-label="'+desc+'"><i style="background:'+(s==null?'#58616e':'rgb('+lut.slice(n,n+3).join(',')+')')+';height:'+s/peak*96+'%"></i></button>'
 }).join('')+'</div>';
}
function switchMode(n){
 if(n===mode)return;
 if(selected&&n)[lon,lat]=selected;
 if(!n&&selectedZ!==null)level=meta.heights.reduce((best,h,i)=>Math.abs(h-selectedZ)<Math.abs(meta.heights[best]-selectedZ)?i:best,0);
 selectedZ=null;mode=n;
 document.body.classList.toggle('volume',!!mode);
 $('pressureName').textContent=mode?'海平面等压线':'等压线';
 document.querySelector('.hints span:last-child').textContent=mode?'点击粒子取值':'点击取值';
 choose(level);
 $('globe').setAttribute('aria-pressed',!mode);$('stack').setAttribute('aria-pressed',!!mode);
 refresh(true);
}
function magnify(factor){
 if(mode)stackZoom=clamp(stackZoom*factor,.78,4);
 else zoom=clamp(zoom*factor,.65,4.5);
 refresh(false,true);
}
function reset(){
 $('heightScale').value=100;
 zoom=stackZoom=1;lon=112;lat=30;pitch=21;yaw=-17;selected=null;selectedZ=null;probe();refresh(true);
}
function pick(x,y){
 if(mode)return pickCloud(x,y);
 selected=inverse(x,y);selectedZ=null;probe();refresh();
}
let pointers=new Map(),origin,moved=false,middlePan=false;
map.onauxclick=e=>{if(mode&&e.button===1)e.preventDefault()};
map.onmousedown=e=>{if(mode&&e.button===1)e.preventDefault()};
function distance(){const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
map.onpointerleave=clearHighlight;
map.onpointerdown=e=>{
 if(e.button!==0&&!(mode&&e.button===1))return;
 middlePan=mode&&e.button===1;
 if(middlePan){e.preventDefault();map.style.cursor='move'}
 document.querySelector('aside').classList.remove('open');
 map.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,e);origin=e;moved=pointers.size>1;
};
map.onpointermove=e=>{
 if(!pointers.has(e.pointerId)){
  if(e.pointerType==='mouse'&&ready&&!mode)pressureHover(e.x,e.y);
  return;
 }
 const prev=pointers.get(e.pointerId),dist=pointers.size===2?distance():0;
 pointers.set(e.pointerId,e);
 if(dist>0){magnify(distance()/dist);return}
 if(!moved&&Math.hypot(e.x-origin.x,e.y-origin.y)<3)return;
 moved=true;
 const u=e.x-prev.x,v=e.y-prev.y;
 if(!mode){
  lon=wrap(lon-u/R/D/Math.max(.38,cl));lat=clamp(lat+v/R/D,-90,90);
 }else if(middlePan||e.shiftKey){
  const tilt=Math.max(.22,sp);
  lon=wrap(lon-(u*ca+v*sa/tilt)/lonScale);
  lat=clamp(clamp(lat,-90+range/2,90-range/2)+(v*ca/tilt-u*sa)/scale,-90+range/2,90-range/2);
 }else{
  yaw=(yaw+u*.34)%360;pitch=clamp(pitch+v*.22,0,90);
 }
 refresh(false,true);
};
function releasePointer(e){
 pointers.delete(e.pointerId);
 if(!pointers.size){middlePan=false;map.style.cursor=''}
}
map.onpointerup=e=>{if(!middlePan&&!moved&&pointers.has(e.pointerId)&&ready)pick(e.x,e.y);releasePointer(e)};
map.onlostpointercapture=map.onpointercancel=releasePointer;
map.onwheel=e=>{e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-160,160)*.0016))};
map.ondblclick=e=>{if(!mode){const q=inverse(e.x,e.y);if(q){[lon,lat]=q;magnify(1.45)}}};
$('levels').innerHTML=fields.map((f,i)=>'<button data-level="'+i+'"><span>'+km(meta.heights[i])+'<span class="altFt">/ '+feet(meta.heights[i])+'</span></span><small>'+fmt(f.med)+'</small></button>').reverse().join('');
function selectButton(e){
 const b=e.target.closest('[data-level]');if(b)choose(+b.dataset.level);
}
$('readout').onclick=$('levels').onclick=selectButton;
$('levels').onpointermove=e=>{if(e.buttons===1&&e.pointerType==='mouse'){const b=e.target.closest('button');if(b&&+b.dataset.level!==level)choose(+b.dataset.level)}};
$('zoomIn').onclick=()=>magnify(1.26);$('zoomOut').onclick=()=>magnify(1/1.26);$('reset').onclick=reset;
$('globe').onclick=()=>switchMode(0);$('stack').onclick=()=>switchMode(1);
$('close').onclick=()=>{selected=null;selectedZ=null;probe();refresh()};
$('unit').onchange=()=>{unit=speedUnits[$('unit').value];colors();probe()};
$('rate').onclick=()=>{rate=rate===2?.5:rate*2;$('rate').textContent=rate+'×';if(!opts.particles)$('particles').click()};
$('play').onclick=()=>{
 if(!opts.particles){$('particles').click();playing=false}
 playing=!playing;$('play').innerHTML=icon(playing?'pause':'play');$('play').title=playing?'暂停粒子':'播放粒子';$('play').setAttribute('aria-label',$('play').title);
};
for(const name in opts)$(name).onclick=()=>{
 opts[name]=!opts[name];$(name).setAttribute('aria-checked',opts[name]);refresh(name==='particles')
};
$('mobile').onclick=()=>document.querySelector('aside').classList.toggle('open');
$('info').onclick=()=>$('about').showModal();
$('about').onclick=e=>{if(e.target===$('about')&&!$('about').matches(':hover'))$('about').close()};
if(!document.fullscreenEnabled)$('full').hidden=true;
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
document.onfullscreenchange=()=>{$('full').innerHTML=icon(document.fullscreenElement?'exit':'full',21);$('full').title=document.fullscreenElement?'退出全屏':'全屏'};
document.onkeydown=e=>{
 if($('slice').open||$('about').open||['INPUT','SELECT'].includes(e.target.tagName))return;
 if(mode&&!selected&&e.key.startsWith('Arrow'))return;
 if(e.key==='Escape'){$('close').click();document.querySelector('aside').classList.remove('open')}
 if(e.key==='ArrowUp'||e.key==='ArrowDown')choose(clamp(level+(e.key==='ArrowUp'?1:-1),0,fields.length-1));
 if(e.code==='Space'&&e.target===document.body){e.preventDefault();$('play').click()}
};
$('stamp').textContent=new Date(Date.parse(meta.time)+8*3600e3).toISOString().slice(0,16).replace('T',' ');
$('date').textContent='NOAA GFS 全球分析场 · '+$('stamp').textContent+'（北京时间）。离线快照，不会自动更新。';
$('source').href=meta.url;
$('sourceLow').href=meta.url.replace('1p00','0p25');
$('resolution').onclick=$('sliceResolution').onclick=()=>setResolution(!activeLow);
initSection();
initProbeControls();
const reliefImage=new Image();
reliefImage.onload=()=>{
 const c=document.createElement('canvas'),g=c.getContext('2d');c.width=4320;c.height=2160;g.drawImage(reliefImage,0,0);relief=g.getImageData(0,0,c.width,c.height).data;
 prepareVertical();initCloudUI();initGrids();initRenderer();choose(level);resize();ready=true;$('sectionOpen').disabled=false;$('loading').hidden=true;requestAnimationFrame(frame);
};
reliefImage.src=reliefURL;
window.addEventListener('resize',resize);
