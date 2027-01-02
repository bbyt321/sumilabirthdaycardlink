"""Generate the two shores, an editable Blender scene and the mobile map assets."""
import json
import random
import shutil
import sys
from functools import lru_cache
from math import cos, sin, tau, hypot, pi, atan2, floor, ceil
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'blender_scripts'))
from surfaces import make_surfaces
from geography import BOUNDS, STEP, polygon, altitude, valid, ring
import mapbox_earcut as earcut
import numpy as np
from shapely import prepare, get_parts, STRtree
from shapely.geometry import Point, box, LineString
from shapely.ops import unary_union

OUT = ROOT / 'assets' / 'models'
WORK = ROOT / 'blender_renders'
BAKES = WORK / 'bakes'
R = random.Random(1028)
db = json.loads((ROOT/'public/hk-map.json').read_text())
layout = dict(blocks=[], props={})
steel, cream, charcoal, red, gold = 'a9bec0', 'f5e4c2', '23424a', 'cb4737', 'ffb544'
materials = {}


@lru_cache(None)
def rgb(c):
    return tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4)) + (1.,)


def surface(name):
    if name in materials:
        return materials[name]
    mat = bpy.data.materials.new('Harbour_' + name)
    mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    p = nodes.get('Principled BSDF')
    p.inputs['Roughness'].default_value = .28 if name == 'glass' else .82
    p.inputs['Metallic'].default_value = .22 if name == 'glass' else .02
    if name in ('paint', 'glow'):
        colour = nodes.new('ShaderNodeVertexColor')
        colour.layer_name = 'Tint'
    else:
        colour = nodes.new('ShaderNodeTexImage')
        colour.image = bpy.data.images.load(str(BAKES / (name + '.png')), check_existing=True)
    colour.location = (-530,280)
    link(colour.outputs['Color'], p.inputs['Base Color'])
    if name == 'glass':
        night = nodes.new('ShaderNodeTexImage')
        night.location = (-540,-80)
        night.image = bpy.data.images.load(str(BAKES / 'lights.png'), check_existing=True)
        link(night.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = .32
    elif name in ('signs','glow','media'):
        link(colour.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = .4
    materials[name] = mat
    return mat


class Batch:
    """Use game coordinates (Y up). Convert to Blender coordinates only at the mesh boundary."""
    def __init__(self, name, origin=None, angle=0, scale=(1,1,1)):
        self.name = name
        self.origin,self.angle,self.scale=origin,angle,scale
        self.coords, self.faces, self.cols, self.uvs, self.slots, self.idx = [], [], [], [], [], []

    def face(self, points, c, mat='paint', uv=None):
        if self.origin:
            a,b=self.origin
            u,v,w=self.scale
            ca,sa=cos(self.angle),sin(self.angle)
            points=[(a+x*u*ca-z*w*sa,y*v,b+x*u*sa+z*w*ca) for x,y,z in points]
        if mat not in self.slots:
            self.slots.append(mat)
        self.idx.append(self.slots.index(mat))
        self.faces.append(tuple(range(len(self.coords), len(self.coords)+len(points))))
        self.coords.extend((x,-z,y) for x,y,z in points)
        self.cols.extend(rgb(c) * len(points))
        self.uvs.extend(uv if uv is not None else [0.,0.]*len(points))

    def wall(self,a,b,c,d,tint,style=0,phase=0,scale=1):
        # Split only long walls at strip boundaries. V wraps on full storeys.
        count=16 if style==0 else 8
        bay=(1.93,3.05,3.6,4.1)[style]*scale
        span=hypot(a[0]-b[0],a[2]-b[2])
        bays=max(1,round(span/bay))
        floors=max(1,round((d[1]-a[1])/(3.75,3.05,3.34,4.72)[style]))
        y=phase%16/16
        v=y+floors/16
        def between(p,q,f):return tuple(r+f*(s-r) for r,s in zip(p,q))
        for first in range(0,bays,count):
            last=min(first+count,bays)
            start=(phase+first//count*3)%(count-(last-first)+1)
            u0=(style+(start+.025)/count)/4
            u1=(style+(start+last-first-.025)/count)/4
            pts=[a,b,c,d] if bays<=count else [between(a,b,first/bays),between(a,b,last/bays),
                between(d,c,last/bays),between(d,c,first/bays)]
            self.face(pts,tint,'glass',(u0,y,u1,y,u1,v,u0,v))

    def prism(self,x,y,z,w,h,d,c,cut=0,top=1,mat='paint',facade=1):
        a,b = w/2,d/2
        profile = [(-a,b),(a,b),(a,-b),(-a,-b)]
        if cut:
            k = min(cut, a*.9,b*.9)
            profile = [(-a+k,b),(a-k,b),(a,b-k),(a,-b+k),(a-k,-b),(-a+k,-b),(-a,-b+k),(-a,b-k)]
        lo = [(x+i,y,z+j) for i,j in profile]
        hi = [(x+i*top,y+h,z+j*top) for i,j in profile]
        for i,pt in enumerate(lo):
            a = lo[i-1]
            if mat=='glass':self.wall(a,pt,hi[i],hi[i-1],c,0,i,facade)
            else:self.face([a,pt,hi[i],hi[i-1]], c, mat)
        self.face(hi, c, 'paint' if mat == 'glass' else mat)
        if y > .02:
            self.face(lo[::-1],c)

    def floor(self,x,z,w,d,mat,span,y=0,c='ffffff'):
        u,v = w/span,d/span
        self.face([(x-w/2,y,z+d/2),(x+w/2,y,z+d/2),(x+w/2,y,z-d/2),(x-w/2,y,z-d/2)],c,mat,(0,0,u,0,u,v,0,v))

    def beam(self,a,b,r,c,n=4,mat='paint',tip=1):
        a,b = Vector(a), Vector(b)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()*r
        v = axis.cross(u)
        ring = [u*cos((i+.5)*tau/n)+v*sin((i+.5)*tau/n) for i in range(n)]
        for i,p in enumerate(ring):
            q = ring[i-1]
            self.face([a+q,a+p,b+p*tip,b+q*tip],c,mat)
        self.face([b+p*tip for p in ring],c,mat)
        self.face([a+p for p in reversed(ring)],c,mat)

    def sign(self,x,y,z,w,s,index):
        h,u,v = w/8,w*s/2,1-(index+1)/8
        self.face([(x-u,y,z),(x+u,y,z),(x+u,y+h,z),(x-u,y+h,z)],'ffffff','signs',(.008,v+.003,.992,v+.003,.992,v+.122,.008,v+.122))

    def display(self,width,height,base,wall,index):
        x=width/2
        if index!=7:
            self.prism(0,base-.52,wall+.26,width+1.1,height+1.04,.62,'19272e')
            for y in (base-.53,base+height+.32):
                self.prism(0,y,wall+.6,width+1.25,.21,.27,steel)
        z=wall+.66
        u=(index%2)*.5+16/1536
        v=1-(index//2+1)*.25+16/1536
        r,t=u+736/1536,v+352/1536
        self.face([(-x,base,z),(x,base,z),(x,base+height,z),(-x,base+height,z)],
                  'ffffff','media',(u,v,r,v,r,t,u,t))

    def finish(self,collection):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.coords,[],self.faces)
        for name in self.slots:
            mesh.materials.append(surface(name))
        mesh.polygons.foreach_set('material_index',self.idx)
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv',self.uvs)
        mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT').data.foreach_set('color',self.cols)
        mesh.update()
        obj = bpy.data.objects.new('GEO-'+self.name,mesh)
        collection.objects.link(obj)
        return obj


def block(x,z,w,d,h):
    layout['blocks'].append([round(x-w/2,2),round(z-d/2,2),round(x+w/2,2),round(z+d/2,2),round(h,2)])


def tower(m,x,z,w,d,h,style):
    tint = R.choice(['b9b4a3','889da4','f2d0b3','b6cacc','829cb3','8f7468','c0bdb1','8b9b9d'])
    cut = 2.5 if style in ('IFC','ICC','Center') else R.choice([0,0,1.6])
    if style=='Plaza':
        # Triangular curtain wall, gold ribs and the four illuminated clock bands.
        ring=[(-30,16),(30,16),(0,-35)]
        for i,(a,b) in enumerate(ring):
            c,e=ring[i-1]
            m.wall((c,0,e),(a,0,b),(a,h,b),(c,h,e),'89acc1')
            m.face([(c,h,e),(a,h,b),(0,340,0)],'c28c51','glow')
            m.beam((a,h,b),(0,340,0),1.02,'ffdfa0',4,'glow')
            for j in range(8):
                u,v=(a+(c-a)*j/8)*1.015,(b+(e-b)*j/8)*1.015
                m.beam((u,0,v),(u,h,v),.54,'e7b875',4,'glow' if j==0 else 'paint')
            for y in [42,155,274,h]:
                m.beam((a,y,b),(c,y,e),1.24,'ffe4a6',4,'glow')
        for i,col in enumerate(('ff8353','37d6ec','ffe4ad','ff516a')):
            m.beam((0,340+i*6,0),(0,346+i*6,0),2.5-i*.3,col,8,'glow')
        m.beam((0,364,0),(0,374,0),.82,cream,5,'glow')
        return
    m.prism(x,0,z,w,5,d,charcoal,cut)
    m.prism(x,4,z,w+.8,.9,d+.8,tint,cut)
    if style == 'Bank':
        # Stepped diagonally braced tower with twin masts.
        for i,(a,b) in enumerate([(-1,1),(1,1),(-1,-1),(1,-1)]):
            ht = h*(.46+i*.18)
            m.prism(x+a*w/4,5,z+b*d/4,w/2,ht-5,d/2,'628797',mat='glass')
            for side in [-1,1]:
                m.beam((x+a*w/4+side*w/4,4,z+b*d/2),(x+a*w/4+side*w/4,ht,z+b*d/2),.45,cream)
            for k in range(4):
                left = x+a*w/4 + (-1)**k*w/4
                right = x+a*w/4 - (-1)**k*w/4
                m.beam((left,5+(ht-5)*k/4,z+b*(d/2+.12)),(right,5+(ht-5)*(k+1)/4,z+b*(d/2+.12)),1.05,'d2f0ff',4,'glow')
                m.beam((x+a*(w/2+.12),5+(ht-5)*k/4,z+b*d/4+(-1)**k*d/4),
                       (x+a*(w/2+.12),5+(ht-5)*(k+1)/4,z+b*d/4-(-1)**k*d/4),1.05,'d2f0ff',4,'glow')
        for k in [0,6]: m.beam((x+4+k,h,z-7),(x+4+k,367-k,z-7),.85,steel,6,'glow')
        return
    m.prism(x,5,z,w-.45,h-5,d-.45,tint,cut,.96 if style=='ICC' else 1,'glass',R.uniform(.8,1.55))
    if style in ('IFC','Center','ICC'):
        for side in [-1,1]:
            for j in range(-5,6):
                off = j*w*.074
                crown = (10-abs(j)*1.5) if style=='IFC' else 1
                m.prism(x+off,4,z+side*d/2,.52,h-4+crown,.8,steel)
                if style=='IFC':
                    m.prism(x+off,h-29,z+side*(d/2+.28),1.26,29+crown,.52,'90edff',mat='glow')
        for k in range(1,4):
            m.prism(x,h*k/4,z,w+.32,1.5,d+.32,steel,cut,mat='glow')
        m.prism(x,h,z,w*.92,7,d*.9,'76dff8',cut,.87,'glow')
        if style=='Center': m.beam((x,h,z),(x,h+26,z),w*.45,steel,8,tip=.008)
        return
    step = R.choice([4,9,14,20])
    for y in range(7,int(h),step):
        m.prism(x,y,z,w+.1,.6,d+.1,tint,cut)
    if R.random() < .6:
        for k in [-.41,-.18,.18,.41]: m.prism(x+k*w,4,z,1.2,h-3,d+.25,tint)
    m.prism(x,h,z,w,1.1,d,tint,cut)
    m.prism(x,h+1,z,w*.64,R.uniform(1,6),d*.58,charcoal)
    if R.random()<.25:
        m.beam((x,h+1,z),(x,h+12,z),.19,steel)
        m.prism(x,h+11,z,.5,.6,.5,red,mat='glow')


def landmarks(s,collection):
    if s==1:
        m=Batch('Central observation wheel',(-850.65,520),.39,(1.48,1.49,1.48))
        x,z,r = 0,0,18
        block(-850.65,520,27,9,24)
        for side in (-1,1):
            for direction in (-1,1):
                m.beam((x+direction*9,.25,z+side*3.6),(x,21,z+side*1.7),.7,cream,7)
        for i in range(36):
            a,b = i*tau/36,(i+1)*tau/36
            for depth in (-1,1):
                pt = (x+r*cos(a),21+r*sin(a),z+depth)
                m.beam(pt,(x+r*cos(b),21+r*sin(b),z+depth),.25,cream,5,'glow')
                m.beam(pt,(x,21,z+depth),.075,steel)
            u,v = x+r*cos(a),21+r*sin(a)
            m.prism(u,v-1,z,2.3,1.8,2.8,red,.45)
            m.prism(u,v-.5,z,2.38,1.0,2.85,'184155',.47)
            m.prism(u,v+.55,z,2.35,.21,2.83,'ff4038',.4,mat='glow')
        m.beam((x,21,z+2.1),(x,21,z-2.1),1.7,red,14)
        m.finish(collection)
        m=Batch('Wan Chai exhibition hall',(309.28,734.38),.08,(2.13,2.04,4.7))
        x,z=0,0
        m.prism(x,0,z,75,15,42,'44858b',5,mat='glass')
        for i in range(-18,19):
            y = 19+9*cos(i*.086)
            m.beam((x+i*2.2,y,z-20),(x+i*2.2,12,z-20),.22,steel)
            for k in range(9):
                d = z-27+k*6
                p = (x+i*2.2,y+(.40*(k-4)**2)-k*.92,d)
                if k>0:
                    m.beam(prev,p,.18,cream)
                    if i>-18:
                        m.face([prev,p,last[k],last[k-1]],'d2e2dc')
                if not k: row=[]
                row.append(p)
                prev=p
            last=row
        m.finish(collection)
        m=Batch('Golden Bauhinia',(391,639))
        m.beam((0,0,0),(0,3.5,0),1.6,'846354',8,tip=.62)
        for i in range(5):
            t=i*tau/5
            m.beam((0,3.4,0),(2*cos(t),5.8,2*sin(t)),.28,'f5a333',8,tip=3.2)
        block(391,639,3,3,5)
    else:
        m=Batch('Tsim Sha Tsui clock',(-47.61,-397.82),-.22,(1.43,1.257,1.43))
        x,z=0,0
        m.prism(x,0,z,6,25,6,'aa503a',.3)
        for i in (-1,1):
            for j in (-1,1): m.prism(x+2.85*i,0,z+2.85*j,.66,26,.66,cream)
            for k in [-1,0,1]: m.prism(x+k*1.35,6,z+3*i,.72,10,.21,charcoal)
            m.beam((x,21,z),(x,21,z+3.18*i),2.13,'593939',24)
            m.beam((x,21,z),(x,21,z+3.23*i),1.96,'fff5cd',24,'glow')
            for j in range(12):
                a=j*tau/12
                m.beam((x+1.8*sin(a),21+1.8*cos(a),z+3.26*i),(x+1.48*sin(a),21+1.48*cos(a),z+3.26*i),.08,charcoal)
            for a,b in [(-.9,.7),(1.2,1)]: m.beam((x,21,z+3.28*i),(x+a,21+b,z+3.28*i),.12,charcoal)
        for y in [1,5,17,18,24,26]: m.prism(x,y,z,6.9,.4,6.9,cream)
        m.prism(x,25,z,5.4,4,5.4,cream,top=.65)
        m.beam((x,29,z),(x,35,z),.18,steel)
        m.finish(collection)
        m=Batch('Cultural Centre',(34.92,-422.39),-.17,(.89,1.15,2.02))
        for x in [-37,37]:
            z=0
            m.prism(x,0,z,72,9,39,'506976',mat='glass')
            for i in range(26):
                m.prism(x-35+i*2.8,9,z,2.83,5+.11*(i-11)**2,39,'deb99a',top=.98)
    m.finish(collection)


def put(name,x,z,angle=0,scale=1):
    layout['props'].setdefault(name,[]).append([round(x,2),round(z,2),round(angle,3),round(scale,3)])


def level(x,z):
    return altitude(db['terrain'],x,z)


def triangles(coords):
    if len(coords)<3:return
    ids=earcut.triangulate_float64(np.asarray(coords,dtype='f8'),np.array([len(coords)],dtype='uint32'))
    for i,j,k in ids.reshape(-1,3):
        yield coords[i],coords[k],coords[j]


def ground(groups, land):
    m=Batch('Land')
    walls=Batch('Seawall')
    for p in db['land']:
        for i in range(0,len(p),2):
            a,b=p[i-2],p[i-1]
            c,d=p[i:i+2]
            walls.face([(a,-1.5,b),(c,-1.5,d),(c,0,d),(a,0,b)],'53666b')
    # Keep the relief triangles identical to the interpolation used for player height.
    prepare(land)
    for z in range(BOUNDS[1],BOUNDS[3],STEP):
        for x in range(BOUNDS[0],BOUNDS[2],STEP):
            tile=box(x,z,x+STEP,z+STEP)
            if land.contains(tile):
                a,b,c,d=(x,z),(x,z+STEP),(x+STEP,z+STEP),(x+STEP,z)
                parts=[(a,b,d),(b,c,d)]
            elif land.intersects(tile):
                parts=[tri for p in valid(tile.intersection(land),.001) for tri in triangles(list(p.exterior.coords)[:-1])]
            else:continue
            for part in parts:
                verts=[(u,level(u,v),v) for u,v in part]
                m.face(verts,'ffffff' if max(pt[1] for pt in verts)<24 else '618860','stone',
                       [s for u,v in part for s in (u/4,-v/4)])
    m.finish(groups[1])
    walls.finish(groups[-1])


# Water-facing edge starts in HK80 local coordinates, followed by width, height,
# elevation above ground and artwork. Resolve by edge rather than OSM import order.
MEDIA={
    (713.4,-737.5): ('TST East West',74,37,8,1),
    (793.4,-815.7): ('TST East East',75,36,9,2),
    (445.1,-427): ('Victoria Dockside',73,29,6,5),
    (513.3,-434.6): ('Dockside East',70,34,56,4),
    (262.4,-543.2): ('Salisbury',89,39,16,6),
    (-141,-485): ('Star House',87,40,13,3),
    (-469.6,-491.4): ('Ocean Terminal',128,18,4,6),
    (-33.9,-652.4): ('Canton Road',36,26,129,4),
    (377.4,-638): ('TST South',38,27,147,1),
    (576.3,-508.4): ('Dockside tower',29,158,96,7),
    (-1086.9,773.8): ('Central',48,31,143,5),
    (-737.7,981): ('Admiralty',44,31,169,4),
    (-576.9,905.9): ('Tamar',36,25,85,1),
    (-439.6,1015.4): ('Tamar East',95,46,73,2),
    (257.5,941.7): ('Wan Chai West',37,26,100,2),
    (376.3,932): ('Convention Plaza',35,27,119,3),
    (591,1084.7): ('Wan Chai East',54,31,145,5),
    (735.4,1052.6): ('Harbour Road',42,30,181,6),
    (1301.2,928.6): ('Causeway Bay',43,30,110,4),
    (1441.8,1109.3): ('Causeway Bay East',66,37,155,1),
    (-1716.8,355.2): ('Sheung Wan',59,33,61,4),
    (-1922.6,201.3): ('Western',48,31,113,2),
}


def skyline(groups):
    chunks={}
    mounted=set()
    variation=random.Random(4228)
    museum=polygon(db['blocks'][int(next(i for i,n in db['custom'].items() if n=='M+'))][1]).buffer(.3)
    specials={'Two International Finance Centre':('IFC',53,53,405.8,.55),
              'International Commerce Centre':('ICC',54,54,477,.735),
              'Bank of China Tower':('Bank',53,53,305,.277), 'The Center':('Center',51,51,320,.57),
              'Central Plaza':('Plaza',60,51,309,-.076)}
    for i,(height,p) in enumerate(db['blocks']):
        name=db['custom'].get(str(i))
        if name in ('New Wing','Tsim Sha Tsui Clock Tower','Hong Kong Cultural Centre'): continue
        coords=list(zip(p[::2],p[1::2]))
        x,z=coords[0]
        side=1 if z>0 else -1
        # The museum's podium and slab also appear as unnamed individual building parts.
        if name!='M+' and -1190<x<-1040 and -1275<z<-1120 and museum.covers(polygon(p)):
            continue
        if name in specials:
            x,z,_=db['landmarks'][name]
            style,w,d,h,angle=specials[name]
            m=Batch(name,(x,z),angle)
            tower(m,0,0,w,d,h,style)
            m.finish(groups[side])
            for face in {'ICC':[0,-pi/2,pi/2],'IFC':[pi,pi/2]}.get(style,[]):
                show=Batch(style+' light show',(x,z),angle+face)
                show.display(w-7,345 if style=='ICC' else 230,102 if style=='ICC' else 132,d/2+.18,7)
                show.finish(groups[side])
            continue
        if name=='M+':
            x,z,_=db['landmarks'][name]
            m=Batch('M plus media facade',(x,z),-.065)
            m.prism(0,0,0,121,14,105,'9faba6',2,mat='glass')
            m.prism(0,14,-6,112,51,21,'8caaac',mat='glass')
            m.display(110,49,15,4.5,0)
            for j in range(52):m.prism(-55+j*110/51,14,5.23,.12,51,.2,'446564')
            m.finish(groups[-1])
            continue
        tall=height>=80
        span=1600 if tall else 800
        key=('High' if tall else 'Low',floor(x/span),floor(z/span),side)
        use=db['uses'][i]
        style={'g':0,'a':1,'c':2,'p':3}.get(use,0 if height>=100 else 1 if height>40 else 2)
        for j,a in enumerate(coords):
            if a not in MEDIA:continue
            label,w,h,y,art=MEDIA[a]
            u,v=coords[(j+1)%len(coords)]
            dx,dz=u-a[0],v-a[1]
            # Adjacent podiums and towers can share a corner.
            if hypot(dx,dz)<=w+1 or y+h+.55>=height or dx*side>=0:continue
            assert a not in mounted, label
            show=Batch('LED '+label,((u+a[0])/2,(v+a[1])/2),atan2(dz,dx))
            show.display(w,h,y+max(level(*p) for p in coords),0,art)
            show.finish(groups[side])
            mounted.add(a)
            if use=='-':style=0
            # Use the same visibility range as landmark towers for display hosts.
            key=('High',floor(x/1600),floor(z/1600),side)
        chunks.setdefault(key,[]).append((height,coords,style,None))
    for parent,height,outline in db['roofParts']:
        deck,base=db['blocks'][parent]
        x,z=base[:2]
        key=('High',floor(x/1600),floor(z/1600),1 if z>0 else -1)
        coords=list(zip(outline[::2],outline[1::2]))
        street=max(level(u,v) for u,v in zip(base[::2],base[1::2]))
        chunks.setdefault(key,[]).append((height,coords,1 if db['uses'][parent]=='a' else 0,(street,deck)))
    assert len(mounted)==len(MEDIA), set(MEDIA)-mounted
    print('Mounted',len(mounted)+6,'media walls')
    for key,items in sorted(chunks.items()):
        m=Batch('%s_%d_%d_%d'%key)
        for h,coords,style,podium in items:
            if podium:
                street,deck=podium
                bottom,top=street+deck-.15,street+h
            else:
                bases=[level(x,z) for x,z in coords]
                bottom,top=min(bases)-.35,max(bases)+h
            tint=variation.choice(['c2e3f4','ffebbc','afd0cb','dfe9f6','8db7dc','84c3c7','bbd0db','caa596']) if style==0 else variation.choice(['d3e1f2','f8e2d2','bbbbc4','cbdbdb','ffeadb','f1f4f8','d2c9c2','d7c1ae'])
            phase=variation.randrange(256)
            scale=variation.uniform(.88,1.15)
            for j,(x,z) in enumerate(coords):
                a,b=coords[j-1]
                m.wall((a,bottom,b),(x,bottom,z),(x,top,z),(a,top,b),tint,style,phase,scale)
            for tri in triangles(coords):m.face([(x,top,z) for x,z in tri],'acb4b9','glass',(.501,.999)*3)
        m.finish(groups[key[3]])


def waterfront(groups,land):
    # Each terminal uses the bearing and centre of its actual minimum-area rectangle.
    for name,p in db['piers']:
        deck=polygon(p).minimum_rotated_rectangle
        x,z=deck.centroid.coords[0]
        pts=list(deck.exterior.coords)
        length,dx,dz=max((hypot(c-a,d-b),c-a,d-b) for (a,b),(c,d) in zip(pts,pts[1:]))
        angle=atan2(-dx,dz)
        if cos(angle)<0:angle+=pi
        width=min(22,deck.area/length*.75)
        m=Batch(name,(x,z),angle)
        for side in [-1,1]:
            for j in range(1,int(length/7)):
                a,b=side*width*.43,j*7-length/2
                m.prism(a,0,b,.49,6.4,.49,'18544d')
                m.beam((a,4,b),(.74*a,6.3,b),.19,cream)
                block(x+a*cos(angle)-b*sin(angle),z+a*sin(angle)+b*cos(angle),.53,.53,6.4)
                m.beam((a,5.6,b),(a,6.1,b),.31,'ffe295',8,'glow')
            m.prism(side*width*.43,4.9,0,.31,.4,length-5,'508675')
        m.prism(0,6.2,0,width,.49,length-4,cream)
        m.prism(0,6.69,0,width,1.65,length-3,'367367',top=.79)
        m.prism(0,8.2,0,width*.8,.24,(length-3)*.8,'214e4a')
        if name=='Central Star Ferry Pier':
            for side in (-1,1):
                m.prism(0,4.36,(length/2-2)*side,14,1.8,.37,'164443')
                m.sign(0,4.39,(length/2-1.79)*side,13.6,side,0)
        m.finish(groups[1])
    trees=STRtree([polygon(p) for h,p in db['blocks']])
    def open_at(x,z,r=1):
        pt=Point(x,z)
        return land.contains(pt) and not len(trees.query(pt,predicate='dwithin',distance=r))
    def place(name,x,z,a=0,s=1):
        if open_at(x,z,1.2):put(name,x,z,a,s)
    for boundary in db['land']:
        pts=list(zip(boundary[::2],boundary[1::2]))
        for (x,z),(u,v) in zip(pts,pts[1:]+pts[:1]):
            dist=hypot(u-x,v-z)
            if dist<4 or dist>2400:continue
            dx,dz=(u-x)/dist,(v-z)/dist
            angle=atan2(-dz,dx)
            for j in range(int(dist/6)):
                a,b=x+(j*6+3)*dx,z+(j*6+3)*dz
                if not (-2600<a<2700 and -1870<b<1400):continue
                if j%7!=3:place('Rail',a+dz*.45,b-dx*.45,angle)
                if j%5==0:place('Lantern',a+dz*2,b-dx*2,angle)
                if j%8==1:place('Seat',a+dz*3,b-dx*3,angle)
                if j%11==0:place('Lifesaver',a+dz*1.1,b-dx*1.1,angle)
                if j%4==2:place('Palm',a+dz*11,b-dx*11,angle,R.uniform(.82,1.2))
                if j%8==4:place('Garden',a+dz*13,b-dx*13,angle)
                if j%4==1:place('Mooring',a+dz*.64,b-dx*.64,angle)
    # Keep fixed stops reachable, including the final gift on the open channel.
    def snap(x,z,water=False):
        for d in range(80):
            for n in range(max(1,d*6)):
                a=tau*n/max(1,d*6)
                u,v=round(x+d*cos(a),1),round(z+d*sin(a),1)
                pt=Point(u,v)
                if water:
                    if land.distance(pt)>4:return [u,v]
                elif open_at(u,v,3) and land.contains(pt.buffer(3)) and not any(
                        (u-i)**2+(v-j)**2<12 for key in ('Seat','Palm','Garden','Lantern') for i,j,*_ in layout['props'].get(key,[])):
                    return [u,v]
        raise ValueError((x,z))
    stops=layout['points']={}
    stops['spawn']=snap(-872,389)
    stops['ferry']=snap(-155,-300,True)
    stops['cake']=snap(-829,479)
    stops['rally']=[snap(x,z) for x,z in [(193,-363),(288,-377),(402,-370),(505,-397),(614,-512)]]
    stops['gifts']=[snap(x,z) for x,z in [(105,-373),(-60,-378),(-908,390),(-685,659)]]+[snap(-452,-30,True)]
    stops['rides']=[[kind,*snap(x,z,kind.endswith('boat'))] for kind,x,z in [
        ('taxi',-862,438),('convertible',-81,-446),('scooter',-812,551),('taxi',459,-544),('boat',-869,363),
        ('police-boat',-128,-332),('boat',534,751),('scooter',-1027,-1203),('boat',-1330,-931),('boat',895,-711)]]
    stops['patrols']=[[kind,*snap(x,z,kind=='sea')] for kind,x,z in [
        ('land',-823,465),('land',440,697),('land',-35,-358),('land',332,-382),
        ('sea',-617,-23),('sea',-171,-264),('sea',508,541)]]
    stops['travel']=[[n,*snap(x,z),a] for n,x,z,a in [('Central',*stops['spawn'],-.62),('Tsim Sha Tsui',-68,-354,2.49),
        ('Wan Chai',412,626,-.09),('West Kowloon',-1154,-1184,2.91),('North Point',3070,-351,-.3),('Kai Tak',4432,-1800,2.89)]]
    for j,(x,z) in enumerate(stops['rally']):
        put('Lantern',x+2,z-2,0)
        m=Batch('Avenue star '+str(j))
        for i in range(10):
            r,t=(1.2 if i%2==0 else .5), (.5 if i%2==0 else 1.2)
            a,b=i*pi/5,(i+1)*pi/5
            m.face([(x,.025,z),(x+r*sin(a),.025,z+r*cos(a)),(x+t*sin(b),.025,z+t*cos(b))],gold)
        m.finish(groups[-1])
    for x,z,ang,index in [(-886,379,.4,0),(-76,-364,0,1),(193,-365,0,7),(397,616,pi,6)]:
        m=Batch('Wayfinding '+str(index),(x,z),ang)
        for a in [-2.8,2.8]:m.prism(a,0,0,.13,3.1,.13,charcoal)
        m.prism(0,2.3,0,6.48,.84,.14,charcoal)
        for side in [-1,1]:m.sign(0,2.32,.075*side,6.4,side,index)
        m.finish(groups[1 if z>0 else -1])
    for x,z in [(-840,215),(-665,41),(-410,-92),(-255,-209),(-180,-285),(415,175),(568,383),(-865,-159),(-1410,-615)]:
        if not land.contains(Point(x,z)): put('Buoy',x,z)


def kit(collection):
    m=Batch('Lifesaver')
    m.prism(0,0,0,.09,1.56,.1,charcoal)
    for j in range(20):
        a,b=j*pi/10,(j+1)*pi/10
        m.beam((.39*cos(a),1.14+.39*sin(a),.12),(.39*cos(b),1.14+.39*sin(b),.12),.092,cream if j%5==0 else 'fb4e19',7)
    m.finish(collection)
    m=Batch('Mooring')
    m.prism(0,.01,0,.52,.1,.52,charcoal,.08)
    m.beam((0,.1,0),(0,.52,0),.17,charcoal,8)
    m.beam((0,.46,0),(0,.56,0),.23,gold,8)
    m.finish(collection)
    m=Batch('Buoy')
    m.beam((0,-1,0),(0,.16,0),1.15,'a22b21',10,tip=.81)
    m.beam((0,.16,0),(0,1.8,0),.73,red,8,tip=.42)
    m.beam((0,1,0),(0,1.24,0),.55,cream,8,tip=.88)
    m.beam((0,1.8,0),(0,2.35,0),.22,'fdae44',8,'glow')
    m.finish(collection)
    m=Batch('Palm')
    for j in range(9):
        m.beam((.35*(j/9)**2,j*.65,0),(.35*((j+1)/9)**2,(j+1)*.65,0),.19-.007*j,'946a49' if j%2 else '795138',7,tip=.91)
    for j in range(14):
        a=j*2.4
        c=R.choice(['337046','648539','3c8042','708f42','538c4c'])
        def leaf(t,l):
            w=.38*sin(t*pi)**.6*l
            return (.35+3*t*cos(a)-w*sin(a),5.82+sin(t*2.7)*1.09+(j%4-2)*.88*t-abs(w)*.42,3*t*sin(a)+w*cos(a))
        for i in range(6):
            for k in [-1,1]:
                t=i/6
                pts=[leaf(t,0),leaf(t+.045,k),leaf(t+1/6,k*.78),leaf(t+1/6,0)]
                m.face(pts if k>0 else pts[::-1],c)
    m.finish(collection)
    m=Batch('Garden')
    m.prism(0,0,0,6,.54,1.7,'928b7d',.18)
    m.prism(0,.51,0,6.14,.12,1.84,cream,.18)
    m.prism(0,.62,0,5.8,.07,1.54,'383626',.13)
    for i in range(55):
        x,z,a = R.uniform(-2.64,2.64),R.uniform(-.54,.54),R.random()*tau
        m.beam((x,.63,z),(x+.19*cos(a),R.uniform(.9,1.38),z+.19*sin(a)),.2,R.choice(['386437','659338','759638','afbe48']),4,tip=.42)
        if i%5==0: m.prism(x,1.13,z,.19,.18,.2,'fc6b65',.07)
    m.finish(collection)
    m=Batch('Seat')
    for i in [-1,1]:
        m.prism(i*.95,0,0,.1,.47,.64,charcoal)
        m.prism(i*.95,.35,-.26,.08,.69,.085,charcoal)
    for j in range(4):
        m.prism(0,.48,-.22+j*.15,2.6,.08,.13,'a9683e')
        m.prism(0,.59+j*.13,-.21,2.6,.11,.066,'b47848')
    m.finish(collection)
    m=Batch('Lantern')
    m.beam((0,0,0),(0,.51,0),.22,charcoal,8,tip=.8)
    m.beam((0,0,0),(0,5.7,0),.108,charcoal,7,tip=.68)
    m.beam((0,4.85,0),(0,5.7,1),.06,charcoal)
    m.beam((0,5.7,0),(0,5.7,1.6),.088,charcoal)
    m.beam((0,5.61,1.2),(0,5.32,1.2),.37,'ffd79a',8,'glow',.6)
    m.beam((0,5.6,1.2),(0,5.78,1.2),.46,charcoal,8,tip=.24)
    for side in [-1,1]:
        x=.53*side
        m.beam((0,4.5,0),(x+side*.16,4.5,0),.05,steel)
        m.beam((x,4.5,0),(x,3.34,0),.1,gold,6)
        m.beam((x,3.63,0),(x,4.36,0),.28,'ed3e26',10,'glow')
        for y in [3.68,4.29]: m.beam((x,y,0),(x,y+.035,0),.287,gold,10)
    m.finish(collection)
    m=Batch('Rail')
    for x in [-3,0]:
        m.prism(x,0,0,.13,1.08,.14,charcoal)
        m.prism(x,0,0,.24,.11,.23,steel)
    for y in [.24,.52,.8,1.09]: m.prism(0,y,0,6,.065 if y<1 else .11,.092,steel if y<1 else '88664b')
    m.finish(collection)


def new_collection(name):
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    return group


def generate():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make_surfaces(BAKES)
    OUT.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(BAKES/'ripples.webp', OUT/'ripples.webp')
    sc = bpy.context.scene
    sc.unit_settings.system='METRIC'
    sc.unit_settings.scale_length=1
    sc['projection']='HK80 / EPSG:2326. X east, Y north. Origin 114.17 E 22.29 N.'
    sc['credits']=db['credit']+'. Terrain Mapzen, USGS.'
    groups={name:new_collection(name) for name in ['hk_island_landmarks','kowloon_landmarks']}
    banks={1:groups['hk_island_landmarks'],-1:groups['kowloon_landmarks']}
    land=unary_union([polygon(p).buffer(0) for p in db['land']])
    ground(banks,land)
    for s in banks: landmarks(s,banks[s])
    waterfront(banks,land)
    print('Generated stations',layout['points'])
    skyline(banks)
    groups['street_kit']=new_collection('Street furniture masters')
    kit(groups['street_kit'])
    props=new_collection('Linked promenade furniture')
    for obj in groups['street_kit'].objects:
        for x,z,a,k in layout['props'].get(obj.name[4:],[]):
            inst=obj.copy()
            props.objects.link(inst)
            inst.location=(x,-z,level(x,z))
            inst.rotation_euler.z=a
            inst.scale=(k,k,k)
    groups['street_kit'].hide_render=True
    m=Batch('Harbour surface reference')
    m.floor(0,0,30000,26000,'paint',1,-.34,'277784')
    m.finish(new_collection('Water level reference'))
    bpy.ops.object.light_add(type='SUN',location=(0,0,140))
    sun=bpy.context.object
    sun.rotation_euler=(.53,-.74,-.44)
    sun.data.energy=3.4
    sun.data.angle=.08
    sun.data.color=(1,.75,.51)
    sc.world=bpy.data.worlds.new('Sea mist')
    sc.world.color=(.55,.72,.9)
    bpy.ops.object.camera_add(location=(-248,187,205))
    cam=bpy.context.object
    cam.data.lens=27
    cam.data.clip_end=16000
    cam.rotation_euler=(Vector((-898,-559,122))-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.camera=cam
    sc.render.engine='CYCLES'
    sc.cycles.samples=5
    sc.cycles.max_bounces=1
    sc.cycles.use_denoising=False
    sc.render.threads_mode='FIXED'
    sc.render.threads=2
    sc.render.resolution_x=1280
    sc.render.resolution_y=720
    sc.render.resolution_percentage=100
    sc.render.filepath=str(WORK/'island.png')
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version=0
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.clip_end=24000
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.color_type='TEXTURE'
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'blender_scripts'/'Victoria Harbour.blend'),compress=True)
    (OUT/'layout.json').write_text(json.dumps(layout,separators=(',',':')))
    if '--preview' in sys.argv:
        bpy.ops.render.render(write_still=True)
    for name,collection in groups.items():
        collection.hide_render=False
        bpy.ops.object.select_all(action='DESELECT')
        for obj in collection.objects: obj.select_set(True)
        bpy.ops.export_scene.gltf(filepath=str(WORK/(name+'.glb')),use_selection=True,export_format='GLB',
                                  export_image_format='WEBP',export_image_quality=94,export_vertex_color='ACTIVE',export_animations=False)
    print(json.dumps({'solids':len(layout['blocks']),'instances':sum(map(len,layout['props'].values()))}))


if __name__=='__main__':
    generate()
