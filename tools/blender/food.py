"""ORDER UP! food, plates and props for Sub-Lime Sandwich Co., matching the approved ChatGPT icon
sheet (art/sheets/icons_sublime.png).

Run: .venv/bin/python tools/blender/food.py [--render]
Writes assets/blender/food.blend + assets/models/food.glb.

Each item is one object, OU_F_<name>, with its origin at the centre of its base. The sub sandwich
is built in the game from layers (OU_F_SubBottom, OU_F_Layer*, OU_F_SubTop), so any mix of fillings
shows on the plate.
"""
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import (reset_scene, material, rbox, ellipsoid, cyl, limb, join, save_and_export,
                       check_renders, apply_transform, _mesh_object, apply_modifiers)

RENDER = '--render' in sys.argv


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


def frill(name, width, length, mat, thick=0.006, z=0.0, waves=9, phase=0.0, round_=False):
    """a wavy lettuce leaf: a thin sheet that ruffles more and more towards its edges, like the menu pictures"""
    nx, ny = 10, (110 if round_ else 64)
    verts, faces = [], []
    for j in range(ny + 1):
        v = j / ny - 0.5
        for i in range(nx + 1):
            u = i / nx - 0.5
            e = (2 * abs(u)) ** 2                        # 0 in the middle, 1 at the edge
            wob = 1 + 0.05 * math.sin(v * waves * 4.4 + phase + (0 if u > 0 else 1.7))
            x = u * width * wob
            y = v * length
            if round_:                                  # a round leaf for a burger: bend the strip into a ring
                r = abs(x) + 0.001
                a = v * math.tau
                x, y = (width * 0.25 + (u + 0.5) * width * 0.5 * wob) * math.cos(a), (width * 0.25 + (u + 0.5) * width * 0.5 * wob) * math.sin(a)
                e = (u + 0.5) ** 2
            zz = z + 0.016 * e * math.sin(v * waves * math.tau / 1.6 + phase + (u > 0) * 1.3) - 0.008 * e
            verts.append((x, y, zz))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    o = _mesh_object(name, verts, faces, mat)
    sol = o.modifiers.new('thick', 'SOLIDIFY')
    sol.thickness = thick
    sol.offset = 0
    apply_modifiers(o)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o


def build():
    random.seed(7)
    bread = M('Bread', '#d0701a', 0.3)
    crust = M('Crust', '#f4c27a', 0.35)
    crumb = M('Crumb', '#f6dfae', 0.6)
    lettuce = M('Lettuce', '#9be052', 0.32)
    lettuce_d = M('LettuceDark', '#68bb32', 0.32)
    tomato = M('Tomato', '#e8342a', 0.18)
    tomato_in = M('TomatoIn', '#f5664a', 0.3)
    seeds = M('Seeds', '#f7d08a', 0.5)
    stem = M('Stem', '#3f8f2a', 0.5)
    cheese = M('Cheese', '#ffd23a', 0.25)
    cheese_h = M('CheeseHole', '#e6b521', 0.5)
    ham = M('Ham', '#f6a4ac', 0.3)
    ham_d = M('HamEdge', '#e47f8a', 0.3)
    raw = M('RawChicken', '#f4b9b0', 0.4)
    cooked = M('Cooked', '#c4762e', 0.35)
    grill = M('Grill', '#7a4520', 0.6)
    burnt = M('Burnt', '#2a2523', 0.8)
    ember = M('Ember', '#ff6a1a', 0.4, emission=1.5)
    plate = M('Plate', '#fbfbf8', 0.25)
    plate_rim = M('PlateRim', '#e8eef2', 0.25)
    smear = M('Smear', '#c06a2a', 0.6)
    red = M('ExtRed', '#d8312e', 0.35)
    black = M('ExtBlack', '#2b2b30', 0.4)
    steel = M('ExtSteel', '#c9ced3', 0.3, metallic=0.7)
    out = []

    def roll_shape(name, length=0.34, w=0.12, h=0.1, z=0.0, mat=bread):
        r = ellipsoid(name, (w / 2, length / 2, h / 2), (0, 0, z + h / 2), mat, 18, 12)
        return r

    # whole roll with three slashes
    r = [roll_shape('roll')]
    for k in range(3):
        r.append(rot(rbox(f'slash{k}', (0.09, 0.02, 0.02), (0, 0, 0), crust, bevel=0.008), 0, 0, 35, (0, -0.09 + k * 0.09, 0.095)))
    out.append(join('OU_F_Roll', r))

    # lettuce: a ball of leaves
    l = [ellipsoid('lcore', (0.12, 0.12, 0.1), (0, 0, 0.1), lettuce, 16, 10)]
    for k in range(9):
        a = k / 9 * math.tau
        leaf = ellipsoid(f'leaf{k}', (0.1, 0.03, 0.09), (0, 0, 0), lettuce_d if k % 2 else lettuce, 12, 8)
        l.append(rot(leaf, 70, 0, math.degrees(a), (0.1 * math.sin(a), -0.1 * math.cos(a), 0.08)))
    out.append(join('OU_F_Lettuce', l))

    # tomato
    t = [ellipsoid('tom', (0.12, 0.12, 0.1), (0, 0, 0.1), tomato, 18, 12)]
    for k in range(5):
        a = k / 5 * math.tau
        t.append(rot(ellipsoid(f'sepal{k}', (0.05, 0.015, 0.008), (0, 0, 0), stem, 8, 6), 0, 0, math.degrees(a), (0.035 * math.cos(a), 0.035 * math.sin(a), 0.2)))
    t.append(cyl('tstem', 0.012, 0.05, (0, 0, 0.22), stem, verts=8))
    out.append(join('OU_F_Tomato', t))

    # cheese block with holes
    c = [rbox('cblock', (0.24, 0.16, 0.14), (0, 0, 0.07), cheese, bevel=0.025)]
    for k, (x, y, z) in enumerate([(-0.06, -0.081, 0.08), (0.05, -0.081, 0.05), (0.08, -0.081, 0.1), (-0.121, 0.02, 0.07), (0.0, 0.0, 0.141)]):
        c.append(ellipsoid(f'hole{k}', (0.022, 0.006, 0.022) if abs(y) > 0.05 else ((0.006, 0.022, 0.022) if abs(x) > 0.1 else (0.025, 0.025, 0.006)), (x, y, z), cheese_h, 8, 6))
    out.append(join('OU_F_Cheese', c))

    # ham: three folded slices
    h = []
    for k in range(3):
        s = cyl(f'hslice{k}', 0.1, 0.022, (0, 0, 0), ham, verts=20, bevel=0.008)
        h.append(rot(s, 0, 8 * (k - 1), 20 * k, (0.025 * (k - 1), 0.02 * (k - 1), 0.015 + k * 0.024)))
        e = cyl(f'hedge{k}', 0.102, 0.01, (0, 0, 0), ham_d, verts=20)
        h.append(rot(e, 0, 8 * (k - 1), 20 * k, (0.025 * (k - 1), 0.02 * (k - 1), 0.01 + k * 0.024)))
    out.append(join('OU_F_Ham', h))

    # chopped lettuce: a heap of little leaves
    cl = []
    for k in range(14):
        a = random.random() * math.tau
        d = random.random() * 0.09
        cl.append(rot(ellipsoid(f'cl{k}', (0.045, 0.035, 0.014), (0, 0, 0), lettuce if k % 3 else lettuce_d, 8, 6),
                      random.uniform(-40, 40), random.uniform(-40, 40), random.uniform(0, 360),
                      (d * math.cos(a), d * math.sin(a), 0.02 + (0.09 - d) * 0.6 + random.random() * 0.02)))
    out.append(join('OU_F_LettuceChopped', cl))

    # tomato slices
    ts = []
    for k, (x, y, z) in enumerate([(-0.05, -0.03, 0.015), (0.05, -0.02, 0.025), (0.0, 0.05, 0.04)]):
        ts.append(cyl(f'tsl{k}', 0.07, 0.022, (x, y, z), tomato, verts=18))
        ts.append(cyl(f'tsli{k}', 0.058, 0.024, (x, y, z), tomato_in, verts=18))
        for j in range(4):
            a = j / 4 * math.tau + 0.4
            ts.append(ellipsoid(f'seed{k}{j}', (0.01, 0.006, 0.004), (x + 0.03 * math.cos(a), y + 0.03 * math.sin(a), z + 0.013), seeds, 6, 4))
    out.append(join('OU_F_TomatoSliced', ts))

    # cheese slices
    cs = [rot(rbox(f'csl{k}', (0.15, 0.15, 0.014), (0, 0, 0), cheese, bevel=0.006), 0, 0, 12 * k - 12, (0.01 * k, -0.01 * k, 0.01 + k * 0.016)) for k in range(3)]
    out.append(join('OU_F_CheeseSliced', cs))

    # chicken strips: raw and cooked (with grill marks)
    for name, mat, marks in (('ChickenRaw', raw, False), ('ChickenCooked', cooked, True)):
        ch = []
        for k in range(3):
            y = (k - 1) * 0.065
            s = ellipsoid(f'{name}{k}', (0.12, 0.035, 0.025), (0, 0, 0), mat, 14, 8)
            ch.append(rot(s, 0, 0, 10 * (k - 1), (0.0, y, 0.028 + 0.01 * (k % 2))))
            if marks:
                for j in range(3):
                    m_ = rbox(f'{name}m{k}{j}', (0.012, 0.06, 0.008), (0, 0, 0), grill, bevel=0.003)
                    ch.append(rot(m_, 0, 0, 30 + 10 * (k - 1), (-0.05 + j * 0.05, y, 0.052 + 0.01 * (k % 2))))
        out.append(join('OU_F_' + name, ch))

    # burnt lump with embers
    b = [ellipsoid('burnt', (0.14, 0.11, 0.07), (0, 0, 0.06), burnt, 14, 10)]
    for k in range(6):
        a = k / 6 * math.tau
        b.append(ellipsoid(f'lump{k}', (0.06, 0.05, 0.04), (0.08 * math.cos(a), 0.07 * math.sin(a), 0.06 + 0.02 * (k % 2)), burnt, 10, 8))
        if k % 2 == 0:
            b.append(ellipsoid(f'ember{k}', (0.025, 0.02, 0.012), (0.1 * math.cos(a), 0.085 * math.sin(a), 0.05), ember, 8, 6))
    out.append(join('OU_F_Burnt', b))

    # plates
    def plate_parts(p):
        return [cyl(f'{p}base', 0.14, 0.02, (0, 0, 0.01), plate, verts=28, bevel=0.006),
                cyl(f'{p}rim', 0.2, 0.025, (0, 0, 0.025), plate_rim, verts=32, bevel=0.01, radius2=0.22),
                cyl(f'{p}well', 0.15, 0.012, (0, 0, 0.032), plate, verts=28)]
    out.append(join('OU_F_Plate', plate_parts('p')))
    dp = plate_parts('d')
    for k in range(7):
        a = random.random() * math.tau
        d = 0.03 + random.random() * 0.1
        dp.append(ellipsoid(f'smear{k}', (0.03 + random.random() * 0.02, 0.018, 0.004), (d * math.cos(a), d * math.sin(a), 0.039), smear, 8, 4))
    out.append(join('OU_F_PlateDirty', dp))

    # extinguisher
    e = [cyl('ebody', 0.09, 0.4, (0, 0, 0.2), red, verts=18, bevel=0.03),
         cyl('etop', 0.05, 0.06, (0, 0, 0.42), black, verts=14, bevel=0.01),
         rbox('ehandle', (0.16, 0.04, 0.03), (0.04, 0, 0.47), black, bevel=0.01),
         limb('ehose', (-0.04, 0, 0.44), (-0.13, 0, 0.3), 0.018, black, verts=8),
         cyl('enozzle', 0.03, 0.06, (-0.14, 0, 0.27), black, verts=10, radius2=0.02),
         rbox('elabel', (0.1, 0.02, 0.12), (0, -0.088, 0.22), M('ExtLabel', '#ffffff', 0.4), bevel=0.01),
         cyl('ering', 0.092, 0.02, (0, 0, 0.32), steel, verts=18)]
    out.append(join('OU_F_Extinguisher', e))

    # sub layers, 0.34 long along Y. Heights: bottom 0..0.05, fillings stacked by the game, top half on top
    out.append(join('OU_F_SubBottom', [ellipsoid('sbot', (0.074, 0.18, 0.04), (0, 0, 0.04), bread, 22, 12),
                                         rbox('scut', (0.135, 0.33, 0.012), (0, 0, 0.07), crumb, bevel=0.005)]))
    top = [ellipsoid('stop', (0.076, 0.182, 0.05), (0, 0, 0.0), bread, 22, 14),
           rbox('stopcut', (0.135, 0.33, 0.01), (0, 0, 0.0), crumb, bevel=0.004)]
    for k in range(3):
        # pale raised scores, as in the menu pictures
        top.append(rot(ellipsoid(f'tslash{k}', (0.05, 0.012, 0.01), (0, 0, 0), crust, 10, 6), 0, 0, 55, (0, -0.1 + k * 0.1, 0.044)))
    out.append(join('OU_F_SubTop', top))
    # each layer about 0.03 thick, sitting on z = 0
    out.append(join('OU_F_LayerLettuce', [frill('lay_l0', 0.2, 0.34, lettuce, z=0.012),
                                            frill('lay_l1', 0.18, 0.32, lettuce_d, z=0.006, phase=1.9)]))
    lay = []
    for k in range(3):
        lay.append(cyl(f'lay_t{k}', 0.064, 0.02, (0.0, -0.11 + k * 0.11, 0.012), tomato, verts=20, bevel=0.004))
        lay.append(cyl(f'lay_ti{k}', 0.054, 0.022, (0.0, -0.11 + k * 0.11, 0.012), tomato_in, verts=20))
    out.append(join('OU_F_LayerTomato', lay))
    # cheese slices turned corner-on so their points hang over the sides of the roll, like the menu picture
    out.append(join('OU_F_LayerCheese', [rot(rbox(f'lay_c{k}', (0.125, 0.125, 0.01), (0, 0, 0), cheese, bevel=0.004), 0, 0, 45 + 8 * k, (0.012 * (1 - 2 * k), -0.075 + 0.15 * k, 0.008)) for k in range(2)]))
    lay = []
    for k in range(3):
        # folded ham slices, tipped one way then the other so their edges show
        lay.append(rot(cyl(f'lay_h{k}', 0.09, 0.014, (0, 0, 0), ham, verts=22, bevel=0.005), 10 * (1 if k % 2 else -1), 0, 0, (0.012 * (k - 1), -0.1 + k * 0.1, 0.014)))
        lay.append(rot(cyl(f'lay_he{k}', 0.092, 0.006, (0, 0, 0), ham_d, verts=22), 10 * (1 if k % 2 else -1), 0, 0, (0.012 * (k - 1), -0.1 + k * 0.1, 0.008)))
    out.append(join('OU_F_LayerHam', lay))
    lay = []
    for k in range(5):
        # plump golden slices lying across the roll and poking out of both sides, like the menu picture
        yy = -0.13 + k * 0.065
        tilt = 12 if k % 2 else -12
        lay.append(rot(ellipsoid(f'lay_ch{k}', (0.088, 0.034, 0.022), (0, 0, 0), cooked, 14, 8), 0, 0, tilt, (0.0, yy, 0.02)))
        for j in (-1, 1):
            lay.append(rot(rbox(f'lay_chm{k}{j}', (0.006, 0.05, 0.005), (0, 0, 0), grill, bevel=0.002), 0, 0, tilt + 70, (0.03 * j, yy, 0.04)))
    out.append(join('OU_F_LayerChicken', lay))
    return out


def build_more():
    """Food for Rocket Burger Drive-Thru and Henrietta's Fried Chicken (art/sheets/icons_stores.png)."""
    random.seed(11)
    bun = M('Bun', '#eca148', 0.26)
    bun_in = M('BunCrumb', '#f7dca6', 0.6)
    sesame = M('Sesame', '#fff6dc', 0.35)
    beef_raw = M('BeefRaw', '#e0707a', 0.45)
    beef_raw2 = M('BeefRawFat', '#f3b0b5', 0.5)
    beef = M('Beef', '#7a3f22', 0.55)
    grill = M('Grill', '#7a4520', 0.6)
    char = M('Char', '#3b2116', 0.6)
    potato = M('Potato', '#c8975a', 0.65)
    potato_eye = M('PotatoEye', '#8f6538', 0.7)
    chip_raw = M('ChipRaw', '#f3e3b0', 0.55)
    fry = M('Fry', '#f6c24a', 0.45)
    fry_d = M('FryDark', '#e3a32e', 0.45)
    carton = M('Carton', '#2fb5b0', 0.45)
    carton_w = M('CartonWhite', '#fff8ec', 0.45)
    cup_w = M('CupWhite', '#fbfbf6', 0.35)
    cup_t = M('CupTeal', '#2fb5b0', 0.4)
    lid = M('Lid', '#e6ecf0', 0.3)
    straw = M('Straw', '#ff5a6e', 0.35)
    shake = M('ShakePink', '#ff9ab8', 0.35)
    cream = M('Cream', '#fffaf2', 0.5)
    cherry = M('Cherry', '#d8202e', 0.25)
    chick_raw = M('RawChicken', '#f4b9b0', 0.4)
    flour = M('Flour', '#f6efe2', 0.85)
    flour2 = M('Flour2', '#e9dfcc', 0.85)
    crisp = M('Crisp', '#d9902e', 0.55)
    crisp2 = M('Crisp2', '#b86d1c', 0.55)
    bone = M('Bone', '#fbf3e4', 0.45)
    cabbage = M('Cabbage', '#9fd65a', 0.5)
    cabbage_d = M('CabbageDark', '#6db43a', 0.5)
    cabbage_v = M('CabbageVein', '#d8f0a8', 0.5)
    slaw = M('Slaw', '#fbf1d4', 0.55)
    carrot = M('Carrot', '#ff8a2a', 0.5)
    pot = M('SlawPot', '#ffffff', 0.35)
    pot_r = M('SlawPotRim', '#e9a320', 0.4)
    dough = M('Dough', '#f4e2bd', 0.7)
    biscuit = M('Biscuit', '#e5a24c', 0.6)
    biscuit_t = M('BiscuitTop', '#c97a2c', 0.55)
    cheese = M('Cheese', '#ffd23a', 0.25)
    lettuce = M('Lettuce', '#9be052', 0.32)
    lettuce_d = M('LettuceDark', '#68bb32', 0.32)
    tomato = M('Tomato', '#e8342a', 0.18)
    tomato_in = M('TomatoIn', '#f5664a', 0.3)
    out = []

    def seeds(name, rx, ry, z0, h, n=26):
        sp = []
        for k in range(n):
            a = random.random() * math.tau
            d = math.sqrt(random.random()) * 0.8
            x, y = rx * d * math.cos(a), ry * d * math.sin(a)
            # sit on the dome (its radius is about 0.012 wider than the spread of seeds)
            zz = z0 + h * math.sqrt(max(0.0, 1 - (d * rx / (rx + 0.012)) ** 2)) - 0.0015
            sp.append(rot(ellipsoid(f'{name}{k}', (0.012, 0.0065, 0.0045), (0, 0, 0), sesame, 6, 4), 0, 0, random.uniform(0, 180), (x, y, zz)))
        return sp

    # whole bun: heel and domed crown with sesame
    b = [cyl('bheel', 0.11, 0.04, (0, 0, 0.02), bun, verts=24, bevel=0.015),
         cyl('bline', 0.104, 0.012, (0, 0, 0.044), bun_in, verts=24),
         ellipsoid('bcrown', (0.112, 0.112, 0.07), (0, 0, 0.05), bun, 22, 12)]
    b += seeds('bs', 0.1, 0.1, 0.05, 0.07)
    out.append(join('OU_F_Bun', b))
    # burger stack parts: heel (0..0.05) and crown (origin at its base)
    out.append(join('OU_F_BunBottom', [cyl('bbh', 0.11, 0.045, (0, 0, 0.0225), bun, verts=24, bevel=0.015),
                                        cyl('bbc', 0.1, 0.008, (0, 0, 0.046), bun_in, verts=24)]))
    out.append(join('OU_F_BunTop', [cyl('btc', 0.104, 0.01, (0, 0, 0.005), bun_in, verts=24),
                                     ellipsoid('btd', (0.112, 0.112, 0.075), (0, 0, 0.006), bun, 22, 12)] + seeds('bts', 0.1, 0.1, 0.006, 0.075)))
    # patties
    pr = [cyl('praw', 0.1, 0.04, (0, 0, 0.02), beef_raw, verts=22, bevel=0.015)]
    for k in range(10):
        a = random.random() * math.tau; d = random.random() * 0.075
        pr.append(ellipsoid(f'pfat{k}', (0.01, 0.008, 0.004), (d * math.cos(a), d * math.sin(a), 0.04), beef_raw2, 6, 4))
    out.append(join('OU_F_PattyRaw', pr))
    pc = [cyl('pck', 0.098, 0.04, (0, 0, 0.02), beef, verts=22, bevel=0.015)]
    for j in range(4):
        pc.append(rot(rbox(f'pmark{j}', (0.014, 0.17 - abs(j - 1.5) * 0.04, 0.006), (0, 0, 0), char, bevel=0.003), 0, 0, 35, (-0.06 + j * 0.04, 0, 0.041)))
    out.append(join('OU_F_PattyCooked', pc))
    out.append(join('OU_F_BLayerPatty', [cyl('lpk', 0.104, 0.036, (0, 0, 0.018), beef, verts=22, bevel=0.012)] +
                    [rot(rbox(f'lpm{j}', (0.012, 0.15, 0.005), (0, 0, 0), char, bevel=0.002), 0, 0, 35, (-0.045 + j * 0.045, 0, 0.037)) for j in range(3)]))
    out.append(join('OU_F_BLayerCheese', [rot(rbox('lbc', (0.17, 0.17, 0.01), (0, 0, 0), cheese, bevel=0.004), 0, 0, 45, (0, 0, 0.006))] +
                    [rot(rbox(f'lbcd{k}', (0.05, 0.03, 0.01), (0, 0, 0), cheese, bevel=0.004), 60, 0, 90 * k, (0.1 * math.cos(k * math.pi / 2), 0.1 * math.sin(k * math.pi / 2), -0.006)) for k in range(4)]))
    lay = [frill('lbl', 0.17, 1.0, lettuce, z=0.012, waves=10, round_=True)]
    out.append(join('OU_F_BLayerLettuce', lay))
    lay = []
    for k, (x, y) in enumerate([(-0.045, 0.0), (0.045, 0.0)]):
        lay.append(cyl(f'lbt{k}', 0.058, 0.018, (x, y, 0.01), tomato, verts=16))
        lay.append(cyl(f'lbti{k}', 0.048, 0.02, (x, y, 0.01), tomato_in, verts=16))
    out.append(join('OU_F_BLayerTomato', lay))

    # potato, raw chips, fries in a carton
    pt = [ellipsoid('pot', (0.13, 0.09, 0.075), (0, 0, 0.075), potato, 18, 12)]
    for k, (x, y, z) in enumerate([(0.06, -0.07, 0.09), (-0.05, -0.075, 0.07), (0.1, 0.02, 0.11), (-0.09, 0.04, 0.12)]):
        pt.append(ellipsoid(f'peye{k}', (0.01, 0.01, 0.006), (x, y, z), potato_eye, 6, 4))
    out.append(join('OU_F_Potato', pt))
    cr = []
    for k in range(12):
        a = random.random() * math.tau; d = random.random() * 0.07
        cr.append(rot(rbox(f'chr{k}', (0.026, 0.13, 0.026), (0, 0, 0), chip_raw, bevel=0.006), random.uniform(-10, 10), 0, random.uniform(0, 180),
                      (d * math.cos(a), d * math.sin(a), 0.018 + (k // 5) * 0.022)))
    out.append(join('OU_F_ChipsRaw', cr))
    fr = [rbox('fcart', (0.15, 0.1, 0.12), (0, 0, 0.06), carton, bevel=0.012, taper=1.18),
          rbox('fband', (0.152, 0.102, 0.03), (0, 0, 0.05), carton_w, bevel=0.01, taper=1.1)]
    for k in range(13):
        x = -0.055 + (k % 5) * 0.028; y = -0.025 + (k // 5) * 0.025
        fr.append(rot(rbox(f'fry{k}', (0.022, 0.022, 0.16), (0, 0, 0), fry if k % 3 else fry_d, bevel=0.005),
                      random.uniform(-12, 12), random.uniform(-12, 12), random.uniform(0, 30), (x, y, 0.12 + random.uniform(-0.02, 0.03))))
    out.append(join('OU_F_Fries', fr))

    # cup and shake
    cu = [cyl('cupb', 0.065, 0.2, (0, 0, 0.1), cup_w, verts=20, radius2=0.08),
          cyl('cups', 0.074, 0.05, (0, 0, 0.11), cup_t, verts=20, radius2=0.077),
          cyl('cupl', 0.085, 0.02, (0, 0, 0.205), lid, verts=20, bevel=0.006),
          limb('custr', (0.015, 0, 0.2), (0.04, 0, 0.32), 0.008, straw, verts=8)]
    out.append(join('OU_F_Cup', cu))
    sh = [cyl('shb', 0.065, 0.2, (0, 0, 0.1), shake, verts=20, radius2=0.08),
          cyl('shs', 0.074, 0.04, (0, 0, 0.16), cup_w, verts=20, radius2=0.079),
          ellipsoid('shc1', (0.075, 0.075, 0.04), (0, 0, 0.215), cream, 16, 8),
          ellipsoid('shc2', (0.05, 0.05, 0.035), (0, 0, 0.25), cream, 14, 8),
          ellipsoid('shch', (0.022, 0.022, 0.022), (0, 0, 0.29), cherry, 10, 8),
          limb('shst', (0.03, 0, 0.22), (0.06, 0, 0.34), 0.009, straw, verts=8)]
    out.append(join('OU_F_Shake', sh))

    # drumsticks: raw, floured, fried
    def drum(name, meat, bumps=None):
        d = [rot(ellipsoid(f'{name}m', (0.1, 0.065, 0.06), (0, 0, 0), meat, 16, 10), 0, 0, 0, (-0.03, 0, 0.06)),
             limb(f'{name}b', (0.05, 0, 0.055), (0.14, 0, 0.05), 0.016, bone, verts=10),
             ellipsoid(f'{name}k1', (0.02, 0.022, 0.02), (0.15, 0.012, 0.05), bone, 8, 6),
             ellipsoid(f'{name}k2', (0.02, 0.022, 0.02), (0.15, -0.012, 0.05), bone, 8, 6)]
        if bumps:
            for k in range(14):
                a = random.random() * math.tau; u = random.uniform(-0.09, 0.05)
                d.append(ellipsoid(f'{name}bp{k}', (0.022, 0.018, 0.012), (u - 0.0, 0.055 * math.cos(a), 0.06 + 0.05 * math.sin(a)), bumps[k % 2], 6, 4))
        return d
    out.append(join('OU_F_DrumRaw', drum('dr', chick_raw)))
    out.append(join('OU_F_DrumBreaded', drum('db', flour, (flour, flour2))))
    out.append(join('OU_F_DrumCooked', drum('dc', crisp, (crisp, crisp2))))

    def wings(name, meat, bumps=None):
        w = []
        for k in range(3):
            y = (k - 1) * 0.07
            w.append(rot(ellipsoid(f'{name}a{k}', (0.06, 0.03, 0.028), (0, 0, 0), meat, 12, 8), 0, 0, 25, (-0.035, y, 0.03 + 0.008 * (k % 2))))
            w.append(rot(ellipsoid(f'{name}b{k}', (0.05, 0.026, 0.024), (0, 0, 0), meat, 12, 8), 0, 0, -30, (0.045, y + 0.01, 0.03 + 0.008 * (k % 2))))
            if bumps:
                for j in range(5):
                    w.append(ellipsoid(f'{name}c{k}{j}', (0.014, 0.012, 0.008), (-0.07 + j * 0.035, y + random.uniform(-0.015, 0.015), 0.055 + 0.008 * (k % 2)), bumps[j % 2], 6, 4))
        return w
    out.append(join('OU_F_WingsRaw', wings('wr', chick_raw)))
    out.append(join('OU_F_WingsBreaded', wings('wb', flour, (flour, flour2))))
    out.append(join('OU_F_WingsCooked', wings('wc', crisp, (crisp, crisp2))))

    # cabbage and a pot of coleslaw
    cb = [ellipsoid('cbc', (0.12, 0.12, 0.11), (0, 0, 0.11), cabbage, 18, 12)]
    for k in range(7):
        a = k / 7 * math.tau
        cb.append(rot(ellipsoid(f'cbl{k}', (0.1, 0.03, 0.1), (0, 0, 0), cabbage_d if k % 2 else cabbage, 12, 8), 60, 0, math.degrees(a), (0.1 * math.sin(a), -0.1 * math.cos(a), 0.09)))
        cb.append(rot(rbox(f'cbv{k}', (0.008, 0.008, 0.1), (0, 0, 0), cabbage_v, bevel=0.003), 60, 0, math.degrees(a), (0.13 * math.sin(a), -0.13 * math.cos(a), 0.09)))
    out.append(join('OU_F_Cabbage', cb))
    sl = [cyl('slp', 0.085, 0.1, (0, 0, 0.05), pot, verts=20, radius2=0.1),
          cyl('slr', 0.102, 0.016, (0, 0, 0.1), pot_r, verts=20, bevel=0.005),
          ellipsoid('sls', (0.092, 0.092, 0.03), (0, 0, 0.1), slaw, 16, 8)]
    for k in range(12):
        a = random.random() * math.tau; d = random.random() * 0.07
        sl.append(rot(rbox(f'slb{k}', (0.03, 0.006, 0.006), (0, 0, 0), carrot if k % 2 else cabbage, bevel=0.002), 0, 0, random.uniform(0, 180), (d * math.cos(a), d * math.sin(a), 0.122)))
    out.append(join('OU_F_Slaw', sl))

    # biscuit dough and baked biscuit
    out.append(join('OU_F_Dough', [ellipsoid('dgh', (0.1, 0.1, 0.065), (0, 0, 0.065), dough, 16, 10)]))
    out.append(join('OU_F_Biscuit', [cyl('bsc', 0.09, 0.08, (0, 0, 0.04), biscuit, verts=22, bevel=0.025),
                                      cyl('bst', 0.075, 0.03, (0, 0, 0.08), biscuit_t, verts=22, bevel=0.012),
                                      cyl('bsl', 0.093, 0.01, (0, 0, 0.05), M('BiscuitLine', '#f7d9a0', 0.6), verts=22)]))
    return out


def main():
    reset_scene()
    objs = build() + build_more()
    save_and_export('food', objs)
    if RENDER:
        for k, o in enumerate(objs):
            o.location = ((k % 10 - 4.5) * 0.5, (k // 10) * 0.55, 0)
        check_renders('food', [('top', 0, 40)], (0, 1.1, 0.05), 5.4, size=(1200, 720), distance=10)


if __name__ == '__main__':
    main()
