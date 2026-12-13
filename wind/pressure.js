// Connect marching-squares crossings by grid edge, including the 0° seam.
function contours(f){
 if(f.lines)return f.lines;
 const buckets=new Map(),step=f.interval,p=f.p,w=360*f.factor;
 for(let j=0;j<w/2;j++)for(let i=0;i<w;i++){
  const a=j*w+i,b=i===w-1?a-w+1:a+1;
  const min=Math.min(p[a],p[b],p[b+w],p[a+w]);
  if(min<0)continue;
  const low=Math.ceil(min/f.sc/step),high=Math.floor(Math.max(p[a],p[b],p[b+w],p[a+w])/f.sc/step);
  if(low>high)continue;
  const z=[p[a],p[b],p[b+w],p[a+w]];
  for(let h=low;h<=high;h++){
   const v=h*step*f.sc,edges=[];
   if(!buckets.has(h))buckets.set(h,new Map());
   const nodes=buckets.get(h);
   for(let k=0;k<4;k++){
    const m=(k+1)%4;
    if((z[k]<v)===(z[m]<v))continue;
    const key=[a,b+p.length,a+w,a+p.length][k];
    if(!nodes.has(key)){
     const t=(v-z[k])/(z[m]-z[k]);
     nodes.set(key,{x:(i+[t,1,1-t,0][k])/f.factor,y:90-(j+[0,t,1,1-t][k])/f.factor,links:[]});
    }
    edges.push(nodes.get(key));
   }
   if(edges.length===4 && (z[0]-v)*(z[2]-v)<(z[1]-v)*(z[3]-v))edges.unshift(edges.pop());
   for(let k=0;k<edges.length;k+=2){
    edges[k].links.push(edges[k+1]);edges[k+1].links.push(edges[k]);
   }
  }
 }
 const result=[];
 for(const [h,nodes] of buckets){
  // Walk open paths before rings, preserving independent components at the same value.
  for(const degree of [1,2])for(const start of nodes.values()){
   if(start.done||start.links.length!==degree)continue;
   let n=start,pts=[];
   while(n&&!n.done){
    pts.push([n.x,n.y]);n.done=true;
    n=n.links.find(q=>!q.done)||n.links.find(q=>q===start);
   }
   if(n===start&&pts.length>2)pts.push(pts[0]);
   if(pts.length>1){
    const smooth=[pts[0]];
    for(let i=1;i<pts.length;i++){
     const a=pts[i-1],b=pts[i],dx=wrap(b[0]-a[0]),dy=b[1]-a[1];
     smooth.push([a[0]+dx*.21,a[1]+dy*.21],[b[0]-dx*.21,b[1]-dy*.21]);
    }
    smooth.push(pts.at(-1));
    result.push({value:+(h*step).toFixed(3),pts:smooth});
   }
  }
 }
 return f.lines=result;
}

let visibleCurves=[],pressureLabels=[];
const hi=document.getElementById('highlight').getContext('2d');
function clearHighlight(){
 hi.clearRect(0,0,W,H);$('pressureTip').hidden=true;
}
function pressureHover(x,y){
 clearHighlight();
 if(mode||fast||!opts.pressure)return;
 let best=7*7,hit=null;
 for(const line of visibleCurves){
  const pts=line.points;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=b.x-a.x,dy=b.y-a.y;
   const t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
   const d=(x-a.x-t*dx)**2+(y-a.y-t*dy)**2;
   if(d<best){best=d;hit=line}
  }
 }
 if(!hit)return;
 hi.lineJoin='round';hi.lineWidth=7;hi.strokeStyle='#091a31dc';hi.stroke(hit.path);
 hi.lineWidth=5.5;hi.strokeStyle='#ffe67d';hi.stroke(hit.path);
 const tip=$('pressureTip');tip.hidden=false;tip.textContent=hit.value+' hPa';
 tip.style.left=clamp(x+13,6,W-104)+'px';tip.style.top=Math.max(5,y-42)+'px';
}
// Keep only continuous runs inside the current 3D domain. Reuse their
// geographic coordinates on rotation, but project and label each frame.
function terrainContours(f){
 const mesh=ground.mesh;
 if(mesh.contours)return mesh.contours;
 const runs=[];
 for(const {pts,value} of contours(f)){
  let run;
  for(const p of pts){
   if(Math.abs(p[1]-areaY)>range/2||Math.abs(wrap(p[0]-areaX))>span/2){
    run=null;continue;
   }
   if(!run){run=[];runs.push({value,pts:run})}
   run.push(p);
  }
 }
 return mesh.contours=runs;
}
function pressurePaths(g,f,pr,base=false){
 const paths=[],combined=new Path2D();
 for(const {pts,value} of (base?terrainContours(f):contours(f))){
  let line;
  for(const point of pts){
   const [x,y,z]=pr(point[0],point[1]);
   if(z<=0||x< -40||x>W+40||y< -40||y>H+40){line=null;continue}
   if(!line){
    line={points:[{x,y,s:0}],value,path:new Path2D(),len:0};
    paths.push(line);line.path.moveTo(x,y);
   }else{
    const a=line.points.at(-1),d=Math.hypot(x-a.x,y-a.y);
    if(d<.05)continue;
    line.len+=d;line.points.push({x,y,s:line.len});line.path.lineTo(x,y);
   }
  }
 }
 const kept=paths.filter(l=>l.len>(base?6:3));
 for(const l of kept)combined.addPath(l.path);
 g.save();g.lineCap='round';g.lineJoin='round';
 g.strokeStyle=base?'#000d20ca':'#02152ad9';g.lineWidth=base?2.6:3.35;g.stroke(combined);
 g.strokeStyle=base?'#adceddb3':'#fff9df';g.lineWidth=base?1:1.55;g.stroke(combined);
 g.restore();
 return kept;
}
function pointAt(l,s){
 let lo=0,hi=l.points.length-1;
 while(hi-lo>1){const m=(hi+lo)>>1;if(l.points[m].s<s)lo=m;else hi=m}
 const a=l.points[lo],b=l.points[hi],t=clamp((s-a.s)/(b.s-a.s),0,1);
 return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
}
function labelIsobars(g,curves,occupied,base=false){
 const obstacles=[...document.querySelectorAll('header, nav, aside, .tools, .legend, footer, #probe, #mobile')].map(el=>el.getBoundingClientRect()).filter(b=>b.width);
 const labels=[],step=base?285:compact?160:zoom<1.6?230:180;
 g.save();g.font='bold '+(base?11:compact?12:13)+'px Arial';g.textBaseline='middle';g.textAlign='center';
 // Seek a straight segment near each target arc length. Reserve spaces for cities and controls.
 const candidates=[];
 for(const l of curves){
  if(l.len<34)continue;
  const count=Math.max(1,Math.round(l.len/step)),delta=l.len/count;
  for(let i=0;i<count;i++)candidates.push({l,s:(i+.5)*delta,delta,priority:Math.abs(i-(count-1)/2)/count});
 }
 candidates.sort((a,b)=>a.priority-b.priority||b.l.len-a.l.len);
 for(const {l,s,delta} of candidates){
  const w=g.measureText(l.value).width+9;
  let best=null,score=-Infinity;
  for(const offset of [0,-.1,.1,-.2,.2,-.3,.3,-.4,.4]){
   const at=s+delta*offset;
   if(at<w*.45||at>l.len-w*.45)continue;
   const {x,y}=pointAt(l,at),a=pointAt(l,at-w*.46),b=pointAt(l,at+w*.46);
   const length=Math.hypot(b.y-a.y,b.x-a.x);
   if(length<w*.71||x<24||x>W-24||y<20||y>H-20)continue;
   if(!base&&Math.hypot(x-cx,y-cy)>R-14)continue;
   let ang=Math.atan2(b.y-a.y,b.x-a.x);
   if(ang>Math.PI/2)ang-=Math.PI;if(ang< -Math.PI/2)ang+=Math.PI;
   const hw=Math.cos(ang)*w*.5+Math.abs(Math.sin(ang))*10+3,hh=Math.abs(Math.sin(ang))*w*.5+10;
   if(obstacles.some(r=>x+hw>r.left&&x-hw<r.right&&y+hh>r.top&&y-hh<r.bottom))continue;
   if(occupied.some(o=>Math.abs(o[0]-x)<o[2]+hw&&Math.abs(o[1]-y)<o[3]+hh))continue;
   if(labels.some(o=>Math.hypot(o.x-x,o.y-y)<(o.l===l?step*.57:base?91:zoom<1.6?62:48)))continue;
   const quality=length/w-.13*Math.abs(ang)-.42*Math.abs(offset);
   if(quality>score){best={x,y,w,ang,l};score=quality}
  }
  if(best)labels.push(best);
 }
 for(const {x,y,w,ang,l} of labels){
  g.save();g.translate(x,y);g.rotate(ang);
  g.beginPath();g.roundRect(-w/2,-9,w,18,5);g.fillStyle='#071b32f0';g.fill();
  g.strokeStyle='#fff9df85';g.lineWidth=.85;g.stroke();
  g.fillStyle='#fffbe8';g.fillText(l.value,0,.8);g.restore();
 }
 g.restore();return labels;
}
