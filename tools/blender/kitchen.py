"""ORDER UP! kitchen for Sub-Lime Sandwich Co. (level 1), in the approved Style A look
(art/concept 02: lime, white and sunny yellow, steel counters, lime-and-white chequered floor).

Run: .venv/bin/python tools/blender/kitchen.py [--render]
Writes assets/blender/kitchen_sublime.blend + assets/models/kitchen_sublime.glb.

Stations (OU_St_*) are built once each, centred on their own 1 m tile with the origin on the floor
and their working side facing -Y (Blender front = the game's +Z). The game copies them onto the grid
in levels/sublime.json and turns each to face the floor next to it. The room (OU_Room_*) is built
here for that grid: floor, walls, window, shelves, plants and the menu-board frames.
"""
import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import (reset_scene, material, rbox, ellipsoid, cyl, limb, join, save_and_export,
                       check_renders, smooth, apply_transform, _only, _mesh_object, ROOT)

RENDER = '--render' in sys.argv
H = 0.6          # counter height
T = 1.0          # tile


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def M(name, hexc, rough=0.5, **kw):
    return material(name, hexrgb(hexc), roughness=rough, **kw)


def named(name, parts):
    return join(name, parts)


def counter_base(p, top_mat=None, front_mat=None):
    """A steel cabinet with a pale worktop and a lime kick strip."""
    steel = M('Steel', '#c9ced3', 0.35, metallic=0.6)
    steel_d = M('SteelDark', '#9aa1a8', 0.4, metallic=0.5)
    top = M('Worktop', '#eef0ee', 0.4) if top_mat is None else top_mat
    lime = M('Lime', '#8cd12e', 0.45)
    parts = [rbox(f'{p}cab', (0.96, 0.92, H - 0.08), (0, 0.02, (H - 0.08) / 2 + 0.04), front_mat or steel, bevel=0.03),
             rbox(f'{p}top', (1.0, 1.0, 0.06), (0, 0, H - 0.03), top, bevel=0.02),
             rbox(f'{p}kick', (0.9, 0.86, 0.06), (0, 0.03, 0.03), lime, bevel=0.01),
             rbox(f'{p}door', (0.86, 0.02, H - 0.2), (0, -0.445, H / 2), steel_d, bevel=0.012),
             rbox(f'{p}handle', (0.3, 0.03, 0.03), (0, -0.465, H - 0.16), M('Handle', '#7d858c', 0.3, metallic=0.8), bevel=0.01)]
    return parts


def build_stations():
    out = []
    wood = M('Wood', '#c98d52', 0.6)
    wood_d = M('WoodDark', '#9a6334', 0.6)
    steel = M('Steel', '#c9ced3', 0.35, metallic=0.6)
    lime = M('Lime', '#8cd12e', 0.45)
    yellow = M('Sunny', '#ffd84a', 0.45)
    white = M('White', '#fbfbf6', 0.4)
    glass = M('Glass', '#d8f0ff', 0.05)
    black = M('Black', '#2b2b30', 0.4)

    out.append(named('OU_St_Counter', counter_base('c')))

    # chilled display cases for the fillings (the game puts the food inside, items go on the flat glass top):
    # a steel well, glass front and sides, a glass lid at H + 0.28 and a blue chiller strip with a snowflake
    ice_blue = M('Chill', '#5fb8e8', 0.4)
    snow = M('Snow', '#ffffff', 0.3)
    tray_lime = M('Lime', '#8cd12e', 0.45)

    def chiller(prefix, tray_mat):
        p = counter_base(prefix)
        CH = 0.28
        p += [rbox(f'{prefix}well', (0.9, 0.86, 0.04), (0, 0.0, H + 0.02), steel, bevel=0.01),
              rbox(f'{prefix}tray', (0.78, 0.66, 0.03), (0, -0.02, H + 0.045), tray_mat, bevel=0.01),
              rbox(f'{prefix}ice', (0.72, 0.6, 0.02), (0, -0.02, H + 0.055), M('Ice', '#e8f6ff', 0.15), bevel=0.008),
              rbox(f'{prefix}back', (0.9, 0.06, CH), (0, 0.41, H + CH / 2), steel, bevel=0.015),
              rbox(f'{prefix}front', (0.9, 0.025, CH - 0.02), (0, -0.43, H + CH / 2), glass, bevel=0.004),
              rbox(f'{prefix}lid', (0.92, 0.9, 0.025), (0, 0, H + CH), glass, bevel=0.006),
              rbox(f'{prefix}strip', (0.92, 0.04, 0.05), (0, -0.44, H + CH - 0.01), ice_blue, bevel=0.012),
              rbox(f'{prefix}base', (0.92, 0.04, 0.05), (0, -0.44, H + 0.03), ice_blue, bevel=0.012)]
        for x in (-0.45, 0.45):
            p.append(rbox(f'{prefix}side{x}', (0.025, 0.86, CH - 0.02), (x, 0, H + CH / 2), glass, bevel=0.004))
            p.append(rbox(f'{prefix}post{x}', (0.04, 0.04, CH), (x, -0.43, H + CH / 2), steel, bevel=0.008))
        # a little snowflake badge on the cupboard door
        p.append(cyl(f'{prefix}badge', 0.1, 0.02, (0, -0.465, H * 0.5), ice_blue, axis='Y', verts=24, bevel=0.006))
        for k in range(3):
            p.append(rbox(f'{prefix}flake{k}', (0.13, 0.006, 0.018), (0, -0.478, H * 0.5), snow, bevel=0.003, rotation=(0, math.radians(60 * k), 0)))
        return p

    out.append(named('OU_St_Crate', chiller('k', tray_lime)))
    out.append(named('OU_St_Tub', chiller('t', steel)))

    # bread cabinet: a steel case with a curved glass hood, baguettes piled up inside, a sign on top
    p = counter_base('b')
    BH = 0.3
    p += [rbox('bbase', (0.9, 0.86, 0.04), (0, 0, H + 0.02), steel, bevel=0.01),
          rbox('bback', (0.9, 0.06, BH), (0, 0.41, H + BH / 2), steel, bevel=0.015),
          rbox('blid', (0.92, 0.9, 0.025), (0, 0, H + BH), glass, bevel=0.006),
          rbox('bfront', (0.9, 0.025, BH - 0.02), (0, -0.43, H + BH / 2), glass, bevel=0.004),
          rbox('bstrip', (0.92, 0.04, 0.05), (0, -0.44, H + BH - 0.01), yellow, bevel=0.012),
          rbox('bkick2', (0.92, 0.04, 0.05), (0, -0.44, H + 0.03), yellow, bevel=0.012),
          # the sign on the back: a lime board with a yellow roll on it
          rbox('bsign', (0.56, 0.05, 0.24), (0, 0.42, H + BH + 0.14), lime, bevel=0.03),
          rbox('bsignin', (0.46, 0.055, 0.16), (0, 0.415, H + BH + 0.14), yellow, bevel=0.02)]
    for x in (-0.45, 0.45):
        p.append(rbox(f'bside{x}', (0.025, 0.86, BH - 0.02), (x, 0, H + BH / 2), glass, bevel=0.004))
        p.append(rbox(f'bpost{x}', (0.04, 0.04, BH), (x, -0.43, H + BH / 2), steel, bevel=0.008))
    roll = M('Bread', '#e7a24a', 0.5)
    crust = M('BreadCrust', '#c97a2e', 0.55)
    p.append(ellipsoid('bsignroll', (0.15, 0.03, 0.045), (0, 0.385, H + BH + 0.14), crust, 14, 8))
    for i, (x, y, z, a) in enumerate([(-0.27, 0.1, 0.07, 0.1), (-0.09, 0.1, 0.07, -0.05), (0.09, 0.1, 0.07, 0.06), (0.27, 0.1, 0.07, -0.08),
                                      (-0.18, 0.12, 0.17, 0.0), (0.0, 0.12, 0.17, 0.08), (0.18, 0.12, 0.17, -0.06)]):
        r = ellipsoid(f'broll{i}', (0.075, 0.3, 0.06), (x, y, H + z), roll if i % 3 else crust, 14, 10)
        r.rotation_euler = (0, 0, a)
        apply_transform(r)
        p.append(r)
        for k in range(3):
            c = rbox(f'bcut{i}{k}', (0.08, 0.018, 0.012), (x + (k - 1) * 0.0, y - 0.15 + k * 0.15, H + z + 0.055), crust if i % 3 else roll, bevel=0.004,
                     rotation=(0, 0, math.radians(35) + a))
            p.append(c)
    out.append(named('OU_St_Bread', p))

    # chopping board with a knife
    p = counter_base('x')
    # (a white plastic board on a bright red rim, raised on little feet, so it stands out from the wooden worktop)
    rim = M('BoardRim', '#e8413a', 0.45)
    white = M('BoardWhite', '#fbfaf4', 0.35)
    groove = M('BoardGroove', '#e4e1d6', 0.4)
    p += [rbox('xrim', (0.8, 0.62, 0.06), (0, 0.03, H + 0.045), rim, bevel=0.025),
          rbox('xboard', (0.72, 0.54, 0.04), (0, 0.03, H + 0.068), white, bevel=0.015),
          rbox('xgroove', (0.6, 0.42, 0.003), (0, 0.03, H + 0.0885), groove, bevel=0.0),
          rbox('xinner', (0.56, 0.38, 0.004), (0, 0.03, H + 0.089), white, bevel=0.0),
          rbox('xgrip', (0.16, 0.05, 0.02), (0, 0.29, H + 0.07), M('ShopDark', '#3b3530', 0.6), bevel=0.01),
          rbox('xblade', (0.075, 0.34, 0.014), (0.27, 0.02, H + 0.1), M('Blade', '#e4e8ec', 0.2, metallic=0.9), bevel=0.005),
          rbox('xhandle', (0.07, 0.15, 0.04), (0.27, 0.25, H + 0.105), rim, bevel=0.015),
          rbox('xrivet', (0.074, 0.02, 0.042), (0.27, 0.22, H + 0.105), M('Handle', '#7d858c', 0.3, metallic=0.8), bevel=0.005)]
    for k, (x, y) in enumerate(((-0.33, -0.23), (0.33, -0.23), (-0.33, 0.29), (0.33, 0.29))):
        p.append(cyl(f'xfoot{k}', 0.025, 0.02, (x, y, H + 0.01), black, verts=8))
    # a red knife badge on the cupboard door, so a prep station reads from across the kitchen
    p.append(cyl('xbadge', 0.1, 0.02, (0, -0.465, H * 0.5), rim, axis='Y', verts=24, bevel=0.006))
    p.append(rbox('xbblade', (0.03, 0.006, 0.1), (0.005, -0.478, H * 0.5 + 0.02), white, bevel=0.003, rotation=(0, math.radians(-35), 0)))
    p.append(rbox('xbhandle', (0.034, 0.006, 0.05), (-0.035, -0.478, H * 0.5 - 0.045), white, bevel=0.003, rotation=(0, math.radians(-35), 0)))
    out.append(named('OU_St_Board', p))

    # toaster oven: steel box, dark window, dials
    p = counter_base('o')
    p += [rbox('obox', (0.8, 0.62, 0.42), (0, 0.08, H + 0.21), steel, bevel=0.06, segments=3),
          rbox('owin', (0.5, 0.04, 0.26), (-0.08, -0.23, H + 0.21), M('OvenWin', '#3a2a24', 0.15), bevel=0.02),
          rbox('ohandle', (0.5, 0.05, 0.04), (-0.08, -0.27, H + 0.37), black, bevel=0.015),
          rbox('ofeet', (0.82, 0.64, 0.02), (0, 0.08, H + 0.01), black, bevel=0.005)]
    for k in range(2):
        p.append(cyl(f'odial{k}', 0.04, 0.04, (0.27, -0.24, H + 0.28 - k * 0.12), black, axis='Y', verts=14, bevel=0.008))
    p.append(cyl('olamp', 0.02, 0.03, (0.27, -0.24, H + 0.08), M('OvenLamp', '#ff8a2a', 0.3, emission=2.0), axis='Y', verts=10))
    out.append(named('OU_St_Oven', p))

    # sink: basin, tap, soap
    p = counter_base('w', top_mat=M('Worktop', '#eef0ee', 0.4))
    p += [rbox('wbasin', (0.7, 0.6, 0.04), (0, -0.02, H + 0.005), M('Basin', '#7f8891', 0.25, metallic=0.7), bevel=0.02),
          rbox('wrim', (0.78, 0.68, 0.03), (0, -0.02, H + 0.02), steel, bevel=0.012),
          cyl('wtap', 0.03, 0.3, (0, 0.38, H + 0.15), steel, verts=10),
          limb('wspout', (0, 0.38, H + 0.3), (0, 0.18, H + 0.26), 0.025, steel, verts=10),
          cyl('wsoap', 0.045, 0.16, (0.34, 0.38, H + 0.08), M('Soap', '#5ccf4a', 0.3), verts=12, bevel=0.015),
          rbox('wsponge', (0.12, 0.08, 0.05), (-0.34, 0.36, H + 0.03), yellow, bevel=0.015)]
    out.append(named('OU_St_Sink', p))

    # drying rack for clean plates
    p = counter_base('d')
    p += [rbox('dtray', (0.76, 0.6, 0.03), (0, 0, H + 0.015), lime, bevel=0.01)]
    for k in range(6):
        p.append(limb(f'drod{k}', (-0.3 + k * 0.12, -0.22, H + 0.03), (-0.3 + k * 0.12, -0.22, H + 0.2), 0.01, steel, verts=6))
        p.append(limb(f'drodb{k}', (-0.3 + k * 0.12, 0.22, H + 0.03), (-0.3 + k * 0.12, 0.22, H + 0.2), 0.01, steel, verts=6))
    out.append(named('OU_St_Rack', p))

    # dirty plate return hatch
    p = counter_base('r')
    p += [rbox('rtray', (0.7, 0.6, 0.04), (0, 0.02, H + 0.02), M('Tray', '#8f99a3', 0.4), bevel=0.015),
          rbox('rframe', (0.86, 0.06, 0.5), (0, 0.44, H + 0.25), yellow, bevel=0.02),
          rbox('rhole', (0.62, 0.07, 0.32), (0, 0.43, H + 0.2), M('Hole', '#3b3530', 0.8), bevel=0.02)]
    out.append(named('OU_St_Return', p))

    # bin
    grey = M('BinGrey', '#7c8a92', 0.45)
    p = [rbox('zbody', (0.56, 0.56, 0.62), (0, 0, 0.31), grey, bevel=0.07, segments=3, taper=1.08),
         rbox('zlid', (0.62, 0.62, 0.05), (0, 0, 0.63), lime, bevel=0.02),
         rbox('zhole', (0.36, 0.36, 0.02), (0, 0, 0.66), M('Hole', '#3b3530', 0.8), bevel=0.01)]
    out.append(named('OU_St_Bin', p))

    # serving counter: lime front, sunny top, sneeze guard towards the customers (+Y)
    lime_panel = M('LimePanel', '#9edb3c', 0.5)
    p = [rbox('sbody', (1.0, 0.94, H - 0.05), (0, 0, (H - 0.05) / 2), lime_panel, bevel=0.02),
         rbox('stop', (1.02, 1.0, 0.06), (0, 0, H - 0.02), yellow, bevel=0.02),
         rbox('sstripe', (1.0, 0.02, 0.08), (0, 0.475, H - 0.18), white, bevel=0.01),
         rbox('sguard', (0.98, 0.03, 0.3), (0, 0.33, H + 0.32), glass, bevel=0.01, rotation=(math.radians(15), 0, 0))]
    for x in (-0.47, 0.47):
        p.append(limb(f'spost{x}', (x, 0.36, H), (x, 0.3, H + 0.46), 0.015, steel, verts=8))
    out.append(named('OU_St_Serve', p))
    return out


def build_room(level):
    grid = level['grid']
    W, D = len(grid[0]), len(grid)
    x0, z0 = -W / 2, -D / 2          # grid edges in game x/z; Blender y = -game z
    lime = M('FloorLime', '#a6dd4e', 0.55)
    tile_w = M('FloorWhite', '#f5f6ee', 0.5)
    out = []

    # chequered floor, two checks per tile, under the whole kitchen
    n = 2
    verts, faces, mats = [], [], []
    for j in range(D * n):
        for i in range(W * n):
            a = x0 + i / n
            b = z0 + j / n
            k = len(verts)
            verts += [(a, -b, 0), (a + 1 / n, -b, 0), (a + 1 / n, -(b + 1 / n), 0), (a, -(b + 1 / n), 0)]
            faces.append([k, k + 3, k + 2, k + 1])
            mats.append((i + j) % 2)
    floor = _mesh_object('OU_Room_Floor', verts, faces, lime)
    floor.data.materials.append(tile_w)
    for p, m in zip(floor.data.polygons, mats):
        p.material_index = m
    for p in floor.data.polygons:
        p.use_smooth = False
    out.append(floor)

    # customer side: warm stone tiles, and pavement beyond
    out.append(rbox('OU_Room_Front', (W + 2, 3.2, 0.04), (0, -(D / 2 + 1.6), -0.02), M('Stone', '#e9d9bf', 0.7), bevel=0.0))
    for i in range(int(W + 2)):
        out.append(rbox(f'OU_Room_FrontLine{i}', (0.02, 3.2, 0.005), (-(W + 2) / 2 + i, -(D / 2 + 1.6), 0.002), M('StoneLine', '#d3c2a6', 0.7)))
    out.append(rbox('OU_Room_Pavement', (W + 12, 9, 0.04), (0, -(D / 2 + 7.7), -0.03), M('Pavement', '#c7c3bb', 0.8)))
    out.append(rbox('OU_Room_Grass', (W + 40, 40, 0.04), (0, 0, -0.06), M('Grass', '#8cc25a', 0.9)))

    # back wall: white tiles with lime and yellow stripes, a lime cornice
    WH = 2.3
    wall_w = M('WallWhite', '#fbf7ec', 0.6)
    yellow = M('Sunny', '#ffd84a', 0.45)
    limep = M('Lime', '#8cd12e', 0.45)
    bw = [rbox('bwall', (W + 0.4, 0.2, WH), (0, D / 2 + 0.1, WH / 2), wall_w, bevel=0.0),
          rbox('bcornice', (W + 0.5, 0.26, 0.14), (0, D / 2 + 0.1, WH - 0.05), limep, bevel=0.03),
          rbox('bdado', (W + 0.42, 0.22, 0.08), (0, D / 2 + 0.1, 1.0), limep, bevel=0.02)]
    for i in range(int(W)):
        if i % 3 == 0:
            bw.append(rbox(f'bstripeY{i}', (0.32, 0.215, 1.2), (x0 + i + 0.5, D / 2 + 0.1, 1.6), yellow, bevel=0.0))
            bw.append(rbox(f'bstripeL{i}', (0.32, 0.215, 1.2), (x0 + i + 0.85, D / 2 + 0.1, 1.6), limep, bevel=0.0))
    out.append(join('OU_Room_BackWall', bw))

    # side walls with a window on the left, cut lower towards the front so they never hide the cooks
    for side, sx in (('L', -1), ('R', 1)):
        sw = []
        x = sx * (W / 2 + 0.1)
        sw.append(rbox(f's{side}low', (0.2, D + 0.2, 1.0), (x, 0, 0.5), wall_w))
        sw.append(rbox(f's{side}high', (0.2, D * 0.45, WH - 1.0), (x, D * 0.275, 1.0 + (WH - 1.0) / 2), wall_w))
        sw.append(rbox(f's{side}cap', (0.26, D + 0.26, 0.1), (x, 0, 1.0), limep, bevel=0.03))
        sw.append(rbox(f's{side}cap2', (0.26, D * 0.45 + 0.05, 0.12), (x, D * 0.275, WH - 0.05), limep, bevel=0.03))
        if side == 'L':
            sw.append(rbox('swin', (0.22, 1.6, 0.9), (x, D * 0.27, 1.55), M('Sky', '#bfe6ff', 0.1, emission=0.4), bevel=0.0))
            sw.append(rbox('swinframe', (0.24, 0.08, 0.95), (x, D * 0.27, 1.55), M('Frame', '#ffffff', 0.4), bevel=0.01))
            sw.append(rbox('swinframe2', (0.24, 1.65, 0.07), (x, D * 0.27, 1.55), M('Frame', '#ffffff', 0.4), bevel=0.01))
        out.append(join(f'OU_Room_Wall{side}', sw))

    # shelves with plants on the back wall, hanging plant, the menu-board frames (the game draws the menu)
    pot = M('Pot', '#e0784a', 0.6)
    leaf = M('Leaf', '#4caf3a', 0.55)
    leaf2 = M('Leaf2', '#6cc84a', 0.55)
    deco = []
    for k, x in enumerate((x0 + 1.0, -x0 - 1.2)):
        deco.append(rbox(f'shelf{k}', (0.8, 0.26, 0.04), (x, D / 2 - 0.12, 1.55), M('Wood', '#c98d52', 0.6), bevel=0.01))
        deco.append(cyl(f'pot{k}', 0.11, 0.16, (x, D / 2 - 0.12, 1.65), pot, verts=14, radius2=0.085, bevel=0.015))
        for j in range(7):
            a = j / 7 * math.tau
            l = ellipsoid(f'lf{k}{j}', (0.06, 0.06, 0.16), (0, 0, 0), leaf if j % 2 else leaf2, 10, 8)
            l.rotation_euler = (math.radians(50) * math.cos(a), math.radians(50) * math.sin(a), 0)
            l.location = (x + 0.12 * math.sin(a) * 0.6, D / 2 - 0.12 - 0.07 * math.cos(a), 1.8)
            apply_transform(l)
            deco.append(l)
            if j < 4:
                t = ellipsoid(f'trail{k}{j}', (0.05, 0.04, 0.09), (x - 0.25 + j * 0.15, D / 2 - 0.25, 1.45 - 0.08 * (j % 3)), leaf2, 8, 6)
                deco.append(t)
    out.append(join('OU_Room_Decor', deco))
    frames = []
    for k in range(4):
        x = -1.65 + k * 1.1
        frames.append(rbox(f'menuframe{k}', (0.96, 0.08, 0.66), (x, D / 2 - 0.02, 1.62), M('MenuFrame', '#ffffff', 0.4), bevel=0.03))
        frames.append(rbox(f'menuclip{k}', (0.12, 0.1, 0.08), (x, D / 2 - 0.05, 1.98), limep, bevel=0.02))
    out.append(join('OU_Room_MenuFrames', frames))
    return out


def main():
    level = json.load(open(os.path.join(ROOT, 'levels', 'sublime.json')))
    reset_scene()
    st = build_stations()
    room = build_room(level)
    save_and_export('kitchen_sublime', st + room)
    if RENDER:
        for o in room:
            o.hide_render = True
        for k, o in enumerate(st):
            o.location = ((k % 6 - 2.5) * 1.15, (k // 6) * 1.3, 0)
        check_renders('stations', [('front', 0, 30)], (0, 0.6, 0.5), 7.6, size=(1100, 560), distance=14)


if __name__ == '__main__':
    main()
