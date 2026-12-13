"""Offline browser regression checks. Run after build.py with Playwright and Chromium."""
import functools
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import threading
from playwright.sync_api import sync_playwright

def check(browser):
    page=browser.new_page(viewport={'width':1366,'height':810})
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.set_default_timeout(30000)
    page.goto(f'http://127.0.0.1:{server.server_port}/WindAtlas.html')
    page.wait_for_function('ready && clock>0 && !!activeLow')
    page.context.set_offline(True)
    run=page.evaluate
    def rendered():
        page.wait_for_function('!dirty && !fast')
    page.click('#play')
    assert run('''()=>{
      if(fields[0].u.length!==1440*721||fields[6].u.length!==360*181)return false;
      const a=[0,0,0],b=[0,0,0],c=[0,0,0];
      if(meta.time==='2026-12-12T12:00:00Z'){
        // Independent samples from the NOAA 0.25-degree GRIB inventory.
        if(elevation(86.75,27.75)!==4436||elevation(114.25,30.5)!==29)return false;
        if(!sample(fields[0],114.25,30.5,a)||Math.abs(a[0]+1.2)>1e-6||a[2]!==1026.3)return false;
        if(Math.abs(verticalAt(114.25,30.5,7407)-.2339001)>.00006)return false;
      }
      for(const [x,y] of [[114.25,30.5],[86.75,27.75],[-.03,35],[179.98,-6]]){
        for(const z of [8000,9000,9500,10000]){
          if(!gridWind(lowGrid,x,y,z,a)||!gridWind(coarseGrid,x,y,z,b)||!volumeWind(x,y,z,c))return false;
          const t=z<=9000?1:z===9500?.5:0;
          if(c.some((v,k)=>Math.abs(v-(a[k]*t+b[k]*(1-t)))>1e-6))return false;
          const w=gridLift(lowGrid,x,y,z)*t+gridLift(coarseGrid,x,y,z)*(1-t);
          if(Math.abs(w-verticalAt(x,y,z))>1e-7)return false;
        }
        for(const z of [9000,10000]){
          volumeWind(x,y,z-.01,a);volumeWind(x,y,z+.01,b);
          if(a.some((v,k)=>Math.abs(v-b[k])>.003)||Math.abs(verticalAt(x,y,z-.01)-verticalAt(x,y,z+.01))>.0001)return false;
        }
      }
      return true;
    }''')
    run('window.high=[0,0,0];volumeWind(114.25,30.5,11000,window.high)')
    page.click('#resolution');rendered()
    assert run('''()=>{const a=[0,0,0];return !activeLow&&terrain.length===N&&volumeWind(114.25,30.5,11000,a)&&a.every((v,i)=>v===window.high[i])}''')
    page.click('#resolution');rendered()
    assert run('!!activeLow&&terrain.length===1440*721')
    print('Native low grid, vector blend, height boundaries and unchanged upper air OK')
    page.mouse.click(621,405)
    base_speed=float(page.inner_text('#readout strong'))
    for name,mult in [('kt',3600/1852),('km/h',3.6),('m/s',1)]:
        page.select_option('#unit',name)
        assert abs(float(page.inner_text('#readout strong'))-base_speed*mult)<.25
    assert '36,089 ft' in page.inner_text('#levels')
    assert 'ft/min' in page.inner_text('.verticalRow')
    page.click('#close')
    run('choose(0);lat=28;lon=114;zoom=4.5')
    rendered()
    assert run('pressureLabels.length>20 && pressureLabels.some(m=>m.l.value===1020)')
    assert run('pressureLabels.every(m=>m.l.points.some((q,i,A)=>{if(!i)return false;const a=A[i-1];return Math.abs(Math.hypot(q.x-m.x,q.y-m.y)+Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(q.x-a.x,q.y-a.y))<.001}))')
    x,y,v=run('''()=>{const m=pressureLabels.find(m=>m.x>350&&m.x<950&&m.y>240&&m.y<550);return [m.x,m.y,m.l.value]}''')
    page.mouse.move(x,y)
    assert page.inner_text('#pressureTip')==f'{v} hPa'
    print('inline labels and hover', run('pressureLabels.length'),v)
    page.click('#pressure');rendered()
    assert run('!visibleCurves.length && !pressureLabels.length')
    page.click('#pressure')
    for i in range(12):
        run('choose('+str(i)+')')
        rendered()
        assert run('visibleCurves.length>0')
    page.click('#reset');page.click('#stack');rendered()
    engine=os.getenv('WIND_RENDERER','auto')
    page.select_option('#engine',engine)
    rendered()
    if engine!='auto':
        assert run('!!volumeGL')==(engine=='gl')
    print('renderer',page.get_attribute('#engine','title'))
    print('particle count',run('volumeParticles.length'))
    assert run('''density===.4 && $('density').value==='40' && $('densityText').textContent==='40%' &&
        volumeParticles.length===Math.round(clamp(W*.65*H/79,2700,16500)*.4)''')
    # Compare actual pixels while paused. Identical camera, even across the drag boundary.
    assert run('''()=>{
      const capture=()=>{
        const pixels=[ctx,ink,flow].map(g=>g.getImageData(0,0,W,H).data);
        if(volumeGL){
          const gl=volumeGL.gl,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,buf=new Uint8Array(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf);
          if(gl.getError()!==gl.NO_ERROR||!buf.some(v=>v))throw Error('No GPU frame');
          pixels.push(buf);
        }
        return pixels;
      };
      fast=true;render();cloudFrame(0);const moving=capture();
      fast=false;render();cloudFrame(0);
      return capture().every((frame,k)=>frame.every((v,j)=>v===moving[k][j]));
    }''')
    print('3D map, labels and particles match during and after dragging')
    assert run('''()=>{
      const n=(90-30)*360+112;
      const key=n*heightCount+18;
      const z=verticalHeights[key],next=verticalHeights[key+1];
      return Math.abs(verticalAt(112,30,z)-verticalWind[key]/10000)<1e-7 &&
        Math.abs(verticalAt(112,30,(z+next)/2)-(verticalWind[key]+verticalWind[key+1])/20000)<1e-7 &&
        !Number.isFinite(verticalAt(91,30,500));
    }''')
    assert run('''()=>{const a=verticalAt(115.5,28.5,11000);
      return Math.abs(a-(verticalAt(115,28,11000)+verticalAt(115,29,11000)+verticalAt(116,28,11000)+verticalAt(116,29,11000))/4)<1e-7}''')
    # Compare midpoints to independently sampled U,V and confirm no below-ground values.
    assert run('''()=>{
      const a=[0,0],b=[0,0],m=[0,0];
      if(volumeWind(91,30,500,m))return false;
      for(const [x,y] of [[115.4,31.3],[179.9,2.6],[-0.01,36.8]]){
        for(let i=6;i<11;i++){
          if(!sample(fields[i],x,y,a)||!sample(fields[i+1],x,y,b))return false;
          if(!volumeWind(x,y,(meta.heights[i]+meta.heights[i+1])/2,m))return false;
          if(m.some((q,j)=>Math.abs(q-(a[j]+b[j])/2)>1e-6))return false;
        }
      }
      return new Set(volumeParticles.map(p=>Math.floor(p.z/1000))).size===50;
    }''')
    run('window.before=volumeParticles.map(p=>[p.x,p.y,p.z]);')
    page.mouse.move(574,390);page.mouse.down();page.mouse.move(658,440,steps=4);page.mouse.up();rendered()
    assert run('pitch!==21 && yaw!==-17 && volumeParticles.every((p,i)=>p.x===before[i][0]&&p.y===before[i][1]&&p.z===before[i][2])')
    for view in ['side','topView','oblique']:
        page.click('#'+view);rendered()
    page.mouse.move(510,365)
    page.mouse.down(button='middle')
    page.mouse.move(590,410,steps=6)
    page.mouse.up(button='middle')
    rendered()
    assert run('lon!==112 && lat!==30 && yaw===-17 && pitch===21 && !selected && !middlePan')
    page.click('#reset');rendered()
    page.click('#byLift');rendered()
    assert run("verticalColors && !$('directions').hidden && opts.vertical")
    page.select_option('#unit','kt')
    assert '0.19' in page.inner_text('#ticks')
    page.click('#byWind');rendered()
    print('vertical motion counts',run('''()=>{
      const points=volumeParticles.map(p=>[p.x,p.y,p.z]);
      const dt=.4,seconds=.034*clamp(dx/810,.65,1.35)*degreeMetres/lonScale*dt;
      cloudFrame(dt);
      let up=0,down=0,missing=0;
      volumeParticles.forEach((p,i)=>{
       if(!p.visible)return;
       const [x,y,z]=points[i],w=verticalAt(x,y,z);
       if(Math.abs(p.z-z-(Number.isFinite(w)?w*seconds:0))>1e-6)throw Error('Vertical advection mismatch');
       if(!Number.isFinite(w))missing++;else if(w>0)up++;else if(w<0)down++;
      });
      if(up<100||down<100)throw Error('Missing updrafts or downdrafts');
      return {up,down,missing};
    }'''))
    page.click('#vertical');rendered()
    # Tracers leaving the box are respawned at a new height with a new lifetime.
    run('window.before=volumeParticles.map(p=>[p.x,p.y,p.z,p.end]);')
    # One numerical step: angular speed corrected for latitude scales with the interpolated wind.
    print('max relative speed error',run('''()=>{
      const dt=.4,factor=.034*clamp(dx/810,.65,1.35),a=[0,0];
      let maxError=0,n=0;cloudFrame(dt);
      volumeParticles.forEach((p,i)=>{
       const [x,y,z]=before[i];if(!p.visible||p.speed<.5||Math.abs(x-p.x)>2)return;
       if(z!==p.z)throw Error('Vertical switch failure');
       const dist=Math.hypot(wrap(p.x-x)*Math.cos(y*D),p.y-y);
       maxError=Math.max(maxError,Math.abs(dist*lonScale/(factor*dt*p.speed)-1));n++;
      });
      if(n<1500||maxError>1e-6)throw Error(n+' particles, error '+maxError);
      return maxError;
    }'''))
    page.click('#vertical');rendered()
    page.click('[data-band="0,16"]');rendered()
    assert '52,493 ft' in page.inner_text('#upperText')
    assert run('volumeParticles.every(p=>p.z<=16000)')
    run("setBand(8.5,12.5)");rendered()
    assert run('volumeParticles.every(p=>p.z>=8500 && p.z<=12500)')
    x,y=run('''()=>{const p=volumeParticles.find(p=>p.visible&&Math.abs(p.sx-ox)<80&&Math.abs(p.sy-oy)<60);return [p.sx,p.sy]}''')
    page.mouse.click(x,y);rendered()
    assert run("selectedZ>=8500 && selectedZ<=12500 && $('readout').innerText.includes('km')")
    # Move the 3D probe in isolation using the field, keyboard, panel and scene.
    def enter(axis,value):
        field=page.locator('#value'+axis)
        field.fill(str(value))
        field.press('Enter')
    assert page.is_visible('#probeControls') and page.is_visible('#dragZ')
    enter('X',114.30)
    enter('Y',30.60)
    enter('Z',11)
    assert run('selected[0]===114.3 && selected[1]===30.6 && selectedZ===11000')
    assert run('''()=>{const w=[0,0,0];volumeWind(...selected,selectedZ,w);
        return $('readout').querySelector('strong').textContent===(Math.hypot(w[0],w[1])*unit).toFixed(1)}''')
    position='[...selected,selectedZ]'
    run("window.tracers=volumeParticles;window.view=[lon,lat,pitch,yaw,stackZoom].join()")
    for i,axis in enumerate('XYZ'):
        initial=run(position)
        knob=page.locator('#drag'+axis+' .axisKnob').bounding_box()
        sx,sy=knob['x']+knob['width']/2,knob['y']+knob['height']/2
        vx,vy=run(f'probeAxes[{i}].vector')
        # Drag along the projected axis, then release outside its original target.
        length=(vx*vx+vy*vy)**.5
        page.mouse.move(sx,sy)
        page.mouse.down()
        page.mouse.move(sx+vx/length*26,sy+vy/length*26,steps=4)
        page.mouse.up()
        after=run(position)
        assert after[i]>initial[i] and all(after[j]==initial[j] for j in range(3) if j!=i),(axis,initial,after)
        assert run("!probeDrag && tracers===volumeParticles && view===[lon,lat,pitch,yaw,stackZoom].join()")
        page.focus('#slide'+axis)
        page.keyboard.press('ArrowLeft')
        assert abs(run(position)[i]-after[i]+(.01 if i!=2 else 10))<1e-6
    page.click('#slideZ',position={'x':14,'y':12})
    assert run('8500<=selectedZ && selectedZ<10000')
    page.click('#topView');rendered()
    assert not page.is_visible('#dragZ') and page.is_visible('#slideZ')
    page.click('#side');rendered()
    assert not page.is_visible('#dragY') and page.is_visible('#slideY')
    page.click('#oblique');rendered()
    run('setBand(0,50)');rendered()
    enter('X',91)
    enter('Y',30)
    enter('Z',.5)
    assert '地形遮挡' in page.inner_text('#readout')
    enter('Z',0)
    assert run("selectedZ===null && level===0 && $('readout').innerText.includes('海平面气压')")
    enter('Z',11)
    run('setBand(12,16)');rendered()
    assert run("selectedZ===12000 && $('slideZ').min==='12' && $('slideZ').max==='16'")
    enter('X',179.9);rendered()
    enter('X',-179.9)
    assert run("selected[0]===-179.9 && Math.abs(+$('slideX').value-180.1)<.001")
    run('lon=5;refresh()');rendered()
    assert page.is_visible('#probeCenter') and not page.is_visible('#dragX')
    page.click('#probeCenter');rendered()
    assert page.is_visible('#dragX') and run('lon===selected[0]')
    page.click('#close');rendered()
    assert not page.is_visible('#probeControls') and not page.is_visible('#dragX')
    print('3D probe controls, axis drags, camera, terrain and date line OK')
    page.click('#reset');page.click('#side');page.click('#particles');rendered()
    x,y=run('[ox,oy]')
    page.mouse.click(x,y);rendered()
    assert run('selected && Math.abs(selectedZ-14000)<1 && Math.abs(selected[1]-areaY)<.1')
    page.click('#close');page.click('#oblique');rendered()
    assert run('''()=>{
      if(pickVolumeMidpoint(0,0))return false;
      for(const point of [[112,30,14000],[80,23,15800],[144,42,12100]]){
        const [x,y]=volGeo(...point),q=pickVolumeMidpoint(x,y);
        if(!q||q[2]<12000||q[2]>16000)return false;
        const [a,b]=volGeo(...q);
        if(Math.hypot(a-x,b-y)>1e-6)return false;
      }
      return true;
    }''')
    page.click('#particles');page.click('#reset');page.click('#play')
    page.set_viewport_size({'width':390,'height':844})
    page.click('#mobile');page.click('[data-band="0,50"]');page.click('#mobile')
    assert run('lower===0 && upper===50')
    rendered()
    run('selected=[114.3,30.6];selectedZ=11000;probe();refresh()');rendered()
    assert run('''()=>{const a=$('axisOrigin').getBoundingClientRect(),b=$('probe').getBoundingClientRect();
                     return a.bottom<b.top && b.bottom<H && !$('probeControls').hidden}''')
    page.click('#globe');rendered()
    assert page.is_visible('#probe') and not page.is_visible('#probeControls') and not page.is_visible('#dragX')
    assert run('mode===0')
    # An independent chart must open on a phone without destroying the globe probe.
    page.click('#sectionOpen')
    assert page.is_visible('#slice') and run("$('slice').scrollWidth<=$('slice').clientWidth+1")
    run('window.heldRoute=route')
    page.click('#sliceResolution')
    assert run('!activeLow&&route===heldRoute')
    page.click('#sliceResolution')
    assert run('!!activeLow&&route===heldRoute')
    page.click('#secLift')
    assert run("sectionLift && $('sectionTicks').textContent.includes('kt')")
    page.keyboard.press('Escape')
    page.wait_for_selector('#slice',state='hidden')
    assert page.is_visible('#probe')
    page.set_viewport_size({'width':1366,'height':800})
    page.click('#close');page.click('#stack');page.click('#plateau');rendered()
    assert run('''()=>{
      if(elevation(91,30)!==terrain[240*1440+364]||elevation(91,30)<4000)return false;
      if(elevation(-.125,30)!==(terrain[240*1440+1439]+terrain[240*1440])/2)return false;
      const a=volGeo(91,30,0),b=volGeo(91,30,elevation(91,30));
      if(Math.abs(a[1]-b[1]-cp*dz*elevation(91,30)/16000)>1e-7)return false;
      return volumeParticles.every(p=>!p.visible||p.z>=elevation(p.x,p.y));
    }''')
    run('window.held=volumeParticles;window.oldSurface=ground.mesh')
    page.click('#resolution');rendered()
    assert run('!activeLow && ground.mesh!==oldSurface && held===volumeParticles && elevation(91,30)===terrain[60*360+91]')
    page.click('#resolution');rendered()
    assert run('!!activeLow && held===volumeParticles')
    run('window.initialHeight=dz;window.initialMesh=ground.mesh')
    assert run('''Math.abs(dx/(span*degreeMetres*Math.cos(areaY*D))-dy/(range*degreeMetres))<1e-10 &&
        $('scaleValue').textContent==='×'+Math.round(dz*range*degreeMetres/(dy*16000)) &&
        $('scaleNote').textContent.includes((dy*16000/(range*degreeMetres)).toFixed(1))''')
    page.focus('#heightScale');page.keyboard.press('Home');rendered()
    assert run('dz>75 && dz<initialHeight && initialMesh===ground.mesh && upper===16')
    page.click('#fitHeight');rendered()
    assert run('dz===initialHeight && initialMesh===ground.mesh')
    page.click('#topView');page.click('#particles');rendered()
    x,y=run('volGeo(91,30,elevation(91,30)).slice(0,2)')
    page.mouse.click(x,y);rendered()
    assert run("selectedZ===null && Math.abs(selected[0]-91)<.1 && Math.abs(selected[1]-30)<.1 && $('readout').innerText.includes('地形')")
    page.click('#close');page.click('#side');rendered()
    assert run('''()=>{
      const [x,y,d]=volGeo(91,areaY+range*.46,1400);
      return groundDepth(x,y)>d;
    }''')
    page.click('#sectionOpen')
    assert run('''()=>{
      const test=greatCircle([179,0],[-179,0]),p=test.at(.5);
      if(Math.abs(test.km-222.39)>.02||Math.abs(Math.abs(p.x)-180)>1e-6||Math.abs(p.east-1)>1e-8)return false;
      if(greatCircle([0,0],[0,0])||!Number.isFinite(greatCircle([0,0],[180,0]).at(.5).y))return false;
      const q=greatCircle([91,25],[91,35]).at(.5),m=sectionSample(q,11000,[0,0]),wind=[0,0];
      return q.h===elevation(91,30)&&!sectionSample(q,2000,wind)&&volumeWind(91,30,11000,wind)&&
       Math.abs(m.along-wind[1])<1e-6 && m.w===verticalAt(91,30,11000);
    }''')
    page.click('#routeWorld')
    page.click('#routeSurface',position={'x':242,'y':75})
    assert run('!!routeDraft')
    page.click('#routeSurface',position={'x':314,'y':88})
    assert run("!routeDraft&&route.km>1000&&$('examples').value==='custom'")
    for id,v in [('aLon','179'),('aLat','0'),('bLon','-179'),('bLat','0')]:
        page.fill('#'+id,v)
    page.click('#routeForm button[type=submit]')
    assert run('Math.abs(route.km-222.39)<.02')
    page.click('#swapAB')
    assert run('route.a[0]===-179&&route.at(.5).east<0')
    page.select_option('#examples','1')
    assert run('route.a[0]===89&&route.b[0]===106')
    page.select_option('#ceiling','50')
    page.click('#arrows');page.click('#secWind')
    page.click('#cross',position={'x':385,'y':95})
    assert run("!sectionLift&&plotArea.z===50000&&cursorU<.4&&$('sliceMetrics').innerText.includes('kt')")
    page.click('#sliceClose');rendered()
    print('Terrain, occlusion, scale, picking, mobile chart, map and great-circle sections OK')
    page.click('#globe');rendered()
    if run('!!volumeGL'):
        assert run('''()=>{
          const gl=volumeGL.gl,v=new Uint8Array(4);
          for(const i of [0,6,11]){
            choose(i);render();
            gl.readPixels(Math.floor(cx),Math.floor(H-cy),1,1,gl.RGBA,gl.UNSIGNED_BYTE,v);
            if(gl.getError()!==gl.NO_ERROR||v[3]!==255||v[0]+v[1]+v[2]<40)return false;
          }
          return true;
        }''')
        page.click('#stack');page.select_option('#engine','canvas');rendered()
        assert run("!volumeGL && $('volumeGL').hidden && ground.depth.some(Number.isFinite)")
        page.select_option('#engine','gl');rendered()
        assert run("!!volumeGL && !$('volumeGL').hidden")
        if run("!!volumeGL.gl.getExtension('WEBGL_lose_context')"):
            run("volumeGL.gl.getExtension('WEBGL_lose_context').loseContext()")
            page.wait_for_function("!volumeGL && $('volumeGL').hidden && !dirty")
        print('GPU globe, renderer switching and fallback OK')
    assert not errors,errors
    print('OK')

if __name__=='__main__':
    handler=functools.partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parent))
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server, sync_playwright() as p:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser=p.chromium.launch(executable_path=shutil.which('chromium'))
        try:
            check(browser)
        finally:
            browser.close()
            server.shutdown()
