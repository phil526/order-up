"""Turn a ChatGPT front/back turnaround (on flat magenta) into puffed-out 3D parts that look like the artwork.

Each figure is cut from the magenta, split into parts (head, body, arms, legs), and every part becomes a
rounded "pillow": the outline is exactly the artwork's, the depth comes from how far each point is from
the edge (round arms and legs, a round head). The front is painted with the front view, the back with the
back view (mirrored, fitted part by part). tools/blender/toon_people.py turns the result into GLB models.

Run (system python, needs numpy, scipy, Pillow):
  python3 tools/art/turn_mesh.py <sheet.png> <out_dir> <name>[,<name>...] [--chef] [--cols N --rows M] [--height H ...]
The sheet holds figures in reading order: name1 front, name1 back, name2 front, name2 back, ...
Writes <out_dir>/<name>.json (parts: verts, faces, uvs, pivot) and <out_dir>/<name>.jpg (front | back atlas).
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def key_magenta(img):
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # how magenta a pixel is: red and blue high, green low
    m = np.clip((np.minimum(r, b) - g - 70) / 110, 0, 1)
    alpha = 1 - m
    # the page beyond the picture (white) is not part of it either
    page = (r > 245) & (g > 245) & (b > 245)
    cols = np.where((m > 0.9).any(0))[0]
    rows = np.where((m > 0.9).any(1))[0]
    x0, x1, y0, y1 = cols.min(), cols.max() + 1, rows.min(), rows.max() + 1
    alpha[:, :x0] = 0; alpha[:, x1:] = 0; alpha[:y0] = 0; alpha[y1:] = 0
    alpha[page & (m < 0.5) & ((np.arange(a.shape[1])[None, :] >= x1) | (np.arange(a.shape[0])[:, None] >= y1))] = 0
    # take the magenta back out of the soft edges
    mg = np.array([255, 0, 255], np.float32)
    al = np.clip(alpha, 1e-3, 1)[..., None]
    rgb = np.clip((a - (1 - al) * mg) / al, 0, 255)
    return rgb, alpha


def figures(alpha, n, rows=1):
    """bounding boxes of the n figures, in reading order (row by row, left to right)"""
    mask = alpha > 0.5
    mask = ndi.binary_opening(mask, iterations=1)
    lab, k = ndi.label(ndi.binary_dilation(mask, iterations=6))
    objs = ndi.find_objects(lab)
    sizes = ndi.sum(mask, lab, range(1, k + 1))
    order = np.argsort(-sizes)[:n]
    boxes = [objs[i] for i in order]
    boxes = [(s[1].start, s[0].start, s[1].stop, s[0].stop, i + 1) for s, i in zip(boxes, order)]
    if rows > 1:
        ys = sorted(b[1] for b in boxes)
        H = alpha.shape[0]
        boxes.sort(key=lambda b: (int((b[1] + b[3]) / 2 // (H / rows)), b[0]))
    else:
        boxes.sort(key=lambda b: b[0])
    return boxes, lab


def runs(row):
    """start/end of each run of True in a 1D bool array"""
    d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def segment(mask, chef, neck_at=None):
    """label each pixel: 1 head, 2 body, 3 arm on the image left, 4 arm on the image right, 5 leg left, 6 leg right"""
    H, W = mask.shape
    ys = np.where(mask.any(1))[0]
    top, bot = ys.min(), ys.max()
    h = bot - top
    cx = W / 2
    widths = mask.sum(1)
    # the neck: the narrowest row between 18% and 40% of the height
    lo, hi = int(top + 0.16 * h), int(top + 0.42 * h)
    # look only at the middle so that hanging hair or bandana tails do not hide the neck
    mid = mask[:, int(cx - 0.18 * W):int(cx + 0.18 * W)].sum(1)
    neck = lo + int(np.argmin(mid[lo:hi]))
    if neck_at:   # a hood or big hat hides the neck: the sheet says where it is (fraction of the height)
        neck = int(top + neck_at * h)
    # the chest: the first row under the neck that has three runs (arm, body, arm)
    chest = None
    elbows = {}
    # (the body run has to be wide, so curls or a collar by the neck do not count)
    for y in range(int(neck + 0.06 * h), int(top + 0.7 * h)):
        rr = [r for r in runs(mask[y]) if r[1] - r[0] > 2]
        if len(rr) >= 3:
            midr = min(rr, key=lambda r: abs((r[0] + r[1]) / 2 - cx))
            if midr[1] - midr[0] > 0.2 * W and rr[0] != midr and rr[-1] != midr:
                chest = y
                break
    lab = np.zeros(mask.shape, np.uint8)
    lab[mask] = 2
    lab[:neck][mask[:neck]] = 1
    if chest is not None:
        # the body band: the widest the middle run gets between the armpits and the hem
        bx0, bx1 = W, 0
        for y in range(chest + 2, int(top + 0.66 * h)):
            rr = [r for r in runs(mask[y]) if r[1] - r[0] > 2]
            if len(rr) < 3:
                continue
            body = min(rr, key=lambda r: abs((r[0] + r[1]) / 2 - cx))
            bx0, bx1 = min(bx0, body[0] + 1), max(bx1, body[1] - 1)
        cand = mask.copy()
        cand[:neck] = False
        cand[:, bx0:bx1] = False
        cl, n = ndi.label(cand)
        objs = ndi.find_objects(cl)
        sizes = ndi.sum(cand, cl, range(1, n + 1))
        arms = []
        for i in np.argsort(-sizes):
            sl = objs[i]
            if sl[0].start < neck + 0.25 * h and sizes[i] > 0.002 * mask.sum():
                arms.append(i + 1)
            if len(arms) == 2:
                break
        for i in arms:
            sl = objs[i - 1]
            side = 3 if (sl[1].start + sl[1].stop) / 2 < cx else 4
            lab[cl == i] = side
        if chef:
            # split each arm at the elbow and the wrist: 3/4 keep the upper arm, 7/8 the forearm, 9/10 the hand
            for k in (3, 4):
                yy = np.where((lab == k).any(1))[0]
                if len(yy):
                    el = int(yy.min() + 0.45 * (yy.max() - yy.min()))
                    wr = int(yy.min() + 0.77 * (yy.max() - yy.min()))
                    elbows[k], elbows[k + 4] = el, wr
                    rows = np.arange(H)[:, None]
                    lab[(lab == k) & (rows >= wr)] = k + 6
                    lab[(lab == k) & (rows >= el)] = k + 4
    else:
        bx0, bx1 = int(cx - 0.2 * W), int(cx + 0.2 * W)
    crotch = None
    if chef:
        # the legs: from the first row (past the middle) where the body splits into two
        for y in range(int(top + 0.5 * h), bot):
            rr = [r for r in runs(mask[y, bx0:bx1]) if r[1] - r[0] > 2]
            # the gap has to be in the middle (between the legs), not an arm hanging close beside the body
            if any(r0[1] <= cx - bx0 <= r1[0] for r0, r1 in zip(rr, rr[1:])):
                crotch = y
                break
        if crotch is not None:
            legs = (lab == 2) & (np.arange(H)[:, None] >= crotch)
            left = legs & (np.arange(W)[None, :] < cx)
            lab[left] = 5
            lab[legs & ~left] = 6
    return lab, dict(top=int(top), bot=int(bot), neck=int(neck), chest=chest, crotch=crotch, bx=(int(bx0), int(bx1)), elbows={int(k): int(v) for k, v in elbows.items()})


def fill_edges(rgb, mask):
    """push the figure's colours out past its edge so the texture never shows magenta"""
    idx = ndi.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return rgb[idx[0], idx[1]]


def inflate(pmask, step, depth_k):
    """grid mesh over a part's mask, puffed out front (-y) and back (+y). Returns verts (x, z image px; d), faces, side"""
    pm = np.pad(pmask, 2)
    din = ndi.distance_transform_edt(pm)
    dout = ndi.distance_transform_edt(~pm)
    sd = ndi.gaussian_filter(din - dout, 0.8)
    gy, gx = np.gradient(sd)
    R = ndi.maximum_filter(din, size=max(3, int(din.max() * 2.2)))
    R = ndi.gaussian_filter(R, 2)
    H, W = pm.shape
    xs = np.arange(0, W, step)
    ys = np.arange(0, H, step)
    vid = -np.ones((len(ys), len(xs)), np.int64)
    pts = []
    for j, y in enumerate(ys):
        for i, x in enumerate(xs):
            if sd[y, x] > 0:
                pts.append((x, y, sd[y, x]))
                vid[j, i] = len(pts) - 1
    pts = np.array(pts, np.float64)
    keep_faces = []
    inface = np.zeros(vid.shape, bool)
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            q = [vid[j, i], vid[j, i + 1], vid[j + 1, i + 1], vid[j + 1, i]]
            if min(q) < 0:
                continue
            keep_faces.append(q)
            inface[j, i] = inface[j, i + 1] = inface[j + 1, i + 1] = inface[j + 1, i] = True
    # the rim: corners with a missing neighbour cell, pushed straight out onto the outline
    cellok = np.zeros((len(ys) + 1, len(xs) + 1), bool)
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            if min(vid[j, i], vid[j, i + 1], vid[j + 1, i + 1], vid[j + 1, i]) >= 0:
                cellok[j + 1, i + 1] = True
    rim = set()
    for j in range(len(ys)):
        for i in range(len(xs)):
            if inface[j, i] and not (cellok[j, i] and cellok[j, i + 1] and cellok[j + 1, i] and cellok[j + 1, i + 1]):
                rim.add(vid[j, i])
    used = sorted({k for f in keep_faces for k in f})
    remap = {k: n for n, k in enumerate(used)}
    P = pts[used]
    faces = [[remap[k] for k in f] for f in keep_faces]
    out = []
    for k_old, (x, y, s) in zip(used, P):
        xi, yi = int(x), int(y)
        if k_old in rim:
            g = np.array([gx[yi, xi], gy[yi, xi]])
            n = np.linalg.norm(g) + 1e-6
            x, y = x - g[0] / n * s, y - g[1] / n * s
            d = 0.0
        else:
            r = R[yi, xi]
            dd = min(din[yi, xi], r)
            d = np.sqrt(max(0.0, r * r - (r - dd) ** 2)) * depth_k
        out.append((x - 2, y - 2, d))
    return np.array(out), faces


def build_parts(verts2d, faces, rim_eps=1e-6):
    """front and back sheets sharing the rim. Returns positions (x, z, depth signed) list, faces, side per vertex"""
    n = len(verts2d)
    front = list(range(n))
    back = []
    vlist = [(x, y, -d) for x, y, d in verts2d]       # front: towards the camera (Blender -y)
    side = ['f'] * n
    for k, (x, y, d) in enumerate(verts2d):
        if d <= rim_eps:
            back.append(k)                              # the rim is shared
        else:
            vlist.append((x, y, d)); side.append('b'); back.append(len(vlist) - 1)
    fl = [list(f) for f in faces]                       # winding: image y down, so this faces -y
    bl = [[back[k] for k in reversed(f)] for f in faces]
    return vlist, fl + bl, side


def main():
    args = sys.argv[1:]
    sheet, outdir, names = args[0], args[1], args[2].split(',')
    chef = '--chef' in args
    rows = int(args[args.index('--rows') + 1]) if '--rows' in args else 1
    heights = [float(v) for v in args[args.index('--height') + 1].split(',')] if '--height' in args else [1.55] * len(names)
    tex_h = 1024 if chef else 512
    necks = dict(kv.split('=') for kv in args[args.index('--neck') + 1].split(',')) if '--neck' in args else {}
    os.makedirs(outdir, exist_ok=True)
    img = Image.open(sheet)
    rgb, alpha = key_magenta(img)
    boxes, lab_all = figures(alpha, 2 * len(names), rows)
    for ci, name in enumerate(names):
        fb, bb = boxes[2 * ci], boxes[2 * ci + 1]
        pad = 6

        def crop(b, flip=False):
            x0, y0, x1, y1, li = b
            x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), x1 + pad, y1 + pad
            a = alpha[y0:y1, x0:x1].copy()
            a[lab_all[y0:y1, x0:x1] != li] = 0       # only this figure
            c = rgb[y0:y1, x0:x1]
            m = a > 0.5
            m = ndi.binary_fill_holes(ndi.binary_opening(m, iterations=1))
            lab, n = ndi.label(m)
            if n > 1:
                big = 1 + int(np.argmax(ndi.sum(m, lab, range(1, n + 1))))
                # keep the main body and anything big near it (a skateboard, a ball)
                keep = np.zeros_like(m)
                for k in range(1, n + 1):
                    if k == big or ndi.sum(m, lab, k) > 0.01 * m.sum():
                        keep |= lab == k
                m = keep
            # colours for the outer two pixels come from just inside, so the edge never shows a dark or pink fringe
            c = fill_edges(c, ndi.binary_erosion(m, iterations=2))
            # close the gaps between fingers so a coarse grid makes mitten hands, not loose fingers
            # (the closed-in bits take their colour from the nearest painted pixel)
            m = ndi.binary_fill_holes(ndi.binary_closing(np.pad(m, 12), structure=np.ones((3, 3)), iterations=6)[12:-12, 12:-12])
            if flip:
                c, m = c[:, ::-1], m[:, ::-1]
            return c, m

        fc, fm = crop(fb)
        bc, bm = crop(bb, flip=True)
        flab, info = segment(fm, chef, float(necks[name]) if name in necks else None)
        blab, binfo = segment(bm, chef, float(necks[name]) if name in necks else None)
        # scale: the figure's full height in metres
        Hm = heights[ci]
        px = Hm / (info['bot'] - info['top'])
        step = max(3, int(round((info['bot'] - info['top']) / (110 if chef else 56))))
        # the texture atlas: front | back
        Hf, Wf = fc.shape[:2]
        Hb, Wb = bc.shape[:2]
        AH = max(Hf, Hb)
        atlas = np.zeros((AH, Wf + Wb, 3), np.float32)
        atlas[:Hf, :Wf] = fc
        atlas[:Hb, Wf:] = bc
        AW = Wf + Wb
        kinds = {1: 'head', 2: 'body', 3: 'armA', 4: 'armB', 5: 'legA', 6: 'legB', 7: 'foreA', 8: 'foreB', 9: 'handA', 10: 'handB'} if chef else {1: 'head', 2: 'body', 3: 'body', 4: 'body'}
        parts = {}
        for lv in sorted(set(kinds.values()), key=lambda s: s):
            ids = [k for k, v in kinds.items() if v == lv]
            pm = np.isin(flab, ids)
            if pm.sum() < 30:
                continue
            bpm = np.isin(blab, ids)
            # upper arm and forearm overlap a little at the elbow so no gap opens when the elbow bends
            ov = int(0.025 * (info['bot'] - info['top']))
            # (joint key in 'elbows': 3/4 the elbow, 7/8 the wrist)
            for kk, other, below, j in ((3, 7, True, 3), (4, 8, True, 4), (7, 3, False, 3), (8, 4, False, 4),
                                        (7, 9, True, 7), (8, 10, True, 8), (9, 7, False, 7), (10, 8, False, 8)):
                if ids == [kk]:
                    for L, inf_ in ((flab, info), (blab, binfo)):
                        el = inf_['elbows'].get(j)
                        if el is None:
                            continue
                        rows = np.arange(L.shape[0])[:, None]
                        extra = (L == other) & ((rows < el + ov) if below else (rows >= el - ov))
                        if L is flab:
                            pm = pm | extra
                        else:
                            bpm = bpm | extra
            depth_k = {'head': 0.95, 'body': 0.72, 'armA': 1.0, 'armB': 1.0, 'legA': 0.95, 'legB': 0.95, 'foreA': 1.0, 'foreB': 1.0, 'handA': 1.0, 'handB': 1.0}[lv]
            v2, faces = inflate(pm, step, depth_k)
            vl, fl, side = build_parts(v2, faces)
            # the back view part fitted onto the front part
            fy, fx = np.where(pm)
            by_, bx_ = np.where(bpm) if bpm.sum() > 30 else (fy, fx)
            fbx = (fx.min(), fy.min(), fx.max() + 1, fy.max() + 1)
            bbx = (bx_.min(), by_.min(), bx_.max() + 1, by_.max() + 1)
            def uv_front(x, y):
                return (x / AW, 1 - y / AH)

            def uv_back(x, y):
                u = bbx[0] + (x - fbx[0]) * (bbx[2] - bbx[0]) / max(1, fbx[2] - fbx[0])
                v = bbx[1] + (y - fbx[1]) * (bbx[3] - bbx[1]) / max(1, fbx[3] - fbx[1])
                return ((Wf + u) / AW, 1 - v / AH)
            pos = [((x - Wf / 2) * px, d * px, (info['bot'] - y) * px) for x, y, d in vl]
            # a picture position for every corner of every face: front faces from the front view, back from the back
            nf = len(fl) // 2
            fuv = [[uv_front(vl[k][0], vl[k][1]) if fi < nf else uv_back(vl[k][0], vl[k][1]) for k in f] for fi, f in enumerate(fl)]
            parts[lv] = dict(pos=pos, faces=fl, fuv=fuv)
        # joints, in metres
        def mx(x):
            return (x - Wf / 2) * px

        def mz(y):
            return (info['bot'] - y) * px
        piv = {'head': (0, 0, mz(info['neck'] + 2)), 'body': (0, 0, 0)}
        if chef:
            hip = info['crotch'] if info['crotch'] else info['top'] + 0.55 * (info['bot'] - info['top'])
            hip_y = hip - 0.06 * (info['bot'] - info['top'])
            piv['body'] = (0, 0, mz(hip_y))
            for k, lv in ((3, 'armA'), (4, 'armB')):
                ys_, xs_ = np.where(flab == k)
                if len(xs_):
                    top = ys_.min()
                    inner = xs_[ys_ < top + 6].max() if lv == 'armA' else xs_[ys_ < top + 6].min()
                    piv[lv] = (mx(inner), 0, mz(top + 0.02 * (info['bot'] - info['top'])))
            for k, lv, j in ((7, 'foreA', 3), (8, 'foreB', 4), (9, 'handA', 7), (10, 'handB', 8)):
                el = info['elbows'].get(j)
                ys_, xs_ = np.where(flab == k)
                if len(xs_) and el is not None:
                    row = xs_[ys_ < el + 4]
                    piv[lv] = (mx(row.mean() if len(row) else xs_.mean()), 0, mz(el))
            for k, lv in ((5, 'legA'), (6, 'legB')):
                ys_, xs_ = np.where(flab == k)
                if len(xs_):
                    piv[lv] = (mx(xs_.mean()), 0, mz(hip_y))
        h_px = AH
        scale = tex_h / h_px
        tex = Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8)).resize((max(8, int(AW * scale)), tex_h), Image.LANCZOS)
        tex.save(os.path.join(outdir, f'{name}.jpg'), quality=90)
        Image.fromarray((np.where(fm, flab * 40, 0)).astype(np.uint8)).save(os.path.join(outdir, f'{name}_parts.png'))
        json.dump(dict(name=name, parts=parts, pivots=piv, info={k: (v if not isinstance(v, np.integer) else int(v)) for k, v in info.items()}),
                  open(os.path.join(outdir, f'{name}.json'), 'w'))
        print(name, 'parts', {k: (len(v['pos']), len(v['faces'])) for k, v in parts.items()}, 'neck', info['neck'], 'crotch', info['crotch'], 'chest', info['chest'], 'step', step)


if __name__ == '__main__':
    main()
