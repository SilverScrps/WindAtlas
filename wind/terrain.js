'use strict';
// Use the active GFS orography for all views, with a periodic longitude seam.
function elevation(x,y){
 const r=activeLow?4:1,w=360*r;
 x=(x-360*Math.floor(x/360))*r;
 y=clamp((90-y)*r,0,w/2);
 const i=Math.floor(x),j=Math.min(w/2-1,Math.floor(y)),a=j*w+i,b=i===w-1?a-w+1:a+1;
 const u=x-i,v=y-j;
 return (1-v)*((1-u)*terrain[a]+u*terrain[b])+v*((1-u)*terrain[a+w]+u*terrain[b+w]);
}
function floorHeight(x,y){
 return clamp(elevation(x,y),lower*1000,upper*1000);
}
const landColors=[[0,24,66,73],[500,35,88,89],[1500,69,112,115],[3000,113,134,147],[4500,146,169,188],[5700,206,227,237]];
function landTint(z){
 let k=1;
 while(k<landColors.length-1&&z>landColors[k][0])k++;
 const a=landColors[k-1],b=landColors[k],t=clamp((z-a[0])/(b[0]-a[0]),0,1);
 return [1,2,3].map(i=>a[i]+t*(b[i]-a[i]));
}
// Depth increases toward the viewer. The software renderer also keeps its depth pixels.
const ground={};
function groundDepth(x,y){
 if(volumeGL)return meshDepth(x,y);
 const i=Math.floor(x*ground.r)-ground.left,j=Math.floor(y*ground.r)-ground.top;
 return i>=0&&j>=0&&i<ground.w&&j<ground.h?ground.depth[j*ground.w+i]:-Infinity;
}
function groundPick(x,y){
 const t=groundDepth(x,y);
 if(!Number.isFinite(t))return null;
 const a=x-ox,dist=(y-oy)*sp+t*cp;
 return [wrap(areaX+clamp((a*ca+dist*sa)/lonScale,-span/2,span/2)),
         areaY-clamp((-a*sa+dist*ca)/scale,-range/2,range/2)];
}
function groundTriangle(a,b,c){
 const {w,h,depth,image}=ground,buf=image.data;
 const ax=a[0],ay=a[1],bx=b[0]-ax,by=b[1]-ay,cx=c[0]-ax,cy=c[1]-ay;
 const det=bx*cy-cx*by;
 if(Math.abs(det)<1e-7)return;
 const x0=Math.max(0,Math.ceil(Math.min(ax,b[0],c[0]))),x1=Math.min(w-1,Math.floor(Math.max(ax,b[0],c[0])));
 const y0=Math.max(0,Math.ceil(Math.min(ay,b[1],c[1]))),y1=Math.min(h-1,Math.floor(Math.max(ay,b[1],c[1])));
 const du=cy/det,dv=-by/det;
 for(let y=y0;y<=y1;y++){
  let u=(x0-ax)*du-(y-ay)*cx/det,v=(x0-ax)*dv+(y-ay)*bx/det;
  for(let x=x0,n=y*w+x;x<=x1;x++,n++,u+=du,v+=dv){
   const t=1-u-v;
   if(t< -1e-8||u< -1e-8||v< -1e-8)continue;
   const d=t*a[2]+u*b[2]+v*c[2];
   if(d<depth[n])continue;
   depth[n]=d;
   const p=n*4;
   buf[p]=t*a[3]+u*b[3]+v*c[3];
   buf[p+1]=t*a[4]+u*b[4]+v*c[4];
   buf[p+2]=t*a[5]+u*b[5]+v*c[5];
   buf[p+3]=255;
  }
 }
}
// Build once per geographical window. Positions use local degrees and a
// normalized height, so rotations and height scaling only change uniforms.
function terrainMesh(){
 const step=activeLow?((span<60||volumeGL) ? .25 : .5):(span<32?.25:span<60?.5:1);
 const key=[areaX,areaY,span,lower,upper,step].join();
 if(ground.mesh?.key===key)return ground.mesh;
 function grid(start,end){
  const points=[start];
  for(let i=(Math.floor(start/step)+1)*step;i<end;i+=step)points.push(i);
  points.push(end);return points;
 }
 const xs=grid(areaX-span/2,areaX+span/2),ys=grid(areaY-range/2,areaY+range/2);
 const cols=xs.length,rows=ys.length;
 const vertices=new Float32Array(6*(rows*cols+2*(rows+cols)));
 const faces=new Uint32Array(6*((rows-1)*(cols-1)+2*(rows+cols-2)));
 let count=0,offset=0;
 function quad(a,b,c,d){
  faces[offset++]=a;faces[offset++]=b;faces[offset++]=c;
  faces[offset++]=a;faces[offset++]=c;faces[offset++]=d;
 }
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=xs[i],y=ys[j],z=elevation(x,y);
  const sea=z<30&&relief[4*(clamp(Math.floor((90-y)*12),0,2159)*4320+Math.floor((wrap(x)+180)*12))]<55;
  const rgb=sea?[9,34,60]:landTint(z);
  const delta=activeLow?.25:.5;
  const east=(elevation(x+delta,y)-elevation(x-delta,y))/Math.max(.35,Math.cos(y*D));
  const north=elevation(x,y+delta)-elevation(x,y-delta);
  const light=sea?1:clamp(1+(east-north)/2200,.46,1.42);
  const v=count++,k=v*6;
  vertices[k]=x-areaX;vertices[k+1]=areaY-y;
  vertices[k+2]=clamp((z*.001-lower)/(upper-lower),0,1)-.5;
  for(let m=0;m<3;m++)vertices[k+3+m]=Math.min(255,rgb[m]*light);
  if(i&&j)quad(v-cols-1,v-cols,v,v-1);
 }
 function skirt(first,n,stride){
  for(let i=0;i<n;i++){
   const v=first+i*stride,w=count++;
   vertices.set([vertices[v*6],vertices[v*6+1],-.5,8,24,40],6*w);
   if(i)quad(v-stride,v,w,w-1);
  }
 }
 skirt(0,cols,1);skirt((rows-1)*cols,cols,1);
 skirt(0,rows,cols);skirt(cols-1,rows,cols);
 return ground.mesh={key,vertices,faces};
}
// Only pick on a click. Intersect the camera ray with the actual mesh, so
// this operation never requires a synchronous GPU depth read.
function meshDepth(x,y){
 const {vertices,faces}=ground.mesh;
 const projected=new Float32Array(vertices.length/2);
 for(let i=0;i<vertices.length;i+=6){
  const u=vertices[i]*lonScale,v=vertices[i+1]*scale,h=vertices[i+2]*dz;
  const dist=u*sa+v*ca,k=i/2;
  projected[k]=ox+u*ca-v*sa-x;
  projected[k+1]=oy+dist*sp-h*cp-y;
  projected[k+2]=dist*cp+h*sp;
 }
 let nearest=-Infinity;
 for(let i=0;i<faces.length;i+=3){
  const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3;
  const ax=projected[a],bx=projected[b],cx=projected[c];
  if(Math.min(ax,bx,cx)>0||Math.max(ax,bx,cx)<0)continue;
  const ay=projected[a+1],by=projected[b+1],cy=projected[c+1];
  if(Math.min(ay,by,cy)>0||Math.max(ay,by,cy)<0)continue;
  const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
  if(Math.abs(det)<1e-9)continue;
  const u=(cx*ay-ax*cy)/det,v=(ax*by-bx*ay)/det,t=1-u-v;
  if(t>=-1e-6&&u>=-1e-6&&v>=-1e-6)nearest=Math.max(nearest,t*projected[a+2]+u*projected[b+2]+v*projected[c+2]);
 }
 return nearest;
}
// Approximate visibility for the thin 2D map annotations only. Terrain and
// particle fragments use the WebGL depth test, including partial trails.
function labelVisible(x,y,z){
 if(cp<.001||sp<.001||z>=ground.maxHeight)return true;
 const travel=.5*Math.min(lonScale,scale);
 const rise=travel*sp/cp*1000*(upper-lower)/dz;
 const east=travel*sa/lonScale,north=-travel*ca/scale;
 const limit=Math.min(ground.maxHeight,upper*1000);
 for(let h=z+rise+60;h<limit;h+=rise){
  x+=east;y+=north;
  if(Math.abs(wrap(x-areaX))>span/2||Math.abs(y-areaY)>range/2)break;
  if(elevation(x,y)>h)return false;
 }
 return true;
}
function paintTerrain(){
 const {vertices,faces}=terrainMesh();
 if(volumeGL)return;
 const r=dpr,hw=(Math.abs(ca)*dx+Math.abs(sa)*dy)/2,hh=((Math.abs(sa)*dx+Math.abs(ca)*dy)*sp+dz*cp)/2;
 const left=Math.floor((ox-hw)*r)-1,top=Math.floor((oy-hh)*r)-1;
 // Pool similarly sized software frame buffers while rotating.
 const w=Math.ceil((2*hw*r+3)/64)*64,h=Math.ceil((2*hh*r+3)/64)*64;
 Object.assign(ground,{r,left,top,w,h});
 if(ground.image?.width!==w||ground.image.height!==h){
  ground.image=ctx.createImageData(w,h);
  ground.depth=new Float32Array(w*h);
 }else ground.image.data.fill(0);
 ground.depth.fill(-Infinity);
 const points=[];
 for(let i=0;i<vertices.length;i+=6){
  const [x,y,d]=volPoint(vertices[i]*lonScale,vertices[i+1]*scale,vertices[i+2]*dz);
  points.push([x*r-left-.5,y*r-top-.5,d,vertices[i+3],vertices[i+4],vertices[i+5]]);
 }
 for(let i=0;i<faces.length;i+=3)groundTriangle(points[faces[i]],points[faces[i+1]],points[faces[i+2]]);
 ctx.putImageData(ground.image,left,top);
}
function onTerrain(x,y){
 if(Math.abs(wrap(x-areaX))>span/2||Math.abs(y-areaY)>range/2)return [0,0,0];
 const z=floorHeight(x,y),p=volGeo(x,y,z);
 if(volumeGL){p[2]=labelVisible(x,y,z)?1:0;return p}
 p[2]=p[2]+Math.max(3,lonScale*.38)>=groundDepth(p[0],p[1])?1:0;
 return p;
}
function plateauView(){
 $('heightScale').value=100;selected=null;selectedZ=null;lon=91;lat=31;stackZoom=2.1;pitch=24;yaw=-19;
 setBand(0,16);
 document.querySelector('aside').classList.remove('open');
}
