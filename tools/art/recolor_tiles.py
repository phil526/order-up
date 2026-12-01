"""Per-job copies of the painted floor tiles: the lime squares of src/assets/tex/tiles.jpg recoloured.
Run: python3 tools/art/recolor_tiles.py  -> src/assets/tex/tiles_<name>.jpg"""
import colorsys
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'src/assets/tex/tiles.jpg')
OUT = {
    'rocket': '#3cc2bc',      # kitchen floor, teal and cream
    'hen': '#c9733e',         # kitchen floor, terracotta and cream
    'shop_sublime': '#e39a68',  # customer floor, warm clay and cream
    'shop_rocket': '#e8574a',   # customer floor, diner red and cream
}


def main():
    im = Image.open(SRC).convert('RGB')
    px = im.load()
    w, h = im.size
    # the average colour of the lime squares, to scale from
    acc = [0, 0, 0, 0]
    for y in range(0, h, 4):
        for x in range(0, w, 4):
            r, g, b = [c / 255 for c in px[x, y]]
            hh, s, v = colorsys.rgb_to_hsv(r, g, b)
            if s > 0.35 and 0.12 < hh < 0.35:
                acc[0] += hh; acc[1] += s; acc[2] += v; acc[3] += 1
    mh, ms, mv = acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3]
    for name, hexc in OUT.items():
        tr, tg, tb = [int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        th, ts, tv = colorsys.rgb_to_hsv(tr, tg, tb)
        out = im.copy()
        op = out.load()
        for y in range(h):
            for x in range(w):
                r, g, b = [c / 255 for c in px[x, y]]
                hh, s, v = colorsys.rgb_to_hsv(r, g, b)
                if s > 0.25 and 0.1 < hh < 0.38:
                    nh = (th + (hh - mh)) % 1
                    ns = min(1, s / ms * ts)
                    nv = min(1, v / mv * tv)
                    op[x, y] = tuple(int(c * 255 + 0.5) for c in colorsys.hsv_to_rgb(nh, ns, nv))
        out.save(os.path.join(ROOT, f'src/assets/tex/tiles_{name}.jpg'), quality=88)
        print('wrote', name)


main()
