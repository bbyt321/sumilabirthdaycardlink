"""Match Lands Department Building roof levels to the existing HK80 footprints."""
import gzip
import json
import subprocess
from urllib.parse import urlencode

from shapely import STRtree, orient_polygons
from shapely.geometry import Polygon

from extract_hk import BOUNDS, ORIGIN, WORK

SERVICE = ('https://portal.csdi.gov.hk/server/rest/services/common/'
           'landsd_rcd_1637211194312_35158/FeatureServer/0/query')
SOURCE = WORK / 'landsd-buildings.jsonl.gz'
CREDIT = 'Building heights derived from Building, Lands Department, HKSAR Government (CSDI)'


def download():
    x, y = ORIGIN
    west, north, east, south = BOUNDS
    params = dict(geometry=f'{x+west},{y-south},{x+east},{y-north}',
                  geometryType='esriGeometryEnvelope', inSR=2326, outSR=2326,
                  outFields='OBJECTID,BuildingBlockType,TopHeight,BaseHeight,BuildingNameEN',
                  geometryPrecision=2, orderByFields='OBJECTID', resultRecordCount=2000, f='json')
    # Keyset pagination avoids duplicated or skipped rows when the service changes page size.
    pending = SOURCE.with_suffix('.partial')
    last = total = 0
    with gzip.open(pending, 'wt', compresslevel=3) as out:
        while True:
            params['where'] = f"Status='Active' AND TopHeight>0 AND BaseHeight IS NOT NULL AND OBJECTID>{last}"
            url = SERVICE + '?' + urlencode(params)
            data = json.loads(subprocess.check_output(['curl', '-fsSL', '--compressed', '--retry', '3',
                                                       '--max-time', '90', url]))
            if 'error' in data:
                raise RuntimeError(data['error'])
            for row in data['features']:
                props = row['attributes']
                assert props['OBJECTID'] > last
                last = props['OBJECTID']
                base, top = props['BaseHeight'], props['TopHeight']
                if not row.get('geometry') or not 2.5 <= top-base <= 500:
                    continue
                outline = max(row['geometry']['rings'], key=lambda pts: Polygon(pts).area)
                points = [[round(a-x, 2), round(y-b, 2)] for a,b in outline]
                out.write(json.dumps([points,base,top,props['BuildingBlockType'],props['BuildingNameEN']])+'\n')
                total += 1
            print('Building records',total,'through',last,flush=True)
            if not data.get('exceededTransferLimit'):
                break
    pending.replace(SOURCE)


def apply_levels(buildings):
    shapes, levels = [], []
    with gzip.open(SOURCE) as rows:
        for row in rows:
            outline,base,top,kind,_ = json.loads(row)
            shape = Polygon(outline).buffer(0)
            if shape.area < 14:
                continue
            shapes.append(shape)
            levels.append((base,top,kind))
    index = STRtree(shapes)
    footprints = [Polygon(zip(p[::2],p[1::2])).buffer(0) for _,p,*_ in buildings]
    blocks = STRtree(footprints)
    # A single survey polygon sometimes includes a landmark and its base.
    # The custom landmark mesh already accounts for the entire upper tower.
    reserved = set()
    for row,shape in zip(buildings,footprints):
        if row[2] and row[0]>=150:
            for i in index.query(shape):
                if levels[i][1]-levels[i][0]>120 and shape.intersection(shapes[i]).area>shape.area*.5:
                    reserved.add(i)
    matched = raised = stacked = 0
    for building,footprint in zip(buildings,footprints):
        height, _, _, _, fixed = building
        if fixed:
            continue
        area = footprint.area
        best, score = None, .60
        candidates = index.query(footprint)
        for i in candidates:
            other = shapes[i].area
            if i in reserved or min(other,area) < score*max(other,area):
                continue
            overlap = footprint.intersection(shapes[i]).area
            iou = overlap/(other+area-overlap)
            if iou > score:
                best,score = i,iou
        if best is None:
            continue
        base,top,kind = levels[best]
        # Both levels are elevations. A tower can start on a multi-level podium
        # while the game's extruded footprint always starts at street level.
        if kind == 'Tower' and base>6:
            for i in candidates:
                lower,deck,part = levels[i]
                if part=='Podium' and abs(deck-base)<2 and shapes[i].covers(footprint.representative_point()):
                    base = lower
                    stacked += 1
                    break
        building[0] = round(top-base,1)
        matched += 1
        raised += building[0]>height
    # Recover towers that occupy only part of a larger OSM podium. Keep each
    # extra roof inside a solid base, without adding entrances or changing IDs.
    parts = []
    for i,(base,top,kind) in sorted(enumerate(levels),key=lambda item:-item[1][1]):
        if kind!='Tower' or top-base<65 or i in reserved:
            continue
        tower = shapes[i]
        nearby = [(tower.intersection(footprints[j]).area/tower.area,int(j)) for j in blocks.query(tower)]
        coverage,parent = max(nearby,default=(0,None))
        if coverage<.87 or any(f>.20 and buildings[j][0]>=top-base-8 for f,j in nearby):
            continue
        deck = buildings[parent][0]
        if deck>55 or buildings[parent][2]:
            continue
        # Where the tower starts above the street, include the shared deck once.
        height = top-base + (deck if base>=deck else 0)
        cap = tower.intersection(footprints[parent]).simplify(1.2)
        if cap.geom_type!='Polygon' or cap.area<100:
            continue
        if any(k==parent and cap.intersects(part) and cap.intersection(part).area>.5*cap.area
               for k,_,part in parts):
            continue
        parts.append((parent,round(height,1),cap))
    print('Lands Department matches, raised, on podiums, additional roofs',matched,raised,stacked,len(parts))
    return [[parent,height,[round(v,1) for pt in orient_polygons(cap,exterior_cw=True).exterior.coords[:-1]
                             for v in pt]] for parent,height,cap in parts]


if __name__ == '__main__':
    download()
