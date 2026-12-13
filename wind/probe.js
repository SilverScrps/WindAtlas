'use strict';
// X and Y are signed degrees, Z is kilometres. Keep the longitude slider
// continuous around the camera, even when its interval crosses 180°.
const probeAxes=[
 {key:'X',name:'经度',unit:'°',hint:'东经为正，西经为负'},
 {key:'Y',name:'纬度',unit:'°',hint:'北纬为正，南纬为负'},
 {key:'Z',name:'高度',unit:'km',hint:'输入当前高度区间内的海拔，0 表示近地面'}
];
let probeDrag=null;
function initProbeControls(){
 $('probeSliders').innerHTML=probeAxes.map(({key,name,unit,hint})=>
  `<div class="axisRow axis${key}">
    <label for="slide${key}"><b>${key}</b>${name}</label>
    <input id="slide${key}" type="range" step="0.01" aria-label="${name}滑杆" title="拖动或用方向键微调">
    <label class="axisNumber" title="${hint}"><input type="number" id="value${key}" step="0.01" aria-label="输入${name}（${unit}）"><span>${unit}</span></label>
  </div>`).join('');
 $('axisHandles').innerHTML=probeAxes.map(({key,name})=>
  `<g class="axisHandle axis${key}" id="drag${key}">
    <title>拖动调整${name}</title>
    <path class="axisGuide"/><path class="axisStem"/><path class="axisHit"/>
    <g class="axisKnob"><circle r="12"/><text y="4">${key}</text><circle r="18" fill="transparent"/></g>
  </g>`).join('');
 probeAxes.forEach((a,i)=>{
  const slider=a.slider=$('slide'+a.key),field=a.field=$('value'+a.key),handle=a.handle=$('drag'+a.key);
  slider.oninput=()=>moveProbe(i,+slider.value);
  field.onfocus=()=>field.select();
  function commit(){
   if(field.value!==''&&field.validity.valid)moveProbe(i,field.valueAsNumber);
   else syncProbeControls();
  }
  field.onchange=commit;
  field.onblur=()=>syncProbeControls();
  field.onkeydown=e=>{
   if(e.key==='Escape'){syncProbeControls();field.blur()}
   if(e.key==='Enter'){
    if(field.value!==''&&!field.reportValidity())return;
    field.blur();
   }
  };
  handle.onpointerdown=e=>{
   if(e.button!==0||probeDrag||!selected)return;
   e.preventDefault();
   handle.setPointerCapture(e.pointerId);
   probeDrag={id:e.pointerId,i,start:i===2&&selectedZ===null?floorHeight(...selected)/1000:probePosition()[i],x:e.clientX,y:e.clientY,vector:a.vector};
   handle.classList.add('dragging');
   a.slider.parentElement.classList.add('dragging');
  };
  handle.onpointermove=e=>{
   if(probeDrag?.id!==e.pointerId||probeDrag.i!==i)return;
   const {start,x,y,vector:[vx,vy]}=probeDrag;
   // Orthographic projection is linear. Project pointer travel onto one
   // screen-space axis and divide by its pixels per degree (or kilometre).
   const delta=((e.clientX-x)*vx+(e.clientY-y)*vy)/(vx*vx+vy*vy);
   moveProbe(i,clamp(start+delta,+slider.min,+slider.max));
  };
  handle.onlostpointercapture=e=>{
   if(probeDrag?.id!==e.pointerId)return;
   handle.classList.remove('dragging');
   slider.parentElement.classList.remove('dragging');
   probeDrag=null;
  };
 });
 $('probeCenter').onclick=()=>{[lon,lat]=selected;refresh()};
}
function probePosition(){
 return [areaX+wrap(selected[0]-areaX),selected[1],selectedZ===null?floorHeight(...selected)/1000:selectedZ/1000];
}
function moveProbe(i,value){
 if(!mode||!selected||!Number.isFinite(value))return;
 const v=Math.round(value*100)/100;
 if(i===2){
  selectedZ=v===0?null:Math.round(clamp(v,lower,upper)*1000);
  if(selectedZ===null)level=0;
 }else{
  selected[i]=i===0?wrap(v):clamp(v,-90,90);
 }
 // Moving the probe changes neither camera nor particles. Only a typed
 // coordinate outside the window needs to reposition the map.
 if(Math.abs(wrap(selected[0]-areaX))>span/2+1e-8||Math.abs(selected[1]-areaY)>range/2+1e-8){
  [lon,lat]=selected;refresh();
 }
 probe();
}
function syncProbeControls(){
 const visible=mode&&selected;
 $('probeControls').hidden=!visible;
 if(!visible||!span){$('axisOverlay').hidden=true;return}
 const values=probePosition();
 const limits=[[areaX-span/2,areaX+span/2],[areaY-range/2,areaY+range/2],[lower,upper]];
 const outside=limits.some(([lo,hi],i)=>values[i]<lo-1e-8||values[i]>hi+1e-8);
 $('probeCenter').hidden=!outside;
 probeAxes.forEach(({slider,field,unit},i)=>{
  const [lo,hi]=limits[i];
  slider.min=Math.ceil(lo*100-1e-7)/100;
  slider.max=Math.floor(hi*100+1e-7)/100;
  slider.value=values[i];
  slider.disabled=outside;
  field.min=i===0?-180:i===1?-90:lo;
  field.max=i===0?180:i===1?90:hi;
  const ground=i===2&&selectedZ===null;
  field.value=ground?'':(i===0?selected[0]:values[i]).toFixed(2);
  field.placeholder=ground?'近地':'';
  slider.setAttribute('aria-valuetext',ground?'离地 10 米':field.value+unit);
  const percent=100*(+slider.value-slider.min)/(slider.max-slider.min);
  slider.style.setProperty('--filled',percent+'%');
 });
 $('axisOverlay').hidden=outside;
 if(outside)return;
 drawProbeAxes(values,limits);
}
function drawProbeAxes(values,limits){
 const floor=floorHeight(...selected);
 const [x,y]=volGeo(...selected,selectedZ??floor);
 const foot=volGeo(...selected,floor);
 $('axisDrop').setAttribute('d',`M${x},${y}L${foot[0]},${foot[1]}`);
 $('axisFoot').setAttribute('transform',`translate(${foot[0]} ${foot[1]})`);
 for(const id of ['axisOrigin','axisDot'])$(id).setAttribute('transform',`translate(${x} ${y})`);
 const vectors=[[ca*lonScale,sa*sp*lonScale],[sa*scale,-ca*sp*scale],[0,-cp*dz/(upper-lower)]];
 const placed=[];
 probeAxes.forEach((a,i)=>{
  const g=a.handle,[vx,vy]=a.vector=vectors[i];
  const norm=Math.hypot(vx,vy);
  const [lo,hi]=limits[i];
  // An end-on axis cannot be picked reliably. Keep the panel available
  // and put nearly coincident handles on opposite sides of the marker.
  const visible=norm*(hi-lo)>30;
  g.style.display=visible?'':'none';
  if(!visible)return;
  const size=compact?46:62;
  let u=vx/norm,v=vy/norm;
  if(placed.some(([px,py])=>px*u+py*v>.8)){u=-u;v=-v}
  placed.push([u,v]);
  const path=`M${x+u*9},${y+v*9}L${x+u*size},${y+v*size}`;
  g.querySelector('.axisStem').setAttribute('d',path);
  g.querySelector('.axisHit').setAttribute('d',path);
  g.querySelector('.axisKnob').setAttribute('transform',`translate(${x+u*size} ${y+v*size})`);
  const from=lo-values[i],to=hi-values[i];
  g.querySelector('.axisGuide').setAttribute('d',`M${x+vx*from},${y+vy*from}L${x+vx*to},${y+vy*to}`);
 });
}
