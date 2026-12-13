'use strict';
// Both resolutions use the same analysis cycle, component signs and height datum.
let coarseGrid,lowGrid,activeLow=null;
function initGrids(){
 coarseGrid={factor:1,fields:fields.slice(),heights:meta.heights,terrain,surfaceP,
  verticalHeights,verticalWind,heightCount,wScale:10000};
 if(lowGrid)setResolution(true);
}
function lowWeight(z){
 const t=clamp((10000-z)/1000,0,1);
 return t*t*(3-2*t);
}
function setResolution(enabled){
 activeLow=enabled?lowGrid:null;
 const grid=activeLow||coarseGrid;
 terrain=grid.terrain;surfaceP=grid.surfaceP;
 ground.maxHeight=terrain.reduce((a,b)=>Math.max(a,b),0);
 ground.mesh=null;
 for(let i=0;i<6;i++){
  fields[i]=grid.fields[i];
  document.querySelector('#levels [data-level="'+i+'"] small').textContent=fmt(fields[i].med);
 }
 for(const button of [$('resolution'),$('sliceResolution')]){
  button.disabled=false;
  button.setAttribute('aria-pressed',!!activeLow);
  button.title=activeLow?'全球地形与低空风场 0.25°，9–10 km 平滑过渡到 1°。点击对比全高度 1°':'全高度 1°。点击开启低空 0.25°';
  button.querySelector('b').textContent=activeLow?'0.25°':'1°';
 }
 $('gridNote').textContent=activeLow?'地形和低空风场 0.25°，海拔 9–10 km 平滑过渡，10 km 及以上 1°。':'当前使用全高度 1° 网格。';
 $('chartGrid').textContent=activeLow?'GFS · 低空 0.25°，海拔 9–10 km 过渡至 1°。':'GFS · 全高度 1°。';
 if(ready){probe();renderSection();refresh(!mode)}
}
function lowUnavailable(){
 const button=$('resolution');
 button.disabled=true;
 button.querySelector('b').textContent='1°';
 button.title='精细数据未能加载，当前使用全球 1°';
 $('gridNote').textContent='精细数据未能加载，当前使用全球 1° 网格。';
}
// Stream one plane at a time so no second complete uncompressed copy is needed.
async function loadLowGrid(info,chunks){
 try{
  if(info.time!==meta.time||info.heights.join()!=='10,1000,2000,3000,5000,8000,10000'||
     info.pressures.length!==20||!(info.wScale>0))throw Error('低空分析时次或格点格式不一致');
  const packed=new ReadableStream({pull(controller){
   if(!chunks.length){controller.close();return}
   const chunk=chunks.shift();
   if(Uint8Array.fromBase64)controller.enqueue(Uint8Array.fromBase64(chunk));
   else{
    const bytes=atob(chunk),a=new Uint8Array(bytes.length);
    for(let i=0;i<a.length;i++)a[i]=bytes.charCodeAt(i);
    controller.enqueue(a);
   }
  }});
  const count=1440*721,levels=info.pressures.length;
  const grid={factor:4,fields:[],heights:info.heights,heightCount:levels,wScale:info.wScale,
   verticalHeights:new Uint16Array(count*levels),verticalWind:new Int16Array(count*levels)};
  const plane=new Uint8Array(count*2);
  let n=0,k=0;
  const firstW=2+3*grid.heights.length;
  function decode(){
   let a,stride=1,start=0;
   if(k<firstW){
    a=new Int16Array(count);
    if(k===0)grid.terrain=a;
    else if(k===1)grid.surfaceP=a;
    else{
     const i=Math.floor((k-2)/3),j=(k-2)%3;
     if(!j)grid.fields.push({factor:4,sc:10,med:info.medians[i],name:fields[i].name,interval:fields[i].interval});
     grid.fields[i][['u','v','p'][j]]=a;
    }
   }else{
    a=(k-firstW)%2?grid.verticalWind:grid.verticalHeights;
    stride=levels;start=(k-firstW)>>1;
   }
   let value=0;
   for(let i=0,j=start;i<count;i++,j+=stride){
    value=(value+plane[i]+(plane[i+count]<<8))&65535;
    a[j]=value;
   }
   k++;
  }
  const reader=packed.pipeThrough(new DecompressionStream('gzip')).getReader();
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   for(let pos=0;pos<value.length;){
    const size=Math.min(value.length-pos,plane.length-n);
    plane.set(value.subarray(pos,pos+size),n);n+=size;pos+=size;
    if(n===plane.length){decode();n=0}
   }
  }
  if(n||k!==firstW+2*levels)throw Error('低空网格不完整');
  lowGrid=grid;
  if(coarseGrid)setResolution(true);
 }catch(error){
  console.warn('使用 1° 数据',error);
  lowUnavailable();
 }
}
