"""Shrink a GLB without any extension: skin weights become normalized bytes and UVs normalized
16-bit numbers (both allowed by core glTF 2.0, read by three.js as-is).
python3 tools/art/glb_pack.py in.glb [out.glb]"""
import json
import struct
import sys

import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def main():
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else src
    b = open(src, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', b[off:off + 4])[0]
    bin_ = b[off + 8:off + 8 + bl]
    views = [bytes(bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in j['bufferViews']]
    kind = {}
    for m in j['meshes']:
        for p in m['primitives']:
            for k, a in p['attributes'].items():
                kind[a] = k
    saved = 0
    for ai, acc in enumerate(j['accessors']):
        k = kind.get(ai)
        if k not in ('WEIGHTS_0', 'TEXCOORD_0') or acc['componentType'] != 5126:
            continue
        bv = j['bufferViews'][acc['bufferView']]
        if bv.get('byteStride'):
            continue
        n, c = acc['count'], NC[acc['type']]
        start = acc.get('byteOffset', 0)
        data = np.frombuffer(views[acc['bufferView']], np.float32, n * c, start).reshape(n, c)
        if k == 'WEIGHTS_0':
            q = np.round(data * 255).astype(np.int32)
            # keep each vertex's weights summing to exactly 255
            q[np.arange(n), q.argmax(1)] += 255 - q.sum(1)
            new = np.clip(q, 0, 255).astype(np.uint8)
            acc['componentType'] = 5121
        else:
            if data.min() < 0 or data.max() > 1:
                continue
            new = np.round(data * 65535).astype(np.uint16)
            acc['componentType'] = 5123
        acc['normalized'] = True
        acc.pop('min', None); acc.pop('max', None)
        acc['byteOffset'] = 0
        saved += len(views[acc['bufferView']]) - new.nbytes
        views[acc['bufferView']] = new.tobytes()
    out = b''
    for v, raw in zip(j['bufferViews'], views):
        out += b'\0' * (-len(out) % 4)
        v['byteOffset'] = len(out)
        v['byteLength'] = len(raw)
        out += raw
    out += b'\0' * (-len(out) % 4)
    j['buffers'][0]['byteLength'] = len(out)
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(out), b'BIN\0')); f.write(out)
    print(f'{dst}: {total // 1024} KB (saved {saved // 1024} KB)')


if __name__ == '__main__':
    main()
