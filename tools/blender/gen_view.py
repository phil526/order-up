"""Look at a generated chef GLB: python gen_view.py <in.glb> <label>  -> assets/blender/renders/gen_<label>_*.png"""
import os, sys
import bpy
sys.path.insert(0, os.path.dirname(__file__))
from ou_common import reset_scene, check_renders  # noqa: E402
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
reset_scene()
bpy.ops.import_scene.gltf(filepath=args[0])
from mathutils import Vector
pts = [o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
print('bounds', lo, hi)
for o in bpy.data.objects:
    print(o.name, o.type, tuple(round(v, 3) for v in o.location), tuple(round(v, 3) for v in o.rotation_euler), tuple(round(v, 3) for v in o.scale))
h = hi.z - lo.z
check_renders('gen_' + args[1], [('front', 0, 6), ('three', 35, 18), ('side', 90, 6), ('back', 180, 6)], ((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z + h / 2), h * 1.12, size=(480, 600), distance=10)
