"""ORDER UP! props for the two jobs after Sub-Lime: Rocket Burger Drive-Thru (retro space diner) and
Henrietta's Fried Chicken (farmhouse). Made-up places: no real brand's name, logo, colours or uniform.

Run: .venv/bin/python tools/blender/stores.py [--render]
Writes assets/blender/stores.blend + assets/models/stores.glb.

Stations (OU_St_*), centred on their 1 m tile, origin on the floor, working side facing -Y like
kitchen.py: Grill, Fryer, Shake (shake machine), Flour (breading tray), Hatch (drive-thru window),
Sack (potato sack crate), Cups (cup dispenser).
The shared counters, walls and floor come from kitchen_sublime.glb and are recoloured in the game.
Room dressing: OU_Rk_Decor and OU_Hn_Decor (back wall and shelves, in the room's coordinates).
Street: OU_Rk_Pylon (rocket sign on a pole), OU_Rk_Lane (drive-thru road), OU_Rk_Speaker,
OU_Rk_Car0..2 (cars that queue at the hatch, front facing -Y); OU_Hn_Hetty (hen statue), OU_Hn_Hay,
OU_Hn_Fence, OU_Hn_Churn, OU_Hn_Wheel.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import (reset_scene, material, rbox, ellipsoid, cyl, limb, join, save_and_export,
                       check_renders, apply_transform, text_solid)
import kitchen as K  # noqa: E402

RENDER = '--render' in sys.argv
H = 0.6
W, D = 14, 8          # the kitchen grid, as in levels/*.json


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def M(name, hexc, rough=0.5, **kw):
    return material(name, hexrgb(hexc), roughness=rough, **kw)


def rot(obj, rx=0, ry=0, rz=0, loc=None):
    obj.rotation_euler = (math.radians(rx), math.radians(ry), math.radians(rz))
    if loc is not None:
        obj.location = loc
    return apply_transform(obj)


def stations():
    out = []
    steel = M('Steel', '#c9ced3', 0.35, metallic=0.6)
    steel_d = M('SteelDark', '#9aa1a8', 0.4, metallic=0.5)
    black = M('Black', '#2b2b30', 0.4)
    iron = M('GrillIron', '#34302e', 0.5, metallic=0.4)
    oil = M('Oil', '#f2b636', 0.12)
    glass = M('Glass', '#d8f0ff', 0.05)
    lamp = M('OvenLamp', '#ff8a2a', 0.3, emission=2.0)

    # grill: a black griddle with raised bars and a steel splash-back
    p = K.counter_base('g')
    p += [rbox('gplate', (0.86, 0.72, 0.05), (0, 0.0, H + 0.025), iron, bevel=0.015),
          rbox('gsplash', (0.9, 0.06, 0.32), (0, 0.42, H + 0.16), steel, bevel=0.02),
          rbox('gside1', (0.04, 0.72, 0.1), (-0.44, 0.0, H + 0.05), steel, bevel=0.01),
          rbox('gside2', (0.04, 0.72, 0.1), (0.44, 0.0, H + 0.05), steel, bevel=0.01),
          rbox('gtrough', (0.8, 0.06, 0.03), (0, -0.38, H + 0.02), steel_d, bevel=0.01)]
    for k in range(7):
        p.append(rbox(f'gbar{k}', (0.8, 0.025, 0.02), (0, -0.3 + k * 0.1, H + 0.058), iron, bevel=0.006))
    for k in range(3):
        p.append(cyl(f'gknob{k}', 0.035, 0.04, (-0.25 + k * 0.25, -0.465, H - 0.12), black, axis='Y', verts=12, bevel=0.008))
    p.append(cyl('glamp', 0.02, 0.03, (0.38, -0.465, H - 0.12), lamp, axis='Y', verts=10))
    out.append(join('OU_St_Grill', p))

    # fryer: a steel tank of golden oil with a basket hanging on the back
    p = K.counter_base('f')
    p += [rbox('ftank', (0.82, 0.74, 0.14), (0, 0.0, H + 0.07), steel, bevel=0.03),
          rbox('foil', (0.68, 0.6, 0.02), (0, -0.02, H + 0.12), oil, bevel=0.01),
          rbox('fback', (0.86, 0.12, 0.34), (0, 0.38, H + 0.17), steel_d, bevel=0.03),
          rbox('fbasket', (0.36, 0.3, 0.08), (0, 0.18, H + 0.3), M('Basket', '#b8bec4', 0.35, metallic=0.7), bevel=0.02),
          limb('fhandle', (0, 0.02, H + 0.32), (0, -0.2, H + 0.36), 0.018, black, verts=8),
          cyl('flamp', 0.02, 0.03, (0.3, -0.465, H - 0.12), lamp, axis='Y', verts=10)]
    for k in range(2):
        p.append(cyl(f'fdial{k}', 0.035, 0.04, (-0.25 + k * 0.2, -0.465, H - 0.12), black, axis='Y', verts=12, bevel=0.008))
    out.append(join('OU_St_Fryer', p))

    # shake machine: a tall rounded body with two nozzles and a drip tray
    teal = M('ShakeTeal', '#2fb5b0', 0.35)
    pink = M('ShakePink', '#ff9ab8', 0.35)
    cream = M('Cream', '#fffaf2', 0.5)
    p = K.counter_base('m')
    p += [rbox('mbody', (0.7, 0.48, 0.66), (0, 0.16, H + 0.33), steel, bevel=0.08, segments=3),
          rbox('mpanel', (0.56, 0.04, 0.3), (0, -0.09, H + 0.44), teal, bevel=0.03),
          rbox('mtray', (0.6, 0.3, 0.03), (0, -0.2, H + 0.02), steel_d, bevel=0.01),
          rbox('mgrate', (0.5, 0.24, 0.01), (0, -0.2, H + 0.04), black, bevel=0.004),
          ellipsoid('mtop1', (0.12, 0.12, 0.07), (-0.16, 0.16, H + 0.68), pink, 14, 8),
          ellipsoid('mtop2', (0.12, 0.12, 0.07), (0.16, 0.16, H + 0.68), cream, 14, 8)]
    for k, x in enumerate((-0.15, 0.15)):
        p.append(cyl(f'mnoz{k}', 0.035, 0.08, (x, -0.13, H + 0.25), steel_d, verts=12, radius2=0.02))
        p.append(rbox(f'mlev{k}', (0.04, 0.1, 0.03), (x, -0.16, H + 0.33), pink if k == 0 else cream, bevel=0.01))
    out.append(join('OU_St_Shake', p))

    # flour tray for breading chicken
    flour = M('Flour', '#f6efe2', 0.85)
    flour2 = M('Flour2', '#e9dfcc', 0.85)
    wood = M('Wood', '#c98d52', 0.6)
    p = K.counter_base('n')
    p += [rbox('ntray', (0.8, 0.66, 0.1), (0, 0.0, H + 0.05), steel, bevel=0.025),
          rbox('nflour', (0.72, 0.58, 0.03), (0, 0.0, H + 0.08), flour, bevel=0.012),
          cyl('nsieve', 0.12, 0.05, (0.26, 0.24, H + 0.13), M('Sieve', '#b8bec4', 0.4, metallic=0.6), verts=16),
          limb('nscoop', (-0.3, 0.2, H + 0.11), (-0.12, 0.26, H + 0.11), 0.016, wood, verts=8)]
    random.seed(4)
    for k in range(9):
        p.append(ellipsoid(f'nheap{k}', (0.07, 0.06, 0.025), (random.uniform(-0.28, 0.28), random.uniform(-0.2, 0.2), H + 0.095), flour2 if k % 2 else flour, 8, 6))
    out.append(join('OU_St_Flour', p))

    # drive-thru hatch: a serving counter with a window frame and a sliding pane on the street side (+Y)
    lime_panel = M('LimePanel', '#9edb3c', 0.5)
    yellow = M('Sunny', '#ffd84a', 0.45)
    p = [rbox('hbody', (1.0, 0.94, H - 0.05), (0, 0, (H - 0.05) / 2), lime_panel, bevel=0.02),
         rbox('htop', (1.02, 1.0, 0.06), (0, 0, H - 0.02), yellow, bevel=0.02),
         rbox('hsill', (1.0, 0.3, 0.05), (0, 0.55, H - 0.04), steel, bevel=0.015)]
    for x in (-0.48, 0.48):
        p.append(rbox(f'hpost{x}', (0.08, 0.1, 1.3), (x, 0.42, H + 0.62), yellow, bevel=0.02))
    p += [rbox('hhead', (1.04, 0.14, 0.14), (0, 0.42, H + 1.3), yellow, bevel=0.03),
          rbox('hpane', (0.42, 0.03, 0.9), (0.24, 0.44, H + 0.5), glass, bevel=0.01),
          rbox('hpanef', (0.46, 0.05, 0.05), (0.24, 0.44, H + 0.96), steel, bevel=0.01),
          rbox('hbell', (0.12, 0.08, 0.08), (-0.38, 0.0, H + 0.05), M('Bell', '#ffd23a', 0.2, metallic=0.8), bevel=0.03)]
    out.append(join('OU_St_Hatch', p))

    # potato sack crate: a hessian sack with potatoes peeking out
    sack = M('Sack', '#c9a46a', 0.85)
    sack_d = M('SackTie', '#8a6a3a', 0.8)
    potato = M('Potato', '#c8975a', 0.65)
    p = K.counter_base('u')
    p += [ellipsoid('usack', (0.34, 0.3, 0.26), (0, 0.04, H + 0.2), sack, 16, 10),
          cyl('urim', 0.26, 0.06, (0, 0.04, H + 0.4), sack, verts=16, radius2=0.3),
          cyl('utie', 0.25, 0.03, (0, 0.04, H + 0.36), sack_d, verts=16)]
    for k in range(5):
        a = k / 5 * math.tau
        p.append(ellipsoid(f'upot{k}', (0.09, 0.065, 0.055), (0.12 * math.cos(a), 0.04 + 0.1 * math.sin(a), H + 0.44), potato, 10, 8))
    out.append(join('OU_St_Sack', p))

    # cup dispenser: a stack of paper cups in a steel holder
    cup_w = M('CupWhite', '#fbfbf6', 0.35)
    cup_t = M('CupTeal', '#2fb5b0', 0.4)
    p = K.counter_base('q')
    p += [rbox('qholder', (0.7, 0.5, 0.06), (0, 0.06, H + 0.03), steel, bevel=0.015)]
    for k, x in enumerate((-0.18, 0.18)):
        for j in range(5):
            p.append(cyl(f'qcup{k}{j}', 0.075, 0.16, (x, 0.06, H + 0.1 + j * 0.06), cup_w if j % 2 == 0 else cup_t, verts=18, radius2=0.09))
    out.append(join('OU_St_Cups', p))
    return out


# ---------------------------------------------------------------- Rocket Burger room and street
def rocket_body(name, scale, loc, body, fin, window, nose, flame=None):
    """A chunky retro rocket standing on its fins, nose up, centred on loc."""
    s = scale
    x, y, z = loc
    p = [ellipsoid(f'{name}b', (0.32 * s, 0.32 * s, 0.75 * s), (x, y, z + 0.75 * s), body, 22, 14),
         ellipsoid(f'{name}n', (0.2 * s, 0.2 * s, 0.32 * s), (x, y, z + 1.38 * s), nose, 16, 10),
         cyl(f'{name}w', 0.15 * s, 0.06 * s, (x, y - 0.29 * s, z + 0.95 * s), window, axis='Y', verts=18, bevel=0.01 * s),
         cyl(f'{name}wr', 0.18 * s, 0.05 * s, (x, y - 0.27 * s, z + 0.95 * s), fin, axis='Y', verts=18, bevel=0.01 * s),
         cyl(f'{name}e', 0.18 * s, 0.14 * s, (x, y, z + 0.06 * s), fin, verts=16, radius2=0.24 * s)]
    for k in range(3):
        a = k / 3 * math.tau + math.pi / 2
        f = rbox(f'{name}f{k}', (0.06 * s, 0.34 * s, 0.5 * s), (0, 0, 0), fin, bevel=0.025 * s, taper=0.6)
        p.append(rot(f, 0, 0, math.degrees(a) + 90, (x + 0.3 * s * math.cos(a), y + 0.3 * s * math.sin(a), z + 0.3 * s)))
    if flame:
        p.append(ellipsoid(f'{name}fl', (0.14 * s, 0.14 * s, 0.22 * s), (x, y, z - 0.12 * s), flame, 12, 8))
    return p


def rocket_room():
    navy = M('RkNavy', '#1d3a6e', 0.5)
    orange = M('RkOrange', '#ff8a2a', 0.4)
    teal = M('RkTeal', '#2fb5b0', 0.4)
    cream = M('RkCream', '#fff4dc', 0.5)
    chrome = M('RkChrome', '#d9dee3', 0.15, metallic=0.9)
    glass = M('RkPort', '#9ad8ff', 0.1, emission=0.35)
    star = M('RkStar', '#fff27a', 0.3, emission=1.2)
    planet = M('RkPlanet', '#ff9ab8', 0.45)
    ring = M('RkRing', '#ffd84a', 0.4)
    out = []
    by = D / 2 - 0.02            # just in front of the back wall (Blender +Y is the back)
    x0 = -W / 2
    p = []
    # a big rocket over the grills, planets and stars, porthole windows, chrome trim
    p += rocket_body('rk', 0.62, (-5.3, by - 0.25, 1.05), cream, orange, glass, orange)
    p.append(ellipsoid('pl1', (0.26, 0.08, 0.26), (-3.3, by - 0.05, 1.75), planet, 16, 10))
    p.append(rot(ellipsoid('pl1r', (0.46, 0.03, 0.07), (0, 0, 0), ring, 18, 6), 0, -18, 0, (-3.3, by - 0.1, 1.75)))
    p.append(ellipsoid('pl2', (0.15, 0.06, 0.15), (6.0, by - 0.04, 1.85), teal, 14, 8))
    random.seed(2)
    for k in range(16):
        xx = x0 + 0.6 + random.random() * (W - 1.2)
        zz = 1.15 + random.random() * 1.0
        if (abs(xx - 4.1) < 1.6 or abs(xx) < 2.2) and zz > 1.25:     # leave room for the logo sign and menu boards
            continue
        sz = 0.04 + random.random() * 0.04
        p.append(rot(ellipsoid(f'st{k}', (sz, 0.015, sz), (0, 0, 0), star, 6, 4), 0, 45, 0, (xx, by - 0.02, zz)))
    for k, xx in enumerate((-6.5,)):
        p.append(cyl(f'port{k}', 0.28, 0.06, (xx, by - 0.02, 1.6), glass, axis='Y', verts=24))
        p.append(cyl(f'portr{k}', 0.34, 0.05, (xx, by - 0.01, 1.6), chrome, axis='Y', verts=24, radius2=0.34))
    # chrome trim rail and a checked band along the wall
    p.append(rbox('trim', (W + 0.3, 0.05, 0.05), (0, by - 0.02, 1.08), chrome, bevel=0.015))
    for i in range(W * 2):
        p.append(rbox(f'chk{i}', (0.5, 0.03, 0.12), (x0 + 0.25 + i * 0.5, by - 0.03, 2.2), navy if i % 2 else cream, bevel=0.0))
        p.append(rbox(f'chl{i}', (0.5, 0.03, 0.12), (x0 + 0.25 + i * 0.5, by - 0.03, 2.08), cream if i % 2 else navy, bevel=0.0))
    out.append(join('OU_Rk_Decor', p))
    return out


def rocket_street():
    navy = M('RkNavy', '#1d3a6e', 0.5)
    orange = M('RkOrange', '#ff8a2a', 0.4)
    teal = M('RkTeal', '#2fb5b0', 0.4)
    cream = M('RkCream', '#fff4dc', 0.5)
    glass = M('RkPort', '#9ad8ff', 0.1, emission=0.35)
    flame = M('RkFlame', '#ffb23a', 0.3, emission=2.0)
    chrome = M('RkChrome', '#d9dee3', 0.15, metallic=0.9)
    road = M('Road', '#4a4f57', 0.85)
    paint = M('RoadPaint', '#fff4dc', 0.6)
    out = []
    # rocket sign on a pole
    p = [cyl('pole', 0.08, 3.0, (0, 0, 1.5), chrome, verts=14),
         cyl('base', 0.35, 0.16, (0, 0, 0.08), navy, verts=18, bevel=0.03)]
    p += rocket_body('prk', 0.9, (0, 0, 2.6), cream, orange, glass, orange, flame)
    p.append(rbox('sign', (1.5, 0.12, 0.5), (0, 0, 2.15), navy, bevel=0.06))
    p.append(rbox('signb', (1.36, 0.13, 0.36), (0, 0, 2.15), teal, bevel=0.04))
    out.append(join('OU_Rk_Pylon', p))
    # drive-thru lane, running front to back (along Y) with arrows
    p = [rbox('lane', (1.9, 18, 0.03), (0, 0, 0.015), road, bevel=0.0)]
    for k in range(7):
        p.append(rbox(f'dash{k}', (0.08, 0.6, 0.005), (-0.92, -7 + k * 2.4, 0.032), paint))
        tri = rbox(f'arrow{k}', (0.3, 0.3, 0.005), (0, 0, 0), paint)
        p.append(rot(tri, 0, 0, 45, (0.2, -6 + k * 2.4, 0.032)))
        p.append(rbox(f'arrows{k}', (0.12, 0.5, 0.005), (0.2, -6.35 + k * 2.4, 0.032), paint))
    out.append(join('OU_Rk_Lane', p))
    # order speaker post
    p = [cyl('spole', 0.05, 1.0, (0, 0, 0.5), chrome, verts=10),
         rbox('sbox', (0.5, 0.2, 0.7), (0, 0, 1.25), navy, bevel=0.06),
         rbox('smenu', (0.42, 0.02, 0.4), (0, -0.1, 1.33), cream, bevel=0.02),
         cyl('sgrill', 0.08, 0.02, (0, -0.1, 1.02), M('SpeakerGrill', '#2b2b30', 0.5), axis='Y', verts=14)]
    out.append(join('OU_Rk_Speaker', p))
    # cars: rounded, friendly, three colours
    tyre = M('Tyre', '#26262b', 0.7)
    hub = M('Hub', '#d9dee3', 0.3, metallic=0.7)
    win = M('CarGlass', '#9ad8ff', 0.1)
    lamp = M('LampGlass', '#fff3c0', 0.2)
    for i, col in enumerate(('#2fb5b0', '#ff6a5a', '#ffd23a')):
        body = M(f'Car{i}', col, 0.3)
        p = [rbox(f'c{i}b', (0.92, 1.7, 0.42), (0, 0, 0.42), body, bevel=0.18, segments=3),
             rbox(f'c{i}t', (0.8, 0.95, 0.4), (0, 0.12, 0.78), body, bevel=0.2, segments=3),
             rbox(f'c{i}w', (0.82, 0.97, 0.26), (0, 0.12, 0.8), win, bevel=0.1, segments=3),
             rbox(f'c{i}bump', (0.96, 0.12, 0.12), (0, -0.86, 0.3), chrome, bevel=0.05),
             rbox(f'c{i}bumpb', (0.96, 0.12, 0.12), (0, 0.86, 0.3), chrome, bevel=0.05)]
        for x in (-0.3, 0.3):
            p.append(cyl(f'c{i}l{x}', 0.08, 0.04, (x, -0.86, 0.46), lamp, axis='Y', verts=12))
        for x in (-0.46, 0.46):
            for y in (-0.55, 0.55):
                p.append(cyl(f'c{i}t{x}{y}', 0.17, 0.14, (x, y, 0.17), tyre, axis='X', verts=16, bevel=0.03))
                p.append(cyl(f'c{i}h{x}{y}', 0.08, 0.15, (x, y, 0.17), hub, axis='X', verts=12))
        out.append(join(f'OU_Rk_Car{i}', p))
    return out


# ---------------------------------------------------------------- Henrietta's room and street
def hen_shape(name, s, loc, body, comb, beak, eye, leg=None):
    """Hetty the hen: a round body, small head, red comb, yellow beak, tail feathers."""
    x, y, z = loc
    p = [ellipsoid(f'{name}b', (0.34 * s, 0.3 * s, 0.3 * s), (x, y, z + 0.32 * s), body, 18, 12),
         ellipsoid(f'{name}h', (0.17 * s, 0.16 * s, 0.17 * s), (x - 0.0, y - 0.18 * s, z + 0.66 * s), body, 16, 10),
         rot(cyl(f'{name}bk', 0.06 * s, 0.12 * s, (0, 0, 0), beak, verts=10, radius2=0.0), -90, 0, 0, (x, y - 0.36 * s, z + 0.64 * s)),
         ellipsoid(f'{name}c1', (0.04 * s, 0.07 * s, 0.07 * s), (x, y - 0.18 * s, z + 0.84 * s), comb, 8, 6),
         ellipsoid(f'{name}c2', (0.035 * s, 0.06 * s, 0.06 * s), (x, y - 0.1 * s, z + 0.82 * s), comb, 8, 6),
         ellipsoid(f'{name}w', (0.035 * s, 0.03 * s, 0.07 * s), (x, y - 0.33 * s, z + 0.54 * s), comb, 8, 6)]
    for sx in (-1, 1):
        p.append(ellipsoid(f'{name}e{sx}', (0.03 * s, 0.02 * s, 0.035 * s), (x + sx * 0.08 * s, y - 0.31 * s, z + 0.7 * s), eye, 8, 6))
        p.append(rot(ellipsoid(f'{name}wing{sx}', (0.06 * s, 0.22 * s, 0.16 * s), (0, 0, 0), body, 12, 8), 0, sx * 10, 0, (x + sx * 0.33 * s, y + 0.02 * s, z + 0.34 * s)))
    for k in range(3):
        p.append(rot(ellipsoid(f'{name}t{k}', (0.05 * s, 0.14 * s, 0.05 * s), (0, 0, 0), body, 10, 6), 40 + k * 15, 0, (k - 1) * 20, (x + (k - 1) * 0.06 * s, y + 0.33 * s, z + 0.55 * s + k * 0.03 * s)))
    if leg:
        for sx in (-1, 1):
            p.append(limb(f'{name}l{sx}', (x + sx * 0.1 * s, y, z + 0.08 * s), (x + sx * 0.1 * s, y, z), 0.025 * s, leg, verts=8))
    return p


def hen_room():
    wood = M('HnWood', '#a8683a', 0.65)
    wood_d = M('HnWoodDark', '#7a4a26', 0.65)
    red = M('HnRed', '#d8312e', 0.45)
    cream = M('HnCream', '#fff3d6', 0.55)
    mustard = M('HnMustard', '#e9a320', 0.45)
    copper = M('HnCopper', '#d07a3e', 0.25, metallic=0.8)
    white = M('HnWhite', '#fbfbf6', 0.5)
    beak = M('HnBeak', '#ffc23a', 0.4)
    eye = M('HnEye', '#2b2b30', 0.3)
    jar = M('HnJar', '#e8f6ff', 0.1)
    jam = M('HnJam', '#c8202e', 0.3)
    honey = M('HnHoney', '#f2a91e', 0.25)
    out = []
    by = D / 2 - 0.02
    x0 = -W / 2
    p = []
    # gingham band (red and cream checks) along the top of the wall
    for i in range(W * 3):
        for j in range(2):
            c = red if (i + j) % 2 == 0 else cream
            p.append(rbox(f'gh{i}{j}', (1 / 3, 0.03, 0.14), (x0 + 1 / 6 + i / 3, by - 0.03, 2.08 + j * 0.14), c, bevel=0.0))
    # shelf with jars and Hetty, a rack of copper pans, a horseshoe, a clock
    p.append(rbox('shelf', (1.6, 0.26, 0.05), (-4.9, by - 0.13, 1.5), wood, bevel=0.01))
    for k in range(4):
        p.append(cyl(f'jar{k}', 0.07, 0.16, (-5.5 + k * 0.28, by - 0.13, 1.6), jar, verts=12))
        p.append(cyl(f'jarf{k}', 0.06, 0.12, (-5.5 + k * 0.28, by - 0.13, 1.59), jam if k % 2 else honey, verts=12))
        p.append(cyl(f'jarl{k}', 0.075, 0.03, (-5.5 + k * 0.28, by - 0.13, 1.69), red if k % 2 else mustard, verts=12, bevel=0.008))
    p += hen_shape('hty', 0.55, (-4.35, by - 0.15, 1.53), white, red, beak, eye)
    p.append(rbox('panrail', (1.8, 0.05, 0.05), (-3.0, by - 0.04, 2.0), wood_d, bevel=0.01))
    for k in range(4):
        r_ = 0.1 + 0.025 * k
        px = -3.7 + k * 0.45
        p.append(limb(f'hook{k}', (px, by - 0.06, 2.0), (px, by - 0.06, 1.9), 0.01, wood_d, verts=6))
        p.append(cyl(f'pan{k}', r_, 0.04, (px, by - 0.08, 1.88 - r_), copper, axis='Y', verts=18, bevel=0.01))
        p.append(limb(f'panh{k}', (px, by - 0.08, 1.88), (px, by - 0.08, 1.88 - 0.02), 0.015, copper, verts=6))
    iron = M('HnIron', '#6b6f76', 0.4, metallic=0.6)
    for k in range(5):
        a0, a1 = math.radians(-20 + k * 44), math.radians(-20 + (k + 1) * 44)
        p.append(limb(f'shoe{k}', (5.75 + 0.13 * math.cos(a0), by - 0.04, 1.62 - 0.13 * math.sin(a0) + 0.1), (5.75 + 0.13 * math.cos(a1), by - 0.04, 1.62 - 0.13 * math.sin(a1) + 0.1), 0.025, iron, verts=6))
    p.append(cyl('clock', 0.22, 0.05, (6.45, by - 0.04, 1.75), cream, axis='Y', verts=22, bevel=0.01))
    p.append(cyl('clockr', 0.25, 0.04, (6.45, by - 0.02, 1.75), wood, axis='Y', verts=22, bevel=0.01))
    p.append(rbox('clockh1', (0.02, 0.02, 0.14), (6.45, by - 0.07, 1.8), eye, bevel=0.005))
    p.append(rbox('clockh2', (0.1, 0.02, 0.02), (6.5, by - 0.07, 1.75), eye, bevel=0.005))
    # wooden beams across the wall top
    for k, bx in enumerate((-6.4, -2.25, 5.6)):
        p.append(rbox(f'beam{k}', (0.12, 0.1, 1.2), (bx, by - 0.05, 1.7), wood_d, bevel=0.015))
    out.append(join('OU_Hn_Decor', p))
    return out


def hen_street():
    wood = M('HnWood', '#a8683a', 0.65)
    white = M('HnWhite', '#fbfbf6', 0.5)
    red = M('HnRed', '#d8312e', 0.45)
    beak = M('HnBeak', '#ffc23a', 0.4)
    eye = M('HnEye', '#2b2b30', 0.3)
    hay = M('Hay', '#e8c45a', 0.9)
    hay_d = M('HayDark', '#c9a23c', 0.9)
    steel = M('Steel', '#c9ced3', 0.35, metallic=0.6)
    stone = M('Plinth', '#d9cbb2', 0.7)
    out = []
    p = [rbox('plinth', (0.9, 0.9, 0.5), (0, 0, 0.25), stone, bevel=0.04)]
    p += hen_shape('big', 1.5, (0, 0, 0.5), white, red, beak, eye, M('HnLeg', '#ffb23a', 0.4))
    out.append(join('OU_Hn_Hetty', p))
    p = [rbox('bale', (1.0, 0.55, 0.45), (0, 0, 0.225), hay, bevel=0.06)]
    for k in range(2):
        p.append(rbox(f'twine{k}', (0.03, 0.57, 0.47), (-0.25 + k * 0.5, 0, 0.225), hay_d, bevel=0.01))
    random.seed(9)
    for k in range(10):
        p.append(rot(rbox(f'straw{k}', (0.01, 0.2, 0.01), (0, 0, 0), hay_d, bevel=0.0), 0, 0, random.uniform(0, 180), (random.uniform(-0.45, 0.45), random.uniform(-0.25, 0.25), 0.46)))
    out.append(join('OU_Hn_Hay', p))
    p = []
    for k in range(7):
        p.append(rbox(f'picket{k}', (0.1, 0.04, 0.7), (-0.9 + k * 0.3, 0, 0.35), white, bevel=0.015))
        p.append(rot(rbox(f'tip{k}', (0.07, 0.04, 0.07), (0, 0, 0), white, bevel=0.01), 0, 45, 0, (-0.9 + k * 0.3, 0, 0.71)))
    for z in (0.22, 0.52):
        p.append(rbox(f'rail{z}', (2.0, 0.04, 0.07), (0, 0.04, z), white, bevel=0.01))
    out.append(join('OU_Hn_Fence', p))
    p = [cyl('churn', 0.16, 0.5, (0, 0, 0.25), steel, verts=18, bevel=0.02),
         cyl('churnn', 0.09, 0.14, (0, 0, 0.57), steel, verts=14, radius2=0.13),
         cyl('churnl', 0.11, 0.04, (0, 0, 0.66), steel, verts=14, bevel=0.01),
         cyl('churnb', 0.165, 0.04, (0, 0, 0.3), red, verts=18)]
    out.append(join('OU_Hn_Churn', p))
    p = [cyl('rim', 0.5, 0.07, (0, 0, 0), wood, axis='Y', verts=28, bevel=0.01),
         cyl('rimh', 0.42, 0.08, (0, 0, 0), M('HnHole', '#5b3a24', 0.9), axis='Y', verts=28),
         cyl('hub', 0.08, 0.12, (0, 0, 0), wood, axis='Y', verts=14)]
    for k in range(8):
        a = k / 8 * math.pi
        p.append(rot(rbox(f'spoke{k}', (0.84, 0.04, 0.04), (0, 0, 0), wood, bevel=0.01), 0, math.degrees(a), 0, (0, 0, 0)))
    w = join('OU_Hn_Wheel', p)
    w.rotation_euler = (0, math.radians(-8), 0)
    w.location = (0, 0, 0.5)
    apply_transform(w)
    out.append(w)
    return out


def main():
    reset_scene()
    objs = stations() + rocket_room() + rocket_street() + hen_room() + hen_street()
    save_and_export('stores', objs)
    if RENDER:
        st = [o for o in objs if o.name.startswith('OU_St_')]
        other = [o for o in objs if not o.name.startswith('OU_St_') and not o.name.endswith('Decor') and o.name != 'OU_Rk_Lane']
        for o in objs:
            o.hide_render = True
        for k, o in enumerate(st):
            o.hide_render = False
            o.location = ((k - 3) * 1.2, 0, 0)
        for k, o in enumerate(other):
            o.hide_render = False
            o.location = ((k % 6 - 2.5) * 2.0, 3 + (k // 6) * 3, 0)
        check_renders('stores', [('front', 0, 30)], (0, 3.0, 0.8), 13, size=(1200, 900), distance=18)
        for o in objs:
            o.hide_render = not o.name.endswith('Decor')
            o.location = (0, 0, 0)
        for o in objs:
            if o.name == 'OU_Hn_Decor':
                o.location = (0, 2.2, 0)
            if o.name == 'OU_Rk_Decor':
                o.location = (0, 0, -1.5)
        check_renders('stores_decor', [('front', 0, 8)], (0, D / 2, 1.0), 15, size=(1200, 520), distance=18)


if __name__ == '__main__':
    main()
