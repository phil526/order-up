"""Make a GLB smaller for the single-file build (5 Dec 2026, room for 9 chefs under 16 MB).
- skinned positions become 16-bit whole numbers (KHR_mesh_quantization); the scale and offset go into
  the skin's inverse bind matrices, so the skinned result is unchanged (the trick gltfpack uses)
- JPEG/PNG textures become WebP (EXT_texture_webp, read by three.js's GLTFLoader), optionally smaller
python3 tools/art/glb_squeeze.py in.glb [out.glb] [--tex 768] [--q 82]"""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def opt(k, d):
    a = sys.argv
    return type(d)(a[a.index(k) + 1]) if k in a else d


def main():
    files = [a for i, a in enumerate(sys.argv[1:], 1) if not a.startswith('--') and not sys.argv[i - 1].startswith('--')]
    src, dst = files[0], (files[1] if len(files) > 1 else files[0])
    TEX, Q = opt('--tex', 0), opt('--q', 82)
    b = open(src, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', b[off:off + 4])[0]
    bin_ = b[off + 8:off + 8 + bl]
    views = [bytes(bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in j['bufferViews']]

    def read(ai):
        a = j['accessors'][ai]
        bv = j['bufferViews'][a['bufferView']]
        t, c = CT[a['componentType']], NC[a['type']]
        assert not bv.get('byteStride') or bv['byteStride'] == np.dtype(t).itemsize * c
        return np.frombuffer(views[a['bufferView']], t, a['count'] * c, a.get('byteOffset', 0)).reshape(a['count'], c)

    def put(ai, data, stride=None):
        a = j['accessors'][ai]
        v = {'buffer': 0, 'byteLength': len(data)}
        if stride:
            v['byteStride'] = stride
        j['bufferViews'].append(v)
        views.append(data)
        a['bufferView'] = len(j['bufferViews']) - 1
        a['byteOffset'] = 0

    saved = 0
    # --- skinned positions -> int16
    skin_of = {}
    for n in j['nodes']:
        if 'mesh' in n and 'skin' in n:
            skin_of.setdefault(n['skin'], []).append(n['mesh'])
    for si, meshes in skin_of.items():
        if len(meshes) != 1:
            continue
        acc = [p['attributes']['POSITION'] for p in j['meshes'][meshes[0]]['primitives']]
        if any(j['accessors'][a]['componentType'] != 5126 for a in acc):
            continue
        pts = np.concatenate([read(a) for a in acc])
        lo, hi = pts.min(0), pts.max(0)
        o = (lo + hi) / 2
        s = float((hi - lo).max() / 2 / 32767) or 1.0
        for a in acc:
            p = read(a)
            q = np.clip(np.round((p - o) / s), -32767, 32767).astype(np.int16)
            out = np.zeros((len(q), 4), np.int16)
            out[:, :3] = q
            saved += p.nbytes - out.nbytes
            put(a, out.tobytes(), 8)
            A = j['accessors'][a]
            A['componentType'] = 5122
            A['min'] = q.min(0).astype(int).tolist()
            A['max'] = q.max(0).astype(int).tolist()
        M = np.array([[s, 0, 0, o[0]], [0, s, 0, o[1]], [0, 0, s, o[2]], [0, 0, 0, 1]], np.float64)
        ia = j['skins'][si]['inverseBindMatrices']
        ibm = read(ia).astype(np.float64).reshape(-1, 4, 4).transpose(0, 2, 1)   # column-major -> rows
        new = (ibm @ M).transpose(0, 2, 1).reshape(-1, 16).astype(np.float32)
        put(ia, new.tobytes())
    # --- textures -> WebP
    webp = False
    for im in j.get('images', []):
        if im.get('mimeType') not in ('image/jpeg', 'image/png'):
            continue
        old = views[im['bufferView']]
        pic = Image.open(io.BytesIO(old))
        alpha = pic.mode in ('RGBA', 'LA') or 'transparency' in pic.info
        pic = pic.convert('RGBA' if alpha else 'RGB')
        if TEX and max(pic.size) > TEX:
            k = TEX / max(pic.size)
            pic = pic.resize((max(1, round(pic.width * k)), max(1, round(pic.height * k))), Image.LANCZOS)
        out = io.BytesIO()
        pic.save(out, 'WEBP', quality=Q, method=6)
        data = out.getvalue()
        saved += len(old) - len(data)
        j['bufferViews'].append({'buffer': 0, 'byteLength': len(data)})
        views.append(data)
        im['bufferView'] = len(j['bufferViews']) - 1
        im['mimeType'] = 'image/webp'
        webp = True
    if webp:
        for t in j.get('textures', []):
            if 'source' in t and j['images'][t['source']]['mimeType'] == 'image/webp':
                t.setdefault('extensions', {})['EXT_texture_webp'] = {'source': t.pop('source')}
    for ext, on in (('KHR_mesh_quantization', bool(skin_of)), ('EXT_texture_webp', webp)):
        if on:
            for key in ('extensionsUsed', 'extensionsRequired'):
                lst = j.setdefault(key, [])
                if ext not in lst:
                    lst.append(ext)
    # --- repack only the views still in use
    used = sorted({a['bufferView'] for a in j['accessors'] if 'bufferView' in a} | {i['bufferView'] for i in j.get('images', []) if 'bufferView' in i})
    remap = {}
    blob = bytearray()
    new_views = []
    for vi in used:
        while len(blob) % 4:
            blob.append(0)
        v = dict(j['bufferViews'][vi])
        v['byteOffset'] = len(blob)
        v['byteLength'] = len(views[vi])
        remap[vi] = len(new_views)
        new_views.append(v)
        blob += views[vi]
    while len(blob) % 4:
        blob.append(0)
    for a in j['accessors']:
        if 'bufferView' in a:
            a['bufferView'] = remap[a['bufferView']]
    for im in j.get('images', []):
        if 'bufferView' in im:
            im['bufferView'] = remap[im['bufferView']]
    j['bufferViews'] = new_views
    j['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    print(f'{dst}: {len(b) // 1024} -> {total // 1024} KB (saved {saved // 1024} KB)')


if __name__ == '__main__':
    main()
