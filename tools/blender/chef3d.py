"""ORDER UP! chefs as real rigged 3D models (30 Nov 2026).

The ChatGPT turnaround crops (front + back on white) went through Higgsfield's Meshy multi-image-to-3D with a
humanoid rig; the downloads sit in art/gen3d/<set>.glb. This script tidies each one for the game and writes
assets/models/chef3d.glb:
  * one armature per chef, OU_Chef3D_<set>, standing on the ground, 1.55 m tall, facing -Y (Blender front)
  * its skinned mesh OU_Chef3D_<set>_Mesh, simplified by tools/art/glb_simplify.mjs (seam-safe) to keep the page small
  * its picture shrunk to TEX px, material OU_MAT_Chef3D_<set>; the generator's sample animation is dropped
Bones keep the generator's names (Hips, Spine, Spine01, Spine02, neck, Head, Left/RightShoulder, Left/RightArm,
Left/RightForeArm, Left/RightHand, Left/RightUpLeg, Left/RightLeg, Left/RightFoot, Left/RightToeBase).
Run: .venv/bin/python tools/blender/chef3d.py [--render]
"""
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import reset_scene, ROOT, BLEND_DIR, MODEL_DIR, check_renders  # noqa: E402

SETS = ['sam_m', 'sam_f', 'jo', 'alex', 'priya', 'theo', 'kenji', 'arjun', 'mei']
SRC = os.environ.get('OU_SRC') or os.path.join(ROOT, 'art', 'gen3d')
TRIS = int(os.environ.get('OU_TRIS', 0))   # 0 = keep every triangle (decimating smeared the faces, 30 Nov)
TEX = int(os.environ.get('OU_TEX', 1024))
HEIGHT = 1.55


def clear_all():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def take(set_):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, set_ + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    meshes = [o for o in new if o.type == 'MESH']
    for o in new:
        if o is not arm and o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    if arm.animation_data:
        arm.animation_data_clear()
    mesh = meshes[0]
    arm.name = f'OU_Chef3D_{set_}'
    mesh.name = f'OU_Chef3D_{set_}_Mesh'
    # bake the import's 0.01 scale into the armature so the bones are in metres
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True); mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    # stand on the ground, centred, exactly HEIGHT tall
    bpy.context.view_layer.update()
    pts = [mesh.matrix_world @ v.co for v in mesh.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    k = HEIGHT / (hi.z - lo.z)
    arm.location = (-(lo.x + hi.x) / 2 * k, -(lo.y + hi.y) / 2 * k, -lo.z * k)
    arm.scale = (k, k, k)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # fewer triangles (weights come along with the vertices)
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    if TRIS and tris > TRIS:
        bpy.context.view_layer.objects.active = mesh
        d = mesh.modifiers.new('dec', 'DECIMATE')
        d.ratio = TRIS / tris
        d.use_symmetry = True; d.symmetry_axis = 'X'
        bpy.ops.object.modifier_move_to_index(modifier='dec', index=0)
        bpy.ops.object.modifier_apply(modifier='dec')
    # the picture: smaller, and its own material name
    mat = mesh.data.materials[0]
    mat.name = f'OU_MAT_Chef3D_{set_}'
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            img = n.image
            img.name = f'OU_Chef3D_{set_}_tex'
            if img.size[0] > TEX:
                img.scale(TEX, TEX)
    # tangents are not needed
    return arm, mesh


def main():
    reset_scene()
    clear_all()
    objs = []
    for s in SETS:
        if os.path.exists(os.path.join(SRC, s + '.glb')):
            arm, mesh = take(s)
            objs += [arm, mesh]
            print(s, 'tris', sum(len(p.vertices) - 2 for p in mesh.data.polygons), 'bones', len(arm.data.bones))
    os.makedirs(BLEND_DIR, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'chef3d.blend'))
    glb = os.environ.get('OU_OUT') or os.path.join(MODEL_DIR, 'chef3d.glb')
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_skins=True,
                              export_animations=False, export_texcoords=True, export_normals=True, export_tangents=False,
                              export_cameras=False, export_lights=False, export_image_format='JPEG', export_jpeg_quality=78)
    # skin weights as bytes, UVs as 16-bit: about a fifth smaller
    import subprocess
    # fewer triangles that keep the picture's seams, normals as bytes (Blender's Decimate smeared the faces)
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'art', 'glb_simplify.mjs'), glb, '--ratio', os.environ.get('OU_RATIO', '0.6'), '--error', os.environ.get('OU_ERR', '0.01')], check=True)
    subprocess.run(['python3', os.path.join(ROOT, 'tools', 'art', 'glb_pack.py'), glb], check=True)
    # 16-bit positions + WebP pictures (5 Dec: room for 9 chefs in the 16 MB page)
    subprocess.run(['python3', os.path.join(ROOT, 'tools', 'art', 'glb_squeeze.py'), glb, '--tex', os.environ.get('OU_TEX_OUT', '768'), '--q', '75'], check=True)
    print(f'ORDER UP asset "chef3d": {os.path.getsize(glb) // 1024} KB')
    if '--render' in sys.argv:
        arms = [o for o in objs if o.type == 'ARMATURE']
        for k, a in enumerate(arms):
            a.location.x += (k - (len(arms) - 1) / 2) * 0.9
        tag = os.environ.get('OU_TAG', '')
        if '--faces' in sys.argv:
            check_renders('chef3d_faces' + tag, [('front', 0, 6), ('three', 30, 6)], (0, 0, 1.3), 0.9 * len(arms), size=(400 * len(arms), 440), distance=10)
        else:
            check_renders('chef3d' + tag, [('front', 0, 8), ('three', 35, 25), ('back', 180, 8)], (0, 0, 0.78), 1.9 * max(1, len(arms) * 0.55), size=(300 * len(arms), 560), distance=10)


if __name__ == '__main__':
    main()
