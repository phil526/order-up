"""ORDER UP! baked soft shadows for Sub-Lime: ambient occlusion from the stations, walls and shelves,
baked in Cycles onto thin planes that lie on the floor and against the walls.

Run: .venv/bin/python tools/blender/bake.py [--level sublime] [--samples N]
Writes src/assets/bake/<level>/ao_floor.png, ao_back.png, ao_left.png, ao_right.png: black with the shadow in
the alpha channel, which the game lays over the floor and walls (see View.buildBakedShadows).

The stations are placed on the grid from levels/<level>.json and turned to face the floor exactly as
the game does (Game.faceOf), so the shadows line up with the counters in play.
"""
import json
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from ou_common import reset_scene, material, ROOT  # noqa: E402
import kitchen as K  # noqa: E402
import delivery as DL  # noqa: E402
import stores as SS  # noqa: E402

SAMPLES = int(sys.argv[sys.argv.index('--samples') + 1]) if '--samples' in sys.argv else 96
LEVEL_ID = sys.argv[sys.argv.index('--level') + 1] if '--level' in sys.argv else 'sublime'
OUT = os.path.join(ROOT, 'src', 'assets', 'bake', LEVEL_ID)
PX = 32                     # texels per metre (soft shadows: half of 64 looks the same and keeps the game file small)
STRENGTH = 0.62             # how dark full occlusion gets


def station_name(t, kind):
    """the model on a tile, as stationPart() in src/render/view.ts"""
    if t == 'crate':
        return ('OU_St_Bread' if kind == 'roll' else 'OU_St_Sack' if kind == 'potato' else 'OU_St_Cups' if kind == 'cup'
                else 'OU_St_Crate' if kind in ('lettuce', 'tomato', 'bun', 'cabbage') else 'OU_St_Tub')
    if t == 'board' and kind == 'flour':
        return 'OU_St_Flour'
    if t == 'oven' and kind in ('grill', 'fryer', 'shake'):
        return {'grill': 'OU_St_Grill', 'fryer': 'OU_St_Fryer', 'shake': 'OU_St_Shake'}[kind]
    if t == 'serve' and kind == 'hatch':
        return 'OU_St_Hatch'
    return {'counter': 'OU_St_Counter', 'board': 'OU_St_Board', 'oven': 'OU_St_Oven', 'sink': 'OU_St_Sink', 'rack': 'OU_St_Rack',
            'return': 'OU_St_Return', 'bin': 'OU_St_Bin', 'serve': 'OU_St_Serve', 'door': 'OU_Del_Hatch'}[t]


def plane(name, w, h, loc, rot):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
    p = bpy.context.active_object
    p.name = name
    p.scale = (w, h, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    p.rotation_euler = rot
    p.location = loc
    return p


def bake_plane(p, wpx, hpx, out_name):
    img = bpy.data.images.new(out_name, wpx, hpx, alpha=False, float_buffer=True)
    mat = bpy.data.materials.new(out_name + '_mat')
    mat.use_nodes = True
    nt = mat.node_tree
    node = nt.nodes.new('ShaderNodeTexImage')
    node.image = img
    nt.nodes.active = node
    p.data.materials.clear()
    p.data.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    p.select_set(True)
    bpy.context.view_layer.objects.active = p
    bpy.ops.object.bake(type='AO', margin=4)
    px = np.array(img.pixels[:]).reshape(hpx, wpx, 4)
    ao = px[:, :, 0]
    # soften the very edge of the contact a little and turn it into a black, see-through shadow
    alpha = np.clip((1 - ao) * STRENGTH * 1.25 - 0.03, 0, STRENGTH)
    outp = np.zeros((hpx, wpx, 4), dtype=np.float32)
    outp[:, :, 3] = alpha
    res = bpy.data.images.new(out_name + '_out', wpx, hpx, alpha=True)
    res.pixels = outp.ravel().tolist()
    res.filepath_raw = os.path.join(OUT, out_name + '.png')
    res.file_format = 'PNG'
    res.save()
    print('baked', out_name, wpx, 'x', hpx, 'mean shadow', float(alpha.mean()))


def main():
    os.makedirs(OUT, exist_ok=True)
    level = json.load(open(os.path.join(ROOT, 'levels', LEVEL_ID + '.json')))
    grid, legend = level['grid'], level['legend']
    W, D = len(grid[0]), len(grid)
    reset_scene()
    st = {o.name: o for o in K.build_stations()}
    st['OU_Del_Hatch'] = DL.hatch()
    st.update({o.name: o for o in SS.stations()})
    room = K.build_room(level)

    def floor(c, r):
        return 0 <= r < D and 0 <= c < W and legend.get(grid[r][c]) == 'floor'

    # place a copy of each station on its tile, turned like the game turns it
    for r in range(D):
        for c in range(W):
            v = legend.get(grid[r][c], 'counter')
            if v == 'floor':
                continue
            t, kind = (v.split(':') + [None])[:2]
            rot = math.pi if r == D - 1 else 0.0
            for dc, dr, a in ((0, 1, 0), (1, 0, math.pi / 2), (-1, 0, -math.pi / 2), (0, -1, math.pi)):
                if floor(c + dc, r + dr):
                    rot = a
                    break
            src = st[station_name(t, kind)]
            o = src.copy()
            o.data = src.data
            bpy.context.collection.objects.link(o)
            o.location = (c - W / 2 + 0.5, -(r - D / 2 + 0.5), 0)
            o.rotation_euler = (0, 0, rot)
    for o in st.values():
        o.hide_render = True
        o.location.z = -50
    for o in room:
        if o.name in ('OU_Room_Grass', 'OU_Room_Pavement', 'OU_Room_Front') or o.name.startswith('OU_Room_FrontLine'):
            o.hide_render = True

    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = SAMPLES
    sc.world = sc.world or bpy.data.worlds.new('World')
    sc.world.light_settings.distance = 0.55

    WH = 2.3
    # receivers just off the floor and the inside faces of the walls
    floor_p = plane('bake_floor', W, D, (0, 0, 0.002), (0, 0, 0))
    back_p = plane('bake_back', W, WH, (0, D / 2 - 0.002, WH / 2), (math.pi / 2, 0, 0))
    left_p = plane('bake_left', D, 1.0, (-W / 2 + 0.002, 0, 0.5), (math.pi / 2, 0, math.pi / 2))
    right_p = plane('bake_right', D, 1.0, (W / 2 - 0.002, 0, 0.5), (math.pi / 2, 0, -math.pi / 2))
    bake_plane(floor_p, W * PX, D * PX, 'ao_floor')
    # the walls' own stripes, frames and window would shade the wall planes: leave them out of the wall bakes
    for o in room:
        if o.name in ('OU_Room_BackWall', 'OU_Room_MenuFrames', 'OU_Room_WallL', 'OU_Room_WallR', 'OU_Room_Floor'):
            o.hide_render = True
    bake_plane(back_p, W * PX, int(WH * PX), 'ao_back')
    bake_plane(left_p, D * PX, PX, 'ao_left')
    bake_plane(right_p, D * PX, PX, 'ao_right')


if __name__ == '__main__':
    main()
