"""ORDER UP! deliveries: the back-door hatch station, the cardboard stock box and the little delivery van.

Run: .venv/bin/python tools/blender/delivery.py [--render]
Writes assets/blender/delivery.blend + assets/models/delivery.glb.

OU_Del_Hatch is a 1 m station like the ones in kitchen.py: origin on the floor, working side facing -Y
(the game's +Z), back (+Y) against the wall, with a rolled-up shutter and a DELIVERIES sign above.
OU_Del_Box sits on its own base. OU_Del_Van is centred on the ground and faces -X (it drives along X).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import (reset_scene, material, rbox, cyl, join, save_and_export, check_renders, text_solid,
                       ellipsoid)

RENDER = '--render' in sys.argv
H = 0.6


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def M(name, hexc, rough=0.5, **kw):
    return material(name, hexrgb(hexc), roughness=rough, **kw)


def counter_base(p):
    steel = M('Steel', '#c9ced3', 0.35, metallic=0.6)
    steel_d = M('SteelDark', '#9aa1a8', 0.4, metallic=0.5)
    top = M('Worktop', '#eef0ee', 0.4)
    lime = M('Lime', '#8cd12e', 0.45)
    return [rbox(f'{p}cab', (0.96, 0.92, H - 0.08), (0, 0.02, (H - 0.08) / 2 + 0.04), steel, bevel=0.03),
            rbox(f'{p}top', (1.0, 1.0, 0.06), (0, 0, H - 0.03), top, bevel=0.02),
            rbox(f'{p}kick', (0.9, 0.86, 0.06), (0, 0.03, 0.03), lime, bevel=0.01),
            rbox(f'{p}door', (0.86, 0.02, H - 0.2), (0, -0.445, H / 2), steel_d, bevel=0.012)]


def hatch():
    yellow = M('Sunny', '#ffd84a', 0.45)
    dark = M('Hole', '#3b3530', 0.8)
    shutter = M('Shutter', '#b9c2c9', 0.35, metallic=0.5)
    black = M('Black', '#2b2b30', 0.4)
    white = M('White', '#fbfbf6', 0.4)
    mat = M('Mat', '#5a6a4a', 0.9)
    p = counter_base('h')
    p += [rbox('hmat', (0.8, 0.7, 0.02), (0, 0.0, H + 0.01), mat, bevel=0.005)]
    # door opening in the wall behind, with its frame and the shutter rolled up at the top
    p += [rbox('hhole', (0.86, 0.06, 1.15), (0, 0.47, H + 0.58), dark, bevel=0.01),
          rbox('hframeL', (0.07, 0.1, 1.3), (-0.46, 0.46, H + 0.62), yellow, bevel=0.02),
          rbox('hframeR', (0.07, 0.1, 1.3), (0.46, 0.46, H + 0.62), yellow, bevel=0.02),
          rbox('hframeT', (1.0, 0.1, 0.08), (0, 0.46, H + 1.27), yellow, bevel=0.02),
          cyl('hroll', 0.09, 0.9, (0, 0.4, H + 1.15), shutter, axis='X', verts=16)]
    for k in range(3):
        p.append(rbox(f'hslat{k}', (0.86, 0.02, 0.06), (0, 0.41, H + 1.02 - k * 0.07), shutter, bevel=0.005))
    # warning stripes along the sill
    for k in range(6):
        p.append(rbox(f'hstripe{k}', (0.14, 0.02, 0.05), (-0.36 + k * 0.145, -0.47, H - 0.05), yellow if k % 2 else black, bevel=0.0))
    # the sign above
    p += [rbox('hsign', (0.92, 0.04, 0.2), (0, 0.4, H + 1.45), yellow, bevel=0.02)]
    t = text_solid('htext', 'DELIVERIES', 0.1, 0.012, (0, 0.375, H + 1.45), black)
    p.append(t)
    # a doorbell
    p += [cyl('hbell', 0.035, 0.03, (0.4, 0.41, H + 0.25), white, axis='Y', verts=12),
          cyl('hbtn', 0.018, 0.02, (0.4, 0.395, H + 0.25), M('BellRed', '#ff5a4a', 0.4), axis='Y', verts=10)]
    return join('OU_Del_Hatch', p)


def box():
    card = M('Card', '#c99a5e', 0.85)
    card_d = M('CardDark', '#a97a42', 0.85)
    tape = M('Tape', '#e8d9a0', 0.4)
    lime = M('StampLime', '#7cc22a', 0.6)
    p = [rbox('bbody', (0.42, 0.32, 0.26), (0, 0, 0.13), card, bevel=0.012),
         rbox('bflapL', (0.21, 0.32, 0.012), (-0.105, 0, 0.262), card_d, bevel=0.003),
         rbox('btape', (0.06, 0.33, 0.015), (0, 0, 0.268), tape, bevel=0.003),
         rbox('btape2', (0.06, 0.006, 0.12), (0, -0.162, 0.2), tape, bevel=0.002),
         rbox('bstamp', (0.16, 0.006, 0.08), (0.1, -0.162, 0.1), lime, bevel=0.01)]
    for x in (-0.16, 0.16):
        p.append(rbox(f'bhandle{x}', (0.006, 0.08, 0.03), (x * 1.31, 0, 0.19), M('HandleHole', '#5a3c20', 0.9), bevel=0.004))
    return join('OU_Del_Box', p)


def van():
    lime = M('VanLime', '#8cd12e', 0.4)
    white = M('VanWhite', '#fbfbf2', 0.35)
    glass = M('VanGlass', '#2f4a5c', 0.1)
    tyre = M('Tyre', '#26262a', 0.8)
    hub = M('Hub', '#c9ced3', 0.3, metallic=0.6)
    lamp = M('LampGlass', '#fff3b0', 0.2)
    red = M('TailRed', '#ff4a3a', 0.3)
    grille = M('Grille', '#4a4f55', 0.5)
    black = M('Black', '#2b2b30', 0.4)
    L, W = 2.3, 1.25
    p = [
        # cargo box (back, +X) and the rounded cab (front, -X)
        rbox('vbox', (1.45, W, 1.25), (0.38, 0, 0.98), white, bevel=0.12, segments=3),
        rbox('vstripe', (1.47, W + 0.02, 0.18), (0.38, 0, 0.62), lime, bevel=0.04),
        rbox('vcab', (0.95, W - 0.04, 0.95), (-0.72, 0, 0.82), lime, bevel=0.22, segments=4, taper=0.86),
        rbox('vbonnet', (0.45, W - 0.08, 0.42), (-1.05, 0, 0.58), lime, bevel=0.14, segments=3),
        rbox('vwind', (0.05, W - 0.22, 0.38), (-1.08, 0, 1.06), glass, bevel=0.06, rotation=(0, math.radians(-22), 0)),
        rbox('vsideL', (0.42, 0.05, 0.32), (-0.68, -W / 2 + 0.02, 1.05), glass, bevel=0.05),
        rbox('vsideR', (0.42, 0.05, 0.32), (-0.68, W / 2 - 0.02, 1.05), glass, bevel=0.05),
        rbox('vgrille', (0.04, 0.6, 0.16), (-1.27, 0, 0.55), grille, bevel=0.03),
        rbox('vbumper', (0.1, W, 0.12), (-1.28, 0, 0.36), black, bevel=0.04),
        rbox('vbumperB', (0.1, W, 0.12), (1.1, 0, 0.36), black, bevel=0.04),
        cyl('vlampL', 0.08, 0.04, (-1.27, -0.4, 0.66), lamp, axis='X', verts=14),
        cyl('vlampR', 0.08, 0.04, (-1.27, 0.4, 0.66), lamp, axis='X', verts=14),
        rbox('vtailL', (0.03, 0.1, 0.16), (1.11, -0.5, 0.7), red, bevel=0.015),
        rbox('vtailR', (0.03, 0.1, 0.16), (1.11, 0.5, 0.7), red, bevel=0.015),
        ellipsoid('vbeacon', (0.08, 0.08, 0.06), (0.4, 0, 1.62), M('Beacon', '#ffb43a', 0.3)),
    ]
    for x in (-0.78, 0.66):
        for y in (-W / 2 + 0.08, W / 2 - 0.08):
            p.append(cyl(f'vtyre{x}{y}', 0.27, 0.2, (x, y, 0.27), tyre, axis='Y', verts=20, bevel=0.04))
            p.append(cyl(f'vhub{x}{y}', 0.12, 0.21, (x, y, 0.27), hub, axis='Y', verts=14))
    # livery on both sides: a leaf and FRESH STUFF
    for side, y in ((-1, -W / 2 - 0.005), (1, W / 2 + 0.005)):
        t = text_solid(f'vtext{side}', 'FRESH STUFF', 0.14, 0.012, (0.38, y, 1.12), M('Livery', '#4f8a18', 0.5), back=side > 0)
        p.append(t)
        t2 = text_solid(f'vtext2{side}', 'DELIVERIES', 0.1, 0.012, (0.38, y, 0.9), black, back=side > 0)
        p.append(t2)
    return join('OU_Del_Van', p)


def main():
    reset_scene()
    objs = [hatch(), box(), van()]
    save_and_export('delivery', objs)
    if RENDER:
        objs[0].location = (-2.2, 0, 0)
        objs[1].location = (-0.9, 0, 0)
        objs[2].location = (1.4, 0, 0)
        check_renders('delivery', [('front', 0, 18), ('side', 50, 22)], (0, 0, 0.9), 6.4, size=(1100, 520), distance=14)


if __name__ == '__main__':
    main()
