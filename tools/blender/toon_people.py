"""ORDER UP! chefs and customers built from the ChatGPT turnarounds (art/turn/*.png).

tools/art/turn_mesh.py cuts each figure out and works out its puffed-out parts; this script turns
them into Blender objects painted with the artwork, with each moving part's origin on its joint,
and exports the GLB the game loads.

Run: python3 tools/art/turn_mesh.py ... (see art/turn/README.txt), then
     .venv/bin/python tools/blender/toon_people.py chef|customers [--render]
Chef sets: OU_Chef_<set>_Body (hip), _Head (neck), _Arm_L/_Arm_R (shoulders), _Fore_L/_R (elbows), _Hand_L/_R
(wrists), _Leg_L/_Leg_R (hips); OU_Hand_Open is a modelled open hand the game swaps in for waving.
Customers: OU_Cust_<name>_Body (feet), OU_Cust_<name>_Head (neck).
Materials are OU_MAT_Toon_<set>, one picture each (front | back); the game lights them softly.
"""
import json
import os
import sys

import bpy
import bmesh  # noqa: E402  (bmesh needs bpy loaded first)

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import reset_scene, ROOT, BLEND_DIR, MODEL_DIR, check_renders  # noqa: E402

RENDER = '--render' in sys.argv
OUT = os.path.join(ROOT, 'art', 'turn', 'out')
CHEF_SETS = ['sam_m', 'sam_f', 'jo', 'alex', 'priya']
CUSTOMERS = ['hoodie', 'student', 'cap', 'granny', 'builder', 'office', 'dino', 'skater', 'postie', 'nurse', 'cyclist',
             'business', 'grandad', 'painter', 'footie', 'goth', 'raincoat', 'rider']


def toon_material(name):
    mat = bpy.data.materials.new('OU_MAT_Toon_' + name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    img = bpy.data.images.load(os.path.join(OUT, name + '.jpg'))
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    tex.interpolation = 'Linear'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.65
    return mat


def make_part(obj_name, part, pivot, mat, depth=1.0):
    # the puffed-out parts come out a little flat; depth fattens them front to back without changing the front view
    pivot = (pivot[0], pivot[1] * depth, pivot[2])
    me = bpy.data.meshes.new(obj_name + '_mesh')
    bm = bmesh.new()
    verts = [bm.verts.new((x - pivot[0], y * depth - pivot[1], z - pivot[2])) for x, y, z in part['pos']]
    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    for f, fu in zip(part['faces'], part['fuv']):
        try:
            face = bm.faces.new([verts[k] for k in f])
        except ValueError:
            continue
        for loop, uv in zip(face.loops, fu):
            loop[uv_layer].uv = uv
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(obj_name, me)
    bpy.context.collection.objects.link(obj)
    obj.location = pivot
    me.materials.append(mat)
    return obj


def open_hand():
    """OU_Hand_Open: a chubby open cartoon hand for waving (the painted hands are drawn side-on, so they hide
    their fingers). Right hand, wrist at the origin, fingers pointing down (-z), palm facing the front (-y);
    the game mirrors it for the left hand and tints it to each chef's skin."""
    from mathutils import Vector
    import math
    parts = []

    def blob(co, size, d=None):
        """an ellipsoid at co with half-sizes size; its long (z) axis turned onto direction d"""
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=1, location=co)
        o = bpy.context.active_object
        o.scale = size
        if d is not None:
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(d)
        parts.append(o)
    blob((0, 0, -0.012), (0.024, 0.017, 0.022))                      # wrist
    blob((0, 0, -0.045), (0.036, 0.016, 0.034))                      # palm
    # four fingers fanned a little, then the thumb out towards the body's middle (+x for the right hand)
    for x, ln, ang in ((-0.026, 0.026, -0.3), (-0.009, 0.031, -0.1), (0.009, 0.030, 0.1), (0.025, 0.024, 0.3)):
        d = Vector((math.sin(ang), 0, -math.cos(ang)))
        blob(Vector((x, 0, -0.07)) + d * ln * 0.85, (0.0098, 0.0098, ln), d)
    d = Vector((math.cos(0.7), -0.2, -math.sin(0.7))).normalized()
    blob(Vector((0.033, -0.004, -0.036)) + d * 0.02, (0.0105, 0.0105, 0.024), d)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    ob = bpy.context.active_object
    rm = ob.modifiers.new('rm', 'REMESH')
    rm.mode = 'VOXEL'
    rm.voxel_size = 0.0018
    sm = ob.modifiers.new('sm', 'SMOOTH')
    sm.factor, sm.iterations = 0.6, 3
    dec = ob.modifiers.new('dec', 'DECIMATE')
    dec.ratio = 0.16
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    me.name = 'OU_Hand_Open_mesh'
    for pg in me.polygons:
        pg.use_smooth = True
    mat = bpy.data.materials.new('OU_MAT_Hand')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
    bsdf.inputs['Roughness'].default_value = 0.6
    me.materials.append(mat)
    obj = bpy.data.objects.new('OU_Hand_Open', me)
    bpy.context.collection.objects.link(obj)
    return obj


def load(name):
    return json.load(open(os.path.join(OUT, name + '.json')))


def build_chefs():
    objs = []
    for s in CHEF_SETS:
        if not os.path.exists(os.path.join(OUT, s + '.json')):
            continue
        d = load(s)
        mat = toon_material(s)
        P, piv = d['parts'], d['pivots']
        # armA / legA sit on the image's left: the figure's own right side (Blender -x)
        names = {'body': 'Body', 'head': 'Head', 'armA': 'Arm_R', 'armB': 'Arm_L', 'legA': 'Leg_R', 'legB': 'Leg_L',
                 'foreA': 'Fore_R', 'foreB': 'Fore_L', 'handA': 'Hand_R', 'handB': 'Hand_L'}
        for k, nm in names.items():
            if k in P:
                objs.append(make_part(f'OU_Chef_{s}_{nm}', P[k], piv.get(k, (0, 0, 0)), mat, 1.5))
    objs.append(open_hand())
    return objs


def build_customers():
    objs = []
    for s in CUSTOMERS:
        if not os.path.exists(os.path.join(OUT, s + '.json')):
            continue
        d = load(s)
        mat = toon_material(s)
        P, piv = d['parts'], d['pivots']
        objs.append(make_part(f'OU_Cust_{s}_Body', P['body'], (0, 0, 0), mat, 1.35))
        objs.append(make_part(f'OU_Cust_{s}_Head', P['head'], piv['head'], mat, 1.35))
    return objs


def export(name, objs):
    os.makedirs(BLEND_DIR, exist_ok=True)
    blend = os.path.join(BLEND_DIR, name + '.blend')
    glb = os.path.join(MODEL_DIR, name + '.glb')
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_tangents=False, export_cameras=False,
                              export_lights=False, export_image_format='JPEG', export_jpeg_quality=88)
    tris = sum(len(o.data.polygons) * 2 for o in objs)
    print(f'ORDER UP asset "{name}": ~{tris} triangles, {os.path.getsize(glb) // 1024} KB -> {os.path.relpath(glb, ROOT)}')


def main():
    what = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else (sys.argv[1] if len(sys.argv) > 1 else 'chef')
    reset_scene()
    if what == 'chef':
        objs = build_chefs()
        export('chef', objs)
        if RENDER:
            sets = [s for s in CHEF_SETS if any(o.name.startswith(f'OU_Chef_{s}_') for o in objs)]
            for k, s in enumerate(sets):
                for o in objs:
                    if o.name.startswith(f'OU_Chef_{s}_'):
                        o.location.x += (k - (len(sets) - 1) / 2) * 0.9
            hand = bpy.data.objects['OU_Hand_Open']
            hand.location = (0.6 * len(sets) * 0.9 / 2 + 0.2, -0.3, 1.2)
            hand.scale = (4, 4, 4)
            hand.rotation_euler = (0, 0, 0)
            check_renders('toon_chefs', [('front', 0, 8), ('three', 35, 25), ('back', 180, 8)], (0, 0, 0.78), 1.9 * max(1, len(sets) * 0.55), size=(300 * len(sets), 560), distance=10)
    else:
        objs = build_customers()
        export('customers', objs)
        if RENDER:
            n = len(objs) // 2
            for k in range(n):
                for o in objs[2 * k:2 * k + 2]:
                    o.location.x += (k % 9 - 4) * 0.75
                    o.location.z += (1 - k // 9) * 1.6
            check_renders('toon_customers', [('front', 0, 8), ('back', 180, 8)], (0, 0, 1.4), 7.2, size=(1300, 720))


if __name__ == '__main__':
    main()
