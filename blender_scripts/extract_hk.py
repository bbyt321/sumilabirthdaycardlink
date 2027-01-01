"""Project OpenStreetMap ways into local HK80 metres (east, south)."""
from collections import Counter
from pathlib import Path
import gzip
import json
import re

import osmium
from pyproj import Transformer

WORK = Path(__file__).resolve().parents[1] / 'blender_renders'
FILE = WORK / 'hong-kong.osm.pbf'
PROJECT = Transformer.from_crs(4326, 2326, always_xy=True)
ORIGIN = PROJECT.transform(114.17, 22.29)
BOUNDS = [-8000, -8400, 8800, 2800]
ROADS = dict(motorway=12, trunk=11, primary=10, secondary=9, tertiary=8,
             residential=6, unclassified=6, living_street=5, service=4, pedestrian=5,
             cycleway=2.5, footway=2, path=1.5, steps=2)
LANDMARKS = re.compile('observation wheel|clock tower|bauhinia|international finance centre|international commerce centre|cultural centre|bank of china tower|^the center$|convention and exhibition|^M\\+|xiqu centre|avenue of stars|central plaza|lippo centre|the arch$|ocean terminal|space museum|star ferry pier|ferry pier no. 7|the peak tower|central pier no. 7|kai tak cruise', re.I)


def project(points):
    a, b = PROJECT.transform(*zip(*points))
    return [[round(x-ORIGIN[0], 2), round(ORIGIN[1]-y, 2)] for x, y in zip(a, b)]


def number(text, default=0):
    m = re.match(r'\d+(?:\.\d+)?', text or '')
    return float(m[0]) if m else default


class Extract(osmium.SimpleHandler):
    def __init__(self, out):
        super().__init__()
        self.out = out
        self.counts = Counter()

    def store(self, kind, coords, name, meta):
        self.counts[kind] += 1
        self.out.write(json.dumps([kind, coords, name, meta], separators=(',', ':')) + '\n')

    def node(self, n):
        if not n.tags or not 114.09 < n.location.lon < 114.26 or not 22.26 < n.location.lat < 22.37:
            return
        name = n.tags.get('name:en', n.tags.get('name', ''))
        if name and LANDMARKS.search(name):
            p = project([(n.location.lon, n.location.lat)])
            self.store('point', p, name, n.tags.get('height'))

    def way(self, w):
        t = w.tags
        if not t or len(w.nodes) < 2:
            return
        road = t.get('highway', '').replace('_link', '')
        name = t.get('name:en', t.get('name', ''))
        if t.get('natural') == 'coastline':
            kind, meta = 'coast', None
        elif t.get('man_made') in ('pier', 'breakwater', 'groyne'):
            kind, meta = 'pier', number(t.get('width'), 5)
        elif t.get('route') == 'ferry':
            kind, meta = 'ferry', None
        elif t.get('building') not in (None, 'no', 'roof', 'construction', 'bridge') and w.is_closed():
            kind, meta = 'building', [number(t.get('height')), number(t.get('building:levels')), t['building']]
        elif road in ROADS and t.get('tunnel', 'no') == 'no' and t.get('indoor', 'no') == 'no' and t.get('level','0') in ('0','G'):
            width = number(t.get('width')) or number(t.get('lanes')) * 3.25 or ROADS[road]
            kind, meta = 'street', [road, min(25, width), t.get('bridge', 'no') != 'no']
        elif w.is_closed() and (t.get('leisure') in ('park', 'garden', 'pitch', 'playground') or t.get('landuse') in ('grass', 'recreation_ground', 'forest') or t.get('natural') in ('wood', 'grassland', 'scrub')):
            kind, meta = 'park', None
        elif name and LANDMARKS.search(name):
            kind, meta = 'landmark', number(t.get('height'))
        else:
            return
        if kind not in ('coast', 'ferry'):
            pt = w.nodes[0]
            if not pt.location.valid() or not 114.08 < pt.lon < 114.265 or not 22.255 < pt.lat < 22.375:
                return
        ll = [(p.lon, p.lat) for p in w.nodes if p.location.valid()]
        if len(ll) >= 2:
            self.store(kind, project(ll), name, meta)


if __name__ == '__main__':
    with gzip.open(WORK / 'ways.jsonl.gz', 'wt', compresslevel=3) as out:
        extract = Extract(out)
        extract.apply_file(str(FILE), locations=True)
        print(extract.counts)
