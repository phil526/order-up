// Fewer triangles without smearing the picture (30 Nov 2026).
// Blender's Decimate collapsed edges across UV seams, which dragged the face and arm pictures out of shape.
// meshoptimizer's simplifier keeps seams (vertices split by UV or normal) in place, so the texture stays put.
// Also stores normals as signed bytes (KHR_mesh_quantization, read by three.js's GLTFLoader).
// node tools/art/glb_simplify.mjs in.glb [out.glb] [--ratio 0.6] [--error 0.004]
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? Number(args[i + 1]) : d; };
const files = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const src = files[0], dst = files[1] ?? src;
const RATIO = opt('--ratio', 0.6), ERR = opt('--error', 0.004);

const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

const b = readFileSync(src);
const jl = b.readUInt32LE(12);
const j = JSON.parse(b.subarray(20, 20 + jl).toString());
const off = 20 + jl, bl = b.readUInt32LE(off);
const bin = b.subarray(off + 8, off + 8 + bl);
const views = j.bufferViews.map(v => Buffer.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)));

/** a typed copy of an accessor's elements (tightly packed) */
function read(ai) {
  const a = j.accessors[ai], T = CT[a.componentType], c = NC[a.type];
  const v = j.bufferViews[a.bufferView], raw = views[a.bufferView];
  const es = T.BYTES_PER_ELEMENT * c, stride = v.byteStride ?? es;
  const out = new T(a.count * c), src = new Uint8Array(raw.buffer, raw.byteOffset, raw.length);
  const ob = new Uint8Array(out.buffer);
  for (let i = 0; i < a.count; i++) ob.set(src.subarray((a.byteOffset ?? 0) + i * stride, (a.byteOffset ?? 0) + i * stride + es), i * es);
  return out;
}
/** point an accessor at its own new bufferView holding `data` */
function write(ai, data, extra = {}) {
  const a = j.accessors[ai];
  j.bufferViews.push({ buffer: 0, byteLength: data.byteLength, ...extra });
  views.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  a.bufferView = j.bufferViews.length - 1; a.byteOffset = 0;
}

await MeshoptSimplifier.ready;
let before = 0, after = 0, quant = false;
const done = new Set();
for (const m of j.meshes) for (const p of m.primitives) {
  if (p.indices == null || (p.mode ?? 4) !== 4) continue;
  const idx = new Uint32Array(read(p.indices));
  const pos = read(p.attributes.POSITION);
  const target = Math.floor(idx.length * RATIO / 3) * 3;
  const [ni] = MeshoptSimplifier.simplify(idx, pos, 3, target, ERR);
  before += idx.length / 3; after += ni.length / 3;
  // keep only the vertices still used, in first-use order
  const map = new Int32Array(pos.length / 3).fill(-1); let n = 0;
  const out = new Uint32Array(ni.length);
  for (let i = 0; i < ni.length; i++) { if (map[ni[i]] < 0) map[ni[i]] = n++; out[i] = map[ni[i]]; }
  for (const [k, ai] of Object.entries(p.attributes)) {
    if (done.has(ai)) throw new Error('shared accessor ' + ai);
    done.add(ai);
    const a = j.accessors[ai], c = NC[a.type], old = read(ai);
    const T = CT[a.componentType], data = new T(n * c);
    for (let v = 0; v < map.length; v++) if (map[v] >= 0) for (let e = 0; e < c; e++) data[map[v] * c + e] = old[v * c + e];
    a.count = n;
    if (k === 'NORMAL' && a.componentType === 5126) {
      const q = new Int8Array(n * 4);
      for (let v = 0; v < n; v++) for (let e = 0; e < 3; e++) q[v * 4 + e] = Math.round(Math.max(-1, Math.min(1, data[v * 3 + e])) * 127);
      a.componentType = 5120; a.normalized = true; delete a.min; delete a.max;
      write(ai, q, { byteStride: 4, target: 34962 });
      quant = true;
    } else {
      if (k === 'POSITION') { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let v = 0; v < n; v++) for (let e = 0; e < 3; e++) { mn[e] = Math.min(mn[e], data[v * 3 + e]); mx[e] = Math.max(mx[e], data[v * 3 + e]); } a.min = mn; a.max = mx; }
      write(ai, data, { target: 34962 });
    }
  }
  const ia = j.accessors[p.indices];
  const small = n < 65536;
  ia.componentType = small ? 5123 : 5125; ia.count = out.length; delete ia.min; delete ia.max;
  write(p.indices, small ? new Uint16Array(out) : out, { target: 34963 });
}
if (quant) {
  j.extensionsUsed = [...new Set([...(j.extensionsUsed ?? []), 'KHR_mesh_quantization'])];
  j.extensionsRequired = [...new Set([...(j.extensionsRequired ?? []), 'KHR_mesh_quantization'])];
}
// drop bufferViews nobody points at any more, then pack
const used = new Set([...j.accessors.map(a => a.bufferView), ...(j.images ?? []).map(i => i.bufferView)].filter(x => x != null));
const keep = j.bufferViews.map((_, i) => used.has(i));
const newIdx = []; let k = 0; keep.forEach((u, i) => { newIdx[i] = u ? k++ : -1; });
for (const a of j.accessors) if (a.bufferView != null) a.bufferView = newIdx[a.bufferView];
for (const im of j.images ?? []) if (im.bufferView != null) im.bufferView = newIdx[im.bufferView];
const bvs = [], chunks = []; let len = 0;
j.bufferViews.forEach((v, i) => {
  if (!keep[i]) return;
  const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; }
  v.byteOffset = len; v.byteLength = views[i].length; chunks.push(views[i]); len += views[i].length; bvs.push(v);
});
const pad = (4 - (len % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); len += pad; }
j.bufferViews = bvs; j.buffers[0].byteLength = len;
let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + len, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.write('JSON', 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(len, 0); bh.write('BIN\0', 4, 'binary');
writeFileSync(dst, Buffer.concat([head, jh, js, bh, ...chunks]));
console.log(`${dst}: ${before} -> ${after} triangles, ${Math.round((20 + js.length + 8 + len) / 1024)} KB`);
