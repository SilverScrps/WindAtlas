// A volume of independent tracers, each with its own continuous height in metres.
// Orthographic projection keeps the annotated vertical scale linear as the view turns.
let lower=0,upper=50,density=Number(document.getElementById("density").value)/100,selectedZ=null;
let volumeParticles=[],areaX,areaY,span,range,sa,ca,sp,cp,scale,lonScale,dx,dy,dz,ox,oy;
let terrain,surfaceP;
const volumePalette=['#366cda','#2ea5ff','#20e6f2','#33ebbd','#94f365','#f5ea50','#ffab36','#ff6444','#ff467f','#f072fa','#d8a2ff'];
function initVolumeData(){
 const off=fields.length*3*N;
 terrain=data.subarray(off,off+N);
 ground.maxHeight=terrain.reduce((a,b)=>Math.max(a,b),0);
 surfaceP=data.subarray(off+N,off+2*N);
}
const cornersUV=new Float64Array(12);
function columnWind(grid,index,z,k,out,offset,withPressure){
 const {terrain,surfaceP,fields,heights}=grid;
 const ground=terrain[index]+10;
 if(z<ground)return false;
 const high=fields[k];
 if(!high||high.u[index]===-32768)return false;
 const bottom=k===1||fields[k-1].u[index]===-32768;
 const low=fields[bottom?0:k-1],bottomZ=bottom?ground:heights[k-1];
 const w=(z-bottomZ)/(heights[k]-bottomZ||1);
 out[offset]=.1*((1-w)*low.u[index]+w*high.u[index]);
 out[offset+1]=.1*((1-w)*low.v[index]+w*high.v[index]);
 if(withPressure){
  const p0=bottom?surfaceP[index]*.1*Math.exp(-10/8300):low.p[index]/low.sc;
  out[offset+2]=Math.exp((1-w)*Math.log(p0)+w*Math.log(high.p[index]/high.sc));
 }
 return true;
}
function gridWind(grid,lng,latitude,z,out){
 const r=grid.factor,w=360*r;
 const x=(lng-360*Math.floor(lng/360))*r,y=clamp((90-latitude)*r,0,w/2-1e-6);
 const i=x|0,j=y|0,a=j*w+i,b=i===w-1?a-w+1:a+1;
 let k=1;
 while(k<grid.heights.length-1&&grid.heights[k]<z)k++;
 const p=out.length===3,c=cornersUV,l=x-i,t=y-j;
 if(!columnWind(grid,a,z,k,c,0,p)||(l&&!columnWind(grid,b,z,k,c,3,p))||
    (t&&!columnWind(grid,a+w,z,k,c,6,p))||(l&&t&&!columnWind(grid,b+w,z,k,c,9,p)))return false;
 for(let m=0;m<out.length;m++)out[m]=(1-t)*(c[m]*(1-l)+c[m+3]*l)+t*(c[m+6]*(1-l)+c[m+9]*l);
 return true;
}
// Blend vectors, never bearings. Both sources are sampled at the same MSL height.
const blendUV=[0,0],blendUVP=[0,0,0];
function volumeWind(lng,latitude,z,out){
 if(!activeLow||z>=10000)return gridWind(coarseGrid,lng,latitude,z,out);
 if(!gridWind(activeLow,lng,latitude,z,out))return false;
 if(z<=9000)return true;
 const other=out.length===3?blendUVP:blendUV;
 if(!gridWind(coarseGrid,lng,latitude,z,other))return false;
 const t=lowWeight(z);
 for(let i=0;i<out.length;i++)out[i]=other[i]+(out[i]-other[i])*t;
 return true;
}
function volumeLayout(){
 span=76/stackZoom;range=span*.59;
 areaX=lon;areaY=clamp(lat,-90+range/2,90-range/2);
 sa=Math.sin(yaw*D);ca=Math.cos(yaw*D);sp=Math.sin(pitch*D);cp=Math.cos(pitch*D);
 // Reserve space for the open inspector so that low points and their
 // drag handles stay reachable, especially on portrait touch screens.
 const portraitPanel=selected&&compact&&H>610;
 const top=compact?120:100,bottom=portraitPanel?146+Math.min(H*.36,315):112;
 const left=selected&&!portraitPanel?Math.min(W*.36,compact?260:300):compact?12:118;
 const right=compact?16:310;
 ox=(W+left-right)/2;oy=(H+top-bottom)/2;
 const availableW=Math.max(160,W-left-right),availableH=Math.max(150,H-top-bottom);
 // Local equirectangular scale at the middle parallel. The default view
 // exaggerates the shared Z axis for readability across continental domains.
 const metres=span*degreeMetres*Math.cos(areaY*D);
 const aspect=range*degreeMetres/metres;
 const ratio=+$('heightScale').value/100;
 const vertical=Math.max(1,aspect)*(compact&&H>W?.88:.49)*ratio;
 const size=Math.min(availableW/(Math.abs(ca)+aspect*Math.abs(sa)+.1),
   availableH/(sp*(Math.abs(sa)+aspect*Math.abs(ca))+cp*vertical+.07));
 dx=size;dy=size*aspect;dz=size*vertical;
 const natural=dx*(upper-lower)*1000/metres;
 const factor='×'+Math.round(dz/natural).toLocaleString('en-US');
 const note='1∶1 时高度'+(natural<.1?'不足 0.1':'约 '+natural.toFixed(1))+' px';
 if($('scaleValue').textContent!==factor)$('scaleValue').textContent=factor;
 if($('scaleNote').textContent!==note)$('scaleNote').textContent=note;
 $('heightScale').setAttribute('aria-valuetext','垂直放大 '+factor);
 scale=dy/range;lonScale=dx/span;
}
function volPoint(u,v,h){
 const dist=u*sa+v*ca;
 return [ox+u*ca-v*sa,oy+dist*sp-h*cp,dist*cp+h*sp];
}
function volGeo(x,y,z){
 const u=wrap(x-areaX)*lonScale,v=(areaY-y)*scale,h=((z*.001-lower)/(upper-lower)-.5)*dz;
 return volPoint(u,v,h);
}
function volumeBase(){
 $('side').setAttribute('aria-pressed',pitch===0);
 $('topView').setAttribute('aria-pressed',pitch===90);
 $('oblique').setAttribute('aria-pressed',pitch>0&&pitch<90);
 volumeLayout();syncDomain();ink.clearRect(0,0,W,H);
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
 const verts=h=>corners.map(([u,v])=>volPoint(u*dx/2,v*dy/2,h*dz/2));
 const base=verts(-1),top=verts(1);
 function outline(g,arr){
  g.beginPath();g.moveTo(arr[0][0],arr[0][1]);
  for(const a of arr.slice(1))g.lineTo(a[0],a[1]);g.closePath();
 }
 ctx.save();
 paintTerrain();
 const pr=onTerrain;
 if(sp>.02)linework(ctx,pr,0,true);
 const groundLines=opts.pressure&&sp>.12?pressurePaths(ctx,fields[0],pr,true):[];
 ctx.lineWidth=1;ctx.strokeStyle='#8bdeff85';outline(ctx,base);ctx.stroke();
 ctx.strokeStyle='#77bcdf46';outline(ctx,top);ctx.stroke();
 ctx.setLineDash([4,5]);
 for(let j=0;j<4;j++){
  ctx.beginPath();ctx.moveTo(...base[j].slice(0,2));ctx.lineTo(...top[j].slice(0,2));ctx.stroke();
 }
 ctx.restore();
 const placed=[];
 if(opts.cities&&sp>.12){
  ctx.save();ctx.font='12px sans-serif';ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#061830';ctx.fillStyle='#e0f2ff';ctx.textAlign='center';
  for(const [name,x,y] of stations){
   if(Math.abs(wrap(x-areaX))>span*.46||Math.abs(y-areaY)>range*.46)continue;
   const [a,b,visible]=pr(x,y);if(!visible)continue;
   if(placed.some(o=>Math.abs(a-o[0])<70&&Math.abs(b-o[1])<28))continue;
   ctx.beginPath();ctx.arc(a,b,2,0,7);ctx.fill();ctx.strokeText(name,a,b-6);ctx.fillText(name,a,b-6);placed.push([a,b-6,27,10]);
  }
  ctx.restore();
 }
 if(groundLines.length)labelIsobars(ctx,groundLines,placed,true);
 // The frame and vertical ruler provide depth cues without horizontal slices.
 if(dz*cp>45){
  const [x,y]=base.reduce((a,b)=>a[0]>b[0]?a:b);
  ink.save();ink.font='12px Arial';ink.textBaseline='middle';
  const steps=clamp(Math.floor(dz*cp/53),1,5);
  for(let i=0;i<=steps;i++){
   const h=y-dz*cp*i/steps,value=lower+(upper-lower)*i/steps;
   const z=Math.round(value*1000),texts=[km(z),'/ '+feet(z)];
   ink.strokeStyle='#86c7e3af';ink.beginPath();ink.moveTo(x,h);ink.lineTo(x+7,h);ink.stroke();
   ink.lineWidth=3;ink.strokeStyle='#051223';ink.fillStyle='#d5ebfe';
   const left=x+14+ink.measureText(texts[1]).width>(compact?W-3:W-270);
   ink.textAlign=left?'right':'left';
   for(let k=0;k<2;k++){
    const px=x+(left?-5:11),py=h+(k?8:-6);
    ink.font=k?'11px Arial':'12px Arial';ink.fillStyle=k?'#9db7cd':'#d5ebfe';
    ink.strokeText(texts[k],px,py);ink.fillText(texts[k],px,py);
   }ink.lineWidth=1;
  }
  ink.restore();
 }
 syncProbeControls();
}
function spawn(p,initial=false){
 for(let n=0;n<12;n++){
  p.x=wrap(areaX+(Math.random()-.5)*span);p.y=areaY+(Math.random()-.5)*range;
  p.z=1000*(lower+(upper-lower)*Math.random());
  if(volumeWind(p.x,p.y,p.z,uv)){
   p.age=initial?Math.random()*80:0;p.end=100+Math.random()*125;
   p.bright=.62+Math.random()*.38;return true;
  }
 }
 p.age=p.end=0;return false;
}
function initCloud(){
 const count=Math.round(clamp((W*(compact?.72:.65))*H/79,2700,16500)*density);
 volumeParticles=Array.from({length:count},()=>{const p={};spawn(p,true);return p});
}
// Recycle only the points leaving the geographic domain. Translating by a full
// domain width/height puts these into the newly exposed strip during panning.
let priorBox;
function syncDomain(){
 const prev=priorBox;
 priorBox={x:areaX,y:areaY,span,range};
 if(!prev||!volumeParticles.length)return;
 const resized=prev.span!==span;
 if(!resized&&areaX===prev.x&&areaY===prev.y)return;
 for(const p of volumeParticles){
  if(resized){
   p.x=wrap(areaX+wrap(p.x-prev.x)*span/prev.span);
   p.y=areaY+(p.y-prev.y)*range/prev.range;
  }else{
   const a=wrap(p.x-areaX),b=p.y-areaY;
   if(Math.abs(a)<=span*.5&&Math.abs(b)<=range*.5)continue;
   p.x=wrap(p.x-span*Math.round(a/span));p.y-=range*Math.round(b/range);
  }
  if(!volumeWind(p.x,p.y,p.z,uv))spawn(p,true);
 }
}
const cloudColors=[],cloudRGB=[],liftRGB=[];
function prepareCloudColors(){
 if(!liftRGB.length)for(const c of liftLut)liftRGB.push(c.match(/\d+/g).map(v=>v/255));
 for(let i=0;i<40;i++){
  const index=3*Math.min(2000,Math.round((i+.5)/40*maxSpeed*20));
  cloudRGB[i]=[lut[index]/255,lut[index+1]/255,lut[index+2]/255];
  cloudColors[i]='rgb('+lut[index]+','+lut[index+1]+','+lut[index+2]+')';
 }
}
function cloudFrame(dt){
 if(!volumeGL)flow.clearRect(0,0,W,H);
 if(!opts.particles){if(volumeGL)volumeGL.draw(0,1);return}
 const size=clamp(dx/810,.65,1.35);
 // Convert the accelerated display interval to model seconds. A narrow height
 // range slows all three components together, preserving their physical ratio.
 const seconds=.034*size*degreeMetres/lonScale*Math.min(1,Math.sqrt((upper-lower)/8));
 const nx=1000*(upper-lower),drawn=volumeParticles.length;
 const bins=verticalColors?82:40,depthSteps=4;
 const batches=volumeGL?null:new Array(bins*depthSteps);
 const vertices=volumeGL?.begin(drawn);
 let n=0;
 const showLift=opts.vertical||verticalColors,step=seconds*dt;
 for(let i=0;i<drawn;i++){
  const p=volumeParticles[i];
  p.visible=false;
  if(p.age>=p.end||!volumeWind(p.x,p.y,p.z,uv)){
   if(!dt&&p.end>0)continue;
   if(!spawn(p,true))continue;
  }
  const speed=Math.sqrt(uv[0]*uv[0]+uv[1]*uv[1]);
  const wz=showLift?verticalAt(p.x,p.y,p.z):NaN;
  const lift=opts.vertical&&Number.isFinite(wz)?wz:0;
  const east=uv[0]/(degreeMetres*Math.max(.02,Math.cos(p.y*D)));
  const north=uv[1]/degreeMetres;
  const u=east*seconds*lonScale,v=-north*seconds*scale;
  if(dt){
   p.x=wrap(p.x+east*step);p.y+=north*step;p.z+=lift*step;p.age+=dt;
  }
  const x=wrap(p.x-areaX)*lonScale,y=(areaY-p.y)*scale;
  if(Math.abs(x)>dx*.5||Math.abs(y)>dy*.5||p.z<1000*lower||p.z>1000*upper){p.age=p.end;continue}
  const height=((p.z-lower*1000)/nx-.5)*dz;
  const dist=x*sa+y*ca,depth=dist*cp+height*sp;
  const a=ox+x*ca-y*sa,b=oy+dist*sp-height*cp;
  if((!volumeGL&&depth<groundDepth(a,b))||p.z<elevation(p.x,p.y))continue;
  p.depth=depth;
  p.sx=a;p.sy=b;p.visible=true;p.speed=speed;p.wz=wz;
  const fade=Math.min(1,p.age/10,(p.end-p.age)/12);
  const light=clamp((.57+depth/dx*.94)*p.bright*fade,0,.9999);
  const color=verticalColors?(Number.isFinite(wz)?clamp(Math.round(wz/liftLimit*40)+40,0,80):81):Math.min(39,speed/maxSpeed*40|0);
  if(vertices){
   const rgb=verticalColors?liftRGB[color]:cloudRGB[color];
   vertices[n++]=wrap(p.x-areaX);vertices[n++]=areaY-p.y;vertices[n++]=height/dz;
   vertices[n++]=east*seconds*7.7;vertices[n++]=-north*seconds*7.7;
   vertices[n++]=lift*seconds*7.7/nx;
   vertices[n++]=rgb[0];vertices[n++]=rgb[1];vertices[n++]=rgb[2];vertices[n++]=light;
   continue;
  }
  const key=(light*depthSteps|0)*bins+color;
  const group=batches[key]??=[new Path2D(),new Path2D()];
  const ax=(u*ca-v*sa)*7.7,ay=((u*sa+v*ca)*sp-lift*seconds*dz/nx*cp)*7.7;
  let tail=Math.min(1,36/(Math.sqrt(ax*ax+ay*ay)||1));
  const backDepth=((u*sa+v*ca)*cp+lift*seconds*dz/nx*sp)*7.7;
  for(let k=1;k<=4;k++){
   const t=tail*k/4;
   if(depth-t*backDepth<groundDepth(a-ax*t,b-ay*t)){tail*=.25*(k-1);break}
  }
  group[0].moveTo(a-ax*tail,b-ay*tail);group[0].lineTo(a+.04,b);
  group[1].moveTo(a-ax*tail*.24,b-ay*tail*.24);group[1].lineTo(a+.03,b);
 }
 if(volumeGL){volumeGL.draw(n/10,size);return}
 flow.save();flow.lineCap='round';
 flow.globalCompositeOperation='lighter';
 for(let i=0;i<batches.length;i++){
  if(!batches[i])continue;
  const d=Math.floor(i/bins);
  flow.strokeStyle=verticalColors?liftLut[i%bins]:cloudColors[i%bins];
  flow.globalAlpha=.165+.091*d;flow.lineWidth=size*(.72+.26*d);flow.stroke(batches[i][0]);
  flow.globalAlpha=.41+.168*d;flow.lineWidth=size*(1.07+.39*d);flow.stroke(batches[i][1]);
 }
 flow.restore();
}
// If a click misses both the particles and the floor, intersect the
// orthographic viewing ray with the box. Use the midpoint of the visible
// segment as an initial depth, including in a perfectly side-on view.
function pickVolumeMidpoint(x,y){
 const a=x-ox,b=y-oy;
 let near=-Infinity,far=Infinity;
 for(const [origin,slope,extent] of [
  [a*ca+b*sp*sa,cp*sa,dx/2],
  [-a*sa+b*sp*ca,cp*ca,dy/2],
  [-b*cp,sp,dz/2]
 ]){
  if(Math.abs(slope)<1e-9){
   if(Math.abs(origin)>extent)return null;
   continue;
  }
  const t0=(-extent-origin)/slope,t1=(extent-origin)/slope;
  near=Math.max(near,Math.min(t0,t1));
  far=Math.min(far,Math.max(t0,t1));
  if(near>far)return null;
 }
 const t=(near+far)/2,dist=b*sp+t*cp,h=-b*cp+t*sp;
 return [wrap(areaX+(a*ca+dist*sa)/lonScale),areaY-(-a*sa+dist*ca)/scale,
         1000*clamp(lower+(.5+h/dz)*(upper-lower),lower,upper)];
}
function pickCloud(x,y){
 let hit=null,best=compact?144:64;
 if(opts.particles)for(const p of volumeParticles){
  if(!p.visible)continue;
  const d=(p.sx-x)**2+(p.sy-y)**2;
  if(d<best&&(!volumeGL||p.depth>=meshDepth(p.sx,p.sy))){best=d;hit=p}
 }
 selected=hit?[hit.x,hit.y]:groundPick(x,y);
 selectedZ=hit?hit.z:null;
 if(!hit&&selected)level=0;
 if(!selected){
  const point=pickVolumeMidpoint(x,y);
  if(point){selected=point.slice(0,2);selectedZ=point[2]}
 }
 probe();refresh();
}
function setBand(low,high){
 lower=low;upper=high;
 $('lower').value=low;$('upper').value=high;
 $('lowerText').textContent=heightText(1000*low);$('upperText').textContent=heightText(1000*high);
 document.querySelectorAll('[data-band]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.band===low+','+high));
 if(selectedZ!==null)selectedZ=clamp(selectedZ,low*1000,high*1000);
 colors();probe();refresh(true);
}
function initCloudUI(){
 initVolumeData();
 $('plateau').onclick=plateauView;
 $('heightScale').oninput=()=>refresh();
 $('fitHeight').onclick=()=>{$('heightScale').value=100;refresh()};
 $('byWind').onclick=()=>setLiftColor(false);
 $('byLift').onclick=()=>setLiftColor(true);
 $('lower').oninput=e=>setBand(Math.min(+e.target.value,upper-1),upper);
 $('upper').oninput=e=>setBand(lower,Math.max(+e.target.value,lower+1));
 document.querySelectorAll('[data-band]').forEach(b=>b.onclick=()=>setBand(...b.dataset.band.split(',').map(Number)));
 $('density').oninput=e=>{density=+e.target.value/100;$('densityText').textContent=e.target.value+'%';refresh(true)};
 for(const [id,p,a] of [['oblique',21,-17],['side',0,0],['topView',90,0]]){
  $(id).onclick=()=>{pitch=p;yaw=a;refresh()};
 }
 setBand(0,50);
}
