"""Tiles for the customer side of the front counters (one counter = 4 x 3 tiles), one per job.
Run: python3 tools/art/front_tiles.py -> src/assets/tex/front_<job>.jpg"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
JOBS = {'sublime': '#8cd12e', 'rocket': '#3cc2bc', 'hen': '#d8312e'}


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


for job, hexc in JOBS.items():
    c = rgb(hexc)
    W, H, cols, rows, g = 512, 384, 4, 3, 10
    im = Image.new('RGB', (W, H), (243, 241, 230))
    d = ImageDraw.Draw(im)
    tw, th = W / cols, H / rows
    for r in range(rows):
        for k in range(cols):
            x0, y0 = k * tw + g / 2, r * th + g / 2
            x1, y1 = x0 + tw - g, y0 + th - g
            # a glazed tile: darker edge, lighter middle, a soft shine in the top corner
            d.rounded_rectangle((x0, y0, x1, y1), 10, fill=mix(c, (0, 0, 0), 0.18))
            d.rounded_rectangle((x0 + 4, y0 + 4, x1 - 4, y1 - 5), 9, fill=c)
            d.rounded_rectangle((x0 + 10, y0 + 9, x0 + (x1 - x0) * 0.55, y0 + 20), 6, fill=mix(c, (255, 255, 255), 0.45))
    im = im.filter(ImageFilter.GaussianBlur(0.8))
    im.save(os.path.join(ROOT, f'src/assets/tex/front_{job}.jpg'), quality=88)
    print('wrote', job)
