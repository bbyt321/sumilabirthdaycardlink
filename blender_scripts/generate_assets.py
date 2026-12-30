"""Optional Blender 4.x asset pass for Victoria Harbour Chaos.

The browser build uses procedural Three.js meshes so it stays fully offline in a fresh
checkout. This script provides a clean upgrade path for artists who want authored GLB
assets later. Run with Blender in background mode from the repository root.
"""

import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ASSET_DIR = os.path.join(ROOT, 'assets', 'models')
RENDER_DIR = os.path.join(ROOT, 'blender_renders')
os.makedirs(ASSET_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)


def make_mat(name, color, roughness=0.7, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return mat


def add_uv_sphere(name, location, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def add_cone(name, location, radius, depth, mat):
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=radius, radius2=0.0, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def build_pomeranian():
    fur = make_mat('Fur_White', (0.95, 0.92, 0.84), 0.92)
    pink = make_mat('Ear_Pink', (0.8, 0.34, 0.38), 0.7)
    root = bpy.data.objects.new('Pomeranian', None)
    bpy.context.collection.objects.link(root)
    for name, location, scale in [
        ('Body', (0, 0, 1.1), (1.2, 0.9, 1.1)),
        ('Head', (0, 0, 2.2), (0.9, 0.95, 0.9)),
        ('Tail', (0, 0.8, -1.2), (0.6, 0.7, 0.7)),
    ]:
        add_uv_sphere(name, location, scale, fur).parent = root
    for x in (-0.35, 0.35):
        ear = add_cone('Ear', (x, 0, 3.0), 0.35, 0.7, fur)
        ear.parent = root
        inner = add_cone('Ear_Inner', (x, 0.04, 3.0), 0.16, 0.42, pink)
        inner.parent = root
    return root


def build_blahaj():
    blue = make_mat('Plush_Blue', (0.18, 0.43, 0.55), 0.95)
    white = make_mat('Plush_Belly', (0.86, 0.83, 0.73), 1.0)
    root = bpy.data.objects.new('BLAHAJ', None)
    bpy.context.collection.objects.link(root)
    body = add_uv_sphere('Body', (0, 0, 1.0), (1.4, 0.7, 1.7), blue)
    body.parent = root
    belly = add_uv_sphere('Belly', (0, -0.35, 0.2), (1.2, 0.35, 1.0), white)
    belly.parent = root
    tail = add_cone('Tail', (0, 0, 2.0), 0.34, 1.3, blue)
    tail.rotation_euler.x = math.pi / 2
    tail.parent = root
    return root


def build_kappa():
    skin = make_mat('Kappa_Skin', (0.28, 0.52, 0.32), 0.88)
    shell = make_mat('Kappa_Shell', (0.12, 0.28, 0.22), 0.86)
    root = bpy.data.objects.new('KappaPolice', None)
    bpy.context.collection.objects.link(root)
    add_uv_sphere('Body', (0, 0, 1.0), (0.6, 0.45, 0.95), skin).parent = root
    add_uv_sphere('Shell', (0, 0.45, 1.2), (0.72, 0.35, 0.8), shell).parent = root
    add_uv_sphere('Head', (0, 0, 2.1), (0.55, 0.55, 0.55), skin).parent = root
    return root


def export_object(obj, filename):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=os.path.join(ASSET_DIR, filename), export_format='GLB', use_selection=True)


def preview():
    bpy.ops.object.camera_add(location=(10, -14, 9))
    camera = bpy.context.object
    camera.rotation_euler = (math.radians(64), 0, math.radians(34))
    bpy.context.scene.camera = camera
    bpy.ops.object.light_add(type='AREA', location=(4, -6, 12))
    bpy.context.object.data.energy = 1200
    bpy.context.object.data.shape = 'DISK'
    bpy.context.object.data.size = 7
    scene = bpy.context.scene
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = os.path.join(RENDER_DIR, 'stage1_preview.png')
    bpy.ops.render.render(write_still=True)


def main():
    clear_scene()
    pom = build_pomeranian()
    export_object(pom, 'pomeranian.glb')
    clear_scene()
    shark = build_blahaj()
    export_object(shark, 'blahaj.glb')
    clear_scene()
    kappa = build_kappa()
    export_object(kappa, 'kappa_police.glb')
    clear_scene()
    preview()


if __name__ == '__main__':
    main()
