"""Cut a ChatGPT icon sheet (a grid on magenta) into transparent icons.
usage: python3 tools/art/cut_icons.py art/sheets/icons_sublime.png src/assets/icons [sheet]
sheet: sublime (5x4, default), stores (5x4), meals (4x3). Icons are written as .webp."""
import sys, os
import numpy as np
from scipy import ndimage
from PIL import Image

NAMES = ['roll', 'lettuce', 'tomato', 'cheese', 'ham',
         'lettuce_chopped', 'tomato_sliced', 'cheese_sliced', 'chicken_raw', 'chicken_cooked',
         'sub_hamcheese', 'sub_veggie', 'sub_chicken', 'sub_club', 'burnt',
         'plate', 'plate_dirty', 'coin', 'star', 'mascot']

SHEETS = {
    'sublime': (5, 4, NAMES),
    'stores': (5, 4, ['bun', 'patty_raw', 'patty_cooked', 'potato', 'chips_raw',
                      'fries', 'cup', 'shake', 'drum_raw', 'drum_breaded',
                      'drum_cooked', 'wings_raw', 'wings_breaded', 'wings_cooked', 'cabbage',
                      'slaw', 'dough', 'biscuit', 'car', 'bag']),
    'meals': (4, 3, ['burger_classic', 'burger_moon', 'burger_fries', 'fries_shake',
                     'burger_meal', 'hen_drumchips', 'hen_wingslaw', 'hen_wingbiscuit',
                     'hen_farmhouse', 'hen_bucket', 'mascot_rocket', 'mascot_hen']),
}


def key(img):
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # magenta-ness: red and blue high, green low
    m = np.minimum(r, b) - g
    alpha = np.clip(1.0 - (m - 60) / 110.0, 0, 1)    # m>=170 -> 0, m<=60 -> 1
    # despill: pull red/blue down towards green where there is magenta tint
    spill = np.clip(m / 255.0, 0, 1) * (1 - alpha * 0.5)
    lim = np.maximum(g, (r + b) / 2 * (1 - spill))
    r2 = np.minimum(r, lim + (r - lim) * alpha); b2 = np.minimum(b, lim + (b - lim) * alpha)
    out = np.dstack([r2, g, b2, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')

src, dst = sys.argv[1], sys.argv[2]
cols, rows, names = SHEETS[sys.argv[3] if len(sys.argv) > 3 else 'sublime']
os.makedirs(dst, exist_ok=True)
im = Image.open(src)
W, H = im.size
cw, ch = W / cols, H / rows
for i, name in enumerate(names):
    cx, cy = i % cols, i // cols
    cell = im.crop((int(cx * cw), int(cy * ch), int((cx + 1) * cw), int((cy + 1) * ch)))
    k = key(cell)
    # clear a thin margin round the cell: slivers of the neighbours and the seams of a stitched sheet
    a = np.asarray(k).copy(); m = 6
    a[:m, :, 3] = 0; a[-m:, :, 3] = 0; a[:, :m, 3] = 0; a[:, -m:, 3] = 0
    k = Image.fromarray(a, 'RGBA')
    # keep only the main object: drop slivers of the neighbouring cells
    a = np.asarray(k).copy()
    lab, n = ndimage.label(a[..., 3] > 40)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        keep = [i + 1 for i, s_ in enumerate(sizes) if s_ >= 0.08 * sizes.max()]
        mask = ndimage.binary_dilation(np.isin(lab, keep), iterations=3)
        a[..., 3] = np.where(mask, a[..., 3], 0)
        k = Image.fromarray(a, 'RGBA')
    bbox = k.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    k = k.crop(bbox)
    s = 240 / max(k.size)
    k = k.resize((max(1, round(k.size[0] * s)), max(1, round(k.size[1] * s))), Image.LANCZOS)
    out = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    out.paste(k, ((256 - k.size[0]) // 2, (256 - k.size[1]) // 2))
    out.save(os.path.join(dst, name + '.webp'), quality=88, method=6)
print('cut', len(names))
