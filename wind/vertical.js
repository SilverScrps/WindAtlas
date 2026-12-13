// GFS geometric vertical velocity (DZDT), not pressure velocity (omega).
const degreeMetres=6371000*Math.PI/180;
const liftPalette=['#2943e8','#138bff','#57d5ff','#a5ebff','#7689a8','#ffe1a4','#ffb447','#ff7330','#ff3050'];
const liftLimit=.10, liftLut=[];
let verticalHeights,verticalWind,verticalColors=false;
const heightCount=meta.wzHpa.length;
function prepareVertical(){
 const offset=(fields.length*3+2)*N, length=N*heightCount;
 verticalHeights=new Uint16Array(data.buffer,offset*2,length);
 verticalWind=data.subarray(offset+length,offset+2*length);
 if(verticalWind.length!==length)throw Error('GFS DZDT 数据不完整');
 for(let i=0;i<81;i++){
  const f=4+4*Math.sign(i-40)*Math.sqrt(Math.abs(i-40)/40),j=Math.min(liftPalette.length-2,Math.floor(f));
  const rgb=[1,3,5].map(k=>{
   const a=parseInt(liftPalette[j].slice(k,k+2),16),b=parseInt(liftPalette[j+1].slice(k,k+2),16);
   return Math.round(a+(f-j)*(b-a));
  });
  liftLut.push('rgb('+rgb.join(',')+')');
 }
 liftLut.push('rgb(116,123,134)');
}
function liftColumn(grid,index,z){
 const {heightCount,verticalHeights,verticalWind,wScale}=grid;
 // Zero entries precede the first pressure surface above the terrain.
 let lo=index*heightCount,hi=lo+heightCount-1;
 if(z>verticalHeights[hi]||z<verticalHeights[lo]||z<=0)return NaN;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(verticalHeights[mid]<z)lo=mid;else hi=mid;
 }
 const a=verticalHeights[lo],b=verticalHeights[hi];
 if(z===b)return verticalWind[hi]/wScale;
 if(!a||a===b)return NaN;
 return (verticalWind[lo]+(verticalWind[hi]-verticalWind[lo])*(z-a)/(b-a))/wScale;
}
function gridLift(grid,lng,latitude,z){
 const r=grid.factor,w=360*r;
 const x=(lng-360*Math.floor(lng/360))*r,y=clamp((90-latitude)*r,0,w/2-1e-6);
 const i=x|0,j=y|0,a=j*w+i,b=i===w-1?a-w+1:a+1,l=x-i,t=y-j;
 // Never borrow below-ground winds or extrapolate across the lowest valid level.
 const nw=liftColumn(grid,a,z),ne=l?liftColumn(grid,b,z):nw;
 const top=nw+(ne-nw)*l;
 if(!t)return top;
 const sw=liftColumn(grid,a+w,z),se=l?liftColumn(grid,b+w,z):sw;
 return top+(sw+(se-sw)*l-top)*t;
}
function verticalAt(lng,latitude,z){
 if(!activeLow||z>=10000)return gridLift(coarseGrid,lng,latitude,z);
 const fine=gridLift(activeLow,lng,latitude,z);
 if(z<=9000)return fine;
 const coarse=gridLift(coarseGrid,lng,latitude,z);
 return coarse+(fine-coarse)*lowWeight(z);
}
function showLiftScale(){
 const show=mode&&verticalColors;
 $('directions').hidden=!show;
 $('scaleTitle').textContent=show?'垂直速度':'水平风速';
 if(!show)return;
 $('bar').style.background='linear-gradient(90deg,'+liftLut.slice(0,81).join(',')+')';
 $('ticks').innerHTML=Array.from({length:5},(_,i)=>{
  const speed=(i-2)*liftLimit*.5*unit;
  return '<span style="left:'+i*25+'%">'+(speed>0?'+':'')+(speed?speed.toFixed(2):'0')+'</span>';
 }).join('');
}
function liftReading(w){
 let description='无数据',cls='';
 if(Number.isFinite(w)){
  cls=w>0?'up':w<0?'down':'';
  const sign=w>0?'+':'',label=w>0?'↑ 上升 ':w<0?'↓ 下沉 ':'';
  const fpm=w*60/.3048;
  description=label+sign+(w*unit).toFixed(3)+' '+$('unit').value+
     '<small>'+sign+fpm.toLocaleString('en-US',{maximumFractionDigits:Math.abs(fpm)<1?2:1})+' ft/min</small>';
 }
 return '<div class="verticalRow">垂直速度<span class="'+cls+'">'+description+'</span></div>';
}
function setLiftColor(on){
 verticalColors=on;
 $('byWind').setAttribute('aria-pressed',!on);
 $('byLift').setAttribute('aria-pressed',on);
 colors();refresh();
}
