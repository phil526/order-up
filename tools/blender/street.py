"""ORDER UP! the street in front of Sub-Lime Sandwich Co.: bench, planters, lamp post, A-board,
litter bin, the striped valance that hangs on the front of the counters, and the roller shutter
that rolls up on the title screen (OU_Street_ShutterFrame: posts + roll box, OU_Street_Shutter: the
curtain, origin at its bottom edge; both as wide as the kitchen in levels/sublime.json).

Run: .venv/bin/python tools/blender/street.py [--render]
Writes assets/blender/street.blend + assets/models/street.glb. Each prop is centred on its own
origin on the ground, front facing -Y (the game's +Z, towards the camera).
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import (reset_scene, material, rbox, ellipsoid, cyl, join, save_and_export, check_renders,
                       apply_transform, text_solid)

RENDER = '--render' in sys.argv


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def M(name, hexc, rough=0.5, **kw):
    return material(name, hexrgb(hexc), roughness=rough, **kw)


def bench():
    wood = M('BenchWood', '#c98d52', 0.6)
    iron = M('Iron', '#2f5a3a', 0.4, metallic=0.4)
    p = []
    for k in range(4):
        p.append(rbox(f'seat{k}', (1.5, 0.09, 0.04), (0, -0.16 + k * 0.1, 0.44), wood, bevel=0.012))
    for k in range(3):
        p.append(rbox(f'back{k}', (1.5, 0.04, 0.09), (0, 0.2, 0.58 + k * 0.12), wood, bevel=0.012))
    for x in (-0.62, 0.62):
        p.append(rbox(f'leg{x}', (0.06, 0.46, 0.06), (x, 0.0, 0.2), iron, bevel=0.01, rotation=(0.0, 0, 0)))
        p.append(rbox(f'legf{x}', (0.06, 0.06, 0.42), (x, -0.2, 0.21), iron, bevel=0.01))
        p.append(rbox(f'legb{x}', (0.06, 0.06, 0.86), (x, 0.22, 0.43), iron, bevel=0.01))
        p.append(rbox(f'arm{x}', (0.07, 0.42, 0.05), (x + (0.04 if x > 0 else -0.04), 0.0, 0.62), iron, bevel=0.02))
    return join('OU_Street_Bench', p)


def planter():
    box = M('PlanterWood', '#a8683a', 0.65)
    soil = M('Soil', '#5b3a24', 0.9)
    leaf = M('Shrub', '#5aa83a', 0.6)
    leaf2 = M('Shrub2', '#79c24a', 0.6)
    flower = M('Flower', '#ff6aa0', 0.5)
    flower2 = M('Flower2', '#ffd23a', 0.5)
    p = [rbox('box', (0.66, 0.66, 0.44), (0, 0, 0.22), box, bevel=0.03),
         rbox('rim', (0.72, 0.72, 0.05), (0, 0, 0.45), box, bevel=0.015),
         rbox('soil', (0.6, 0.6, 0.02), (0, 0, 0.44), soil, bevel=0.0)]
    for k in range(7):
        a = k / 7 * math.tau
        p.append(ellipsoid(f'b{k}', (0.17, 0.17, 0.2), (0.15 * math.cos(a), 0.15 * math.sin(a), 0.62 + 0.04 * (k % 2)), leaf if k % 2 else leaf2, 12, 8))
    p.append(ellipsoid('top', (0.2, 0.2, 0.22), (0, 0, 0.78), leaf2, 12, 8))
    for k in range(6):
        a = k / 6 * math.tau + 0.3
        p.append(ellipsoid(f'f{k}', (0.04, 0.04, 0.03), (0.24 * math.cos(a), 0.24 * math.sin(a), 0.72 + 0.06 * (k % 3)), flower if k % 2 else flower2, 8, 6))
    return join('OU_Street_Planter', p)


def lamp():
    iron = M('Iron', '#2f5a3a', 0.4, metallic=0.4)
    glass = M('LampGlass', '#fff2c4', 0.2, emission=1.2)
    p = [cyl('base', 0.16, 0.12, (0, 0, 0.06), iron, verts=16, radius2=0.12, bevel=0.01),
         cyl('pole', 0.045, 2.5, (0, 0, 1.3), iron, verts=12),
         cyl('collar', 0.07, 0.08, (0, 0, 0.5), iron, verts=12),
         cyl('cap', 0.17, 0.1, (0, 0, 2.86), iron, verts=6, radius2=0.04),
         rbox('lantern', (0.24, 0.24, 0.3), (0, 0, 2.66), glass, bevel=0.02, taper=1.25),
         rbox('frame', (0.27, 0.27, 0.04), (0, 0, 2.5), iron, bevel=0.01)]
    return join('OU_Street_Lamp', p)


def aboard():
    wood = M('BoardWood', '#c98d52', 0.6)
    chalk = M('Chalkboard', '#2b3a2f', 0.85)
    white = M('Chalk', '#fff9e6', 0.7)
    lime = M('SignLime', '#8cd12e', 0.5)
    p = []
    for side, y in ((-1, -0.12), (1, 0.12)):
        tilt = math.radians(14) * side
        p.append(rbox(f'frame{side}', (0.62, 0.04, 0.9), (0, y, 0.44), wood, bevel=0.015, rotation=(tilt, 0, 0)))
        p.append(rbox(f'board{side}', (0.52, 0.045, 0.72), (0, y - 0.003 * side, 0.46), chalk, bevel=0.005, rotation=(tilt, 0, 0)))
    t1 = text_solid('t1', 'SUBS', 0.15, 0.01, (0, -0.16, 0.6), white)
    t1.rotation_euler = (math.radians(90 - 14), 0, 0) if False else t1.rotation_euler
    p.append(t1)
    t2 = text_solid('t2', 'FRESH', 0.09, 0.01, (0, -0.135, 0.42), lime)
    p.append(t2)
    for t, z in ((t1, 0.62), (t2, 0.43)):
        t.rotation_euler = (math.radians(14) * -1, 0, 0)
        t.location = (0, -0.145 - (z - 0.44) * math.tan(math.radians(14)) * -1 - 0.012, z)
        apply_transform(t)
    return join('OU_Street_ABoard', p)


def litterbin():
    iron = M('Iron', '#2f5a3a', 0.4, metallic=0.4)
    lid = M('BinLid', '#8cd12e', 0.45)
    p = [cyl('body', 0.2, 0.7, (0, 0, 0.35), iron, verts=18, radius2=0.22, bevel=0.01),
         cyl('lid', 0.235, 0.06, (0, 0, 0.73), lid, verts=18, bevel=0.01),
         cyl('knob', 0.05, 0.05, (0, 0, 0.78), lid, verts=10)]
    return join('OU_Street_Bin', p)


def valance():
    """One tile's worth of striped awning fabric for the front of a counter, scalloped along the bottom."""
    lime = M('AwnLime', '#8cd12e', 0.7)
    white = M('AwnWhite', '#fbfbf2', 0.7)
    p = []
    n = 4
    for k in range(n):
        x = -0.5 + (k + 0.5) / n
        m = lime if k % 2 == 0 else white
        p.append(rbox(f's{k}', (1 / n, 0.02, 0.26), (x, 0, 0.42), m, bevel=0.0))
        p.append(cyl(f'c{k}', 0.5 / n, 0.02, (x, 0, 0.29), m, axis='Y', verts=16))
    return join('OU_Street_Valance', p)


SH = 2.3   # shutter height


def shutter_parts():
    from ou_common import ROOT
    level = json.load(open(os.path.join(ROOT, 'levels', 'sublime.json')))
    W = len(level['grid'][0]) + 0.3
    steel = M('ShutSteel', '#d4dade', 0.35, metallic=0.5)
    steel_d = M('ShutSteelD', '#aab3ba', 0.4, metallic=0.5)
    lime = M('ShutLime', '#8cd12e', 0.45)
    yellow = M('ShutYellow', '#ffd84a', 0.45)
    white = M('ShutWhite', '#fbfbf2', 0.4)
    dark = M('ShutDark', '#3b3530', 0.6)
    # the curtain: corrugated slats, a lime bottom rail with handles, a painted lime band and a lemon
    c = []
    n = 26
    for k in range(n):
        z = 0.12 + k * (SH - 0.12) / n
        c.append(rbox(f'slat{k}', (W, 0.035, (SH - 0.12) / n * 0.92), (0, 0, z + (SH - 0.12) / n / 2), steel if k % 2 else steel_d, bevel=0.012))
    c.append(rbox('rail', (W + 0.02, 0.06, 0.12), (0, -0.01, 0.06), lime, bevel=0.025))
    for x in (-W * 0.3, W * 0.3):
        c.append(rbox(f'handle{x}', (0.26, 0.05, 0.04), (x, -0.05, 0.07), dark, bevel=0.015))
    c.append(rbox('band', (W, 0.04, 0.34), (0, -0.005, 1.15), lime, bevel=0.0))
    c.append(rbox('bandY', (W, 0.041, 0.06), (0, -0.006, 0.95), yellow, bevel=0.0))
    c.append(rbox('bandY2', (W, 0.041, 0.06), (0, -0.006, 1.35), yellow, bevel=0.0))
    t = text_solid('stext', 'BACK IN A MO!', 0.27, 0.012, (0, -0.03, 1.15), white)
    c.append(t)
    curtain = join('OU_Street_Shutter', c)
    # the frame: two yellow posts and the lime roll box along the top
    f = []
    for sx in (-1, 1):
        f.append(rbox(f'post{sx}', (0.16, 0.18, SH + 0.1), (sx * (W / 2 + 0.06), 0, (SH + 0.1) / 2), yellow, bevel=0.03))
    f.append(rbox('box', (W + 0.5, 0.42, 0.34), (0, 0.06, SH + 0.17), lime, bevel=0.06, segments=3))
    f.append(rbox('boxlip', (W + 0.52, 0.44, 0.05), (0, 0.06, SH + 0.02), yellow, bevel=0.02))
    for k in range(int(W)):
        f.append(cyl(f'bolt{k}', 0.025, 0.02, (-W / 2 + 0.5 + k, -0.155, SH + 0.2), white, axis='Y', verts=10))
    frame = join('OU_Street_ShutterFrame', f)
    return [curtain, frame]


def main():
    reset_scene()
    objs = [bench(), planter(), lamp(), aboard(), litterbin(), valance()] + shutter_parts()
    save_and_export('street', objs)
    if RENDER:
        for k, o in enumerate(objs[:6]):
            o.location = ((k - 2.5) * 1.6, -3, 0)
        check_renders('street', [('front', 0, 12)], (0, 0, 1.2), 16, size=(1300, 620), distance=22)


if __name__ == '__main__':
    main()
