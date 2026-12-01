"""Shared helpers for ORDER UP! Blender scripts (adapted from DEAD AIR).

Run any script in this folder either inside Blender:
    blender --background --python tools/blender/<script>.py
or with the standalone Blender Python module (pip install bpy):
    python tools/blender/<script>.py

Conventions (see docs/ASSETS.md):
  * 1 Blender unit = 1 metre = 1 game unit.
  * Models face -Y in Blender (Blender's own "front"), which the glTF exporter
    turns into +Z, the game's forward direction.
  * Origin on the floor at the centre of the footprint.
  * Objects are named DA_<Category>_<Name>, materials OU_MAT_<Name>.
  * Each asset is saved as assets/blender/<name>.blend and exported to
    assets/models/<name>.glb with transforms applied.
"""
import os
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BLEND_DIR = os.path.join(ROOT, 'assets', 'blender')
MODEL_DIR = os.path.join(ROOT, 'assets', 'models')


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    bpy.context.preferences.filepaths.save_version = 0   # no .blend1 backup files
    return scene


def material(name, rgb, roughness=0.45, metallic=0.0, emission=0.0):
    """A reusable flat-colour toy-plastic material. rgb is 0..1 sRGB."""
    full = 'OU_MAT_' + name
    mat = bpy.data.materials.get(full)
    if mat:
        return mat
    mat = bpy.data.materials.new(full)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    lin = [c ** 2.2 for c in rgb]
    bsdf.inputs['Base Color'].default_value = (*lin, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission > 0:
        bsdf.inputs['Emission Color'].default_value = (*lin, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission
    return mat


def box(name, size, location, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel > 0:
        mod = obj.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat)
    return obj


def sphere(name, radius, location, mat, segments=16, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=location, segments=segments, ring_count=rings)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    return obj


def join(name, objects):
    """Join parts into one mesh with its origin on the floor at the centre."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name + '_mesh'
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    return obj


def triangle_count(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def save_and_export(name, objects):
    os.makedirs(BLEND_DIR, exist_ok=True)
    os.makedirs(MODEL_DIR, exist_ok=True)
    blend = os.path.join(BLEND_DIR, name + '.blend')
    glb = os.path.join(MODEL_DIR, name + '.glb')
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=False, export_tangents=False, export_cameras=False, export_lights=False)
    tris = sum(triangle_count(o) for o in objects)
    print(f'ORDER UP asset "{name}": {tris} triangles -> {os.path.relpath(blend, ROOT)}, {os.path.relpath(glb, ROOT)}')
    return blend, glb


# ---------------------------------------------------------------- modelling helpers
import math  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402


def _only(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def smooth(obj, angle=38):
    """Smooth shading with hard edges kept where faces meet at more than `angle` degrees."""
    me = obj.data
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(angle))
    return obj


def apply_modifiers(obj):
    _only(obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return obj


def apply_transform(obj):
    _only(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def rbox(name, size, location, mat, bevel=0.05, segments=2, rotation=(0, 0, 0), taper=1.0):
    """Rounded box. taper < 1 narrows the top, > 1 widens it. rotation is XYZ euler in radians."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    for v in obj.data.vertices:
        k = taper if v.co.z > 0 else 1.0
        v.co.x *= size[0] * k
        v.co.y *= size[1] * k
        v.co.z *= size[2]
    if bevel > 0:
        mod = obj.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'NONE'
        apply_modifiers(obj)
    obj.rotation_euler = rotation
    obj.location = location
    apply_transform(obj)
    obj.data.materials.append(mat)
    return smooth(obj)


def ellipsoid(name, radii, location, mat, segments=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0, 0, 0), segments=segments, ring_count=rings)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = radii
    obj.location = location
    apply_transform(obj)
    obj.data.materials.append(mat)
    return smooth(obj, 60)


def cyl(name, radius, depth, location, mat, axis='Z', verts=18, bevel=0.0, radius2=None):
    """Cylinder (or cone frustum if radius2 is given) along X, Y or Z."""
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=verts, location=(0, 0, 0))
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=radius, radius2=radius2, depth=depth, vertices=verts, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        mod = obj.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(60)
        apply_modifiers(obj)
    if axis == 'X':
        obj.rotation_euler = (0, math.radians(90), 0)
    elif axis == 'Y':
        obj.rotation_euler = (math.radians(90), 0, 0)
    obj.location = location
    apply_transform(obj)
    obj.data.materials.append(mat)
    return smooth(obj)


def point_along(obj, p0, p1):
    """Turn an object built along +Z so that it runs from p0 towards p1, centred between them."""
    p0, p1 = Vector(p0), Vector(p1)
    obj.rotation_euler = Vector((0, 0, 1)).rotation_difference((p1 - p0).normalized()).to_euler()
    obj.location = (p0 + p1) / 2
    apply_transform(obj)
    return obj


def limb(name, p0, p1, radius, mat, verts=14, bevel=0.0, extra=0.0):
    """A cylinder from p0 to p1 (extra lengthens it at both ends so joints overlap)."""
    length = (Vector(p1) - Vector(p0)).length + 2 * extra
    obj = cyl(name, radius, length, (0, 0, 0), mat, verts=verts, bevel=bevel)
    return point_along(obj, p0, p1)


def cut(obj, cutter, operation='DIFFERENCE', keep_cutter=False):
    """Boolean. Faces that come from the cutter keep the cutter's material."""
    mod = obj.modifiers.new('Cut', 'BOOLEAN')
    mod.operation = operation
    mod.object = cutter
    mod.solver = 'EXACT'
    mod.material_mode = 'TRANSFER'
    apply_modifiers(obj)
    if not keep_cutter:
        bpy.data.objects.remove(cutter, do_unlink=True)
    return obj


def text_solid(name, body, height, depth, location, mat, bold=0.035, widen=1.0, back=False, res=3):
    """A raised number or letter standing upright, facing -Y (or +Y if back)."""
    bpy.ops.object.text_add(location=(0, 0, 0))
    t = bpy.context.active_object
    t.data.body = body
    t.data.align_x = 'CENTER'
    t.data.align_y = 'CENTER'
    t.data.extrude = 0.05
    t.data.offset = bold
    t.data.resolution_u = res
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.active_object
    obj.name = name
    zs = [v.co.y for v in obj.data.vertices]
    xs = [v.co.x for v in obj.data.vertices]
    cx, cy = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
    k = height / (max(zs) - min(zs))
    for v in obj.data.vertices:
        v.co.x = (v.co.x - cx) * k * widen
        v.co.y = (v.co.y - cy) * k
        v.co.z = (1 if v.co.z > 0 else -1) * depth / 2
    obj.rotation_euler = (math.radians(90), 0, math.radians(180) if back else 0)
    obj.location = location
    apply_transform(obj)
    obj.data.materials.append(mat)
    return smooth(obj, 30)


def skin(obj, bone):
    """Bind every vertex of a rigid part to one bone."""
    group = obj.vertex_groups.new(name=bone)
    group.add(range(len(obj.data.vertices)), 1.0, 'REPLACE')
    return obj


def mirror_x(obj, name):
    """A mirrored copy across the YZ plane (for the other arm or leg)."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.collection.objects.link(copy)
    for v in copy.data.vertices:
        v.co.x = -v.co.x
    copy.location.x = -copy.location.x
    copy.data.flip_normals()
    for group in list(copy.vertex_groups):
        if group.name.endswith('.L'):
            group.name = group.name[:-2] + '.R'
    return copy


def _mesh_object(name, verts, faces, mat):
    mesh = bpy.data.meshes.new(name + '_mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    _only(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


def prism(name, outline, depth, location, mat, bevel=0.0, segments=2, side_mat=None):
    """A flat shape standing upright and facing -Y. outline is a list of (x, z) points; the shape
    is `depth` thick along Y. side_mat, if given, colours the edge all the way round."""
    n, h = len(outline), depth / 2
    lx, ly, lz = location
    verts = [(x + lx, ly - h, z + lz) for x, z in outline] + [(x + lx, ly + h, z + lz) for x, z in outline]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))]
    faces += [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    obj = _mesh_object(name, verts, faces, mat)
    if side_mat is not None:
        obj.data.materials.append(side_mat)
        for poly in obj.data.polygons:
            if abs(poly.normal.y) < 0.5:
                poly.material_index = 1
    if bevel > 0:
        mod = obj.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(30)
        apply_modifiers(obj)
    return smooth(obj, 40)


def gem(name, outline, rim, peak, location, mat, mat2=None, split='alternate'):
    """A faceted shape facing -Y and +Y: the outline (x, z points) with a raised point in the middle
    of each face, like a cut stone. Flat shaded. With mat2, facets take the two materials in turn
    (split='alternate') or by side (split='sides': mat on the left, mat2 on the right, seen from the front)."""
    n, h = len(outline), rim / 2
    lx, ly, lz = location
    verts = [(x + lx, ly - h, z + lz) for x, z in outline] + [(x + lx, ly + h, z + lz) for x, z in outline]
    verts += [(lx, ly - peak, lz), (lx, ly + peak, lz)]
    front, back = 2 * n, 2 * n + 1
    faces, kinds = [], []
    for i in range(n):
        j = (i + 1) % n
        mx = (outline[i][0] + outline[j][0]) / 2
        faces.append([front, i, j]); kinds.append(('f', i, mx))
        faces.append([back, j + n, i + n]); kinds.append(('b', i, mx))
        faces.append([i, i + n, j + n, j]); kinds.append(('s', i, mx))
    obj = _mesh_object(name, verts, faces, mat)
    if mat2 is not None:
        obj.data.materials.append(mat2)
        for poly in obj.data.polygons:
            c = poly.center
            mx = c.x - lx
            if abs(poly.normal.y) < 0.2 and abs(c.y - ly) < h + 1e-5:
                poly.material_index = 1                                   # the rim
            elif split == 'sides':
                poly.material_index = 1 if (mx > 0) == (c.y < ly) else 0   # same side whichever way it faces the camera
            else:
                poly.material_index = int(round(math.atan2(c.z - lz, mx) / math.tau * n - 0.5)) % 2
    for p in obj.data.polygons:
        p.use_smooth = False
    return obj


def star_outline(r_out, r_in, points=5):
    """A star's outline, first point straight up, anticlockwise seen from the front."""
    out = []
    for i in range(points * 2):
        a = math.radians(90) + i * math.pi / points
        r = r_out if i % 2 == 0 else r_in
        out.append((math.cos(a) * r, math.sin(a) * r))
    return out


def check_renders(name, views, look_at, ortho_scale, size=(420, 560), distance=8, reuse=None):
    """Cycles pictures of the scene from the given (label, degrees round the model) views, written to
    assets/blender/renders/<name>_<label>.png. Call after save_and_export: it adds a camera and lights."""
    import addon_utils
    addon_utils.enable('cycles')
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    target = Vector(look_at)
    if reuse:
        cam, lights = reuse
    else:
        world = bpy.data.worlds.new('OU_CheckWorld')
        world.use_nodes = True
        world.node_tree.nodes['Background'].inputs[0].default_value = (0.02, 0.012, 0.035, 1)
        world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
        scene.world = world
        cam_data = bpy.data.cameras.new('OU_CheckCam')
        cam_data.type = 'ORTHO'
        cam_data.ortho_scale = ortho_scale
        cam = bpy.data.objects.new('OU_CheckCam', cam_data)
        scene.collection.objects.link(cam)
        scene.camera = cam
        lights = []
        for i, (loc, energy) in enumerate([((-3, -5, 6), 430), ((4, -3, 3), 160), ((0, 5, 4), 190)]):
            light = bpy.data.lights.new(f'OU_CheckLight{i}', 'AREA')
            light.energy, light.size = energy * (ortho_scale / 2.08) ** 2, 5 * ortho_scale / 2.08
            lo = bpy.data.objects.new(f'OU_CheckLight{i}', light)
            scene.collection.objects.link(lo)
            lights.append((lo, Vector(loc) * (ortho_scale / 2.08)))
    out = os.path.join(BLEND_DIR, 'renders')
    os.makedirs(out, exist_ok=True)
    for label, angle, *tilt in views:
        a = math.radians(angle)
        t = math.radians(tilt[0]) if tilt else 0.0
        rot = Matrix.Rotation(a, 4, 'Z')
        cam.location = target + rot @ Vector((0, -math.cos(t) * distance, math.sin(t) * distance))
        cam.rotation_euler = (math.radians(90) - t, 0, a)
        for lo, loc in lights:                       # the lights turn with the camera
            lo.location = target + rot @ loc
            lo.rotation_euler = (target - lo.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out, f'{name}_{label}.png')
        bpy.ops.render.render(write_still=True)
    return cam, lights
