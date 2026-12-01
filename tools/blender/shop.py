"""ORDER UP! the inside of the shop in front of the counter, where customers queue and collect their
orders. Shared by every job and recoloured in the game (materials named like kitchen.py's: Lime,
Sunny, WallWhite, Iron... follow each job's colours).

Run: .venv/bin/python tools/blender/shop.py [--render]
Writes assets/blender/shop.blend + assets/models/shop.glb.

In the room's coordinates (Blender y = -game z; the counter front is at game z = D/2):
  OU_Shop_Floor   the customer floor, D/2 .. D/2 + DEPTH (painted with a tile texture in the game)
  OU_Shop_Walls   side walls with a door gap near the counter and big windows, and the front wall
Props, each centred on its own origin on the floor, front facing -Y (towards the camera):
  OU_Shop_Door (one sliding glass door leaf, 0.9 m), OU_Shop_Barrier (two posts and a belt, 1.2 m),
  OU_Shop_Post, OU_Shop_Table (round table, two stools), OU_Shop_Booth (two benches and a table,
  long side along Y), OU_Shop_Fridge (drinks fridge), OU_Shop_Condiments (napkins, straws, sauces
  and a tray bin), OU_Shop_Plant (tall pot plant), OU_Shop_Mat (door mat).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import (reset_scene, material, rbox, ellipsoid, cyl, limb, join, save_and_export,
                       check_renders, apply_transform, text_solid)

RENDER = '--render' in sys.argv
W, D = 14, 8
DEPTH = 10.0          # how far the shop runs out in front of the counter
DOOR0, DOOR1 = 0.7, 2.5   # the side doors, measured from the counter front
WH = 2.3


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def M(name, hexc, rough=0.5, **kw):
    return material(name, hexrgb(hexc), roughness=rough, **kw)


def mats():
    return dict(
        wall=M('WallWhite', '#fbf7ec', 0.6),
        lime=M('Lime', '#8cd12e', 0.45),
        sunny=M('Sunny', '#ffd84a', 0.45),
        glass=M('ShopGlass', '#cfeeff', 0.05),
        frame=M('ShopFrame', '#eef1f2', 0.35, metallic=0.3),
        chrome=M('Chrome', '#d6dbe0', 0.2, metallic=0.85),
        dark=M('ShopDark', '#3b3530', 0.6),
        wood=M('Wood', '#c98d52', 0.6),
        iron=M('Iron', '#2f5a3a', 0.4, metallic=0.4),
        floor=M('ShopFloor', '#efe3cc', 0.45),
        skirt=M('LimePanel', '#5fa82a', 0.5),
    )


def floor(m):
    return join('OU_Shop_Floor', [rbox('f', (W + 0.4, DEPTH, 0.04), (0, -(D / 2 + DEPTH / 2), -0.02), m['floor'], bevel=0.0)])


def side_wall(sx, m):
    """one side wall at x = sx*(W/2+0.1): a short pier by the counter, the door gap, then windows"""
    x = sx * (W / 2 + 0.1)
    y0 = -D / 2
    p = []
    seg = lambda a, b: (-(D / 2 + a), -(D / 2 + b))   # noqa: E731  game distances out from the counter -> Blender y
    # pier between the kitchen wall and the door
    ya, yb = seg(0, DOOR0)
    p.append(rbox('pier', (0.2, DOOR0, WH), (x, (ya + yb) / 2, WH / 2), m['wall'], bevel=0.0))
    # over the door
    ya, yb = seg(DOOR0, DOOR1)
    p.append(rbox('head', (0.2, DOOR1 - DOOR0, WH - 2.1), (x, (ya + yb) / 2, 2.1 + (WH - 2.1) / 2), m['wall'], bevel=0.0))
    for d in (DOOR0, DOOR1):
        p.append(rbox(f'jamb{d}', (0.26, 0.08, 2.1), (x, -(D / 2 + d), 1.05), m['lime'], bevel=0.02))
    p.append(rbox('lintel', (0.26, DOOR1 - DOOR0 + 0.08, 0.1), (x, (ya + yb) / 2, 2.12), m['lime'], bevel=0.02))
    # a door track for the sliding leaves
    p.append(rbox('track', (0.14, DOOR1 - DOOR0 + 1.9, 0.08), (x - sx * 0.12, (ya + yb) / 2 - 0.0, 2.08), m['frame'], bevel=0.01))
    # the long wall: low wall, a row of windows, a header
    ya, yb = seg(DOOR1, DEPTH)
    L = DEPTH - DOOR1
    yc = (ya + yb) / 2
    p.append(rbox('low', (0.2, L, 0.85), (x, yc, 0.425), m['wall'], bevel=0.0))
    p.append(rbox('skirt', (0.24, L, 0.12), (x, yc, 0.06), m['skirt'], bevel=0.0))
    p.append(rbox('sill', (0.3, L, 0.07), (x, yc, 0.87), m['lime'], bevel=0.02))
    p.append(rbox('header', (0.2, L, WH - 2.05), (x, yc, 2.05 + (WH - 2.05) / 2), m['wall'], bevel=0.0))
    p.append(rbox('cap', (0.26, L + DOOR1 + 0.05, 0.1), (x, -(D / 2 + (L + DOOR1) / 2), WH - 0.03), m['lime'], bevel=0.03))
    p.append(rbox('glass', (0.03, L, 1.18), (x, yc, 1.46), m['glass'], bevel=0.0))
    n = int(round(L / 1.5))
    for k in range(n + 1):
        y = ya - k * L / n
        p.append(rbox(f'mull{k}', (0.12, 0.08, 1.2), (x, y, 1.46), m['frame'], bevel=0.01))
    p.append(rbox('wtop', (0.12, L, 0.06), (x, yc, 2.04), m['frame'], bevel=0.01))
    # the pier and kitchen-end skirting
    ya, yb = seg(0, DOOR0)
    p.append(rbox('skirt0', (0.24, DOOR0, 0.12), (x, (ya + yb) / 2, 0.06), m['skirt'], bevel=0.0))
    return p


def front_wall(m):
    y = -(D / 2 + DEPTH + 0.1)
    p = []
    half = W / 2 + 0.2
    dw = 1.0   # each door leaf in the middle
    for sx in (-1, 1):
        a, b = sx * dw, sx * half
        xc, L = (a + b) / 2, abs(b - a)
        p.append(rbox(f'low{sx}', (L, 0.2, 0.85), (xc, y, 0.425), m['wall'], bevel=0.0))
        p.append(rbox(f'sill{sx}', (L, 0.3, 0.07), (xc, y, 0.87), m['lime'], bevel=0.02))
        p.append(rbox(f'glass{sx}', (L, 0.03, 1.18), (xc, y, 1.46), m['glass'], bevel=0.0))
        n = 4
        for k in range(n + 1):
            p.append(rbox(f'mull{sx}{k}', (0.08, 0.12, 1.2), (a + (b - a) * k / n, y, 1.46), m['frame'], bevel=0.01))
    p.append(rbox('header', (2 * half, 0.2, WH - 2.05), (0, y, 2.05 + (WH - 2.05) / 2), m['wall'], bevel=0.0))
    p.append(rbox('cap', (2 * half + 0.05, 0.26, 0.1), (0, y, WH - 0.03), m['lime'], bevel=0.03))
    p.append(rbox('dglass', (2 * dw, 0.03, 2.0), (0, y, 1.0), m['glass'], bevel=0.0))
    for x in (-dw, 0, dw):
        p.append(rbox(f'dpost{x}', (0.08, 0.12, 2.05), (x, y, 1.02), m['frame'], bevel=0.01))
    for x in (-0.18, 0.18):
        p.append(rbox(f'handle{x}', (0.04, 0.16, 0.7), (x, y + 0.04, 1.05), m['chrome'], bevel=0.015))
    return p


def walls(m):
    return join('OU_Shop_Walls', side_wall(-1, m) + side_wall(1, m) + front_wall(m))


def door(m):
    p = [rbox('glass', (0.9, 0.025, 1.98), (0, 0, 1.03), m['glass'], bevel=0.0)]
    for x in (-0.43, 0.43):
        p.append(rbox(f'side{x}', (0.05, 0.05, 2.0), (x, 0, 1.03), m['frame'], bevel=0.01))
    for z in (0.06, 2.0):
        p.append(rbox(f'rail{z}', (0.9, 0.05, 0.08 if z < 1 else 0.05), (0, 0, z), m['frame'], bevel=0.01))
    p.append(rbox('bar', (0.6, 0.06, 0.035), (0, -0.04, 1.0), m['chrome'], bevel=0.012))
    p.append(rbox('dot', (0.22, 0.03, 0.22), (0, -0.02, 1.45), m['lime'], bevel=0.05))
    return join('OU_Shop_Door', p)


def post(m, name='OU_Shop_Post'):
    p = [cyl('base', 0.15, 0.04, (0, 0, 0.02), m['chrome'], verts=20, bevel=0.01),
         cyl('pole', 0.028, 0.9, (0, 0, 0.47), m['chrome'], verts=12),
         cyl('top', 0.045, 0.06, (0, 0, 0.93), m['chrome'], verts=12, bevel=0.015)]
    return p if name is None else join(name, p)


def barrier(m):
    p = []
    for x in (-0.6, 0.6):
        for o in post(m, None):
            o.location.x += x
            apply_transform(o)
            p.append(o)
    belt = rbox('belt', (1.12, 0.015, 0.06), (0, 0, 0.84), m['lime'], bevel=0.0)
    sag = rbox('belt2', (1.12, 0.016, 0.012), (0, 0, 0.815), m['sunny'], bevel=0.0)
    p += [belt, sag]
    return join('OU_Shop_Barrier', p)


def stool(m, x, y):
    return [cyl(f'seat{x}', 0.2, 0.07, (x, y, 0.62), m['lime'], verts=20, bevel=0.025),
            cyl(f'leg{x}', 0.03, 0.6, (x, y, 0.31), m['chrome'], verts=10),
            cyl(f'ring{x}', 0.15, 0.02, (x, y, 0.25), m['chrome'], verts=18),
            cyl(f'foot{x}', 0.16, 0.03, (x, y, 0.015), m['chrome'], verts=18, bevel=0.01)]


def table(m):
    top = M('TableTop', '#fff6e2', 0.35)
    p = [cyl('top', 0.42, 0.05, (0, 0, 0.74), top, verts=28, bevel=0.015),
         cyl('edge', 0.43, 0.03, (0, 0, 0.715), m['sunny'], verts=28),
         cyl('stem', 0.04, 0.7, (0, 0, 0.37), m['chrome'], verts=12),
         cyl('foot', 0.24, 0.03, (0, 0, 0.015), m['chrome'], verts=20, bevel=0.01)]
    p += stool(m, -0.68, 0) + stool(m, 0.68, 0)
    # a tray with a cup on it
    p.append(rbox('tray', (0.34, 0.24, 0.02), (0.08, 0.05, 0.775), m['lime'], bevel=0.008))
    p.append(cyl('cup', 0.05, 0.13, (0.15, 0.05, 0.85), M('CupWhite', '#fbfbf2', 0.4), verts=12, radius2=0.04))
    p.append(cyl('lid', 0.052, 0.015, (0.15, 0.05, 0.92), m['sunny'], verts=12))
    p.append(limb('straw', (0.15, 0.05, 0.92), (0.17, 0.04, 1.0), 0.008, m['lime'], verts=6))
    return join('OU_Shop_Table', p)


def booth(m):
    """two padded benches either side of a table, long side along Y (stood against a side wall)"""
    seat = m['lime']
    trim = m['sunny']
    top = M('TableTop', '#fff6e2', 0.35)
    p = []
    for sy in (-1, 1):
        y = sy * 0.72
        p.append(rbox(f'base{sy}', (1.3, 0.5, 0.42), (0, y, 0.21), m['wood'], bevel=0.03))
        p.append(rbox(f'cush{sy}', (1.28, 0.5, 0.1), (0, y, 0.47), seat, bevel=0.04, segments=3))
        p.append(rbox(f'back{sy}', (1.3, 0.16, 0.62), (0, y + sy * 0.25, 0.78), seat, bevel=0.06, segments=3))
        p.append(rbox(f'piping{sy}', (1.32, 0.18, 0.05), (0, y + sy * 0.25, 1.1), trim, bevel=0.02))
        for k in range(3):
            p.append(rbox(f'tuft{sy}{k}', (0.02, 0.012, 0.42), (-0.43 + k * 0.43, y + sy * 0.168, 0.8), m['skirt'], bevel=0.0))
    p.append(rbox('top', (1.1, 0.66, 0.05), (0, 0, 0.74), top, bevel=0.02))
    p.append(rbox('edge', (1.12, 0.68, 0.025), (0, 0, 0.71), trim, bevel=0.008))
    p.append(cyl('stem', 0.05, 0.7, (0, 0, 0.36), m['chrome'], verts=12))
    p.append(rbox('foot', (0.5, 0.3, 0.03), (0, 0, 0.015), m['chrome'], bevel=0.01))
    p.append(cyl('napkin', 0.06, 0.1, (-0.38, 0.12, 0.81), m['chrome'], verts=10))
    p.append(cyl('sauceR', 0.035, 0.14, (-0.38, -0.08, 0.83), M('SauceRed', '#e2382e', 0.35), verts=10))
    p.append(cyl('sauceY', 0.035, 0.14, (-0.3, -0.12, 0.83), M('SauceYellow', '#ffd23a', 0.35), verts=10))
    return join('OU_Shop_Booth', p)


def fridge(m):
    body = M('FridgeBody', '#f3f5f6', 0.35)
    light = M('FridgeLight', '#eaf8ff', 0.2, emission=0.6)
    p = [rbox('body', (0.95, 0.7, 2.0), (0, 0, 1.0), body, bevel=0.04),
         rbox('inside', (0.8, 0.02, 1.5), (0, -0.33, 0.95), light, bevel=0.0),
         rbox('head', (0.97, 0.72, 0.32), (0, 0, 1.92), m['lime'], bevel=0.04),
         rbox('door', (0.84, 0.03, 1.56), (0, -0.36, 0.95), m['glass'], bevel=0.0),
         rbox('handle', (0.04, 0.05, 0.6), (0.36, -0.4, 1.0), m['chrome'], bevel=0.015),
         rbox('kick', (0.9, 0.04, 0.14), (0, -0.35, 0.08), m['dark'], bevel=0.01)]
    cols = ['#e2382e', '#ffd23a', '#3cc2bc', '#8cd12e', '#ff8ab8', '#ff8a2a']
    for r in range(4):
        z = 0.28 + r * 0.38
        p.append(rbox(f'shelf{r}', (0.8, 0.4, 0.02), (0, -0.12, z - 0.02), m['frame'], bevel=0.0))
        for k in range(6):
            c = M(f'Bottle{(r + k) % 6}', cols[(r + k) % 6], 0.3)
            x = -0.32 + k * 0.128
            if (r + k) % 3 == 0:
                p.append(cyl(f'can{r}{k}', 0.045, 0.14, (x, -0.22, z + 0.07), c, verts=12))
            else:
                p.append(cyl(f'bot{r}{k}', 0.04, 0.2, (x, -0.22, z + 0.1), c, verts=12))
                p.append(cyl(f'neck{r}{k}', 0.018, 0.08, (x, -0.22, z + 0.24), c, verts=8))
    t = text_solid('cold', 'ICE COLD', 0.13, 0.012, (0, -0.37, 1.92), M('Chalk', '#fff9e6', 0.7))
    p.append(t)
    return join('OU_Shop_Fridge', p)


def condiments(m):
    p = [rbox('cab', (1.0, 0.5, 0.92), (0, 0, 0.46), m['wood'], bevel=0.03),
         rbox('top', (1.04, 0.54, 0.05), (0, 0, 0.94), M('TableTop', '#fff6e2', 0.35), bevel=0.015),
         rbox('flap', (0.4, 0.02, 0.26), (-0.22, -0.26, 0.68), m['chrome'], bevel=0.01),
         rbox('band', (1.01, 0.51, 0.08), (0, 0, 0.12), m['lime'], bevel=0.01),
         rbox('trays', (0.36, 0.28, 0.12), (0.26, 0.02, 1.03), m['lime'], bevel=0.01),
         rbox('napkins', (0.16, 0.12, 0.18), (-0.36, 0.05, 1.06), m['chrome'], bevel=0.01),
         cyl('straws', 0.05, 0.16, (-0.14, 0.08, 1.05), m['chrome'], verts=12)]
    for k in range(5):
        p.append(limb(f'straw{k}', (-0.14 + (k - 2) * 0.012, 0.08, 1.1), (-0.14 + (k - 2) * 0.03, 0.08 + (k % 2) * 0.02, 1.28), 0.006,
                      m['lime'] if k % 2 else m['sunny'], verts=6))
    for k, c in enumerate(('#e2382e', '#ffd23a', '#7a4a26')):
        mat = M(f'Pump{k}', c, 0.35)
        x = -0.36 + k * 0.2
        p.append(cyl(f'pump{k}', 0.06, 0.2, (x + 0.2, -0.15, 1.06), mat, verts=12))
        p.append(cyl(f'pumph{k}', 0.02, 0.08, (x + 0.2, -0.15, 1.2), m['dark'], verts=8))
        p.append(rbox(f'nozz{k}', (0.03, 0.08, 0.02), (x + 0.2, -0.2, 1.24), m['dark'], bevel=0.005))
    t = text_solid('thanks', 'THANK YOU', 0.07, 0.008, (-0.22, -0.275, 0.86), M('Chalk', '#fff9e6', 0.7))
    p.append(t)
    return join('OU_Shop_Condiments', p)


def plant(m):
    pot = M('Pot', '#e0784a', 0.6)
    leaf = M('Leaf', '#4caf3a', 0.55)
    leaf2 = M('Leaf2', '#6cc84a', 0.55)
    p = [cyl('pot', 0.24, 0.46, (0, 0, 0.23), pot, verts=18, radius2=0.18, bevel=0.02),
         cyl('rim', 0.26, 0.06, (0, 0, 0.45), pot, verts=18, bevel=0.015),
         cyl('soil', 0.22, 0.02, (0, 0, 0.46), M('Soil', '#5b3a24', 0.9), verts=16),
         cyl('trunk', 0.03, 0.6, (0, 0, 0.75), m['wood'], verts=8)]
    for k in range(11):
        a = k / 11 * math.tau
        r = 0.2 + 0.08 * (k % 3)
        l = ellipsoid(f'lf{k}', (0.1, 0.05, 0.3), (0, 0, 0), leaf if k % 2 else leaf2, 10, 8)
        l.rotation_euler = (math.radians(55) * math.cos(a), math.radians(55) * math.sin(a), a)
        l.location = (r * math.sin(a) * 0.7, -r * math.cos(a) * 0.7, 1.05 + 0.12 * (k % 4))
        apply_transform(l)
        p.append(l)
    p.append(ellipsoid('crown', (0.18, 0.18, 0.2), (0, 0, 1.3), leaf2, 12, 8))
    return join('OU_Shop_Plant', p)


def mat(m):
    p = [rbox('mat', (1.6, 0.9, 0.02), (0, 0, 0.01), M('MatDark', '#4a423b', 0.95), bevel=0.01),
         rbox('border', (1.5, 0.8, 0.021), (0, 0, 0.011), m['lime'], bevel=0.0),
         rbox('inner', (1.4, 0.7, 0.022), (0, 0, 0.012), M('MatDark', '#4a423b', 0.95), bevel=0.0)]
    t = text_solid('hi', 'HELLO!', 0.26, 0.004, (0, 0, 0.024), M('Chalk', '#fff9e6', 0.7))
    t.rotation_euler = (0, 0, 0)
    t.rotation_euler[0] = -math.pi / 2
    apply_transform(t)
    t.location.z = 0.024
    p.append(t)
    return join('OU_Shop_Mat', p)


def main():
    reset_scene()
    m = mats()
    objs = [floor(m), walls(m), door(m), post(m), barrier(m), table(m), booth(m), fridge(m), condiments(m), plant(m), mat(m)]
    save_and_export('shop', objs)
    if RENDER:
        props = objs[2:]
        objs[0].hide_render = True
        objs[1].hide_render = True
        for k, o in enumerate(props):
            o.location = ((k - len(props) / 2 + 0.5) * 1.5, -3, 0)
        check_renders('shop_props', [('front', 0, 15)], (0, -3, 0.9), 15, size=(1400, 520), distance=20)
        for k, o in enumerate(props):
            o.hide_render = True
        objs[0].hide_render = False
        objs[1].hide_render = False
        check_renders('shop_room', [('front', 0, 40)], (0, -9, 0.5), 18, size=(1200, 900), distance=26)


if __name__ == '__main__':
    main()
