"""Build global 0.25° lower-atmosphere grids from the same GFS analysis as weather.js."""
import datetime
import gzip
import json
import sys
import urllib.request
from pathlib import Path
from tempfile import TemporaryFile
import numpy as np
from data import read_grids, at_heights, heights, encode, root

def download(url, file):
    # Fetch only the required GRIB messages. The byte ranges come from NOAA's inventory.
    with urllib.request.urlopen(url+'.idx', timeout=60) as index:
        rows = [line.decode().split(':') for line in index]
    for row, following in zip(rows,rows[1:]):
        field,level = row[3:5]
        if (field,level) not in [('PRMSL','mean sea level'),('PRES','surface'),('HGT','surface'),
                                ('UGRD','10 m above ground'),('VGRD','10 m above ground')]:
            if not (level.endswith(' mb') and 150<=float(level.split()[0])<=1000 and
                    field in ('HGT','UGRD','VGRD','DZDT')):
                continue
        start,stop = int(row[1]),int(following[1])
        request = urllib.request.Request(url,headers={'Range':f'bytes={start}-{stop-1}'})
        with urllib.request.urlopen(request,timeout=90) as response:
            message = response.read(stop-start+1)
            assert len(message)==stop-start and message[:4]==b'GRIB' and message[-4:]==b'7777'
            file.write(message)
    file.seek(0)

def generate(f,date,cycle,url):
    levels,surface = read_grids(f,date,cycle,4)
    pressures = sorted((p for p in levels if 150<=p<=1000),reverse=True)
    assert pressures==[1000,975,950,925,900,850,800,750,700,650,600,550,500,450,400,350,300,250,200,150]
    targets = heights[:6]+[10000]
    time = datetime.datetime.strptime(date+cycle,'%Y%m%d%H').isoformat()+'Z'
    grids = []
    def grid(a,scale=1):
        values = np.rint(a*scale)
        assert np.nanmin(values)>-32768 and np.nanmax(values)<=32767
        grids.append(np.nan_to_num(values,nan=-32768).astype('<i2'))
    grid(surface['orog'])
    grid(surface['sp']/10)
    medians = []
    for z,u,v,p in at_heights(levels,surface,targets):
        grid(u,10);grid(v,10);grid(p,10)
        medians.append(float(np.nanmedian(np.round(p,1))))
        print(z,'m',medians[-1],'hPa')
    # Store the native heights and DZDT instead of extrapolating near the ground.
    peak = max(np.max(np.abs(levels[p]['wz'])) for p in pressures)
    scale = min(10000,int(32766/peak)//100*100)
    assert scale>0 and np.min(levels[150]['gh'])>=10000
    for p in pressures:
        lev = levels[p]
        good = (lev['gh']>=surface['orog']+10)&(lev['gh']>0)&(p<surface['sp']/100)
        grid(np.where(good,lev['gh'],0))
        grid(np.where(good,lev['wz'],0),scale)
    info = dict(time=time,url=url,heights=targets,medians=medians,pressures=pressures,wScale=scale)
    # Reversible int16 differences and byte planes improve gzip compression.
    with TemporaryFile() as out:
        with gzip.GzipFile(fileobj=out,mode='wb',compresslevel=5,mtime=0) as stream:
            for a in grids:
                a[1:] -= a[:-1]
                stream.write(a.view('u1').reshape(-1,2).T.tobytes())
        print('Gzip bytes',out.tell(),'W scale',scale)
        out.seek(0)
        tmp = root/'low-grid.js.tmp'
        with tmp.open('w') as dst:
            dst.write('loadLowGrid('+json.dumps(info)+',[\n')
            while chunk:=out.read(3*65536):
                dst.write('"'+encode(chunk)+'",\n')
            dst.write(']);\n')
        tmp.replace(root/'low-grid.js')

if __name__=='__main__':
    date,cycle = sys.argv[1:3]
    url = f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{date}/{cycle}/atmos/gfs.t{cycle}z.pgrb2.0p25.f000'
    if len(sys.argv)>3:
        with Path(sys.argv[3]).open('rb') as file:
            generate(file,date,cycle,url)
    else:
        with TemporaryFile() as file:
            download(url,file)
            generate(file,date,cycle,url)
