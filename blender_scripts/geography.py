"""Prepare the Victoria Harbour database and relief for Blender and the APK."""
import gzip
import json
import random
from math import floor, hypot
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer, Geod
from shapely import get_parts, make_valid, prepare, orient_polygons, contains_xy, STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union, substring, nearest_points

from extract_hk import WORK, BOUNDS, ORIGIN
from roof_levels import apply_levels, CREDIT

ROOT = WORK.parent
REGION = box(*BOUNDS)
STEP = 80
RNG = random.Random(6602)
TO_GPS = Transformer.from_crs(2326,4326,always_xy=True)
SPECIAL = {'Two International Finance Centre':415.8, 'International Commerce Centre':484,
           'Bank of China Tower':367, 'The Center':346, 'Central Plaza':374,
           'Tsim Sha Tsui Clock Tower':44, 'M+':65, 'Xiqu Centre':54,
           'Hong Kong Cultural Centre':41, 'New Wing':70, 'One International Finance Centre':210,
           'K11 MUSEA':37, 'Ocean Terminal':24}


def flat(coords, precision=1):
    return [round(v,precision) for xy in coords for v in xy]


def ring(poly):
    return flat(orient_polygons(poly, exterior_cw=True).exterior.coords[:-1])


def polygon(data):
    return Polygon(list(zip(data[::2],data[1::2])))


def valid(poly, minimum=1):
    for p in get_parts(poly if poly.is_valid else make_valid(poly)):
        if p.geom_type == 'Polygon' and p.area >= minimum:
            yield p


def load_rows():
    with gzip.open(WORK/'ways.jsonl.gz') as stream:
        for line in stream:
            yield json.loads(line)


def coastline():
    coast = [REGION.boundary]
    piers, routes, terminals = [], {}, []
    for k, pts, name, meta in load_rows():
        if k == 'coast':
            coast.append(LineString(pts).intersection(REGION))
        if k == 'pier':
            geom = Polygon(pts).buffer(0) if pts[0]==pts[-1] and len(pts)>3 else LineString(pts).buffer(meta/2,cap_style=2,join_style=2)
            piers.extend(valid(geom.intersection(REGION)))
            if name.startswith('Central Pier Number') or name=='Central Star Ferry Pier':
                terminals.append([name, ring(geom)])
        if k=='ferry' and name in ('Central - Tsim Sha Tsui','Wan Chai - Tsim Sha Tsui'):
            routes[name] = LineString(pts)
    sea = next(p for p in polygonize(unary_union(coast)) if p.contains(Point(0,0)))
    land = REGION.difference(sea).union(unary_union(piers)).buffer(.12,quad_segs=1).buffer(-.12,quad_segs=1)
    islands = [polygon(ring(p.simplify(.32))) for p in valid(land,3)]
    land = unary_union([p.buffer(0) for p in islands])
    prepare(land)
    clear = REGION.difference(land.buffer(15))
    paths = []
    for name in ('Central - Tsim Sha Tsui','Wan Chai - Tsim Sha Tsui'):
        line = routes[name]
        path = max(get_parts(line.intersection(clear)), key=lambda g:g.length)
        if path.coords[0][1]<0: path=path.reverse()
        print(name, 'source and open-water metres',round(line.length,1),round(path.length,1))
        paths.append(flat(path.coords))
    return land, terminals, paths


def elevation(land):
    with gzip.open(WORK/'N22E114.hgt.gz') as f:
        dem=np.frombuffer(f.read(),dtype='>i2')
    size=int(np.sqrt(dem.size))
    dem=dem.reshape((size,size))
    x0,z0,x1,z1=BOUNDS
    z,x=np.mgrid[z0:z1+1:STEP,x0:x1+1:STEP]
    lon,lat=TO_GPS.transform(x+ORIGIN[0],ORIGIN[1]-z)
    i,j=np.rint((23-lat)*(size-1)).astype(int),np.rint((lon-114)*(size-1)).astype(int)
    # Suppress roofs and vegetation in the radar data and blend the quays to sea level.
    heights=np.percentile(np.stack([dem[i+a,j+b] for a in range(-3,4) for b in range(-3,4)]),24,axis=0)
    inside=land.buffer(-165)
    prepare(inside)
    heights=np.where(contains_xy(inside,x,z),np.maximum(heights-17,0),0)
    heights=np.maximum(0,heights-16)*.97
    for _ in range(2):
        h=np.pad(heights,1,mode='edge')
        heights=(h[1:-1,1:-1]*4+h[1:-1,:-2]+h[1:-1,2:]+h[2:,1:-1]+h[:-2,1:-1])/8
    heights[~contains_xy(inside,x,z)]=0
    heights[(x>-1660)&(x<1300)&(z<1290)&(z>-1750)]=0
    return {'step':STEP,'columns':x.shape[1],'values':np.rint(heights).astype(int).flatten().tolist()}


def altitude(terrain,x,z):
    cols=terrain['columns']
    a,b=(x-BOUNDS[0])/STEP,(z-BOUNDS[1])/STEP
    i,j=min(max(0,floor(a)),cols-2),min(max(0,floor(b)),len(terrain['values'])//cols-2)
    u,v=a-i,b-j
    h=terrain['values']
    k=j*cols+i
    if u+v<=1: return h[k]*(1-u-v)+h[k+1]*u+h[k+cols]*v
    return h[k+cols+1]*(u+v-1)+h[k+1]*(1-v)+h[k+cols]*(1-u)


def city(land):
    buildings, names, streets, parks = [], {}, [], []
    core=box(-2350,-1950,2080,1500)
    for kind, pts, name, meta in load_rows():
        if kind=='street':
            road, width, bridge=meta
            if bridge and road in ('steps','footway','pedestrian'): continue
            if width<4 and not core.contains(Point(pts[0])): continue
            line=LineString(pts)
            if not REGION.intersects(line):continue
            for part in get_parts(line.intersection(REGION)):
                if part.length>2:
                    path=part.simplify(.65 if width>=4 else .32)
                    streets.append([round(width,1) if road not in ('footway','pedestrian','path','cycleway','steps') else -round(width,1),*flat(path.coords)])
        if kind not in ('building','park') or len(pts)<4: continue
        p=Polygon(pts)
        if not p.is_valid: p=p.buffer(0)
        if p.is_empty or p.geom_type!='Polygon' or not REGION.contains(p.centroid):continue
        if kind=='park':
            if p.area>90: parks.append(ring(p.simplify(1.3)))
            continue
        x,z=p.centroid.coords[0]
        central=core.contains(p.centroid)
        measured,levels,style=meta
        if p.area<(17 if central else 65) or style in ('greenhouse','shed','ruins'):continue
        if name=='New Wing' and not (210<x<410 and 550<z<900):name=''
        if name.startswith('Central Pier Number') or name in ('Central Star Ferry Pier','Central Terminal Building'): continue
        if not land.intersects(p):continue
        height=SPECIAL.get(name) or measured or levels*(3.7 if style in ('office','commercial') else 3.05)
        if not height:
            if style in ('apartments','residential','commercial','office','hotel'):
                height=RNG.choice([8,11,16,18,21,24,27,32])*3.15
            elif p.area>220 and style=='yes':height=RNG.choice([13,20,28,36,52,66,84])
            else: height=RNG.choice([4,6,8,9,12])
        if not central and height<8 and p.area<150:continue
        if name in SPECIAL:
            names[name]=[round(x,2),round(z,2),height]
        outline=ring(p.simplify(.75 if central else 2.2))
        if len(outline)<6:continue
        kind = ('a' if style in ('apartments','residential','hotel','dormitory','house') else
                'g' if style in ('office','commercial','civic') else
                'p' if style in ('retail','transportation','train_station','mall') else
                'c' if style in ('industrial','warehouse','school','service','hospital') else '-')
        buildings.append([round(min(490,max(2.5,height)),1),outline,name if name in SPECIAL else '',kind,
                          bool(measured or name in SPECIAL)])
    # Resolve heights after filtering, so updates cannot renumber the doors.
    return buildings,names,streets,parks


def overview(db):
    scale=.20
    x0,z0,x1,z1=BOUNDS
    img=Image.new('RGB',(int((x1-x0)*scale),int((z1-z0)*scale)),'#1d647d')
    d=ImageDraw.Draw(img)
    def path(a):return [((x-x0)*scale,(z-z0)*scale) for x,z in zip(a[::2],a[1::2])]
    for p in db['land']: d.polygon(path(p),'#c4ccc1',outline='#f7edce',width=2)
    for p in db['parks']: d.polygon(path(p),'#79a980')
    for w,*p in db['roads']:
        if w>0:d.line(path(p),'#fff8e3',max(1,int(w*scale)))
    for h,p in db['blocks']: d.polygon(path(p),'#879fa3' if h<100 else '#536e78')
    img.save(ROOT/'public/harbour-chart.webp',quality=92,method=5)


def generate():
    land, piers, routes=coastline()
    buildings, landmarks, streets, parks=city(land)
    parts=apply_levels(buildings)
    terrain=elevation(land)
    db=dict(bounds=BOUNDS,origin=ORIGIN,crs='EPSG:2326',credit='© OpenStreetMap contributors, ODbL 1.0. '+CREDIT,
            land=[ring(p) for p in valid(land,3)],piers=piers,routes=routes,landmarks=landmarks,
            roads=streets,parks=parks,terrain=terrain,blocks=[row[:2] for row in buildings],roofParts=parts,
            uses=''.join(row[3] for row in buildings),
            custom={str(i):v[2] for i,v in enumerate(buildings) if v[2]})
    print('land, buildings, roads, parks, elevation',len(db['land']),len(buildings),len(streets),len(parks),max(terrain['values']))
    print(landmarks)
    overview(db)
    (ROOT/'public/hk-map.json').write_text(json.dumps(db,separators=(',',':')))


if __name__=='__main__':
    generate()
