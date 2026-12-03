// Loading the Blender-built models (assets/models/*.glb).
// The build inlines each model as base64 text. Models are decoded here and parsed from memory,
// never fetched: a published page is not allowed to fetch data: URLs.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
// The models are packed with meshoptimizer (scripts/pack-models.sh); this unpacks them.
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function decode(dataUrl: string): ArrayBuffer {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

const cache = new Map<string, Promise<GLTF>>();
export function loadGLB(dataUrl: string): Promise<GLTF> {
  let p = cache.get(dataUrl);
  if (!p) cache.set(dataUrl, p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(decode(dataUrl), ''));
  return p;
}

/**
 * One object of a model as a single geometry with its material colours baked into vertex
 * colours, so it can share the game's toy-plastic material and be drawn instanced.
 */
export function bakedGeometry(gltf: GLTF, name: string): THREE.BufferGeometry {
  const root = gltf.scene.getObjectByName(name);
  if (!root) throw new Error(`model has no object called ${name}`);
  gltf.scene.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    const c = (mesh.material as THREE.MeshStandardMaterial).color;
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b; }
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  });
  const merged = mergeGeometries(parts, false)!;
  parts.forEach(p => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}

/** A model part that turns about its own origin: the baked geometry measured from that origin, and where the origin sits. */
export function pivotGeometry(gltf: GLTF, name: string): { geometry: THREE.BufferGeometry; pivot: THREE.Vector3 } {
  const geometry = bakedGeometry(gltf, name);
  const pivot = gltf.scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  geometry.translate(-pivot.x, -pivot.y, -pivot.z);
  geometry.computeBoundingSphere();
  return { geometry, pivot };
}
