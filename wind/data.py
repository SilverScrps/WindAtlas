"""Usage: python data.py YYYYMMDD HH [local.grib2]. Requires numpy, eccodes, Pillow."""
import base64, io, json, sys, zipfile, urllib.request, tempfile, shutil, datetime
from pathlib import Path
import numpy as np
from eccodes import codes_grib_new_from_file, codes_get, codes_get_values, codes_release
from PIL import Image, ImageDraw
root = Path(__file__).resolve().parent
heights = [10,1000,2000,3000,5000,8000,11000,15000,20000,30000,40000,50000]

def terrain():
    cache = root / 'earth.js'
    if cache.exists(): return
    def read(url):
        with urllib.request.urlopen(url, timeout=120) as r: return r.read()
    def features(name):
        return json.loads(read('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_'+name+'.geojson'))['features']
    buf = zipfile.ZipFile(io.BytesIO(read('https://naturalearth.s3.amazonaws.com/50m_raster/SR_50M.zip')))
    size = (4320,2160)
    im = Image.open(io.BytesIO(buf.read('SR_50M.tif'))).resize(size, Image.Resampling.LANCZOS)
    mask = Image.new('L',size)
    draw = ImageDraw.Draw(mask)
    for f in features('land'):
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates']):
            for n,ring in enumerate(poly):
                draw.polygon([((lon+180)*12,(90-lat)*12) for lon,lat in ring],fill=0 if n else 255)
    shade = np.clip(160 + (np.asarray(im).astype(float)-206)*2.6,65,255).astype('uint8')
    relief = Image.composite(Image.fromarray(shade),Image.new('L', size, 24),mask)
    raw = io.BytesIO()
    relief.save(raw,'WEBP',quality=86)
    lines = []
    for f in features('coastline'):
        g = f['geometry']
        for line in ([g['coordinates']] if g['type']=='LineString' else g['coordinates']):
            coords = np.round(np.array(line)*100).astype('<i2')
            lines.append(coords.tobytes())
            lines.append(np.array([-32768,0],dtype='<i2').tobytes())
    cache.write_text('const reliefURL="data:image/webp;base64,'+encode(raw.getvalue())+'", shores="'+encode(b''.join(lines))+'";\n')

def encode(b): return base64.b64encode(b).decode()

def read_grids(f,date,cycle,factor):
    """Read a consistent, north-to-south global GFS analysis."""

    levels, surface = {}, {}
    while True:
        h = codes_grib_new_from_file(f)
        if h is None: break
        def get(k): return codes_get(h,k)
        assert get('dataDate') == int(date) and get('dataTime') == int(cycle)*100 and get('endStep')==0
        key, kind = get('shortName'), get('typeOfLevel')
        pressure = kind in ['isobaricInhPa','isobaricInPa'] and key in ['u','v','gh','wz']
        if pressure or key in ['10u','10v','orog','sp','prmsl']:
            assert get('Ni')==360*factor and get('Nj')==180*factor+1
            assert get('latitudeOfFirstGridPointInDegrees')==90 and get('longitudeOfFirstGridPointInDegrees')==0
            assert get('scanningMode')==0
        if pressure:
            if key=='wz':
                assert get('units')=='m s**-1' and get('numberOfMissing')==0
            p = get('level') / (100 if kind=='isobaricInPa' else 1)
            levels.setdefault(p,{})[key] = codes_get_values(h)
        elif key in ['10u','10v','orog','sp','prmsl']:
            surface[key] = codes_get_values(h)
        codes_release(h)
        if factor==1 and len(surface)==5 and 1 in levels: break
    assert len(surface)==5 and all(len(lev)==4 for lev in levels.values())
    return levels,surface

def at_heights(levels,surface,targets):
    ps = sorted(levels,reverse=True)
    for z in targets:
        z0 = surface['orog'] + 10
        a,b,c = surface['10u'],surface['10v'],np.log(surface['sp']/100)-10/8300
        if z==10:
            u,v,p = a,b,surface['prmsl']/100
        else:
            u,v,p = [np.full_like(a,np.nan) for _ in range(3)]
            for pressure in ps:
                lev = levels[pressure]
                top = lev['gh']
                valid = (top>z0)&(pressure<surface['sp']/100)
                take = valid & (z0<=z) & (top>z)
                t = (z-z0[take]) / (top[take]-z0[take])
                for dest,lo,hi in [(u,a,lev['u']),(v,b,lev['v']),(p,c,np.full_like(c,np.log(pressure)))]:
                    dest[take] = lo[take]+t*(hi[take]-lo[take])
                z0,a,b,c = [np.where(valid,hi,lo) for lo,hi in [(z0,top),(a,lev['u']),(b,lev['v']),(c,np.log(pressure))]]
            p = np.exp(p)
            assert np.isfinite(p[surface['orog']+10<=z]).all()
        yield z,u,v,p

def extract(f,date,cycle):
    levels,surface = read_grids(f,date,cycle,1)
    ps = sorted(levels,reverse=True)
    assert min(ps)<=0.2 and max(ps)==1000
    data = bytearray()
    scales = []
    for z,u,v,p in at_heights(levels,surface,heights):
        scale = 10**int(np.floor(np.log10(32000/np.nanmax(p))))
        scales.append(scale)
        for field,mult in [(u,10),(v,10),(p,scale)]:
            data.extend(np.nan_to_num(np.rint(field*mult),nan=-32768).astype('<i2').tobytes())
        print(z, 'm', np.round(np.nanpercentile(p,[0,50,100]),3), 'hPa', np.round(np.nanpercentile(np.hypot(u,v),[50,90,100]),1),'m/s')
    # Terrain and local surface pressure anchor the lower interpolation boundary.
    for field in (surface['orog'],surface['sp']/10):
        data.extend(np.rint(field).astype('<i2').tobytes())
    # Keep all native WZ samples bracketing 0–50 km. A column is stored
    # from low to high, padded by zero heights *below* its first valid level.
    # DZDT (geometric m/s) is distinct from VVEL (Pa/s).
    pressures = [p for p in ps if p>=0.2]
    z,w = [],[]
    for p in pressures:
        lev = levels[p]
        good = (lev['gh']>=surface['orog']+10)&(lev['gh']>0)&(p<surface['sp']/100)
        z.append(np.where(good,np.rint(lev['gh']),0))
        w.append(np.where(good,np.rint(lev['wz']*10000),0))
    z,w=np.stack(z,axis=1),np.stack(w,axis=1)
    assert np.all(np.diff(z,axis=1)>=0) and np.max(z)<65536
    assert np.min(z[:,-1])>=50000 and np.max(np.abs(w))<32767
    print('WZ:',z.shape,'m/s range',w.min()/1e4,w.max()/1e4)
    data.extend(z.astype('<u2').tobytes())
    data.extend(w.astype('<i2').tobytes())
    return scales,encode(data),pressures

if __name__=='__main__':
    date,cycle = sys.argv[1:3]
    stamp = datetime.datetime.strptime(date+cycle,'%Y%m%d%H')
    url = f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{date}/{cycle}/atmos/gfs.t{cycle}z.pgrb2.1p00.f000'
    with tempfile.TemporaryFile() as f:
        if len(sys.argv)>3:
            with open(sys.argv[3],'rb') as src: shutil.copyfileobj(src,f)
        else:
            with urllib.request.urlopen(url,timeout=180) as src: shutil.copyfileobj(src,f)
        f.seek(0)
        scales,wind,pressures = extract(f,date,cycle)
    terrain()
    meta = dict(heights=heights,wzHpa=pressures,scales=scales,url=url,time=stamp.isoformat()+'Z')
    (root/'weather.js').write_text('const meta='+json.dumps(meta)+', rawWind="'+wind+'";\n')
