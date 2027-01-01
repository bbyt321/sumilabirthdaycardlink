"""Game-ready, metre-scale companions. The joint poses are driven by movement in the APK."""
import math
from math import sin, cos, pi, tau, sqrt
import random
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'blender_renders'
R=random.Random(1737)
V=Vector


def xyz(v):return (v[0],-v[2],v[1])


def maps():
    rng=np.random.default_rng(411)
    # Groups of tapered guard hairs share a narrow soft undercoat at the root.
    hair=Image.new('RGBA',(512,512),(246,241,230,0))
    draw=ImageDraw.Draw(hair)
    for _ in range(1600):
        x=rng.normal(256,107)
        y=int(486-448*rng.uniform(.42,1)*max(.2,1-abs(x-256)/480))
        tone=int(rng.integers(212,257))
        dx=rng.normal(0,15)
        def strand(t):return (256+(x-256)*(1-.39*t)+dx*t**2+sin(t*5)*9,512+(y-512)*t)
        draw.line([strand(t/8) for t in range(9)],fill=(tone,tone-2,tone-7,255),width=int(rng.integers(2,7)))
    hair.save(OUT/'plume.png')
    y,x=np.indices((512,512))
    weave=np.cos((x+y)*pi/2)*3+np.cos((x-y)*pi/2)*4+rng.normal(0,5,x.shape)
    coat=np.clip(246+weave,0,255).astype('uint8')
    Image.fromarray(np.stack([coat]*3,axis=-1)).save(OUT/'nap.png')
    normal=np.stack([128+weave*2,128+np.roll(weave,1,axis=1)*2,251+weave*.27],axis=-1)
    Image.fromarray(np.clip(normal,0,255).astype('uint8')).save(OUT/'nap_normal.png')


def material(name):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    tree=m.node_tree
    link=tree.links.new
    shader=tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value={'Gloss':.16,'Fleece':.71,'Coat':.9,'Plume':.95}.get(name,.64)
    col=tree.nodes.new('ShaderNodeVertexColor');col.layer_name='Tint'
    col.location=(-800,40)
    rgb=col.outputs['Color']
    if name in ('Fleece','Plume','Coat'):
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.location=(-830,380)
        tex.image=bpy.data.images.load(str(OUT/('plume.png' if name=='Plume' else 'nap.png')),check_existing=True)
        mul=tree.nodes.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1
        mul.location=(-440,290)
        link(tex.outputs['Color'],mul.inputs[1]);link(rgb,mul.inputs[2]);rgb=mul.outputs[0]
        if name=='Plume':
            link(tex.outputs['Alpha'],shader.inputs['Alpha'])
            m.use_backface_culling=False
        elif name=='Fleece':
            bump=tree.nodes.new('ShaderNodeTexImage');bump.location=(-850,-350)
            bump.image=bpy.data.images.load(str(OUT/'nap_normal.png'),check_existing=True)
            bump.image.colorspace_settings.name='Non-Color'
            n=tree.nodes.new('ShaderNodeNormalMap');n.location=(-500,-300)
            n.inputs['Strength'].default_value=.34
            link(bump.outputs['Color'],n.inputs['Color']);link(n.outputs['Normal'],shader.inputs['Normal'])
    link(rgb,shader.inputs['Base Color'])
    if name=='Glint':
        link(rgb,shader.inputs['Emission Color']);shader.inputs['Emission Strength'].default_value=1.5
    return m


class Model:
    def __init__(self,name):
        self.name=name
        self.v=[];self.col=[];self.uv=[];self.skin=[];self.faces=[];self.ids=[];self.mats=[]
        self.joints={'Root':((0,0,0),None)}

    def vertex(self,pt,colour,weight,uv=(0,0)):
        self.v.append(xyz(pt))
        self.col.extend([(int(colour[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1])
        self.skin.append({weight:1} if isinstance(weight,str) else weight)
        self.uv.append(uv)
        return len(self.v)-1

    def face(self,ids,mat):
        if mat not in self.mats:self.mats.append(mat)
        self.faces.append(ids);self.ids.append(self.mats.index(mat))

    def loft(self,profile,axis,n,colour,weight,mat='Coat',caps=True):
        # Rings are (centre x,y,z, radius on each cross-sectional axis).
        u,w={'z':(V((1,0,0)),V((0,1,0))),'y':(V((1,0,0)),V((0,0,1))),'x':(V((0,1,0)),V((0,0,1)))}[axis]
        first=len(self.v)
        for j,(*p,a,b) in enumerate(profile):
            for i in range(n):
                t=tau*i/n
                pt=V(p)+u*(a*cos(t))+w*(b*sin(t))
                c=colour(pt,t) if callable(colour) else colour
                bone=weight(pt) if callable(weight) else weight
                k=self.vertex(pt,c,bone,(i/n,j/(len(profile)-1)))
                if j:
                    q=k+1 if i<n-1 else k+1-n
                    self.face((k-n,q-n,q,k),mat)
        if caps:
            self.face(tuple(range(first,first+n))[::-1],mat)
            self.face(tuple(range(len(self.v)-n,len(self.v))),mat)

    def oval(self,p,size,c,bone,mat='Coat',n=10,rows=6):
        x,y,z=p;a,b,d=size
        self.loft([(x,y+b*sin(t),z,a*cos(t),d*cos(t)) for t in np.linspace(-1.49,1.49,rows)],'y',n,c,bone,mat)

    def lock(self,base,normal,direction,width,length,bone,tint):
        n=V(normal).normalized();d=V(direction).normalized()
        tangent=n.cross(d).normalized()
        root=V(base)-n*.009
        for i,t in enumerate((0,.5,1)):
            mid=root+d*length*t+n*(.017*sin(t*pi*.84)+.014*t)
            for side in [-1,1]:
                k=self.vertex(mid+tangent*width*.5*side,tint if i<2 else 'fffefa',bone,((side+1)/2,t))
            if i:self.face((k-3,k-2,k,k-1),'Plume')

    def finish(self):
        data=bpy.data.armatures.new(self.name+' joints')
        rig=bpy.data.objects.new('RIG-'+self.name,data)
        bpy.context.collection.objects.link(rig)
        bpy.context.view_layer.objects.active=rig;rig.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        for name,(pivot,parent) in self.joints.items():
            b=data.edit_bones.new(name);b.head=xyz(pivot);b.tail=b.head+V((0,0,.044))
            if parent:b.parent=data.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        rig.show_in_front=True;data.display_type='STICK'
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v,[],self.faces)
        for mat in self.mats:mesh.materials.append(material(mat))
        mesh.polygons.foreach_set('material_index',self.ids)
        mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT').data.foreach_set('color',self.col)
        uv=mesh.uv_layers.new(name='UVMap')
        for loop in mesh.loops:uv.data[loop.index].uv=self.uv[loop.vertex_index]
        bm=bmesh.new();bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(mesh);bm.free()
        for f in mesh.polygons:f.use_smooth=True
        mesh.update()
        obj=bpy.data.objects.new('GEO-'+self.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent=rig
        mod=obj.modifiers.new('Companion pose','ARMATURE');mod.object=rig
        for joint in self.joints:obj.vertex_groups.new(name=joint)
        for i,weights in enumerate(self.skin):
            for k,w in weights.items():
                if w>0:obj.vertex_groups[k].add([i],w,'REPLACE')
        obj.select_set(True)
        print(self.name,len(mesh.vertices),'vertices',sum(len(p.vertices)-2 for p in mesh.polygons),'triangles')
        return rig


def dog():
    m=Model('Pomeranian')
    white,ivory,shadow,ink='fffdf8','f6ecdd','decec2','231b20'
    m.joints.update(Head=((0,.29,.104),'Root'),Tail=((0,.239,-.148),'Root'),Jaw=((0,.303,.178),'Head'))
    m.loft([(0,.2,-.208,.027,.04),(0,.198,-.18,.078,.092),(0,.197,-.115,.098,.109),
            (0,.201,-.04,.09,.10),(0,.221,.05,.104,.121),(0,.228,.1,.115,.133),
            (0,.227,.147,.10,.111),(0,.238,.186,.064,.082),(0,.25,.202,.026,.04)],'z',18,
           lambda p,t:shadow if p.y<.14 else ivory if p.y<.23 else white,'Root')
    m.loft([(0,.26,.13,.074,.074),(0,.295,.136,.107,.105),(0,.33,.136,.122,.111),
            (0,.368,.133,.112,.103),(0,.406,.128,.092,.084),(0,.428,.122,.058,.056),(0,.437,.122,.021,.024)],'y',22,white,'Head')
    # The nose bridge and cheek line taper together toward a rounded triangular nose.
    m.loft([(0,.331,.196,.076,.054),(0,.328,.232,.058,.041),(0,.331,.263,.041,.03),
            (0,.334,.282,.026,.022)],'z',14,ivory,'Head')
    m.oval((0,.299,.245),(.041,.019,.033),ink,'Jaw','Detail')
    m.oval((0,.291,.262),(.023,.009,.033),'dd717f','Jaw','Detail')
    m.oval((0,.282,.279),(.021,.012,.018),'f28b96','Jaw','Detail')
    m.loft([(0,.326,.283,.009,.007),(0,.34,.286,.023,.014),(0,.349,.285,.019,.01)],'y',12,'211e21','Head','Gloss')
    for s in [-1,1]:
        m.oval((s*.011,.34,.298),(.005,.0035,.0023),'0c0b0d','Head','Detail',7,4)
        m.oval((s*.021,.319,.26),(.03,.02,.022),white,'Head')
        m.loft([(s*.067,.383,.118,.049,.04),(s*.081,.416,.115,.04,.028),
                (s*.094,.462,.11,.021,.014),(s*.101,.489,.106,.003,.004)],'y',10,ivory,'Head')
        m.loft([(s*.075,.404,.144,.025,.01),(s*.086,.425,.141,.021,.006),
                (s*.097,.469,.119,.003,.003)],'y',8,'cd897c','Head','Detail')
        pt=(s*.056,.364,.219)
        m.oval(pt,(.022,.023,.015),'6b4e40','Head','Detail')
        m.oval((s*.056,.364,.224),(.0195,.020,.015),'2e211c','Head','Gloss',12)
        m.oval((s*.055,.366,.232),(.015,.016,.008),'111118','Head','Gloss')
        m.oval((s*.055-.005,.373,.24),(.0044,.0045,.002),'ffffff','Head','Glint',7,4)
        m.oval((s*.055+.006,.358,.24),(.0018,.0018,.001),'f9d9bc','Head','Glint',6,4)
        for front in [True,False]:
            x=s*.058;z=.104 if front else -.124
            joint=('Front' if front else 'Rear')+('L' if s<0 else 'R')
            m.joints[joint]=((x,.174,z),'Root')
            m.joints[joint+'Paw']=((x,.073,z),joint)
            m.loft([(x,.19,z,.046,.049),(x,.14,z+.012,.044,.045),(x,.10,z+(.002 if front else -.013),.029,.03),
                    (x,.07,z,.024,.024),(x,.03,z+.002,.021,.023)],'y',10,ivory,
                   lambda p:joint if p.y>.073 else joint+'Paw')
            m.oval((x,.025,z+.014),(.03,.024,.042),ivory,joint+'Paw',n=8,rows=5)
            for k in (-1,0,1):m.oval((x+k*.016,.016,z+.04),(.011,.015,.019),white,joint+'Paw',n=6,rows=4)
    m.loft([(0,.28,.088,.124,.132),(0,.292,.088,.125,.132),(0,.301,.088,.12,.13)],'y',22,'b63436','Root','Detail')
    m.oval((0,.265,.224),(.019,.021,.005),'f8ae38','Root','Gloss')
    # Curved plume sweeps up over the back. Cross sections follow its arc.
    for section in range(13):
        t=section/12;a=-.48+3.92*t
        radius=.034+.031*sin(pi*t)**.65-.02*t**5
        center=V((.03*t,.291+.088*sin(a),-.134-.103*cos(a)))
        for i in range(12):
            u=tau*i/12
            n=V((cos(u),sin(a)*sin(u),-cos(a)*sin(u)))
            k=m.vertex(center+n*radius,white if i%3 else ivory,'Tail',(i/12,t))
            if section:
                q=k+1 if i<11 else k-11
                m.face((k-12,q-12,q,k),'Coat')
    for i in range(72):
        t=R.random();a=-.39+3.6*t;u=i*2.4
        n=V((cos(u),sin(a)*sin(u),-cos(a)*sin(u)))
        p=V((.03*t,.291+.088*sin(a),-.134-.103*cos(a)))+n*(.029+.028*sin(pi*t)**.65)
        m.lock(p,n,(.09,cos(a)-.26,sin(a)),.05,.06,'Tail',ivory)
    for j in range(120):
        t=j*2.4;z=R.uniform(-.17,.136);y=.204+z*.11
        n=V((cos(t),sin(t),0))
        m.lock(V((0,y,z))+n*(.093+max(0,z)*.092),n,(n.x*.44,-.82,-.62),R.uniform(.043,.079),R.uniform(.047,.084),'Root',R.choice([ivory,white,'f1e5d5']))
    for j in range(110):
        t=j*2.4;h=R.uniform(.214,.321);n=V((cos(t),0,sin(t)))
        m.lock(V((0,h,.094))+n*.1,n,(n.x*.38,-1,n.z*.49),.065,R.uniform(.072,.11),'Root',R.choice([ivory,white]))
    for j in range(112):
        t=j*2.4;h=R.uniform(.303,.417);n=V((cos(t),0,sin(t)))
        if n.z>.48:continue
        m.lock(V((0,h,.127))+n*(.116*sqrt(max(.1,1-((h-.346)/.10)**2))),n,(n.x*.5,-.65,-.54),.049,R.uniform(.046,.08),'Head',white)
    return m.finish()


def shark():
    m=Model('Blue shark')
    blue,slate,pearl,ink='447e98','305d78','fff4e6','112735'
    m.joints.update(Spine=((0,.145,.09),'Root'),Tail=((0,.15,-.166),'Spine'),Fluke=((0,.153,-.326),'Tail'))
    def weights(pt):
        z=pt.z
        for a,b,key,nextkey in [(.23,.016,'Root','Spine'),(.016,-.254,'Spine','Tail'),(-.254,-.397,'Tail','Fluke')]:
            if z>=b:
                t=min(1,max(0,(a-z)/(a-b)))
                return {key:1-t,nextkey:t}
        return 'Fluke'
    def countershade(p,a):
        y=sin(a)
        if y<-.48:return pearl
        if y<-.22:return 'dee5e2'
        if y<0:return '7fadc0'
        return blue if y<.6 else slate
    profile=[(-.394,.159,.013,.014),(-.347,.152,.027,.029),(-.295,.15,.039,.046),(-.239,.146,.049,.06),
             (-.17,.144,.064,.076),(-.097,.145,.083,.094),(0,.146,.104,.116),(.08,.147,.122,.133),
             (.162,.148,.133,.141),(.239,.151,.138,.136),(.29,.151,.135,.126),(.342,.15,.124,.111),
             (.384,.149,.11,.095),(.424,.148,.089,.073),(.456,.154,.058,.043),(.471,.156,.031,.023),(.476,.156,.008,.009)]
    m.loft([(0,y,z,w,h) for z,y,w,h in profile],'z',28,countershade,weights,'Fleece')
    # Swept leading edges, narrow tips and a longer upper caudal lobe.
    m.loft([(0,.232,.039,.048,.118),(0,.275,.048,.039,.09),(0,.311,.042,.027,.064),
            (0,.357,.006,.018,.046),(0,.394,-.03,.01,.023),(0,.406,-.056,.003,.005)],'y',12,slate,'Spine','Fleece')
    for s in [-1,1]:
        joint='FinL' if s<0 else 'FinR'
        m.joints[joint]=((s*.095,.12,.126),'Root')
        m.loft([(s*x,y,z,h,d) for x,y,z,h,d in [(.07,.116,.13,.038,.087),(.13,.116,.124,.031,.082),
            (.174,.108,.104,.024,.069),(.227,.089,.064,.016,.054),(.273,.066,.015,.009,.029),
            (.297,.06,-.02,.003,.006)]],'x',12,lambda p,t:pearl if cos(t)<-.42 else blue,joint,'Fleece')
        m.loft([(s*.034,.11,-.148,.024,.052),(s*.08,.091,-.17,.017,.046),(s*.119,.075,-.222,.004,.009)],'x',9,blue,'Tail','Fleece')
        m.oval((s*.11,.18,.365),(.013,.018,.02),'2d5263','Root','Detail')
        m.oval((s*.116,.181,.366),(.011,.0155,.016),ink,'Root','Gloss',12)
        m.oval((s*.125,.187,.372),(.0035,.004,.004),'f9f8df','Root','Glint',7,4)
        m.oval((s*.062,.16,.451),(.006,.004,.007),ink,'Root','Detail',7,4)
        for j in range(5):
            z=.249-.013*j
            m.loft([(s*.126,.106,z,.002,.002),(s*.138,.144,z-.011,.002,.003),
                    (s*.134,.192,z-.006,.002,.002),(s*.123,.211,z,.001,.001)],'y',5,'25495e','Root','Detail')
        # The pale seam follows the boundary between the back and belly panels.
        m.loft([(s*w*.967,y-.245*h,z,.0018,.0019) for z,y,w,h in profile[1:-1]],'z',5,'bdd0cf',weights,'Detail')
    m.loft([(0,y,z,x,w) for y,z,x,w in [(.013,-.467,.004,.006),(.035,-.45,.009,.025),(.074,-.416,.014,.041),
        (.12,-.379,.023,.047),(.154,-.374,.03,.051),(.19,-.387,.026,.049),(.23,-.409,.022,.046),
        (.286,-.451,.017,.041),(.327,-.493,.009,.031),(.355,-.535,.003,.005)]],'y',12,slate,'Fluke','Fleece')
    # Curved smile, lower lip and soft, individually set fabric teeth.
    for i in range(23):
        t=i/11-1
        x=.098*t; y=.119+.017*t*t; z=.466-.067*t*t
        for h,d,c in [(.003,.001,'9f4b58'),(-.017*(1-t*t),-.006,'602834'),(-.025*(1-t*t),-.011,'db7881')]:
            k=m.vertex((x,y+h,z+d),c,'Root')
        if i:
            m.face((k-5,k-4,k-1,k-2),'Detail');m.face((k-4,k-3,k,k-1),'Detail')
    for j in range(-6,7):
        t=j/7;x=.098*t;y=.12+.017*t*t;z=.468-.067*t*t
        m.loft([(x,y,z,.006,.003),(x,y-.009*(1-.7*t*t),z-.002,.002,.001)],'y',5,pearl,'Root','Detail')
    return m.finish()


def generate():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    maps()
    sc=bpy.context.scene
    sc.unit_settings.system='METRIC'
    rigs=[]
    for fn,file in [(dog,'pomeranian'),(shark,'blahaj')]:
        bpy.ops.object.select_all(action='DESELECT')
        rig=fn();rigs.append(rig)
        bpy.ops.export_scene.gltf(filepath=str(OUT/(file+'.glb')),use_selection=True,export_format='GLB',
            export_image_format='WEBP',export_image_quality=96,export_vertex_color='ACTIVE',
            export_skins=True,export_animations=False)
    rigs[0].location=(-.38,0,0)
    rigs[0].rotation_euler.z=.33
    rigs[1].location=(.27,0,0)
    rigs[1].rotation_euler.z=-1.05
    bpy.ops.mesh.primitive_plane_add(size=20,location=(0,0,-.001))
    floor=bpy.context.object;floor.name='GEO-Studio'
    mat=bpy.data.materials.new('Pale teal');mat.diffuse_color=(.103,.234,.258,1);floor.data.materials.append(mat)
    sc.world=bpy.data.worlds.new('Studio');sc.world.color=(.48,.61,.76)
    bpy.ops.object.light_add(type='AREA',location=(-.87,-1.15,1.9))
    key=bpy.context.object;key.data.energy=65;key.data.size=1.45
    bpy.ops.object.light_add(type='AREA',location=(.5,1.1,1.54))
    rim=bpy.context.object;rim.data.energy=82;rim.data.size=1.15
    bpy.ops.object.camera_add(location=(0,-1.96,.81))
    sc.camera=bpy.context.object;sc.camera.data.lens=68
    sc.camera.rotation_euler=(V((0,0,.209))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
    sc.camera.data.lens=50
    sc.render.engine='CYCLES';sc.cycles.samples=12;sc.cycles.max_bounces=2;sc.cycles.use_denoising=False
    sc.render.threads_mode='FIXED';sc.render.threads=2
    sc.render.resolution_x=1280;sc.render.resolution_y=720;sc.render.resolution_percentage=100
    sc.render.filepath=str(OUT/'companions.png')
    for a in bpy.context.screen.areas:
        if a.type=='VIEW_3D':a.spaces.active.region_3d.view_perspective='CAMERA'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'blender_scripts'/'Companions.blend'),compress=True)
    bpy.ops.render.render(write_still=True)


if __name__=='__main__':generate()
