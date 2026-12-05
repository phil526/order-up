"""ORDER UP! people: chef Sam (young man and young woman heads) and the Sub-Lime customers.

Style A from the approved ChatGPT sheet (art/concept 01): chunky friendly 3D people with big heads
and hands, white chef jacket with lime piping, carrot badge, green apron, black-and-white checked
trousers rolled at the ankle, red trainers, a tea towel, and the Sub-Lime lime visor.

Run: .venv/bin/python tools/blender/people.py [--render]
Writes assets/blender/chef.blend + assets/models/chef.glb, and customers.blend/.glb.

Every moving part is its own object with its origin on its joint (hip, neck, shoulder), so the
game can turn it about that point. Materials the game recolours per player are named
OU_MAT_Skin, OU_MAT_Hair (and OU_MAT_Accent for the restaurant colour).
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import (reset_scene, material, rbox, ellipsoid, cyl, limb, join, save_and_export,
                       check_renders, smooth, apply_transform, _only)

RENDER = '--render' in sys.argv


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def M(name, hexc, rough=0.5, **kw):
    return material(name, hexrgb(hexc), roughness=rough, **kw)


def set_origin(obj, point):
    bpy.context.scene.cursor.location = point
    _only(obj)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.context.scene.cursor.location = (0, 0, 0)
    return obj


def group(name, parts, pivot):
    obj = join(name, parts)
    return set_origin(obj, pivot)


def checked_tube(name, r_top, r_bot, z_top, z_bot, x, mat_a, mat_b, cols=12, rows=5):
    """A trouser leg with a black-and-white check: faces alternate two materials."""
    bpy.ops.mesh.primitive_cone_add(vertices=cols, radius1=r_bot, radius2=r_top, depth=z_top - z_bot,
                                    location=(x, 0, (z_top + z_bot) / 2), end_fill_type='NOTHING')
    obj = bpy.context.active_object
    obj.name = name
    _only(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.subdivide(number_cuts=rows - 1)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.data.materials.append(mat_a)
    obj.data.materials.append(mat_b)
    for p in obj.data.polygons:
        c = p.center
        a = (math.atan2(c.y, c.x - x) + math.pi) / (2 * math.pi)
        i = int(a * cols)
        j = int((c.z - z_bot) / (z_top - z_bot) * rows)
        p.material_index = (i + j) % 2
    return smooth(obj, 50)


# ------------------------------------------------------------------ the chef
def build_chef():
    skin = M('Skin', '#f2c29b', 0.6)
    hair = M('Hair', '#6b3a1f', 0.55)
    white = M('Jacket', '#fbf8f0', 0.55)
    lime = M('Accent', '#8cd12e', 0.45)
    apron = M('Apron', '#2f6b3a', 0.6)
    black = M('CheckDark', '#25252b', 0.6)
    cream = M('CheckLight', '#f4f1ea', 0.6)
    red = M('Shoe', '#d8312e', 0.4)
    sole = M('Sole', '#fafafa', 0.5)
    eye = M('Eye', '#2a1a12', 0.2)
    shine = M('Shine', '#ffffff', 0.1)
    mouth = M('Mouth', '#8a2e2a', 0.5)
    tongue = M('Tongue', '#e0646a', 0.5)
    blush = M('Blush', '#f39a8e', 0.7)
    carrot = M('Carrot', '#f08a1e', 0.45)
    leaf = M('Leaf', '#4caf3a', 0.5)
    towelr = M('TowelRed', '#d8443c', 0.7)
    brow = M('Brow', '#4a2814', 0.6)
    out = []

    HIP = 0.46
    # legs: baggy checked trousers to the ankle, a fat rolled cuff, red canvas high-tops. Origin at the hip.
    for side, sx in (('L', 1), ('R', -1)):
        x = 0.1 * sx
        trouser = checked_tube(f'leg{side}', 0.104, 0.098, HIP + 0.04, 0.2, x, black, cream, cols=14, rows=6)
        cuff = cyl(f'cuff{side}', 0.104, 0.06, (x, 0, 0.19), cream, verts=18, bevel=0.02)
        cuffline = cyl(f'cuffl{side}', 0.106, 0.012, (x, 0, 0.205), black, verts=18)
        hi = cyl(f'hightop{side}', 0.068, 0.09, (x, 0.005, 0.13), red, verts=16, bevel=0.015)
        collar_ = cyl(f'shoecol{side}', 0.072, 0.02, (x, 0.005, 0.17), sole, verts=16, bevel=0.006)
        shoe = rbox(f'shoe{side}', (0.112, 0.19, 0.09), (x, -0.04, 0.06), red, bevel=0.04, segments=3)
        sol = rbox(f'sole{side}', (0.12, 0.2, 0.035), (x, -0.04, 0.018), sole, bevel=0.014)
        toe = ellipsoid(f'toe{side}', (0.056, 0.04, 0.034), (x, -0.118, 0.052), sole, segments=12, rings=8)
        laces = [rbox(f'lace{side}{k}', (0.06, 0.016, 0.01), (x, -0.07 + k * 0.03, 0.105 + k * 0.012), sole, bevel=0.004, rotation=(math.radians(-25), 0, 0)) for k in range(3)]
        dot = cyl(f'ankledot{side}', 0.018, 0.01, (x + 0.068 * sx, 0.0, 0.13), sole, axis='X', verts=10)
        out.append(group(f'OU_Chef_Leg_{side}', [trouser, cuff, cuffline, hi, collar_, shoe, sol, toe, dot] + laces, (x, 0, HIP)))

    # body: a double-breasted chef jacket with lime piping, mandarin collar, carrot badge, a long green
    # apron and a red gingham tea towel tucked in at the side. Origin at the hips.
    jacket = rbox('jacket', (0.37, 0.28, 0.44), (0, 0, HIP + 0.2), white, bevel=0.1, segments=4, taper=0.9)
    collar = cyl('collar', 0.105, 0.06, (0, 0, HIP + 0.425), white, verts=20, bevel=0.018)
    collar_edge = cyl('collaredge', 0.108, 0.014, (0, 0, HIP + 0.452), lime, verts=20)
    # the front flap: a lime-piped edge running down from the collar, two rows of buttons
    pipe = rbox('piping', (0.02, 0.02, 0.34), (0.03, -0.142, HIP + 0.22), lime, bevel=0.008, rotation=(0, math.radians(-6), 0))
    pipe2 = rbox('pipingtop', (0.13, 0.02, 0.02), (-0.02, -0.13, HIP + 0.39), lime, bevel=0.008, rotation=(0, math.radians(18), 0))
    hem = rbox('hem', (0.375, 0.285, 0.025), (0, 0, HIP + 0.0), lime, bevel=0.012)
    buttons = []
    for col in (-0.06, 0.085):
        for i in range(3):
            buttons.append(ellipsoid(f'btn{col}{i}', (0.015, 0.009, 0.015), (col, -0.142, HIP + 0.32 - i * 0.075), lime, 8, 6))
    badge = cyl('badge', 0.03, 0.055, (-0.1, -0.128, HIP + 0.33), carrot, axis='Z', verts=10, radius2=0.004)
    badge.rotation_euler = (0, math.radians(-150), 0)
    apply_transform(badge)
    badge_leaf = ellipsoid('badgeleaf', (0.013, 0.008, 0.022), (-0.085, -0.138, HIP + 0.37), leaf, 8, 6)
    ap = rbox('apron', (0.35, 0.04, 0.36), (0, -0.15, HIP - 0.01), apron, bevel=0.025, taper=0.92)
    ap_band = rbox('apronband', (0.385, 0.295, 0.04), (0, 0, HIP + 0.17), apron, bevel=0.014)
    ap_pocket = rbox('apronpocket', (0.2, 0.015, 0.08), (0.02, -0.172, HIP + 0.03), M('ApronDark', '#245530', 0.6), bevel=0.01)
    ap_stitch = rbox('apronstitch', (0.34, 0.012, 0.012), (0, -0.172, HIP - 0.17), lime, bevel=0.004)
    # gingham tea towel tucked into the apron string, hanging at the left
    towel = rbox('towel', (0.11, 0.025, 0.22), (-0.15, -0.17, HIP + 0.04), cream, bevel=0.012, rotation=(0, math.radians(8), 0))
    ging = []
    for i in range(4):
        ging.append(rbox(f'tgh{i}', (0.114, 0.028, 0.022), (-0.15 + 0.005 * (i - 1.5), -0.17, HIP + 0.12 - i * 0.055), towelr, bevel=0.004, rotation=(0, math.radians(8), 0)))
    for j in (-0.03, 0.03):
        ging.append(rbox(f'tgv{j}', (0.022, 0.029, 0.21), (-0.15 + j, -0.171, HIP + 0.04), M('TowelPink', '#e8837a', 0.7), bevel=0.004, rotation=(0, math.radians(8), 0)))
    # the apron strings tied in a bow at the back
    bow = [ellipsoid('bowknot', (0.03, 0.025, 0.03), (0, 0.15, HIP + 0.17), apron, 10, 8)]
    for sx in (1, -1):
        b_ = ellipsoid(f'bowloop{sx}', (0.06, 0.02, 0.035), (0.055 * sx, 0.155, HIP + 0.18), apron, 10, 8)
        b_.rotation_euler = (0, math.radians(20 * sx), 0); apply_transform(b_); bow.append(b_)
        t_ = rbox(f'bowtail{sx}', (0.03, 0.012, 0.12), (0.03 * sx, 0.152, HIP + 0.1), apron, bevel=0.006, rotation=(0, math.radians(-12 * sx), 0)); bow.append(t_)
    out.append(group('OU_Chef_Body', bow + [jacket, collar, collar_edge, pipe, pipe2, hem, badge, badge_leaf, ap, ap_band, ap_pocket, ap_stitch, towel] + buttons + ging, (0, 0, HIP)))

    # arms: puffed short sleeve with a lime cuff, skin forearm, big friendly hand. Origin at the shoulder.
    SH = HIP + 0.34
    for side, sx in (('L', 1), ('R', -1)):
        x = 0.21 * sx
        sleeve = ellipsoid(f'sleeve{side}', (0.09, 0.09, 0.12), (x + 0.02 * sx, 0, SH - 0.06), white, 16, 10)
        scuff = cyl(f'scuff{side}', 0.074, 0.03, (x + 0.03 * sx, 0, SH - 0.155), lime, verts=14, bevel=0.01)
        fore = limb(f'fore{side}', (x + 0.03 * sx, 0, SH - 0.155), (x + 0.035 * sx, 0, SH - 0.31), 0.05, skin, verts=12)
        hand = ellipsoid(f'hand{side}', (0.07, 0.062, 0.075), (x + 0.035 * sx, -0.005, SH - 0.345), skin, 14, 10)
        thumb = ellipsoid(f'thumb{side}', (0.023, 0.027, 0.042), (x + 0.0 * sx, -0.047, SH - 0.32), skin, 8, 6)
        out.append(group(f'OU_Chef_Arm_{side}', [sleeve, scuff, fore, hand, thumb], (x, 0, SH)))

    NECK = HIP + 0.44

    def face(prefix, cz, lashes=False):
        """The parts of the face that never move (blush, ears, nose, lashes). The eyes, brows and mouths
        are separate objects (below) so the game can blink and change expression."""
        parts = []
        for sx in (1, -1):
            ex = 0.088 * sx
            parts.append(ellipsoid(f'{prefix}blush{sx}', (0.04, 0.01, 0.022), (0.13 * sx, -0.2, cz - 0.045), blush, 10, 6))
            parts.append(ellipsoid(f'{prefix}ear{sx}', (0.035, 0.03, 0.05), (0.245 * sx, -0.01, cz), skin, 10, 8))
            if lashes:
                parts.append(rbox(f'{prefix}lash{sx}', (0.02, 0.01, 0.012), (ex + 0.035 * sx, -0.226, cz + 0.06), eye, bevel=0.004, rotation=(0, math.radians(-30 * sx), 0)))
        parts.append(ellipsoid(f'{prefix}nose', (0.03, 0.025, 0.024), (0, -0.248, cz - 0.03), skin, 10, 8))
        return parts

    def expressions(cz):
        """Eyes (origin at eye height, to squash for a blink), each brow on its own (to tilt), and four mouths."""
        ex_parts = []
        for sx in (1, -1):
            ex = 0.088 * sx
            ex_parts.append(ellipsoid(f'eye{sx}', (0.036, 0.02, 0.05), (ex, -0.222, cz + 0.02), eye, 14, 10))
            ex_parts.append(ellipsoid(f'shine{sx}', (0.011, 0.006, 0.013), (ex + 0.012, -0.24, cz + 0.04), shine, 8, 6))
            ex_parts.append(ellipsoid(f'shine2{sx}', (0.006, 0.004, 0.006), (ex - 0.01, -0.239, cz + 0.002), shine, 6, 4))
        res = [group('OU_Chef_Eyes', ex_parts, (0, -0.222, cz + 0.02))]
        for side, sx in (('L', 1), ('R', -1)):
            ex = 0.088 * sx
            b = rbox(f'brow{side}', (0.06, 0.02, 0.016), (ex, -0.222, cz + 0.098), brow, bevel=0.007, rotation=(math.radians(-12), math.radians(-8 * sx), 0))
            res.append(group(f'OU_Chef_Brow{side}', [b], (ex, -0.222, cz + 0.098)))
        mz = cz - 0.085
        # smile: an open smile, a dark oval with its top half hidden behind a skin-coloured upper lip
        res.append(group('OU_Chef_Mouth_Smile', [
            ellipsoid('smile', (0.062, 0.02, 0.045), (0, -0.222, mz), mouth, 16, 10),
            ellipsoid('smtongue', (0.034, 0.014, 0.018), (0, -0.236, mz - 0.025), tongue, 10, 6),
            ellipsoid('smlip', (0.08, 0.032, 0.036), (0, -0.218, mz + 0.035), skin, 16, 10)], (0, -0.222, mz)))
        # grin: wider and deeper
        res.append(group('OU_Chef_Mouth_Grin', [
            ellipsoid('grin', (0.082, 0.022, 0.062), (0, -0.222, mz - 0.008), mouth, 16, 10),
            ellipsoid('grtongue', (0.044, 0.016, 0.024), (0, -0.238, mz - 0.042), tongue, 10, 6),
            ellipsoid('grteeth', (0.06, 0.012, 0.014), (0, -0.236, mz + 0.022), M('Teeth', '#fffdf6', 0.3), 12, 6),
            ellipsoid('grlip', (0.095, 0.032, 0.034), (0, -0.216, mz + 0.05), skin, 16, 10)], (0, -0.222, mz)))
        # oh no: a small round open mouth
        res.append(group('OU_Chef_Mouth_O', [
            ellipsoid('ohh', (0.032, 0.02, 0.04), (0, -0.226, mz - 0.01), mouth, 14, 10)], (0, -0.222, mz)))
        # concentrating: lips pressed together, a little to one side
        res.append(group('OU_Chef_Mouth_Flat', [
            rbox('flat', (0.06, 0.016, 0.014), (0.012, -0.228, mz + 0.004), mouth, bevel=0.006, rotation=(0, math.radians(6), 0))], (0, -0.222, mz)))
        return res

    HC = NECK + 0.24      # centre of the head
    # young man: short tousled hair with a swept fringe
    def head_base(prefix):
        neck = cyl(f'{prefix}neck', 0.06, 0.08, (0, 0, NECK + 0.02), skin, verts=12)
        head = ellipsoid(f'{prefix}head', (0.245, 0.235, 0.235), (0, 0, HC), skin, 28, 18)
        return [neck, head]

    def lock(name, pos, radii, tilt_x, tilt_y, turn, mat):
        """One tousled lock of hair: a squashed ellipsoid turned to stick out."""
        t = ellipsoid(name, radii, (0, 0, 0), mat, 12, 8)
        t.rotation_euler = (math.radians(tilt_x), math.radians(tilt_y), math.radians(turn))
        t.location = pos
        apply_transform(t)
        return t

    # young man: big fluffy tousled hair, locks sticking up and out over the bandana, a swept fringe
    hm = head_base('m') + face('m', HC)
    hm.append(ellipsoid('mcap', (0.262, 0.256, 0.2), (0, 0.02, HC + 0.09), hair, 24, 14))
    hm.append(ellipsoid('mback', (0.245, 0.18, 0.22), (0, 0.08, HC + 0.0), hair, 20, 12))
    k = 0
    for ring, (rad, z, n, tilt, size) in enumerate([(0.2, HC + 0.2, 10, 48, (0.064, 0.05, 0.14)), (0.11, HC + 0.27, 7, 30, (0.06, 0.05, 0.13)), (0.0, HC + 0.31, 1, 0, (0.07, 0.06, 0.1))]):
        for i in range(n):
            a = i / max(1, n) * math.tau + ring * 0.4
            x, y = rad * math.cos(a), rad * math.sin(a) + 0.02
            # lean each lock outwards from the crown
            hm.append(lock(f'mlock{k}', (x, y, z), size, -tilt * math.sin(a), tilt * math.cos(a), math.degrees(a), hair)); k += 1
    # the fringe: three chunky locks swept across the forehead
    for i, (x, z, rot) in enumerate([(-0.12, HC + 0.17, 28), (0.0, HC + 0.19, 8), (0.12, HC + 0.17, -22)]):
        hm.append(lock(f'mfringe{i}', (x, -0.2, z), (0.085, 0.05, 0.065), -40, 0, rot, hair))
    for i, sx in enumerate((1, -1)):
        hm.append(ellipsoid(f'mside{i}', (0.055, 0.11, 0.1), (0.228 * sx, 0.04, HC + 0.06), hair, 10, 8))
        hm.append(lock(f'mburn{i}', (0.235 * sx, -0.06, HC + 0.02), (0.03, 0.03, 0.06), 0, 0, 0, hair))
    out.append(group('OU_Chef_Head_M', hm, (0, 0, NECK)))

    # young woman: curly hair in a high messy bun, curls springing out of it, loose ringlets by the ears
    hf = head_base('f') + face('f', HC, lashes=True)
    hf.append(ellipsoid('fcap', (0.262, 0.256, 0.19), (0, 0.025, HC + 0.09), hair, 24, 14))
    hf.append(ellipsoid('fback', (0.25, 0.18, 0.21), (0, 0.08, HC - 0.01), hair, 20, 12))
    for i, (x, z, rot) in enumerate([(-0.1, HC + 0.17, 30), (0.05, HC + 0.185, -12), (0.15, HC + 0.15, -30)]):
        hf.append(lock(f'ffringe{i}', (x, -0.2, z), (0.08, 0.05, 0.06), -38, 0, rot, hair))
    for i, sx in enumerate((1, -1)):     # ringlets by the ears
        for j in range(4):
            hf.append(ellipsoid(f'fside{i}{j}', (0.046, 0.046, 0.046), (0.24 * sx + 0.012 * sx * (j % 2), -0.06 + 0.012 * j, HC - 0.02 - j * 0.065), hair, 10, 8))
    # the bun on top, with a ring of curls bursting out of it
    bx, by, bz = 0.0, 0.1, HC + 0.3
    hf.append(ellipsoid('fbun', (0.13, 0.12, 0.11), (bx, by, bz), hair, 16, 12))
    for i in range(10):
        a = i / 10 * math.tau
        hf.append(ellipsoid(f'fbcurl{i}', (0.055, 0.055, 0.05), (bx + 0.12 * math.cos(a), by + 0.11 * math.sin(a), bz + 0.03 * math.sin(a * 2)), hair, 10, 8))
    for i in range(4):
        a = i / 4 * math.tau + 0.4
        hf.append(ellipsoid(f'fbtop{i}', (0.05, 0.05, 0.045), (bx + 0.06 * math.cos(a), by + 0.06 * math.sin(a), bz + 0.09), hair, 10, 8))
    hf.append(cyl('fscrunchie', 0.09, 0.04, (bx, by, bz - 0.09), lime, verts=16, bevel=0.014))
    out.append(group('OU_Chef_Head_F', hf, (0, 0, NECK)))
    out += expressions(HC)

    # the Sub-Lime bandana (kept as OU_Chef_Visor for the game): a band tied round the head, dipping a
    # little at the front, with a knot and two tails at the back on one side. Origin at the neck.
    bp = []
    bz = HC + 0.115
    band = cyl('bandana', 0.268, 0.075, (0, 0.012, bz), lime, verts=32, bevel=0.016)
    band.rotation_euler = (math.radians(-8), 0, 0)
    apply_transform(band)
    bp.append(band)
    stripe = cyl('bandstripe', 0.27, 0.012, (0, 0.012, bz - 0.012), M('BandDark', '#6fb81e', 0.5), verts=32)
    stripe.rotation_euler = (math.radians(-8), 0, 0)
    apply_transform(stripe)
    bp.append(stripe)
    kx, ky, kz = 0.15, 0.225, bz + 0.03
    bp.append(ellipsoid('bknot', (0.045, 0.04, 0.04), (kx, ky, kz), lime, 12, 8))
    bp.append(lock('btail1', (kx + 0.07, ky + 0.07, kz + 0.04), (0.035, 0.1, 0.022), 20, 0, -40, lime))
    bp.append(lock('btail2', (kx + 0.1, ky + 0.03, kz - 0.04), (0.035, 0.1, 0.022), -25, 0, -70, lime))
    out.append(group('OU_Chef_Visor', bp, (0, 0, NECK)))
    return out


# ------------------------------------------------------------------ customers
CUSTOMERS = [
    # name, skin, hair, top, top2, legs, shoes, extras
    ('hoodie', '#f0c8a8', '#e8c15a', '#c8423c', '#a8322e', '#3b4a6b', '#f4f4f4', {'hood': True, 'hair': 'quiff'}),
    ('student', '#8d5a3b', '#2a1a12', '#9b7ad1', '#7c5bb4', '#2d2d3a', '#e86a9a', {'hair': 'puffs', 'backpack': '#ef8a3a'}),
    ('cap', '#f2c9a5', '#7a4a2a', '#3c79c8', '#2d5c9e', '#d9cfb8', '#ffffff', {'cap': '#3c79c8', 'hair': 'short'}),
    ('granny', '#f3d0b6', '#d9d6d2', '#d6c4a4', '#b9a684', '#7a6a8a', '#7a4b33', {'hair': 'bun', 'glasses': True}),
    ('builder', '#d9a27c', '#5b3a24', '#f4d21f', '#4a5a6a', '#3a4a5c', '#6b4a2a', {'hair': 'short', 'beard': True, 'vest': True}),
    ('office', '#c48a62', '#1d1410', '#5c8a6a', '#466f53', '#3a3a44', '#2a2a2a', {'hair': 'curly', 'glasses': True, 'tie': '#d84a4a'}),
    # v0.6: a dozen more from the ChatGPT line-up sheet (art/concept 06)
    ('dino', '#f2c9a5', '#7a4a2a', '#5fb544', '#4a9a34', '#c9b07a', '#f4f4f4', {'dino': True, 'shorts': '#c9b07a', 'belly': '#f2d84a', 'kid': True}),
    ('skater', '#f2c9a5', '#6b3a1e', '#f4ece0', '#e0d6c4', '#6b7048', '#c8323c', {'beanie': '#7a2a35', 'headphones': True, 'chest': '#d8483c', 'shorts': '#6b7048', 'board': '#e8542a'}),
    ('postie', '#f0c4a0', '#6b3a1e', '#c8343a', '#2e3a5c', '#2e3a5c', '#6b4026', {'cap': '#d8383c', 'bag': '#8a5a32', 'stripe': '#e0e4e8'}),
    ('nurse', '#c98a62', '#5a3420', '#4a78c8', '#3a64b0', '#4a78c8', '#f4f4f4', {'hair': 'curlybun', 'stetho': True, 'badge': True}),
    ('cyclist', '#f0c8a8', '#3a2a1e', '#c8e830', '#2a2a2e', '#2a2a2e', '#c8e830', {'helmet': '#f4f4f4', 'goggles': '#ff9a2a', 'gloves': '#2a2a2e', 'shorts': '#2a2a2e', 'socks': '#f4f4f4'}),
    ('business', '#f0c8a8', '#3a2418', '#2e3456', '#262b48', '#2e3456', '#1e1e22', {'hair': 'bob', 'blouse': '#f4ead8', 'handbag': '#8a5a32'}),
    ('grandad', '#f3cdb0', '#e8e6e2', '#d9c4a0', '#b9a07a', '#6b5440', '#6b4026', {'hair': 'sides', 'flatcap': '#8a7a62', 'moustache': True, 'glasses': True, 'argyle': '#9a6a44', 'stick': '#8a4e2a'}),
    ('painter', '#f2c9a5', '#c8642a', '#b8443a', '#8a3028', '#f4efe4', '#c8323c', {'hair': 'curly', 'overalls': '#f4efe4', 'scarf': '#f4c84a'}),
    ('footie', '#a8704a', '#2a1a12', '#2e8a4a', '#f4f4f4', '#2a2a2e', '#2a2a2e', {'hair': 'braids', 'shorts': '#2a2a2e', 'socks': '#2e8a4a', 'ball': True, 'stripes': '#f4f4f4'}),
    ('goth', '#f4dcd0', '#2a2030', '#26262c', '#3a3a42', '#2a2a30', '#1a1a1e', {'hair': 'fringe', 'streak': '#8a4ad8', 'skirt': '#6a3a8a', 'boots': True, 'choker': True, 'chest': '#f4f4f4', 'hood': True}),
    ('raincoat', '#e0a880', '#6b3a1e', '#f2c22a', '#d8a818', '#3a4a6a', '#f2c22a', {'hair': 'curlybun', 'raincoat': True, 'boots': True, 'backpack': '#3a4a6a'}),
    ('rider', '#8d5a3b', '#2a1a12', '#f07a2a', '#d0621a', '#3a3a40', '#f4f4f4', {'cap': '#f07a2a', 'hair': 'short', 'bigbox': '#f07a2a', 'gloves': '#2a2a2e'}),
]


def build_customer(i, spec):
    name, skin_h, hair_h, top_h, top2_h, legs_h, shoes_h, ex = spec
    skin = M(f'C{i}Skin', skin_h, 0.6)
    hair = M(f'C{i}Hair', hair_h, 0.55)
    top = M(f'C{i}Top', top_h, 0.6)
    top2 = M(f'C{i}Top2', top2_h, 0.6)
    legs = M(f'C{i}Legs', legs_h, 0.65)
    shoes = M(f'C{i}Shoes', shoes_h, 0.45)
    eye = M('Eye', '#2a1a12', 0.2)
    shine = M('Shine', '#ffffff', 0.1)
    mouth = M('Mouth', '#8a2e2a', 0.5)
    blush = M('Blush', '#f39a8e', 0.7)
    brow = M('Brow', '#4a2814', 0.6)
    HIP = 0.38
    body = []
    bare = bool(ex.get('shorts') or ex.get('skirt'))
    hands = M(f'C{i}Gloves', ex['gloves'], 0.5) if ex.get('gloves') else skin
    for sx in (1, -1):
        x = 0.09 * sx
        body.append(limb(f'c{i}leg{sx}', (x, 0, HIP + 0.02), (x, 0, 0.1), 0.085, skin if ex.get('shorts') else legs, verts=12))
        if ex.get('socks'):
            body.append(limb(f'c{i}sock{sx}', (x, 0, 0.21 if not ex.get('stripes') else 0.27), (x, 0, 0.08), 0.09, M(f'C{i}Socks', ex['socks'], 0.6), verts=12))
            if ex.get('stripes'):
                body.append(cyl(f'c{i}sockband{sx}', 0.093, 0.025, (x, 0, 0.22), M(f'C{i}Stripe', ex['stripes'], 0.6), verts=12))
        if ex.get('boots'):
            body.append(rbox(f'c{i}shoe{sx}', (0.12, 0.18, 0.17), (x, -0.025, 0.085), shoes, bevel=0.04, segments=3))
            if ex.get('raincoat'):
                for k, (dz, dx) in enumerate(((0.05, 0.02), (0.11, -0.03), (0.13, 0.035))):
                    body.append(ellipsoid(f'c{i}dot{sx}{k}', (0.018, 0.008, 0.018), (x + dx, -0.116, dz), M('BootDot', '#ffffff', 0.4), 8, 6))
        else:
            body.append(rbox(f'c{i}shoe{sx}', (0.1, 0.16, 0.08), (x, -0.03, 0.045), shoes, bevel=0.035, segments=3))
    if ex.get('shorts'):
        body.append(rbox(f'c{i}shorts', (0.36, 0.25, 0.17), (0, 0, HIP - 0.03), M(f'C{i}Shorts', ex['shorts'], 0.65), bevel=0.06, segments=3, taper=1.05))
    if ex.get('skirt'):
        sk = M(f'C{i}Skirt', ex['skirt'], 0.6)
        body.append(rbox(f'c{i}skirt', (0.42, 0.3, 0.16), (0, 0, HIP - 0.03), sk, bevel=0.05, segments=3, taper=0.82))
        for k in range(4):
            body.append(rbox(f'c{i}tartan{k}', (0.43, 0.305, 0.012), (0, 0, HIP - 0.09 + k * 0.04), M('Tartan', '#2a1a2e', 0.6), bevel=0.004))
    if ex.get('overalls'):
        ov = M(f'C{i}Overalls', ex['overalls'], 0.6)
        body.append(rbox(f'c{i}bib', (0.26, 0.03, 0.2), (0, -0.135, HIP + 0.17), ov, bevel=0.03))
        for sx in (1, -1):
            body.append(rbox(f'c{i}strap{sx}', (0.045, 0.3, 0.025), (0.09 * sx, 0, HIP + 0.36), ov, bevel=0.01))
        body.append(rbox(f'c{i}bibpocket', (0.12, 0.012, 0.07), (0, -0.152, HIP + 0.19), M('PocketBlue', '#7ab0d8', 0.6), bevel=0.01))
        for k, (cx, cz, col) in enumerate(((-0.08, HIP + 0.12, '#4ab0e8'), (0.06, HIP + 0.22, '#f0c030'), (0.1, 0.22, '#e84a9a'), (-0.1, 0.12, '#f0c030'), (0.08, 0.3, '#4ab0e8'))):
            body.append(ellipsoid(f'c{i}splat{k}', (0.03, 0.01, 0.026), (cx, -0.14 if cz > HIP else -0.088, cz), M(f'Splat{col}', col, 0.4), 10, 6))
    torso_h = 0.40
    body.append(rbox(f'c{i}torso', (0.37, 0.27, torso_h), (0, 0, HIP + 0.19), top, bevel=0.1, segments=4, taper=0.9))
    for sx in (1, -1):
        x = 0.215 * sx
        body.append(limb(f'c{i}arm{sx}', (x, 0, HIP + 0.32), (x + 0.03 * sx, -0.02, HIP + 0.08), 0.06, top, verts=12))
        body.append(ellipsoid(f'c{i}hand{sx}', (0.062, 0.055, 0.066), (x + 0.035 * sx, -0.025, HIP + 0.04), hands, 12, 8))
    if ex.get('raincoat'):
        # a long coat over the top, with toggles, pockets and a striped top showing at the neck
        body.append(rbox(f'c{i}coat', (0.4, 0.3, 0.5), (0, 0, HIP + 0.13), top, bevel=0.1, segments=4, taper=0.88))
        for k in range(4):
            body.append(rbox(f'c{i}tee{k}', (0.09, 0.02, 0.022), (0, -0.142, HIP + 0.32 - k * 0.045), M('TeeNavy' if k % 2 else 'TeeWhite', '#2e3a5c' if k % 2 else '#f4f4f4', 0.6), bevel=0.005))
        for sx in (1, -1):
            body.append(rbox(f'c{i}cpocket{sx}', (0.1, 0.02, 0.08), (0.11 * sx, -0.15, HIP + 0.02), top2, bevel=0.015))
        body.append(ellipsoid(f'c{i}coathood', (0.2, 0.12, 0.1), (0, 0.14, HIP + 0.38), top2, 14, 8))
    if ex.get('chest'):
        body.append(ellipsoid(f'c{i}chest', (0.06, 0.012, 0.06), (0, -0.137, HIP + 0.25), M(f'C{i}Chest', ex['chest'], 0.5), 12, 8))
    if ex.get('stripes'):
        for sx in (-0.1, 0.0, 0.1):
            body.append(rbox(f'c{i}kit{sx}', (0.045, 0.28, 0.38), (sx, 0, HIP + 0.19), M(f'C{i}Stripe', ex['stripes'], 0.6), bevel=0.02, taper=0.9))
    if ex.get('stripe'):
        st = M(f'C{i}Reflect', ex['stripe'], 0.25)
        body.append(rbox(f'c{i}band', (0.38, 0.28, 0.035), (0, 0, HIP + 0.12), st, bevel=0.01))
        for sx in (1, -1):
            body.append(cyl(f'c{i}cuff{sx}', 0.064, 0.03, (0.215 * sx + 0.025 * sx, -0.017, HIP + 0.14), st, verts=12))
    if ex.get('argyle'):
        ag = M(f'C{i}Argyle', ex['argyle'], 0.7)
        for k, (dx, dz) in enumerate(((-0.08, 0.14), (0.08, 0.14), (0, 0.24))):
            body.append(rbox(f'c{i}arg{k}', (0.06, 0.02, 0.06), (dx, -0.137, HIP + dz), ag, bevel=0.006, rotation=(0, math.radians(45), 0)))
        for k in range(3):
            body.append(ellipsoid(f'c{i}btn{k}', (0.014, 0.008, 0.014), (0, -0.142, HIP + 0.06 + k * 0.08), M('Button', '#6b4a2a', 0.4), 8, 6))
    if ex.get('blouse'):
        body.append(rbox(f'c{i}blouse', (0.12, 0.02, 0.14), (0, -0.135, HIP + 0.32), M(f'C{i}Blouse', ex['blouse'], 0.5), bevel=0.01, taper=0.4))
        body.append(rbox(f'c{i}belt', (0.375, 0.275, 0.035), (0, 0, HIP + 0.02), M('Belt', '#2a2018', 0.4), bevel=0.01))
    if ex.get('stetho'):
        sm = M('Stetho', '#3a3a44', 0.3)
        for sx in (1, -1):
            body.append(limb(f'c{i}tube{sx}', (0.08 * sx, -0.1, HIP + 0.38), (0.05 * sx, -0.14, HIP + 0.22), 0.012, sm, verts=8))
        body.append(cyl(f'c{i}bell', 0.03, 0.02, (0.05, -0.145, HIP + 0.2), M('Steel', '#c9ced3', 0.3, metallic=0.6), axis='Y', verts=12))
    if ex.get('badge'):
        body.append(rbox(f'c{i}idbadge', (0.06, 0.012, 0.08), (-0.09, -0.142, HIP + 0.27), M('BadgeW', '#f8f8f8', 0.4), bevel=0.006))
        body.append(rbox(f'c{i}idpic', (0.03, 0.012, 0.03), (-0.09, -0.146, HIP + 0.285), M('BadgeRed', '#d84a4a', 0.4), bevel=0.004))
    if ex.get('bag') or ex.get('handbag'):
        bm = M(f'C{i}Bag', ex.get('bag') or ex.get('handbag'), 0.55)
        if ex.get('bag'):
            body.append(rbox(f'c{i}bag', (0.09, 0.28, 0.2), (-0.26, -0.02, HIP + 0.02), bm, bevel=0.03))
            body.append(rbox(f'c{i}bagflap', (0.012, 0.1, 0.06), (-0.31, -0.06, HIP + 0.05), M('Envelope', '#f8f4ea', 0.5), bevel=0.003))
            body.append(rbox(f'c{i}bagstrap', (0.04, 0.02, 0.56), (0.0, -0.142, HIP + 0.2), bm, bevel=0.006, rotation=(0, math.radians(-42), 0)))
        else:
            body.append(rbox(f'c{i}handbag', (0.08, 0.2, 0.16), (0.29, 0.0, HIP + 0.04), bm, bevel=0.03, taper=0.85))
            body.append(rbox(f'c{i}hbstrap', (0.02, 0.02, 0.24), (0.26, 0.0, HIP + 0.24), bm, bevel=0.006))
    if ex.get('board'):
        bd = M(f'C{i}Board', ex['board'], 0.5)
        body.append(rbox(f'c{i}deck', (0.035, 0.18, 0.62), (0.3, -0.04, HIP - 0.02), bd, bevel=0.015, rotation=(0, math.radians(-6), 0)))
        for dz in (-0.2, 0.18):
            body.append(cyl(f'c{i}wheels{dz}', 0.03, 0.16, (0.33, -0.04, HIP - 0.02 + dz), M('Wheel', '#f0c040', 0.4), axis='Y', verts=10))
    if ex.get('stick'):
        body.append(limb(f'c{i}stick', (0.27, -0.04, HIP + 0.05), (0.31, -0.06, 0.0), 0.017, M(f'C{i}Stick', ex['stick'], 0.5), verts=8))
        body.append(limb(f'c{i}crook', (0.27, -0.04, HIP + 0.05), (0.22, -0.04, HIP + 0.08), 0.017, M(f'C{i}Stick', ex['stick'], 0.5), verts=8))
    if ex.get('ball'):
        body.append(ellipsoid(f'c{i}ball', (0.11, 0.11, 0.11), (-0.27, -0.07, HIP + 0.12), M('BallW', '#f8f8f8', 0.4), 16, 10))
        for k, (dx, dz) in enumerate(((0, 0.0), (0.06, 0.06), (-0.05, 0.07), (0.05, -0.07))):
            body.append(ellipsoid(f'c{i}patch{k}', (0.03, 0.012, 0.03), (-0.27 + dx, -0.175, HIP + 0.12 + dz), M('BallB', '#26262a', 0.4), 8, 6))
    if ex.get('bigbox'):
        bx = M(f'C{i}Box', ex['bigbox'], 0.5)
        body.append(rbox(f'c{i}bigbox', (0.42, 0.3, 0.42), (0, 0.27, HIP + 0.26), bx, bevel=0.04, segments=2))
        body.append(rbox(f'c{i}boxlid', (0.43, 0.31, 0.03), (0, 0.27, HIP + 0.47), M('BoxLid', '#d0621a', 0.5), bevel=0.01))
        body.append(ellipsoid(f'c{i}boxlogo', (0.012, 0.08, 0.06), (0.216, 0.27, HIP + 0.26), M('BoxLogo', '#ffffff', 0.4), 10, 6))
        for sx in (1, -1):
            body.append(rbox(f'c{i}bstrap{sx}', (0.045, 0.02, 0.34), (0.1 * sx, -0.138, HIP + 0.22), M('Strap', '#26262a', 0.5), bevel=0.008))
    if ex.get('dino'):
        dm = M(f'C{i}DinoSpike', '#f08a2a', 0.5)
        body.append(ellipsoid(f'c{i}belly', (0.12, 0.03, 0.15), (0, -0.125, HIP + 0.17), M(f'C{i}Belly', ex['belly'], 0.6), 14, 8))
        # a tail out the back and spikes up the spine
        body.append(limb(f'c{i}tail', (0, 0.12, HIP + 0.08), (0.02, 0.42, 0.06), 0.075, top, verts=12))
        body.append(ellipsoid(f'c{i}tailtip', (0.05, 0.08, 0.05), (0.02, 0.45, 0.06), top, 10, 8))
        for k in range(4):
            z = HIP + 0.36 - k * 0.1
            body.append(ellipsoid(f'c{i}spike{k}', (0.02, 0.05, 0.05), (0, 0.14 + k * 0.004, z), dm, 8, 6))
        for k in range(3):
            body.append(ellipsoid(f'c{i}tspike{k}', (0.018, 0.04, 0.04), (0.01, 0.2 + k * 0.08, 0.16 - k * 0.03), dm, 8, 6))
    if ex.get('vest'):
        body.append(rbox(f'c{i}vest', (0.385, 0.285, 0.30), (0, 0, HIP + 0.22), M('HiVis', '#d6f21c', 0.4), bevel=0.09, segments=3, taper=0.9))
        for z in (HIP + 0.16, HIP + 0.27):
            body.append(rbox(f'c{i}strip{z}', (0.39, 0.29, 0.025), (0, 0, z), M('Reflect', '#d8dde2', 0.2), bevel=0.01))
    if ex.get('hood'):
        body.append(ellipsoid(f'c{i}hood', (0.2, 0.12, 0.09), (0, 0.13, HIP + 0.39), top2, 14, 8))
        body.append(rbox(f'c{i}pocket', (0.22, 0.03, 0.09), (0, -0.135, HIP + 0.1), top2, bevel=0.02))
    if ex.get('tie'):
        body.append(rbox(f'c{i}tie', (0.04, 0.02, 0.2), (0, -0.14, HIP + 0.27), M('Tie', ex['tie'], 0.5), bevel=0.008, taper=0.6))
        body.append(rbox(f'c{i}shirt', (0.1, 0.02, 0.12), (0, -0.135, HIP + 0.33), M('ShirtW', '#f4f4f4', 0.6), bevel=0.01, taper=0.4))
    if ex.get('backpack'):
        body.append(rbox(f'c{i}pack', (0.3, 0.14, 0.32), (0, 0.18, HIP + 0.2), M(f'C{i}Pack', ex['backpack'], 0.6), bevel=0.06, segments=3))
    body.append(rbox(f'c{i}collar', (0.2, 0.18, 0.04), (0, 0, HIP + 0.39), top2, bevel=0.018))
    b = group(f'OU_Cust_{name}_Body', body, (0, 0, 0))

    NECK = HIP + 0.40
    HC = NECK + 0.23
    head = [cyl(f'c{i}neck', 0.06, 0.08, (0, 0, NECK + 0.02), skin, verts=12),
            ellipsoid(f'c{i}head', (0.235, 0.225, 0.225), (0, 0, HC), skin, 26, 16)]
    for sx in (1, -1):
        ex_ = 0.085 * sx
        head.append(ellipsoid(f'c{i}eye{sx}', (0.032, 0.018, 0.045), (ex_, -0.212, HC + 0.02), eye, 12, 8))
        head.append(ellipsoid(f'c{i}shine{sx}', (0.01, 0.006, 0.012), (ex_ + 0.01, -0.229, HC + 0.04), shine, 8, 6))
        head.append(rbox(f'c{i}brow{sx}', (0.055, 0.02, 0.015), (ex_, -0.212, HC + 0.09), brow if hair_h != '#d9d6d2' else hair, bevel=0.006))
        head.append(ellipsoid(f'c{i}blush{sx}', (0.035, 0.01, 0.02), (0.125 * sx, -0.19, HC - 0.045), blush, 10, 6))
        head.append(ellipsoid(f'c{i}ear{sx}', (0.033, 0.028, 0.046), (0.232 * sx, -0.01, HC), skin, 10, 8))
    head.append(ellipsoid(f'c{i}nose', (0.03, 0.025, 0.024), (0, -0.237, HC - 0.03), skin, 10, 8))
    head.append(ellipsoid(f'c{i}mouth', (0.05, 0.018, 0.036), (0, -0.212, HC - 0.085), mouth, 14, 8))
    head.append(ellipsoid(f'c{i}lip', (0.066, 0.03, 0.03), (0, -0.208, HC - 0.056), skin, 14, 8))
    style = ex.get('hair', 'short')
    if style == 'quiff':
        head += [ellipsoid(f'c{i}h0', (0.24, 0.24, 0.15), (0, 0.03, HC + 0.1), hair, 20, 12),
                 ellipsoid(f'c{i}h1', (0.14, 0.12, 0.1), (0.02, -0.12, HC + 0.21), hair, 14, 10),
                 ellipsoid(f'c{i}h2', (0.22, 0.15, 0.17), (0, 0.09, HC + 0.0), hair, 16, 10)]
    elif style == 'puffs':
        head += [ellipsoid(f'c{i}h0', (0.245, 0.24, 0.16), (0, 0.03, HC + 0.09), hair, 20, 12),
                 ellipsoid(f'c{i}h1', (0.12, 0.12, 0.12), (0.17, 0.05, HC + 0.22), hair, 14, 10),
                 ellipsoid(f'c{i}h2', (0.12, 0.12, 0.12), (-0.17, 0.05, HC + 0.22), hair, 14, 10)]
        head.append(cyl(f'c{i}band', 0.25, 0.04, (0, 0.0, HC + 0.12), M('Band', '#ef6aa4', 0.5), verts=24))
    elif style == 'bun':
        head += [ellipsoid(f'c{i}h0', (0.245, 0.24, 0.17), (0, 0.03, HC + 0.08), hair, 20, 12),
                 ellipsoid(f'c{i}h1', (0.11, 0.11, 0.1), (0, 0.1, HC + 0.24), hair, 14, 10),
                 ellipsoid(f'c{i}h2', (0.23, 0.15, 0.18), (0, 0.09, HC - 0.02), hair, 16, 10)]
    elif style == 'curly':
        head.append(ellipsoid(f'c{i}h0', (0.245, 0.24, 0.15), (0, 0.03, HC + 0.1), hair, 20, 12))
        for k in range(9):
            a = k / 9 * math.tau
            head.append(ellipsoid(f'c{i}c{k}', (0.07, 0.07, 0.07), (0.19 * math.cos(a), 0.19 * math.sin(a) + 0.03, HC + 0.17), hair, 10, 8))
    elif style == 'curlybun':
        head.append(ellipsoid(f'c{i}h0', (0.245, 0.24, 0.15), (0, 0.03, HC + 0.1), hair, 20, 12))
        for k in range(10):
            a = k / 10 * math.tau
            head.append(ellipsoid(f'c{i}c{k}', (0.065, 0.065, 0.075), (0.21 * math.cos(a), 0.21 * math.sin(a) + 0.04, HC + 0.06 + 0.05 * math.sin(a * 2)), hair, 10, 8))
        for k in range(5):
            a = k / 5 * math.tau
            head.append(ellipsoid(f'c{i}b{k}', (0.07, 0.07, 0.065), (0.06 * math.cos(a), 0.06 * math.sin(a) + 0.04, HC + 0.28), hair, 10, 8))
    elif style == 'bob':
        head += [ellipsoid(f'c{i}h0', (0.25, 0.245, 0.16), (0, 0.03, HC + 0.09), hair, 20, 12),
                 ellipsoid(f'c{i}h2', (0.25, 0.17, 0.2), (0, 0.08, HC - 0.04), hair, 16, 10),
                 ellipsoid(f'c{i}fr', (0.16, 0.06, 0.06), (0.05, -0.19, HC + 0.15), hair, 14, 8)]
        for sx in (1, -1):
            head.append(ellipsoid(f'c{i}side{sx}', (0.07, 0.15, 0.16), (0.2 * sx, -0.04, HC - 0.07), hair, 12, 8))
            if ex.get('handbag'):
                head.append(ellipsoid(f'c{i}pearl{sx}', (0.016, 0.016, 0.016), (0.245 * sx, -0.04, HC - 0.06), M('Pearl', '#f8f4ec', 0.2), 8, 6))
    elif style == 'braids':
        head += [ellipsoid(f'c{i}h0', (0.245, 0.24, 0.15), (0, 0.03, HC + 0.1), hair, 20, 12),
                 ellipsoid(f'c{i}h2', (0.22, 0.15, 0.17), (0, 0.09, HC + 0.0), hair, 16, 10)]
        for sx in (1, -1):
            for k in range(6):
                head.append(ellipsoid(f'c{i}braid{sx}{k}', (0.045, 0.045, 0.05), (0.2 * sx + 0.01 * k * sx, 0.04 - 0.02 * k, HC - 0.08 - k * 0.075), hair, 10, 8))
            head.append(ellipsoid(f'c{i}bobble{sx}', (0.025, 0.025, 0.025), (0.26 * sx, -0.08, HC - 0.53), M('Bobble', '#f0c030', 0.4), 8, 6))
    elif style == 'fringe':
        streak = M(f'C{i}Streak', ex.get('streak', hair_h), 0.5)
        head += [ellipsoid(f'c{i}h0', (0.25, 0.245, 0.16), (0, 0.03, HC + 0.09), hair, 20, 12),
                 ellipsoid(f'c{i}h2', (0.24, 0.16, 0.2), (0, 0.08, HC - 0.03), hair, 16, 10),
                 ellipsoid(f'c{i}fr', (0.17, 0.07, 0.11), (-0.06, -0.19, HC + 0.1), hair, 14, 8),
                 ellipsoid(f'c{i}st', (0.06, 0.05, 0.13), (0.13, -0.17, HC + 0.08), streak, 10, 8),
                 ellipsoid(f'c{i}st2', (0.07, 0.12, 0.08), (-0.18, 0.05, HC + 0.12), streak, 10, 8)]
    elif style == 'sides':
        for sx in (1, -1):
            head.append(ellipsoid(f'c{i}side{sx}', (0.07, 0.15, 0.1), (0.2 * sx, 0.05, HC + 0.02), hair, 12, 8))
        head.append(ellipsoid(f'c{i}back', (0.2, 0.1, 0.12), (0, 0.15, HC + 0.0), hair, 12, 8))
    else:
        head += [ellipsoid(f'c{i}h0', (0.243, 0.24, 0.15), (0, 0.03, HC + 0.1), hair, 20, 12),
                 ellipsoid(f'c{i}h2', (0.22, 0.15, 0.16), (0, 0.09, HC + 0.0), hair, 16, 10)]
    if ex.get('beanie'):
        bn = M(f'C{i}Beanie', ex['beanie'], 0.7)
        head.append(ellipsoid(f'c{i}beanie', (0.255, 0.25, 0.2), (0, 0.03, HC + 0.12), bn, 20, 12))
        head.append(cyl(f'c{i}beaniefold', 0.25, 0.07, (0, 0.02, HC + 0.12), bn, verts=24))
        head.append(rbox(f'c{i}beanielabel', (0.06, 0.01, 0.03), (0, -0.25, HC + 0.12), M('Label', '#e8d9b0', 0.5), bevel=0.004))
    if ex.get('headphones'):
        hp = M('Phones', '#3a3e48', 0.35)
        for sx in (1, -1):
            head.append(cyl(f'c{i}cup{sx}', 0.06, 0.04, (0.12 * sx, -0.02, NECK - 0.0), hp, axis='X', verts=14))
        head.append(limb(f'c{i}phband', (-0.12, 0.04, NECK - 0.01), (0.12, 0.04, NECK - 0.01), 0.018, hp, verts=8))
    if ex.get('helmet'):
        hm = M(f'C{i}Helmet', ex['helmet'], 0.3)
        head.append(ellipsoid(f'c{i}helmet', (0.27, 0.28, 0.2), (0, 0.02, HC + 0.12), hm, 20, 12))
        for k in (-0.08, 0.0, 0.08):
            head.append(rbox(f'c{i}vent{k}', (0.035, 0.36, 0.02), (k, 0.02, HC + 0.315), M('Vent', '#26262a', 0.4), bevel=0.008))
    if ex.get('goggles'):
        gg = M(f'C{i}Goggles', ex['goggles'], 0.15)
        head.append(rbox(f'c{i}goggles', (0.3, 0.04, 0.07), (0, -0.215, HC + 0.03), gg, bevel=0.03, segments=3))
        head.append(rbox(f'c{i}gframe', (0.32, 0.03, 0.085), (0, -0.205, HC + 0.03), M('GFrame', '#26262a', 0.4), bevel=0.03))
    if ex.get('flatcap'):
        fc = M(f'C{i}Flatcap', ex['flatcap'], 0.8)
        head.append(ellipsoid(f'c{i}flatcap', (0.26, 0.27, 0.11), (0, -0.01, HC + 0.15), fc, 20, 12))
        head.append(ellipsoid(f'c{i}fcbrim', (0.19, 0.1, 0.03), (0, -0.23, HC + 0.12), fc, 14, 8))
    if ex.get('moustache'):
        for sx in (1, -1):
            head.append(ellipsoid(f'c{i}tache{sx}', (0.07, 0.03, 0.03), (0.045 * sx, -0.228, HC - 0.06), hair, 12, 8))
    if ex.get('scarf'):
        sc = M(f'C{i}Scarf', ex['scarf'], 0.6)
        head.append(cyl(f'c{i}scarf', 0.25, 0.06, (0, 0.0, HC + 0.12), sc, verts=24))
        for sx in (1, -1):
            head.append(ellipsoid(f'c{i}bow{sx}', (0.06, 0.03, 0.04), (0.05 * sx + 0.1, -0.1, HC + 0.24), sc, 10, 6))
        head.append(ellipsoid(f'c{i}paint', (0.02, 0.008, 0.012), (-0.13, -0.2, HC - 0.03), M('PaintBlue', '#4ab0e8', 0.4), 8, 6))
    if ex.get('choker'):
        head.append(cyl(f'c{i}choker', 0.068, 0.03, (0, 0, NECK + 0.02), M('Choker', '#1a1a1e', 0.4), verts=14))
        for sx in (1, -1):
            head.append(ellipsoid(f'c{i}ring{sx}', (0.012, 0.012, 0.012), (0.24 * sx, -0.02, HC - 0.03), M('Silver', '#d8dde2', 0.2, metallic=0.8), 8, 6))
    if ex.get('dino'):
        hood = M(f'C{i}Hood', top_h, 0.6)
        head.append(ellipsoid(f'c{i}dhood', (0.27, 0.27, 0.25), (0, 0.04, HC + 0.05), hood, 20, 12))
        head.append(ellipsoid(f'c{i}snout', (0.2, 0.12, 0.08), (0, -0.14, HC + 0.25), hood, 16, 8))
        for k in range(5):
            x = -0.12 + k * 0.06
            head.append(ellipsoid(f'c{i}tooth{k}', (0.018, 0.015, 0.03), (x, -0.235, HC + 0.18), M('Tooth', '#ffffff', 0.3), 8, 6))
        for sx in (1, -1):
            head.append(ellipsoid(f'c{i}deye{sx}', (0.035, 0.03, 0.035), (0.08 * sx, -0.14, HC + 0.32), M('Eye', '#2a1a12', 0.2), 8, 6))
        for k in range(3):
            head.append(ellipsoid(f'c{i}hspike{k}', (0.022, 0.06, 0.055), (0, 0.12 + k * 0.08, HC + 0.25 - k * 0.09), M(f'C{i}DinoSpike', '#f08a2a', 0.5), 8, 6))
    if ex.get('beard'):
        head.append(ellipsoid(f'c{i}beard', (0.2, 0.15, 0.13), (0, -0.1, HC - 0.11), hair, 16, 10))
        head.append(ellipsoid(f'c{i}mouth2', (0.04, 0.012, 0.016), (0, -0.245, HC - 0.085), mouth, 10, 6))
    if ex.get('glasses'):
        gm = M('Glasses', '#3a2a22', 0.3)
        for sx in (1, -1):
            r = cyl(f'c{i}lens{sx}', 0.05, 0.012, (0.085 * sx, -0.232, HC + 0.02), gm, axis='Y', verts=16)
            hole = cyl(f'c{i}glass{sx}', 0.04, 0.014, (0.085 * sx, -0.236, HC + 0.02), M('Lens', '#cfe6f0', 0.05), axis='Y', verts=16)
            head += [r, hole]
        head.append(rbox(f'c{i}bridge', (0.05, 0.01, 0.01), (0, -0.234, HC + 0.03), gm, bevel=0.003))
    if ex.get('cap'):
        cm = M(f'C{i}Cap', ex['cap'], 0.5)
        head.append(ellipsoid(f'c{i}cap', (0.25, 0.245, 0.16), (0, 0.02, HC + 0.11), cm, 20, 12))
        brim = ellipsoid(f'c{i}brim', (0.18, 0.15, 0.02), (0, -0.24, HC + 0.1), cm, 16, 8)
        head.append(brim)
        head.append(ellipsoid(f'c{i}capbtn', (0.03, 0.03, 0.02), (0, 0.02, HC + 0.27), M('CapW', '#ffffff', 0.4), 8, 6))
    h = group(f'OU_Cust_{name}_Head', head, (0, 0, NECK))
    return [b, h]


def main():
    reset_scene()
    chef = build_chef()
    save_and_export('chef', chef)
    if RENDER:
        # line the parts up as a person: show the young man, the young woman beside him
        for o in chef:
            o.hide_render = o.name in ('OU_Chef_Head_F',)
        check_renders('chef_m', [('front', 0, 8), ('three', 35, 12), ('back', 180, 8)], (0, 0, 0.74), 1.85, size=(420, 520))
        for o in chef:
            o.hide_render = o.name in ('OU_Chef_Head_M',)
        check_renders('chef_f', [('front', 0, 8), ('three', -35, 12), ('back', 180, 8)], (0, 0, 0.74), 1.85, size=(420, 520), reuse=None)

    reset_scene()
    objs = []
    for i, spec in enumerate(CUSTOMERS):
        objs += build_customer(i, spec)
    save_and_export('customers', objs)
    # 16-bit positions + WebP pictures (5 Dec: room for more chefs in the 16 MB page)
    import subprocess
    subprocess.run(['python3', os.path.join(os.path.dirname(__file__), '..', 'art', 'glb_squeeze.py'), os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'models', 'customers.glb'), '--q', '72'], check=True)
    if RENDER:
        n = len(objs) // 2
        for k, o in enumerate(objs):
            row = (k // 2) // 9
            o.location.x += ((k // 2) % 9 - 4) * 0.72
            o.location.z += (1 - row) * 1.45
        check_renders('customers', [('front', 0, 8), ('back', 180, 8)], (0, 0, 1.3), 6.8, size=(1300, 680))


if __name__ == '__main__':
    main()
