"""Author and export the Operation 16/1 Samoyed with the project's bpy runtime."""

import argparse
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFilter

import companions
from companions import Model


WHITE = 'fffdf6'
IVORY = 'f3efe6'
UNDERCOAT = 'e7dfd4'
COAT = 'Coat'
FUR = 'Plume'
DETAIL = 'Detail'
GLOSS = 'Gloss'


def smooth(start, end, value):
    t = min(1, max(0, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)


def section(profile, axis, value):
    for a, b in zip(profile, profile[1:]):
        if value <= b[axis]:
            t = (value - a[axis]) / (b[axis] - a[axis])
            return tuple(start + t * (end - start) for start, end in zip(a, b))
    return profile[-1]


def make_coat_maps(directory):
    rng = Random(161)
    size = 384
    coat = Image.new('L', (size, size), 249)
    draw = ImageDraw.Draw(coat)
    for _ in range(4100):
        x, y = rng.randrange(size), rng.randrange(size)
        draw.line((x, y, x + rng.randint(-2, 2), y + rng.randint(3, 18)),
                  fill=rng.randint(225, 255), width=1)
    coat.filter(ImageFilter.GaussianBlur(.42)).convert('RGB').save(directory / 'nap.png')

    # Densely overlapped strands at the base open into individual tapered tips.
    plume = Image.new('RGBA', (size, size), (250, 246, 238, 0))
    draw = ImageDraw.Draw(plume)
    for _ in range(690):
        root = min(.97, max(.03, rng.gauss(.5, .218)))
        bend = rng.uniform(-.11, .11)
        reach = rng.uniform(.36, .99) * (1 - abs(root - .5) * .63)
        shade = rng.randint(217, 255)
        width = rng.choice((1, 1, 2, 2, 3))
        path = [((.5 + (root - .5) * (1 - .37 * t) + bend * t**2) * size,
                 (1 - reach * t) * (size - 1)) for t in np.linspace(0, 1, 7)]
        draw.line(path[:5], fill=(shade, shade - 2, shade - 5, 255), width=width)
        draw.line(path[4:], fill=(shade, shade - 2, shade - 5, 255), width=1)
    plume.save(directory / 'plume.png')


def guard_hair(model, base, normal, flow, width, length, rise, weights, tint):
    direction = Vector(flow).normalized()
    across = normal.cross(direction).normalized() * width
    base -= normal * .006
    for row, (t, span) in enumerate(((0, .5), (.43, .61), (1, .36))):
        center = base + direction * (length * t) + normal * (rise * sin(t * 1.9))
        right = model.vertex(center + across * span, tint, weights, (1, t))
        left = model.vertex(center - across * span, tint, weights, (0, t))
        if row:
            model.face((right - 2, left - 2, left, right), FUR)


def torso(model, rng):
    body = [
        (0,.375,-.322,.015,.048), (0,.377,-.304,.073,.101), (0,.378,-.267,.106,.127),
        (0,.383,-.207,.117,.136), (0,.390,-.125,.116,.132), (0,.396,-.042,.119,.137),
        (0,.397,.039,.130,.151), (0,.397,.112,.135,.156), (0,.401,.173,.128,.150),
        (0,.407,.222,.103,.134), (0,.413,.260,.072,.106), (0,.419,.287,.027,.060),
        (0,.420,.296,.009,.027),
    ]
    ruff = [
        (0,.277,.141,.061,.068), (0,.307,.150,.117,.119), (0,.354,.163,.144,.139),
        (0,.401,.170,.151,.147), (0,.446,.174,.151,.138), (0,.490,.182,.137,.123),
        (0,.532,.192,.123,.104), (0,.568,.201,.109,.087), (0,.599,.216,.096,.070),
        (0,.627,.220,.073,.047), (0,.645,.227,.039,.032),
    ]

    def neck_weights(p):
        t = smooth(.435, .60, p.y)
        return {'Root': 1 - t, 'Head': t}

    model.loft(body, 'z', 28, lambda p, a: IVORY if sin(a) < -.18 else WHITE, 'Root')
    model.loft(ruff, 'y', 28, lambda p, a: IVORY if p.y < .4 else WHITE, neck_weights)

    for _ in range(375):
        z, a = rng.uniform(-.304, .254), rng.uniform(0, tau)
        _, y, _, width, height = section(body, 2, z)
        normal = Vector((cos(a), sin(a), 0))
        base = Vector((width * normal.x, y + height * normal.y, z))
        flow = (normal.x * .33, -.39, -.9)
        guard_hair(model, base, normal, flow, rng.uniform(.025,.055), rng.uniform(.035,.075),
                   rng.uniform(.011,.027), 'Root', rng.choice((WHITE, WHITE, IVORY)))

    for _ in range(430):
        y, a = rng.uniform(.319,.587), rng.uniform(0,tau)
        _, _, z, width, depth = section(ruff, 1, y)
        normal = Vector((cos(a), .12, sin(a))).normalized()
        base = Vector((width * cos(a), y, z + depth * sin(a)))
        flow = (normal.x * .33, -.87, normal.z * .42 - .18)
        guard_hair(model, base, normal, flow, rng.uniform(.027,.056), rng.uniform(.04,.095),
                   rng.uniform(.014,.036), neck_weights(base), rng.choice((WHITE, WHITE, IVORY)))


def legs(model, rng):
    for side, sign in (('L', -1), ('R', 1)):
        for front in (True, False):
            limb = ('Front' if front else 'Rear') + side
            bend = limb + ('Elbow' if front else 'Hock')
            paw = limb + 'Paw'
            if front:
                pivot = (.091,.382,.167)
                mid = (.106,.235,.153)
                wrist = (.104,.079,.183)
                profile = [(.102,.025,.188,.024,.028), (.104,.063,.182,.027,.030),
                           (.105,.115,.174,.026,.032), (.106,.185,.162,.032,.039),
                           (.105,.245,.151,.042,.047), (.099,.309,.156,.051,.062),
                           (.085,.365,.155,.059,.074), (.078,.416,.145,.044,.062)]
            else:
                pivot = (.081,.394,-.221)
                mid = (.099,.161,-.274)
                wrist = (.096,.068,-.239)
                profile = [(.096,.025,-.222,.024,.030), (.096,.061,-.234,.026,.031),
                           (.099,.108,-.260,.025,.031), (.1,.152,-.274,.031,.036),
                           (.101,.197,-.251,.037,.041), (.102,.246,-.204,.047,.057),
                           (.098,.304,-.205,.065,.073), (.077,.364,-.232,.070,.075),
                           (.066,.418,-.243,.047,.056)]

            for name, point, parent in ((limb, pivot, 'Root'), (bend, mid, limb), (paw, wrist, bend)):
                x, y, z = point
                model.joints[name] = ((sign * x, y, z), parent)

            def weights(p):
                hip = smooth(mid[1] - .043, mid[1] + .043, p.y)
                toe = 1 - smooth(wrist[1] - .022, wrist[1] + .023, p.y)
                body = smooth(pivot[1] - .019, pivot[1] + .053, p.y) * .76
                return {'Root': body, limb: hip * (1 - body), bend: (1 - hip) * (1 - toe), paw: toe}

            profile = [(sign * x,y,z,w,d) for x,y,z,w,d in profile]
            model.loft(profile, 'y', 14, lambda p, a: IVORY if p.y < .09 else WHITE, weights)
            x, _, z = wrist
            model.oval((sign * x,.027,z + .011),(.031,.027,.045),IVORY,paw,n=12,rows=7)
            for toe in (-1, 0, 1):
                model.oval((sign * x + toe * .017,.017,z + .044 - abs(toe) * .005),
                           (.013,.016,.018),WHITE,paw,n=8,rows=5)
            model.oval((sign * x,.004,z + .010),(.022,.003,.025),'3a3130',paw,DETAIL,8,4)

            for _ in range(46 if front else 69):
                y, a = rng.uniform(.136,.349), rng.uniform(0,tau)
                x, _, z, width, depth = section(profile, 1, y)
                normal = Vector((cos(a),0,sin(a)))
                base = Vector((x + normal.x * width, y, z + normal.z * depth))
                guard_hair(model, base, normal, (normal.x * .31,-1,-.48), .029,
                           rng.uniform(.022,.060), .012, weights(base), IVORY)


def eyes(model, sign):
    normal = Vector((sign * .72,.12,.69)).normalized()
    across = Vector((sign * normal.z,.17,-abs(normal.x))).normalized()
    up = normal.cross(across).normalized() * sign
    center = Vector((sign * .080,.604,.300))
    iris = model.vertex(center + normal * .013, '211513', 'Head')
    previous = None
    for scale, depth, tint in ((.40,.012,'251713'),(.73,.009,'463021'),(.89,.004,'261b18'),(1,0,'272021')):
        ring = []
        for i in range(20):
            a = i * tau / 20
            position = center + normal * depth + across * (.024 * scale * cos(a))
            position += up * (.013 * scale * sin(a) * (.50 + .50 * abs(sin(a))))
            ring.append(model.vertex(position, tint, 'Head'))
        for i, vertex in enumerate(ring):
            j = (i + 1) % len(ring)
            model.face((iris, vertex, ring[j]) if previous is None else
                       (previous[i], vertex, ring[j], previous[j]), GLOSS)
        previous = ring
    glint = center + normal * .013 + up * .004 + across * (-.005)
    model.oval(glint, (.0025,.0025,.0019), 'fdf4df', 'Head', GLOSS, 8, 5)


def head(model, rng):
    skull = [
        (0,.563,.146,.016,.044), (0,.572,.164,.052,.068), (0,.579,.191,.081,.079),
        (0,.579,.221,.098,.084), (0,.574,.250,.105,.077), (0,.569,.278,.103,.070),
        (0,.562,.303,.090,.069), (0,.554,.324,.077,.056), (0,.543,.349,.064,.043),
        (0,.540,.376,.056,.037), (0,.540,.402,.047,.030), (0,.542,.424,.033,.023),
        (0,.544,.434,.016,.015),
    ]
    model.loft(skull, 'z', 30, lambda p, a: IVORY if p.y < .529 else WHITE, 'Head')
    model.loft([(0,.513,.416,.007,.006),(0,.528,.431,.025,.010),(0,.540,.437,.031,.014),
                (0,.555,.434,.024,.012),(0,.559,.429,.015,.007)], 'y', 18, '242122', 'Head', GLOSS)

    for s in (-1, 1):
        ear = [(.060,.619,.220,.050,.045), (.074,.649,.216,.047,.036),
               (.082,.680,.211,.035,.026), (.093,.710,.206,.021,.017),
               (.099,.735,.200,.011,.010), (.100,.746,.200,.004,.004)]
        model.loft([(s*x,y,z,w,d) for x,y,z,w,d in ear], 'y', 16, WHITE, 'Head')
        model.loft([(s*.072,.649,.247,.025,.010),(s*.081,.675,.235,.025,.012),
                    (s*.092,.705,.222,.015,.008),(s*.099,.733,.207,.003,.002)],
                   'y', 12, 'c7b8b0', 'Head', DETAIL)
        eyes(model, s)
        model.oval((s*.017,.538,.449),(.006,.0038,.0017),'100e11','Head',DETAIL,8,5)

    for _ in range(145):
        z, a = rng.uniform(.155,.303), rng.uniform(0,tau)
        if sin(a) > .30 and z > .24:
            continue
        _, y, _, width, height = section(skull, 2, z)
        normal = Vector((cos(a),sin(a),-.17)).normalized()
        base = Vector((width * cos(a),y + height * sin(a),z))
        guard_hair(model, base, normal, (normal.x * .56,-.79,-.52), .030, rng.uniform(.026,.055),
                   .015, 'Head', WHITE)

    # Separate the lower jaw from the skull so the smile can open cleanly during a bark.
    model.loft([(0,.514,.290,.021,.021),(0,.500,.321,.060,.023),(0,.484,.352,.050,.017),
                (0,.481,.379,.043,.013),(0,.482,.405,.031,.012),(0,.486,.416,.014,.008)],
               'z', 18, IVORY, 'Jaw')
    for i in range(41):
        t = i / 20 - 1
        a = abs(t)
        z = .432 - .126 * a**1.66
        top = .517 + .032 * a**2
        _, y, _, width, height = section(skull, 2, z)
        x = width * sqrt(max(0, 1 - ((top - y) / height)**2))
        x = (x + .003) * min(1, a * 5) * (-1 if t < 0 else 1)
        bottom = top - .032 * (1 - a**1.66)
        weights = {'Head': smooth(.69, 1, a), 'Jaw': 1 - smooth(.69, 1, a)}
        model.vertex((x,top + .001,z),'211919','Head')
        model.vertex((x,top - .006,z + .003),'25171a','Head')
        k = model.vertex((x * .86,bottom,z - .013 * (1 - a)),'342124',weights)
        if i:
            model.face((k-5,k-4,k-1,k-2),DETAIL)
            model.face((k-4,k-3,k,k-1),DETAIL)

    model.loft([(0,.498,.344,.010,.006),(0,.494,.368,.021,.008),(0,.490,.396,.024,.008),
                (0,.483,.418,.020,.007),(0,.482,.428,.012,.005),(0,.483,.432,.004,.002)],
               'z', 16, 'b96b75', 'Jaw', DETAIL)
    model.oval((0,.491,.406),(.0014,.001,.018),'94515c','Jaw',DETAIL,8,5)


def tail(model, rng):
    def profile(t):
        angle = -.78 + 3.96 * t
        center = Vector((.080*t,.530 + .116*sin(angle),-.254 - .146*cos(angle)))
        radius = .034 + .036*sin(pi*t)**.65 - .030*t**4
        return center, radius, angle

    def weights(t):
        w = smooth(.30,.85,t)
        return {'Tail': 1 - w, 'TailTip': w}

    model.joints['TailTip'] = (profile(.52)[0], 'Tail')
    start = len(model.v)
    sides = 16
    for i in range(21):
        t = i / 20
        center, radius, angle = profile(t)
        for j in range(sides):
            a = j * tau / sides
            normal = Vector((cos(a),sin(angle)*sin(a),-cos(angle)*sin(a)))
            k = model.vertex(center + normal * radius, IVORY if j % 3 == 0 else WHITE, weights(t), (j/sides,t))
            if i:
                nxt = k + 1 if j < sides - 1 else k + 1 - sides
                model.face((k-sides,nxt-sides,nxt,k),COAT)
    model.face(tuple(reversed(range(start,start+sides))), COAT)
    model.face(tuple(range(len(model.v)-sides,len(model.v))), COAT)

    for _ in range(240):
        t, a = rng.uniform(.035,.985), rng.uniform(0,tau)
        center, radius, angle = profile(t)
        normal = Vector((cos(a),sin(angle)*sin(a),-cos(angle)*sin(a)))
        guard_hair(model, center + normal * radius, normal, (.15,cos(angle),sin(angle)),
                   rng.uniform(.029,.055), rng.uniform(.035,.082), .024, weights(t), rng.choice((IVORY, WHITE)))


def make_samoyed():
    model = Model('Samoyed')
    model.joints.update(Head=((0,.511,.172),'Root'), Jaw=((0,.506,.285),'Head'),
                        Tail=((0,.443,-.265),'Root'))
    rng = Random(161)
    torso(model, rng)
    legs(model, rng)
    head(model, rng)
    tail(model, rng)
    rig = model.finish()
    # A comparison shader lets Blender and glTF use the same cutout threshold.
    plume = bpy.data.materials[FUR].node_tree
    alpha = plume.nodes.get('Principled BSDF').inputs['Alpha']
    texture_alpha = alpha.links[0].from_socket
    cutout = plume.nodes.new('ShaderNodeMath')
    cutout.operation = 'GREATER_THAN'
    cutout.inputs[1].default_value = .43
    plume.links.new(texture_alpha, cutout.inputs[0])
    plume.links.new(cutout.outputs[0], alpha)
    return rig


def point_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def add_studio(scene):
    studio = bpy.data.collections.new('Studio Preview')
    scene.collection.children.link(studio)

    def move_to_studio(obj):
        for collection in list(obj.users_collection):
            collection.objects.unlink(obj)
        studio.objects.link(obj)

    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.002))
    floor = bpy.context.object
    floor.name = 'GEO-Studio Floor'
    floor_mat = bpy.data.materials.new('Studio Blue')
    floor_mat.diffuse_color = (.074,.145,.186,1)
    floor.data.materials.append(floor_mat)
    move_to_studio(floor)

    scene.world = bpy.data.worlds.new('Studio Sky')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.31,.40,.53,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .32
    for name, location, watts, size, color in (
        ('Key', (1.10,-1.65,1.80), 85, 1.15, (1,.91,.80)),
        ('Fill', (-1.38,-.60,1.05), 40, 1.45, (.80,.90,1)),
        ('Rim', (.05,1.27,1.52), 110, .98, (.86,.93,1)),
    ):
        lamp = bpy.data.lights.new('LGT-' + name, 'AREA')
        lamp.energy, lamp.size, lamp.color = watts, size, color
        light = bpy.data.objects.new(lamp.name, lamp)
        studio.objects.link(light)
        light.location = location
        point_at(light, (0,0,.43))

    camera = bpy.data.cameras.new('CAM-Samoyed')
    scene.camera = bpy.data.objects.new(camera.name, camera)
    studio.objects.link(scene.camera)
    scene.camera.location = (1.37,-1.34,.86)
    point_at(scene.camera, (0,-.015,.385))
    camera.lens = 57
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1040, 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.region_3d.view_perspective = 'CAMERA'


def generate(render):
    root = Path(__file__).resolve().parents[1]
    export = root / 'assets/models/operation/samoyed.glb'
    export.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = 'Samoyed'
    scene.unit_settings.system = 'METRIC'

    with TemporaryDirectory(prefix='samoyed-fur-') as textures:
        companions.OUT = Path(textures)
        make_coat_maps(companions.OUT)
        make_samoyed()
        bpy.ops.file.pack_all()
        bpy.ops.export_scene.gltf(filepath=str(export), use_selection=True, export_format='GLB',
                                  export_vertex_color='ACTIVE', export_skins=True, export_animations=False)

    add_studio(scene)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(root / 'blender_scripts/Samoyed.blend'), compress=True)
    if render:
        scene.render.filepath = str(render.resolve())
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--render', type=Path, help='Optional studio preview output path')
    generate(parser.parse_args().render)
