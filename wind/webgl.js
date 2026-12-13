'use strict';
// One indexed terrain draw and one instanced draw for the tracer cloud.
// Keep the pickable particle state on the CPU, without frame-buffer readbacks.
let volumeGL=null;
const viewShader=`
uniform vec2 viewport,center;
uniform vec3 scale;
uniform vec4 angle;
vec3 projectVolume(vec3 point){
 vec3 p=point*scale;
 float a=p.x*angle.x-p.y*angle.y;
 float b=p.x*angle.y+p.y*angle.x;
 return vec3(a,b*angle.z-p.z*angle.w,b*angle.w+p.z*angle.z);
}
vec4 clipPosition(vec3 v){
 return vec4((v.xy+center)*vec2(2.,-2.)/viewport+vec2(-1.,1.),-v.z/(viewport.x+viewport.y),1.);
}`;
const meshVS=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 rgb;
out vec3 color;
${viewShader}
void main(){
 gl_Position=clipPosition(projectVolume(pos));
 color=rgb/255.;
}`;
const meshFS=`#version 300 es
precision highp float;
in vec3 color;
out vec4 result;
void main(){result=vec4(color,1.);}`;
const streakVS=`#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 drift;
layout(location=2) in vec4 tint;
uniform float lineSize;
out vec2 local;
flat out float spanPx;
flat out vec4 color;
${viewShader}
void main(){
 vec3 head=projectVolume(pos);
 vec3 v=projectVolume(drift);
 float len=length(v.xy);
 vec2 dir=len>0.0001?v.xy/len:vec2(1.,0.);
 spanPx=clamp(len,0.65,36.);
 float side=(gl_VertexID%2==0?-1.:1.)*lineSize*1.9;
 float back=gl_VertexID<2?-lineSize*1.4:spanPx+lineSize*1.4;
 vec2 xy=head.xy-dir*back+vec2(-dir.y,dir.x)*side;
 float z=head.z-v.z*clamp(back/max(len,0.001),0.,1.);
 gl_Position=clipPosition(vec3(xy,z));
 local=vec2(back,side);
 color=tint;
}`;
const streakFS=`#version 300 es
precision highp float;
in vec2 local;
flat in float spanPx;
flat in vec4 color;
uniform float lineSize;
out vec4 result;
void main(){
 float tip=1.-smoothstep(.12,.46,local.x/spanPx);
 float edge=length(vec2(max(max(-local.x,local.x-spanPx),0.),local.y));
 float radius=lineSize*(.46+.35*color.a+.32*tip);
 float mask=1.-smoothstep(radius-.45,radius+.45,edge);
 float alpha=mask*(.14+.38*color.a+tip*(.22+.48*color.a));
 result=vec4(color.rgb*alpha,alpha);
}`;

// Draw the globe directly at display resolution. Sample the four model
// corners before taking the vector length, just like the inspector.
const globeVS=`#version 300 es
void main(){
 vec2 corner=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(corner,0.,1.);
}`;
const globeFS=`#version 300 es
precision highp float;
precision highp isampler2D;
uniform isampler2D wind;
uniform sampler2D shades,palette;
uniform vec3 camera;
uniform vec3 globe;
uniform vec2 screen;
out vec4 result;
void main(){
 vec2 pos=(gl_FragCoord.xy*screen-globe.xy)/globe.z;
 float r=dot(pos,pos);
 if(r>1.)discard;
 float depth=sqrt(max(0.,1.-r));
 float longitude=camera.x+degrees(atan(pos.x,depth*camera.z-pos.y*camera.y));
 float latitude=degrees(asin(clamp(pos.y*camera.z+depth*camera.y,-1.,1.)));
 int width=textureSize(wind,0).x;
 vec2 grid=vec2(mod(longitude,360.),clamp(90.-latitude,0.,179.99998))*(float(width)/360.);
 ivec2 a=ivec2(grid),b=ivec2((a.x+1)%width,a.y);
 vec2 t=fract(grid);
 vec2 nw=vec2(texelFetch(wind,a,0).rg),ne=vec2(texelFetch(wind,b,0).rg);
 vec2 sw=vec2(texelFetch(wind,a+ivec2(0,1),0).rg),se=vec2(texelFetch(wind,b+ivec2(0,1),0).rg);
 bool valid=min(min(nw.x,ne.x),min(sw.x,se.x))>-32768.;
 float speed=length(mix(mix(nw,ne,t.x),mix(sw,se,t.x),t.y))*.1;
 vec3 rgb=valid?texelFetch(palette,ivec2(min(int(speed*20.),2000),0),0).rgb:vec3(47.,58.,76.)/255.;
 float th=texture(shades,vec2(fract(longitude/360.+.5),grid.y*2./float(width))).r*255.;
 float lighting=(.74+.23*depth)*(th>55.?1.:.89);
 float detail=th>55.?((th-160.)*.28+6.)/255.:0.;
 float edge=pow(1.-depth,3.);
 result=vec4((rgb*lighting+detail)*(1.-edge*.55)+vec3(80.,180.,255.)*edge*.85/255.,1.);
}`;

function createVolumeRenderer(gl){
 function program(vs,fs){
  const p=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(p,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const result={p};
  for(const k of ['viewport','center','scale','angle','lineSize'])result[k]=gl.getUniformLocation(p,k);
  return result;
 }
 function layout(attributes,divisor){
  const vao=gl.createVertexArray(),buffer=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  const stride=attributes.reduce((a,b)=>a+b)*4;
  let offset=0;
  attributes.forEach((n,i)=>{
   gl.enableVertexAttribArray(i);
   gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,offset);
   gl.vertexAttribDivisor(i,divisor);
   offset+=4*n;
  });
  return {vao,buffer};
 }
 const meshProgram=program(meshVS,meshFS),trailProgram=program(streakVS,streakFS);
 const mesh=layout([3,3],0),indices=gl.createBuffer();
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
 const trail=layout([3,3,4],1);
 let uploaded=null,instances=new Float32Array(0);
 function camera(prog){
  gl.useProgram(prog.p);
  gl.uniform2f(prog.viewport,W,H);
  gl.uniform2f(prog.center,ox,oy);
  gl.uniform3f(prog.scale,lonScale,scale,dz);
  gl.uniform4f(prog.angle,ca,sa,sp,cp);
 }
 function begin(count){
  if(instances.length<count*10){
   instances=new Float32Array(count*10);
   gl.bindBuffer(gl.ARRAY_BUFFER,trail.buffer);
   gl.bufferData(gl.ARRAY_BUFFER,instances.byteLength,gl.STREAM_DRAW);
  }
  return instances;
 }
 function draw(n,size){
  const surface=ground.mesh;
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.bindVertexArray(mesh.vao);
  if(uploaded!==surface){
   gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
   gl.bufferData(gl.ARRAY_BUFFER,surface.vertices,gl.STATIC_DRAW);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,surface.faces,gl.STATIC_DRAW);
   uploaded=surface;
  }
  camera(meshProgram);
  gl.drawElements(gl.TRIANGLES,surface.faces.length,gl.UNSIGNED_INT,0);
  if(!n)return;
  camera(trailProgram);
  gl.uniform1f(trailProgram.lineSize,size);
  gl.bindVertexArray(trail.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,trail.buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,instances,0,n*10);
  gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);
 }
 const globeProgram=program(globeVS,globeFS);
 const location=name=>gl.getUniformLocation(globeProgram.p,name);
 const globeUniforms=['camera','globe','screen'].map(location);
 let wind,cachedField;
 gl.useProgram(globeProgram.p);
 gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
 for(const [i,name] of ['wind','shades','palette'].entries()){
  gl.activeTexture(gl.TEXTURE0+i);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.uniform1i(location(name),i);
  const filter=i===1?gl.LINEAR:gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  if(i===1){
   const step=gl.getParameter(gl.MAX_TEXTURE_SIZE)>=4320?1:3;
   const shade=new Uint8Array(4320*2160/(step*step));
   let n=0;
   for(let y=0;y<2160;y+=step)for(let x=0;x<4320;x+=step)shade[n++]=relief[(y*4320+x)*4];
   gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,4320/step,2160/step,0,gl.RED,gl.UNSIGNED_BYTE,shade);
  }
 }
 function drawGlobe(){
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.clear(gl.COLOR_BUFFER_BIT);gl.bindVertexArray(null);
  gl.useProgram(globeProgram.p);
  if(cachedField!==fields[level]){
   const f=fields[level],size=f.u.length;
   if(wind?.length!==size*2)wind=new Int16Array(size*2);
   for(let i=0;i<size;i++){wind[2*i]=f.u[i];wind[2*i+1]=f.v[i]}
   gl.activeTexture(gl.TEXTURE0);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16I,360*f.factor,180*f.factor+1,0,gl.RG_INTEGER,gl.SHORT,wind);
   gl.activeTexture(gl.TEXTURE2);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,2001,1,0,gl.RGB,gl.UNSIGNED_BYTE,lut);
   cachedField=f;
  }
  gl.uniform3f(globeUniforms[0],lon,sl,cl);
  gl.uniform3f(globeUniforms[1],cx,H-cy,R);
  gl.uniform2f(globeUniforms[2],W/gl.drawingBufferWidth,H/gl.drawingBufferHeight);
  gl.drawArrays(gl.TRIANGLES,0,3);
 }
 return {gl,begin,draw,drawGlobe};
}
function initRenderer(){
 const canvas=$('volumeGL'),choice=$('engine');
 let gl=null,renderer=null,software=false;
 function status(){
  const automatic=choice.value==='auto';
  const useGL=choice.value==='gl'||(automatic&&!software);
  if(useGL&&gl&&!renderer){
   try{renderer=createVolumeRenderer(gl)}
   catch(error){
    console.warn('WebGL 2 初始化失败，已切换至 Canvas 2D',error);
    gl=null;choice.value='auto';
   }
  }
  volumeGL=useGL?renderer:null;
  canvas.hidden=!volumeGL;
  const label=volumeGL?'WebGL 2':'Canvas 2D';
  choice.options[0].textContent='自动 · '+(gl&&!software?'WebGL 2':'Canvas 2D');
  choice.options[1].disabled=!gl;
  choice.title='当前渲染方式：'+label;
  refresh();
 }
 function connect(){
  try{
   gl=canvas.getContext('webgl2',{depth:true,alpha:true,antialias:false,powerPreference:'high-performance'});
   if(gl){
    // Avoid running the GPU pipeline on a software-only WebGL driver.
    // The driver name is used locally only, never stored or transmitted.
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    software=ext&&/SwiftShader|llvmpipe|softpipe|Software Rasterizer|Microsoft Basic Render/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
   }
  }catch(error){console.warn('WebGL 2 初始化失败，已切换至 Canvas 2D',error)}
  status();
 }
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();renderer=null;gl=null;
  choice.value='auto';status();
 });
 canvas.addEventListener('webglcontextrestored',connect);
 choice.onchange=status;
 connect();
}
