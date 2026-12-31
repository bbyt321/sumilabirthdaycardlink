"""Generate the two shores, an editable Blender scene and the mobile map assets."""
import json
import random
import shutil
import sys
from functools import lru_cache
from math import cos, sin, tau, hypot, pi
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'blender_scripts'))
from surfaces import make_surfaces

OUT = ROOT / 'assets' / 'models'
WORK = ROOT / 'blender_renders'
BAKES = WORK / 'bakes'
R = random.Random(1028)
layout = dict(shore=130, piers=[], blocks=[], props={}, roads=[179, 306], streets=list(range(-400,401,100)))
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
    elif name in ('signs','glow'):
        link(colour.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = .4
    materials[name] = mat
    return mat


class Batch:
    """Use game coordinates (Y up). Convert to Blender coordinates only at the mesh boundary."""
    def __init__(self, name):
        self.name = name
        self.coords, self.faces, self.cols, self.uvs, self.slots, self.idx = [], [], [], [], [], []

    def face(self, points, c, mat='paint', uv=None):
        if mat not in self.slots:
            self.slots.append(mat)
        self.idx.append(self.slots.index(mat))
        self.faces.append(tuple(range(len(self.coords), len(self.coords)+len(points))))
        self.coords.extend((x,-z,y) for x,y,z in points)
        self.cols.extend(rgb(c) * len(points))
        self.uvs.extend(uv if uv is not None else [0.,0.]*len(points))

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
            u = max(1,round(hypot(pt[0]-a[0],pt[2]-a[2]) / (1.85*facade)))/16
            v = max(1,round(h/3.1))/8
            self.face([a,pt,hi[i],hi[i-1]], c, mat, (0,0,u,0,u,v,0,v))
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
    block(x,z,w,d,h)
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
                m.beam((left,5+(ht-5)*k/4,z+b*(d/2+.12)),(right,5+(ht-5)*(k+1)/4,z+b*(d/2+.12)),.45,'d2f0ff',4,'glow')
        for k in [0,4]: m.beam((x+4+k,h,z-7),(x+4+k,h+17-k,z-7),.38,steel)
        return
    m.prism(x,5,z,w-.45,h-5,d-.45,tint,cut,.96 if style=='ICC' else 1,'glass',R.uniform(.8,1.55))
    if style in ('IFC','Center','ICC'):
        for side in [-1,1]:
            for j in range(-5,6):
                off = j*w*.074
                crown = (10-abs(j)*1.5) if style=='IFC' else 1
                m.prism(x+off,4,z+side*d/2,.52,h-4+crown,.8,steel)
        for k in range(1,4):
            m.prism(x,h*k/4,z,w+.32,1,d+.32,steel,cut)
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


def skyline(s,collection):
    # Keep a clear line from each promenade to the avenue and across the side streets.
    towers = [(-150,264,34,31,167,'IFC'),(-46,264,30,32,136,'Bank'),(56,266,29,29,115,'Center')] if s==1 else [(145,253,36,35,193,'ICC'),(251,255,68,19,56,'M+')]
    for x,z,w,d,h,name in towers:
        m = Batch(name)
        tower(m,x,s*z,w,d,h,name)
        m.finish(collection)
    city = Batch('Skyline')
    for j,depth in enumerate([217,264,350,396]):
        for k in range(-5,5):
            for t in (26,72):
                x = k*100+t+R.randint(-3,3)
                if j==1 and any(abs(x-a) < w/2+20 for a,_,w,*_ in towers): continue
                if j==0 and ((s==1 and 100<x<200) or (s==-1 and -300<x<-100)): continue
                h = R.randint(*[(16,50),(28,87),(35,100),(45,132)][j])
                tower(city,x,s*(depth+R.randint(-4,4)),R.randint(23,34),R.randint(19,27),h,'residential')
    city.finish(collection)
    m = Batch('Peak foothills')
    for i in range(2):
        previous = None
        for x in range(-1000,1025,25):
            h = (91+sin(x*.021+i)*22 + sin(x*.039+s)*13+R.uniform(-6,6))*(1+i*.55)
            row = [(x+R.uniform(-11,11), y, s*(380+i*190+k*60+R.uniform(-12,12))) for k,y in enumerate([-4,h*.32,h*.71,h,0])]
            if previous:
                for j in range(4):
                    c=R.choice(['507c72','416b61','547d70','3f6e69'] if not i else ['789797','70929b'])
                    pts = [previous[j],row[j],row[j+1],previous[j+1]]
                    m.face(pts if s<0 else pts[::-1],c)
            previous=row
    m.finish(collection)


def landmarks(s,collection):
    if s==1:
        m=Batch('Central observation wheel')
        x,z,r = -91,156,18
        block(x,z,11,6,19)
        for side in (-1,1):
            for direction in (-1,1):
                m.beam((x+direction*9,.25,z+side*3.6),(x,21,z+side*1.7),.7,cream,7)
        for i in range(36):
            a,b = i*tau/36,(i+1)*tau/36
            for depth in (-1,1):
                pt = (x+r*cos(a),21+r*sin(a),z+depth)
                m.beam(pt,(x+r*cos(b),21+r*sin(b),z+depth),.25,cream,5,'glow')
                m.beam(pt,(x,21,z+depth),.075,steel)
            if i%2==0:
                u,v = x+r*cos(a),21+r*sin(a)
                m.prism(u,v-1,z,2.3,1.8,2.8,red,.45)
                m.prism(u,v-.5,z,2.38,1.0,2.85,'184155',.47)
                m.prism(u,v+.55,z,2.35,.21,2.83,'ff4038',.4,mat='glow')
        m.beam((x,21,z+2.1),(x,21,z-2.1),1.7,red,14)
        m.finish(collection)
        m=Batch('Wan Chai exhibition hall')
        x,z=150,216
        block(x,z,75,42,21)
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
        m=Batch('Golden Bauhinia')
        m.beam((209,0,154),(209,3.5,154),1.6,'846354',8,tip=.62)
        for i in range(5):
            t=i*tau/5
            m.beam((209,3.4,154),(209+2*cos(t),5.8,154+2*sin(t)),.28,'f5a333',8,tip=3.2)
        block(209,154,3,3,5)
    else:
        m=Batch('Tsim Sha Tsui clock')
        x,z=-33,-155
        block(x,z,7,7,30)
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
        m=Batch('Cultural Centre')
        for x in [-249,-151]:
            z=-218
            block(x,z,73,38,26)
            m.prism(x,0,z,72,9,39,'506976',mat='glass')
            for i in range(26):
                m.prism(x-35+i*2.8,9,z,2.83,5+.11*(i-11)**2,39,'deb99a',top=.98)
        for x in [-170,-85,0,85,170]:
            for j in range(10):
                r,t=(2 if j%2==0 else .88), (.88 if j%2==0 else 2)
                a,b=j*pi/5,(j+1)*pi/5
                m.face([(x,.025,-144),(x+t*sin(b),.025,-144+t*cos(b)),(x+r*sin(a),.025,-144+r*cos(a))],gold)
    m.finish(collection)


def put(name,x,z,angle=0,scale=1):
    layout['props'].setdefault(name,[]).append([x,z,round(angle,3),round(scale,3)])


def waterfront(s,collection):
    m=Batch('Quays and avenues')
    m.floor(0,s*276,1150,292,'stone',5)
    m.prism(0,-3,s*131,1150,2.99,2,'616765')
    m.floor(0,s*131,1150,1.2,'paint',20,.009,'a19788')
    for z in layout['roads']:
        m.floor(0,s*z,1150,17,'road',8,.012)
        for j in [-1,1]:
            m.floor(0,s*z+j*8,1150,.14,'paint',1,.026,gold)
            for offset in [.14,.42]: m.floor(0,s*z+j*offset,1150,.1,'paint',1,.024,cream)
        for x in range(-450,451,9):
            for k in [-4,4]: m.floor(x,s*z+k,3.4,.13,'paint',1,.023,cream)
    for x in layout['streets']:
        m.floor(x,s*252,12,166,'road',7,.03)
        for k in range(194,302,8): m.floor(x,s*k,.18,4,'paint',1,.046,cream)
        for z in layout['roads']:
            for j in [-1,1]:
                for k in range(-7,8,2): m.floor(x+j*8,s*z+k,3.1,.85,'paint',1,.037,'f9ce62')
                for k in range(-5,6,2): m.floor(x+k,s*z+j*10,.75,2.4,'paint',1,.047,'f9ce62')
            put('Lantern',x-11,s*(z-11),0,1.12)
    for x in range(-440,441,20):
        for z in (136,167):
            if abs(x+91)<13 and s>0: continue
            put('Lantern',x,s*z,pi if s==1 else 0)
        if x%100 and (s<0 or abs(x+91)>15):
            put('Palm',x+5,s*164,R.random()*tau,R.uniform(.75,1.16))
            put('Garden',x+4,s*160,pi if s==1 else 0)
            block(x+4,s*160,6,1.7,.61)
        if x%40==0:
            put('Seat',x+3,s*136,pi if s==1 else 0)
    piers=[-235,-118,18,310] if s>0 else [-315,-62,140,242]
    for x in range(-450,451,6):
        if any(abs(x-u)<14 for u in piers) or (x+450)%30==0: continue
        put('Rail',x,s*130.65)
    for x in piers:
        layout['piers'].append([x-10,s*111-19,x+10,s*111+19])
        m.prism(x,-1.2,s*111,20,1.18,38,'77665a')
        m.floor(x,s*111,20,38,'wood',6)
        for j in [-1,1]:
            for k in range(94,130,6):
                m.beam((x+j*9.55,-1,s*k),(x+j*9.55,.6,s*k),.22,charcoal,8)
                m.beam((x+j*9.55,.6,s*k),(x+j*9.55,.69,s*k),.25,gold,8)
            for k in [103,110,117,124]:
                m.prism(x+j*5,0,k*s,.36,5.7,.36,'397f6f')
                m.beam((x+j*5,3,k*s),(x+j*3,5.2,k*s),.13,cream)
        m.prism(x,5,s*113,13,.45,24,'3c7c72',top=.93)
        m.prism(x,5.45,s*113,12.6,1.1,24,'619991',top=.58)
        for k in [-1,1]:
            m.prism(x,3.82,s*113+k*11.95,10.25,1.22,.18,'18444b')
            m.sign(x,3.84,s*113+k*12.06,10,k,0 if s==1 else 1)
    for x in range(-450,451,100):
        for j in [-1,1]:
            a,b=x+j*19,s*157
            if s<0 and abs(a+33)<8: continue
            m.prism(a,0,b,12,4.2,7,cream,.3)
            block(a,b,12,7,4.6)
            m.prism(a,4.15,b,13,.35,8,charcoal)
            m.prism(a,4.5,b,12.8,.44,7.8,'176b67',top=.9)
            m.prism(a,1,b,11,2,7.2,'285463')
            m.sign(a,2.94,b-s*3.74,10.4,-s,R.randint(2,5))
            m.prism(a,.98,b-s*3.8,11,.15,1,'b87343')
            for k in range(-7,8):
                m.prism(a+k*.76,2.65,b-s*4.1,.76,.18,1.45,cream if k%2 else red)
                m.prism(a+k*.76,2.41,b-s*4.82,.76,.26,.08,cream if k%2 else red)
                if k%3==0: m.prism(a+k*.75,1,b-s*3.67,.12,1.6,.12,steel)
    m.finish(collection)


def kit(collection):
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
    groups={}
    for s,name in [(1,'hk_island_landmarks'),(-1,'kowloon_landmarks')]:
        groups[name] = new_collection(name)
        skyline(s,groups[name])
        landmarks(s,groups[name])
        waterfront(s,groups[name])
    groups['street_kit']=new_collection('Street furniture masters')
    kit(groups['street_kit'])
    props=new_collection('Linked promenade furniture')
    for obj in groups['street_kit'].objects:
        for x,z,a,k in layout['props'][obj.name[4:]]:
            inst=obj.copy()
            props.objects.link(inst)
            inst.location=(x,-z,0)
            inst.rotation_euler.z=a
            inst.scale=(k,k,k)
    groups['street_kit'].hide_render=True
    m=Batch('Harbour surface reference')
    m.floor(0,0,3000,260,'paint',1,-.34,'277784')
    m.finish(new_collection('Water level reference'))
    bpy.ops.object.light_add(type='SUN',location=(0,0,140))
    sun=bpy.context.object
    sun.rotation_euler=(.53,-.74,-.44)
    sun.data.energy=3.4
    sun.data.angle=.08
    sun.data.color=(1,.75,.51)
    sc.world=bpy.data.worlds.new('Sea mist')
    sc.world.color=(.55,.72,.9)
    bpy.ops.object.camera_add(location=(43,122,64))
    cam=bpy.context.object
    cam.data.lens=27
    cam.data.clip_end=2400
    cam.rotation_euler=(Vector((-54,-209,53))-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.camera=cam
    sc.render.engine='CYCLES'
    sc.cycles.samples=12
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
            area.spaces.active.clip_end=3000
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
                                  export_image_format='WEBP',export_image_quality=94,export_vertex_color='MATERIAL',export_animations=False)
    print(json.dumps({'solids':len(layout['blocks']),'instances':sum(map(len,layout['props'].values()))}))


if __name__=='__main__':
    generate()
