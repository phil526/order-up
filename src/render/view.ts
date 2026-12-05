// The 3D kitchen: Blender models (assets/models), the chefs, customers, food and little effects.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadGLB } from './glb';
import kitchenUrl from '../../assets/models/kitchen_sublime.glb';
import foodUrl from '../../assets/models/food.glb';
import chefUrl from '../../assets/models/chef3d.glb';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import custUrl from '../../assets/models/customers.glb';
// the first, blockier customers: only used for anyone not yet rebuilt from a ChatGPT turnaround
import streetUrl from '../../assets/models/street.glb';
import deliveryUrl from '../../assets/models/delivery.glb';
import storesUrl from '../../assets/models/stores.glb';
import shopUrl from '../../assets/models/shop.glb';
// soft shadows baked per kitchen layout (tools/blender/bake.py --level <id>)
const AO = import.meta.glob('../assets/bake/*/*.png', { eager: true, import: 'default' }) as Record<string, string>;
const aoUrl = (level: string, side: string) => AO[`../assets/bake/${level}/ao_${side}.png`] ?? AO[`../assets/bake/sublime/ao_${side}.png`];
import texWorktopUrl from '../assets/tex/worktop.jpg';
import texTilesUrl from '../assets/tex/tiles.jpg';
import texPlasterUrl from '../assets/tex/plaster.jpg';
import texPlanksUrl from '../assets/tex/planks.jpg';
import texTilesRocketUrl from '../assets/tex/tiles_rocket.jpg';
import texTilesHenUrl from '../assets/tex/tiles_hen.jpg';
import texShopSublimeUrl from '../assets/tex/tiles_shop_sublime.jpg';
import texShopRocketUrl from '../assets/tex/tiles_shop_rocket.jpg';
import texFrontSublimeUrl from '../assets/tex/front_sublime.jpg';
import texFrontRocketUrl from '../assets/tex/front_rocket.jpg';
import texFrontHenUrl from '../assets/tex/front_hen.jpg';
/** glazed tiles on the customer side of the front counters */
const FRONT_TEX: Record<string, string> = { sublime: texFrontSublimeUrl, rocket: texFrontRocketUrl, hen: texFrontHenUrl };
/** each job's kitchen floor tiles and the floor out front where customers queue */
const FLOOR_TEX: Record<string, { kitchen: string; shop: string; shopSize: number }> = {
  sublime: { kitchen: texTilesUrl, shop: texShopSublimeUrl, shopSize: 3.2 },
  rocket: { kitchen: texTilesRocketUrl, shop: texShopRocketUrl, shopSize: 3.2 },
  hen: { kitchen: texTilesHenUrl, shop: texPlanksUrl, shopSize: 1.5 },
};
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GD, GW, KEY_ICON, LEVEL, Kind, RECIPES, REGULARS, SHIFTS, tileX, tileZ, toCol, toRow, ingIcon, jobOf } from '../level';
import type { Chef, Game, GameEvent, Item, Ticket, Tile } from '../sim';
import { ICONS, LOGO_SUBLIME } from '../ui/icons';

/**
 * Each job's colours: the shared Sub-Lime counters, walls, floor and street props recoloured by material
 * name (OU_MAT_<name> in the Blender files). Sub-Lime keeps the colours it was modelled in.
 */
const THEMES: Record<string, Record<string, string>> = {
  rocket: {
    FloorLime: '#3cc2bc', FloorWhite: '#fff4dc', Lime: '#ff8a2a', LimePanel: '#24497f', Sunny: '#ff6a5a', WallWhite: '#fff1d6',
    AwnLime: '#ff6a5a', SignLime: '#ff8a2a', Iron: '#24497f', Soap: '#ff9ab8', PlanterWood: '#24497f', Shrub2: '#7fd8e8', Flower: '#ffd23a', StoneLine: '#cfc3ad',
  },
  hen: {
    FloorLime: '#c9733e', FloorWhite: '#fbe9c8', Lime: '#d8312e', LimePanel: '#9a5a30', Sunny: '#e9a320', WallWhite: '#fff3d6',
    AwnLime: '#d8312e', SignLime: '#d8312e', Iron: '#7a4a26', Soap: '#ffd23a', Frame: '#a8683a',
  },
};
/** which Blender model stands on a tile */
function stationPart(t: Tile): string {
  if (t.type === 'crate') {
    const k = t.kind!;
    return k === 'roll' ? 'OU_St_Bread' : k === 'potato' ? 'OU_St_Sack' : k === 'cup' ? 'OU_St_Cups' : k === 'lettuce' || k === 'tomato' || k === 'bun' || k === 'cabbage' ? 'OU_St_Crate' : 'OU_St_Tub';
  }
  if (t.type === 'board') return t.variant === 'flour' ? 'OU_St_Flour' : 'OU_St_Board';
  if (t.type === 'oven') return ({ grill: 'OU_St_Grill', fryer: 'OU_St_Fryer', shake: 'OU_St_Shake' } as Record<string, string>)[t.variant] ?? 'OU_St_Oven';
  if (t.type === 'serve') return t.variant === 'hatch' ? 'OU_St_Hatch' : 'OU_St_Serve';
  return ({ sink: 'OU_St_Sink', rack: 'OU_St_Rack', return: 'OU_St_Return', bin: 'OU_St_Bin' } as Record<string, string>)[t.type] ?? 'OU_St_Counter';
}

export const PLAYER_COLORS = ['#ff4b4b', '#3aa0ff', '#ffc93a', '#4fdc6a'];

export interface Look { gender: 'M' | 'F'; skin: string; hair: string; name: string }
export const FRIENDS: Look[] = [   // helpers join in this order (the first four make a mixed team)
  { gender: 'F', skin: '#8d5a3b', hair: '#1e1410', name: 'Jo' },
  { gender: 'M', skin: '#6b4430', hair: '#161010', name: 'Theo' },
  { gender: 'F', skin: '#d9a27c', hair: '#3a2416', name: 'Priya' },
  { gender: 'M', skin: '#f1cfae', hair: '#14110f', name: 'Kenji' },
  { gender: 'M', skin: '#f6d0b4', hair: '#c8642a', name: 'Alex' },
  { gender: 'F', skin: '#f4d6be', hair: '#121010', name: 'Mei' },
  { gender: 'M', skin: '#b07650', hair: '#21160f', name: 'Arjun' },
];
export function samLook(gender: 'M' | 'F'): Look { return { gender, skin: '#f2c29b', hair: '#6b3a1f', name: 'Sam' }; }

const H = 0.6;          // counter height
type ChefRig = { model: THREE.Object3D; hips: THREE.Object3D; hipsRest: THREE.Vector3; hipsParentInv: THREE.Quaternion; hipsScale: number; hipY: number; joints: Record<string, { bone: THREE.Object3D; rest: THREE.Quaternion; w: THREE.Quaternion; wi: THREE.Quaternion; extra: THREE.Euler } | null> };
/** customer models in customers.glb (tools/blender/people.py CUSTOMERS), by Ticket.customer */
const CUSTOMER_LOOKS = ['hoodie', 'student', 'cap', 'granny', 'builder', 'office', 'dino', 'skater', 'postie', 'nurse', 'cyclist', 'business', 'grandad', 'painter', 'footie', 'goth', 'raincoat', 'rider'];
const FOOD_SCALE = 1.35;
const CHEF_SCALE = 1.15;
const OUTLINES = false;

const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
function tex(url: string): THREE.Texture {
  let t = texCache.get(url);
  if (!t) { t = texLoader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(url, t); }
  return t;
}
const iconTex = (name: string) => tex(ICONS[name]);

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/**
 * Painted textures (ChatGPT, tools: src/assets/tex): laid on in world space, so the models need no UVs.
 * Each face takes the picture from the side it faces (top, front or side); `size` is metres per repeat
 * and `origin` lines the floor checks up with the grid.
 */
/** swap the picture on a painted material (the job's floor tiles) */
function repaint(mat: THREE.MeshStandardMaterial, url: string) {
  const u = mat.userData.paintU as { value: THREE.Texture } | undefined;
  if (!u || u.value.userData.url === url) return;
  const t = tex(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.userData.url = url;
  u.value = t;
}
function paint(mat: THREE.MeshStandardMaterial, url: string, size: number, origin = new THREE.Vector2(0, 0)) {
  if (mat.userData.painted) return;
  mat.userData.painted = true;
  const t = tex(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  mat.color.set('#ffffff');
  t.userData.url = url;
  const u = { value: t }, us = { value: 1 / size };
  mat.userData.paintU = u; mat.userData.paintS = us;
  mat.onBeforeCompile = sh => {
    sh.uniforms.paintMap = u;
    sh.uniforms.paintScale = us;
    sh.uniforms.paintOrigin = { value: origin };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintPos;\nvarying vec3 vPaintNrm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPaintPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvPaintNrm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D paintMap;\nuniform float paintScale;\nuniform vec2 paintOrigin;\nvarying vec3 vPaintPos;\nvarying vec3 vPaintNrm;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 pn = abs(normalize(vPaintNrm));
          vec3 wp = vPaintPos;
          vec4 top = texture2D(paintMap, vec2(wp.x - paintOrigin.x, -(wp.z - paintOrigin.y)) * paintScale);
          vec4 front = texture2D(paintMap, vec2(wp.x, wp.y) * paintScale);
          vec4 side = texture2D(paintMap, vec2(wp.z, wp.y) * paintScale);
          vec3 w = pow(pn, vec3(4.0)); w /= (w.x + w.y + w.z);
          diffuseColor.rgb *= (side.rgb * w.x + top.rgb * w.y + front.rgb * w.z);
        }`);
  };
  mat.customProgramCacheKey = () => 'ou-paint';
  mat.needsUpdate = true;
}

interface ChefView { set?: string; hipY?: number; rig?: ChefRig; root: THREE.Group; body: THREE.Object3D; head: THREE.Object3D; visor: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; foreL: THREE.Object3D; foreR: THREE.Object3D; handL: THREE.Object3D; handR: THREE.Object3D; openL: THREE.Object3D; openR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; ring: THREE.Mesh; hold: THREE.Group; holdKey: string; base: Record<string, THREE.Euler>; chop: number; squash: number; hop: number; bump: number; step: number; cheer: number; label: THREE.Sprite; word: string; face: FaceView }
interface FaceView { group: THREE.Group; eyes: THREE.Object3D; browL: THREE.Object3D; browR: THREE.Object3D; mouths: Record<string, THREE.Object3D>; blink: number; nextBlink: number; expr: string; browY: number }
interface CustView { car?: THREE.Object3D; root: THREE.Group; head: THREE.Object3D; bubble: THREE.Sprite; x: number; z: number; state: string; t: number; ticket: number; seed: number; leaving: number; mood: number; icon: string; puffT: number; inQ?: boolean }
interface Walker { root: THREE.Group; x: number; z: number; dir: number; speed: number; seed: number; path: [number, number][]; wait: number }
interface Particle { obj: THREE.Object3D; vx: number; vy: number; vz: number; life: number; max: number; spin: number; grow: number; fade: boolean; gravity: number; shared?: boolean; peak?: number; twinkle?: number; floor?: number }

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 120);
  private kitchen!: GLTF; private food!: GLTF; private chefM!: GLTF; private cust!: GLTF; private street!: GLTF; private delivery!: GLTF; private stores!: GLTF; private shop!: GLTF;
  /** the job whose colours the shared models are wearing */
  private themed = 'sublime';
  private stockTags = new Map<Tile, { tag: THREE.Sprite; shown: number }>();
  private ovenNow = new Map<Tile, THREE.Sprite>();
  private van: { obj: THREE.Object3D; t: number; z: number } | null = null;
  private stations = new Map<Tile, THREE.Object3D>();
  private tileItems = new Map<Tile, { key: string; obj: THREE.Object3D | null }>();
  private bars = new Map<Tile, { g: THREE.Group; fill: THREE.Sprite }>();
  private warns = new Map<Tile, THREE.Sprite>();
  private flames = new Map<Tile, THREE.Group>();
  private ovenGlow = new Map<Tile, THREE.Mesh>();
  private chefs: ChefView[] = [];
  private customers = new Map<number, CustView>();
  private particles: Particle[] = [];
  private highlights: THREE.Group[] = [];
  /** gold arrows showing where a delivery box goes */
  private guides: THREE.Group[] = [];
  /** the station under the mouse pointer (mouse play), shown with a soft white glow */
  hover: Tile | null = null;
  private hoverHl: THREE.Group | null = null;
  private world = new THREE.Group();
  private dynamic = new THREE.Group();
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private lamps: THREE.PointLight[] = [];
  private lastGame: Game | null = null;
  private sign: { halo: THREE.Sprite; bulbs: THREE.Mesh[]; lit: number } | null = null;
  private scorches: THREE.Mesh[] = [];
  private fireLight: THREE.PointLight | null = null;
  private haze = 0;
  private lastCombo = 0;
  private ghosts: ({ key: string; obj: THREE.Object3D | null } | undefined)[] = [];
  private messT = 0; private messUp = 0;
  private matCache = new Map<string, THREE.Material>();
  private menuBoards: THREE.Mesh[] = [];
  shake = 0;
  /** extra room at the top of the screen for the order tickets (fraction of the height) */
  topRoom = 0.16;
  ready = false;

  constructor(canvas: HTMLCanvasElement, private low: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
    this.renderer.localClippingEnabled = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color('#cdebfb');
    this.scene.add(this.world, this.dynamic);
    const hemi = new THREE.HemisphereLight('#fff8ea', '#b9c79f', 1.25);
    this.hemi = hemi;
    this.scene.add(hemi);
    // a soft studio reflection, so the steel, glazed tiles and plates have a little shine
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    pm.dispose();
    this.sun = new THREE.DirectionalLight('#fff0d6', 2.1);
    this.sun.position.set(-5, 13, 8);
    this.sun.castShadow = true;
    const sz = low ? 1024 : 2048;
    this.sun.shadow.mapSize.set(sz, sz);
    const sc = this.sun.shadow.camera;
    sc.left = -10; sc.right = 10; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 40;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.02; this.sun.shadow.radius = 3;
    this.scene.add(this.sun);
    const fill = new THREE.DirectionalLight('#dfefff', 0.55);
    fill.position.set(6, 8, 10);
    this.scene.add(fill);
  }

  async load() {
    [this.kitchen, this.food, this.chefM, this.cust, this.street, this.delivery, this.stores, this.shop] = await Promise.all([loadGLB(kitchenUrl), loadGLB(foodUrl), loadGLB(chefUrl), loadGLB(custUrl), loadGLB(streetUrl), loadGLB(deliveryUrl), loadGLB(storesUrl), loadGLB(shopUrl)]);
    for (const g of [this.kitchen, this.food, this.chefM, this.cust, this.street, this.delivery, this.stores, this.shop]) {
      g.scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat.name === 'OU_MAT_Glass' || mat.name === 'OU_MAT_Lens' || mat.name === 'OU_MAT_CarGlass' || mat.name === 'OU_MAT_HnJar') { mat.transparent = true; mat.opacity = mat.name === 'OU_MAT_CarGlass' ? 0.45 : 0.28; mat.depthWrite = false; }
        if (mat.name === 'OU_MAT_RkStar' || mat.name === 'OU_MAT_RkFlame' || mat.name === 'OU_MAT_RkPort') { mat.emissive = mat.color.clone(); mat.emissiveIntensity = mat.name === 'OU_MAT_RkPort' ? 0.35 : 1.2; }
        // the generated chefs: a little glow from their own picture so they read as bright as the cartoon kitchen
        if (mat.name.startsWith('OU_MAT_Chef3D_') && mat.map) {
          mat.emissiveMap = mat.map; mat.emissive = new THREE.Color('#ffffff'); mat.emissiveIntensity = 0.06;
          mat.roughness = 0.75; mat.envMapIntensity = 0.4; mat.metalness = 0; mat.side = THREE.FrontSide;
        }
        if (mat.name.startsWith('OU_MAT_Toon_') && mat.map) {
          mat.emissiveMap = mat.map; mat.emissive = new THREE.Color('#ffffff'); mat.emissiveIntensity = 0.34;
          mat.color.setScalar(0.8); mat.roughness = 0.75; mat.metalness = 0; mat.envMapIntensity = 0.5;
        }
        if (mat.name === 'OU_MAT_ShopGlass') { mat.transparent = true; mat.opacity = 0.22; mat.depthWrite = false; mat.roughness = 0.05; mat.envMapIntensity = 2; }
        if (mat.name === 'OU_MAT_FridgeLight') { mat.emissive = new THREE.Color('#eaf8ff'); mat.emissiveIntensity = 0.7; }
        if (mat.name === 'OU_MAT_Sky') { mat.emissive = new THREE.Color('#bfe6ff'); mat.emissiveIntensity = 0.8; }
        if (mat.name === 'OU_MAT_Ember' || mat.name === 'OU_MAT_OvenLamp' || mat.name === 'OU_MAT_LampGlass') { mat.emissive = mat.color.clone(); mat.emissiveIntensity = 1.5; }
      });
    }
    this.ready = true;
  }

  /** recolour the shared models for a job (see THEMES); the materials are shared, so this is done once per change */
  private applyTheme(job: string) {
    this.themed = job;
    const th = THEMES[job] ?? {};
    const fl = FLOOR_TEX[job] ?? FLOOR_TEX.sublime;
    for (const g of [this.kitchen, this.street, this.stores, this.delivery, this.shop]) {
      g.scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
          const name = mat.name.replace('OU_MAT_', '');
          if (name === 'FloorLime' || name === 'FloorWhite') { mat.color.set('#ffffff'); repaint(mat, fl.kitchen); continue; }
          if (name === 'ShopFloor') { mat.color.set('#ffffff'); repaint(mat, fl.shop); if (mat.userData.paintS) mat.userData.paintS.value = 1 / fl.shopSize; continue; }
          if (!mat.userData.orig) mat.userData.orig = mat.userData.painted ? new THREE.Color('#ffffff') : mat.color.clone();
          const want = th[name];
          mat.color.copy(want ? new THREE.Color(want) : mat.userData.orig);
        }
      });
    }
  }
  /** a customer from the new turnarounds, or the first version for anyone not rebuilt yet */
  private custPart(name: string): THREE.Object3D {
    return this.part(this.cust, name);
  }
  /** a model part from whichever Blender file has it */
  private anyPart(name: string): THREE.Object3D {
    for (const g of [this.kitchen, this.stores, this.street, this.delivery, this.shop]) if (g.scene.getObjectByName(name)) return this.part(g, name);
    throw new Error('missing model part ' + name);
  }

  private part(g: GLTF, name: string): THREE.Object3D {
    const o = g.scene.getObjectByName(name);
    if (!o) throw new Error('missing model part ' + name);
    const c = o.clone(true);
    // chefs, customers and food get a thin cartoon outline: a slightly fatter copy drawn inside out in dark brown
    // (off: Philip 30 Nov asked for no comic-book outlines; set OUTLINES to bring them back)
    const ink = !OUTLINES ? null : g === this.food ? this.inkFood : (g === this.chefM || g === this.cust) ? this.inkPeople : null;
    const meshes: THREE.Mesh[] = [];
    c.traverse(k => { const m = k as THREE.Mesh; if (m.isMesh) { m.castShadow = !(m.material as THREE.Material).transparent; m.receiveShadow = true; meshes.push(m); } });
    if (ink) for (const m of meshes) {
      if ((m.material as THREE.Material).transparent || !m.geometry.attributes.normal) continue;
      const hull = new THREE.Mesh(m.geometry, ink);
      hull.name = '__ink'; hull.raycast = () => {};
      m.add(hull);
    }
    return c;
  }
  /** outline materials: push every vertex out along its normal and draw only the back faces */
  private inkMat(width: number) {
    const mat = new THREE.MeshBasicMaterial({ color: '#3b2416', side: THREE.BackSide });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed += normalize(normal) * ${width.toFixed(4)};`);
    };
    mat.customProgramCacheKey = () => 'ink' + width;
    return mat;
  }
  private inkPeople = this.inkMat(0.011);
  private inkFood = this.inkMat(0.0045);

  // ------------------------------------------------------------------ the room and stations
  build(game: Game) {
    // the title's serving chef holds out the shop's biggest dish
    this.titleDish = game.shift.recipes.map(id => RECIPES[id]).filter(Boolean).sort((a, b) => b.items.length - a.items.length)[0]?.items ?? ['roll', 'ham', 'cheese'];
    this.show = null;
    this.scorches = []; this.fireLight = null; this.haze = 0; this.scene.fog = null; this.lastCombo = 0;
    this.world.clear(); this.dynamic.clear();
    this.stations.clear(); this.tileItems.clear(); this.bars.clear(); this.warns.clear(); this.flames.clear(); this.ovenGlow.clear();
    this.stockTags.clear(); this.van = null; this.ovenNow.clear();
    this.chefs = []; this.customers.clear(); this.particles = []; this.highlights = []; this.guides = []; this.ghosts = []; this.walkers = [];
    const job = jobOf(game.layout);
    const decor = job.id === 'rocket' ? 'OU_Rk_Decor' : job.id === 'hen' ? 'OU_Hn_Decor' : 'OU_Room_Decor';
    // the kitchen, and the inside of the shop out front where customers queue (OU_Shop_*, tools/blender/shop.py)
    for (const name of ['OU_Room_Floor', 'OU_Shop_Floor', 'OU_Shop_Walls', 'OU_Room_Grass', 'OU_Room_BackWall', 'OU_Room_WallL', 'OU_Room_WallR', decor, 'OU_Room_MenuFrames']) {
      const o = this.anyPart(name);
      if (name === 'OU_Room_Grass' || name === 'OU_Shop_Floor') o.traverse(k => { (k as THREE.Mesh).castShadow = false; });
      this.world.add(o);
    }
    for (const t of game.tiles) {
      if (t.type === 'floor') continue;
      const o = t.type === 'door' ? this.part(this.delivery, 'OU_Del_Hatch') : this.anyPart(stationPart(t));
      o.position.set(t.x, 0, t.z);
      o.rotation.y = t.rot;
      this.world.add(o);
      this.stations.set(t, o);
      if (t.type === 'crate' && t.kind !== 'roll' && t.kind !== 'potato' && t.kind !== 'cup') {
        // a few of the ingredient in the crate or tub
        const spots = [[-0.17, -0.12], [0.16, -0.1], [0, 0.15]];
        const foods: THREE.Object3D[] = [];
        for (const [dx, dz] of spots) {
          const f = this.foodModel(ingIcon(t.kind!, 'raw'));
          f.scale.multiplyScalar(0.85);
          f.position.set(dx, H + (t.kind === 'lettuce' || t.kind === 'tomato' || t.kind === 'bun' || t.kind === 'cabbage' ? 0.05 : 0.12), dz);
          f.rotation.y = dx * 6;
          o.add(f); foods.push(f);
        }
        o.userData.foods = foods;
      }
      if (t.type === 'crate') {
        // how much is left, shown when it runs low
        const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.stockTex(0), transparent: true, depthTest: false }));
        tag.scale.set(0.84, 0.42, 1); tag.position.set(t.x, H + 0.85, t.z); tag.renderOrder = 22; tag.visible = false;
        this.dynamic.add(tag);
        this.stockTags.set(t, { tag, shown: -1 });
      }
      if (t.type === 'oven' && t.variant !== 'shake') {
        // the toaster's window glows; a grill or fryer glows on top
        const flat = t.variant !== 'toaster';
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(flat ? 0.7 : 0.48, flat ? 0.56 : 0.24), new THREE.MeshBasicMaterial({ color: '#ff9a3a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        if (flat) { glow.rotation.x = -Math.PI / 2; glow.position.set(0, H + (t.variant === 'fryer' ? 0.135 : 0.075), 0); }
        else glow.position.set(-0.08, H + 0.21, 0.257);
        o.add(glow);
        this.ovenGlow.set(t, glow);
      }
    }
    this.world.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
        if (mat.name === 'OU_MAT_FloorLime' || mat.name === 'OU_MAT_FloorWhite') {
          mat.roughness = 0.26; mat.envMapIntensity = 1.6;
          paint(mat, texTilesUrl, 2, new THREE.Vector2(-GW / 2, -GD / 2));
        } else if (mat.name === 'OU_MAT_Worktop') paint(mat, texWorktopUrl, 0.9);
        else if (mat.name === 'OU_MAT_WallWhite') paint(mat, texPlasterUrl, 2.2);
        else if (mat.name === 'OU_MAT_Wood') paint(mat, texPlanksUrl, 0.7);
        else if (mat.name === 'OU_MAT_ShopFloor') paint(mat, texShopSublimeUrl, (FLOOR_TEX[job.id] ?? FLOOR_TEX.sublime).shopSize, new THREE.Vector2(-GW / 2, -GD / 2));
      }
    });
    this.applyTheme(job.id);
    this.buildFloorOverlay(game);
    this.buildStreet(game);
    this.buildShutter();
    this.applyLight(game.shift.n);
    this.buildMenuBoards(game);
    // the job's sign on the back wall
    const logoUrl = job.id === 'sublime' ? LOGO_SUBLIME : ICONS[job.logo] ?? LOGO_SUBLIME;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6 * 291 / 803), new THREE.MeshBasicMaterial({ map: tex(logoUrl), transparent: true }));
    logo.position.set(4.1, 1.72, -GD / 2 + 0.01);
    this.world.add(logo);
    { const im = new Image(); im.onload = () => { const a = im.naturalHeight / im.naturalWidth; logo.scale.y = a / (291 / 803); }; im.src = logoUrl; }
    // a glow and a ring of bulbs round the sign, lit up by a TIP x4 streak
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowDot(), color: '#fff27a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(4.2, 2.0, 1); halo.position.set(4.1, 1.72, -GD / 2 + 0.05);
    this.world.add(halo);
    const bulbs: THREE.Mesh[] = [];
    const bw = 2.75, bh = 1.05, nb = 22;
    for (let i = 0; i < nb; i++) {
      // walk round the rectangle
      const u = i / nb * 2 * (bw + bh);
      let x = 0, y = 0;
      if (u < bw) { x = -bw / 2 + u; y = bh / 2; } else if (u < bw + bh) { x = bw / 2; y = bh / 2 - (u - bw); } else if (u < 2 * bw + bh) { x = bw / 2 - (u - bw - bh); y = -bh / 2; } else { x = -bw / 2; y = -bh / 2 + (u - 2 * bw - bh); }
      const b = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color: '#7a6a3a' }));
      b.scale.setScalar(0.035); b.position.set(4.1 + x, 1.72 + y, -GD / 2 + 0.06);
      this.world.add(b); bulbs.push(b);
    }
    this.sign = { halo, bulbs, lit: 0 };
    // chefs
    game.chefs.forEach(() => this.chefs.push(this.makeChef()));
    for (let i = 0; i < 4; i++) {
      const hl = this.makeHighlight(PLAYER_COLORS[i]);
      this.dynamic.add(hl); this.highlights.push(hl);
    }
    for (let i = 0; i < 4; i++) { const g = this.makeGuide(); this.dynamic.add(g); this.guides.push(g); }
    this.hoverHl = this.makeHighlight('#ffffff'); this.dynamic.add(this.hoverHl); this.hover = null;
  }

  private buildMenuBoards(game: Game) {
    for (const m of this.menuBoards) m.removeFromParent();
    this.menuBoards = [];
    const ids = game.shift.recipes;
    for (let k = 0; k < 4; k++) {
      const id = ids[k];
      const t = canvasTex(256, 176, g => {
        g.fillStyle = '#fff9e6'; g.fillRect(0, 0, 256, 176);
        if (!id) {
          g.fillStyle = '#8cd12e'; g.font = '700 30px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center';
          g.fillText(k === 3 ? 'FRESH' : 'DAILY', 128, 80); g.fillText(k === 3 ? 'BAKED!' : 'SPECIALS', 128, 118); return;
        }
        const r = RECIPES[id];
        const img = new Image(); img.src = ICONS[r.icon];
        const draw = () => {
          g.drawImage(img, 48, 2, 160, 120);
          g.fillStyle = '#2f6b3a'; g.font = '700 26px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center';
          g.fillText(r.name, 128, 146);
          g.fillStyle = '#e8791e'; g.font = '700 22px Fredoka, Arial Rounded MT Bold, sans-serif'; g.fillText(`${r.coins} coins`, 128, 170);
          t2.needsUpdate = true;
        };
        if (img.complete) setTimeout(draw, 0); else img.onload = draw;
      });
      const t2 = t;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.58), new THREE.MeshBasicMaterial({ map: t }));
      m.position.set(-1.65 + k * 1.1, 1.62, -GD / 2 + 0.07);
      this.world.add(m); this.menuBoards.push(m);
    }
  }

  /** A soft glow around the counter a cook is facing, in that player's colour. */
  private _glow: THREE.Texture | null = null;
  /** a chunky gold arrow bobbing over a tile, with a gold ring on the worktop under it */
  private makeGuide(): THREE.Group {
    const g = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: '#ffc81e', emissive: '#ffb000', emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 });
    const arrow = new THREE.Group();
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.46, 24), gold);
    head.rotation.x = Math.PI; head.position.y = 0.23;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 20), gold);
    shaft.position.y = 0.66;
    // an orange band round the shaft so it stands out against the yellow-green walls
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.1, 20), new THREE.MeshStandardMaterial({ color: '#ff6a1a', emissive: '#ff4a00', emissiveIntensity: 0.4, roughness: 0.4 }));
    band.position.y = 0.66;
    arrow.add(head, shaft, band); arrow.name = 'arrow';
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.47, 40), new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; ring.name = 'ring';
    g.add(arrow, ring);
    g.visible = false;
    return g;
  }

  private makeHighlight(color: string): THREE.Group {
    if (!this._glow) this._glow = canvasTex(256, 256, g => {
      for (let k = 0; k < 9; k++) {
        g.strokeStyle = `rgba(255,255,255,${0.07 + k * 0.035})`; g.lineWidth = 34 - k * 3.6;
        g.beginPath(); g.roundRect(28, 28, 200, 200, 46); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 6; g.beginPath(); g.roundRect(30, 30, 196, 196, 44); g.stroke();
    });
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.28), new THREE.MeshBasicMaterial({ map: this._glow, color, transparent: true, opacity: 0.95, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 4;
    g.add(m);
    g.visible = false;
    return g;
  }

  // ------------------------------------------------------------------ inside the shop, in front of the counter
  // Customers come in through the sliding doors in the side walls, queue at the counter and leave again.
  private walkers: Walker[] = [];
  private walkerT = 2;
  private doors: { leaves: THREE.Object3D[]; x: number; z: number; open: number }[] = [];
  /** spots where someone browsing can stand: [x, z, which door side they use] */
  private browse: [number, number, number][] = [];
  /** the side door customers come in by: Rocket's right-hand door opens on the drive-thru lane, so they use the left */
  private entrySide = 1;
  static DOOR_Z = GD / 2 + 1.6;
  /** the side road the delivery van comes down: a pavement along the wall, kerbs, yellow lines and a loading bay by the back door */
  private buildSideRoad(game: Game) {
    const flat = (w: number, d: number, color: string, x: number, y: number, z: number, map?: THREE.Texture) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, ...(map ? { map } : {}), roughness: 0.95, metalness: 0, transparent: !!map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 - Math.round(y * 400) }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; this.world.add(m); return m;
    };
    const block = (w: number, h: number, d: number, color: string, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
      m.position.set(x, h / 2, z); m.receiveShadow = true; this.world.add(m); return m;
    };
    const z0 = -GD / 2 - 16, z1 = GD / 2 + 16, len = z1 - z0, zc = (z0 + z1) / 2;
    const wall = -GW / 2, kerbIn = wall - 0.55, kerbOut = kerbIn - 2.5, rx = (kerbIn + kerbOut) / 2;
    // tarmac with a little speckle so it doesn't read as a flat grey sheet
    const tar = canvasTex(64, 256, g => {
      g.fillStyle = '#5e626a'; g.fillRect(0, 0, 64, 256);
      for (let i = 0; i < 900; i++) { const v = 80 + Math.random() * 40; g.fillStyle = `rgba(${v},${v + 2},${v + 8},0.5)`; g.fillRect(Math.random() * 64, Math.random() * 256, 1.5, 1.5); }
    });
    tar.wrapS = tar.wrapT = THREE.RepeatWrapping; tar.repeat.set(1, len / 6);
    flat(kerbIn - kerbOut, len, '#ffffff', rx, 0.006, zc, tar);
    // pavements and kerbs either side
    block(wall - kerbIn, 0.07, len, '#d3cfc6', (wall + kerbIn) / 2, zc);
    block(0.1, 0.09, len, '#ece8de', kerbIn - 0.05, zc);
    block(0.9, 0.07, len, '#d3cfc6', kerbOut - 0.45, zc);
    block(0.1, 0.09, len, '#ece8de', kerbOut + 0.05, zc);
    // the loading bay outside the back door, where the van stops
    const door = game.tiles.find(t => t.type === 'door');
    const bayZ = (door?.z ?? GD / 2 - 1.5) - 0.4, bayL = 3.6;
    const yel = '#f2c230';
    for (const x of [kerbIn - 0.16, kerbIn - 0.27]) {
      // double yellow lines along the kerb, broken by the bay
      flat(0.06, bayZ - bayL / 2 - z0, yel, x, 0.012, (z0 + bayZ - bayL / 2) / 2);
      flat(0.06, z1 - (bayZ + bayL / 2), yel, x, 0.012, (z1 + bayZ + bayL / 2) / 2);
    }
    const bayX = kerbIn - 1.15;
    flat(1.9, 0.08, yel, bayX, 0.012, bayZ - bayL / 2); flat(1.9, 0.08, yel, bayX, 0.012, bayZ + bayL / 2);
    flat(0.08, bayL, yel, bayX - 0.95, 0.012, bayZ);
    const word = canvasTex(256, 512, g => {
      g.clearRect(0, 0, 256, 512);
      g.save(); g.translate(128, 256); g.rotate(-Math.PI / 2);
      g.fillStyle = '#f2c230'; g.font = '700 70px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('LOADING', 0, -48); g.fillText('ONLY', 0, 48);
      g.restore();
    });
    flat(0.9, 1.8, '#ffffff', bayX - 0.1, 0.014, bayZ, word);
    // dashed centre line beyond the bay
    for (let z = z0 + 1; z < z1; z += 2.2) if (Math.abs(z - bayZ) > bayL / 2 + 0.8) flat(0.08, 1.1, '#f4f1e8', rx - 0.2, 0.012, z);
  }
  /** the rider pick-up slot: its own sign on the counter and a waiting spot on the floor */
  private buildPickup(game: Game) {
    const p = game.tiles.find(t => t.variant === 'pickup'); if (!p) return;
    const sign = canvasTex(512, 220, g => {
      g.fillStyle = '#8a4ee0'; g.beginPath(); g.roundRect(6, 6, 500, 208, 40); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.beginPath(); g.roundRect(18, 18, 476, 184, 30); g.stroke();
      g.fillStyle = '#ffffff'; g.font = '700 70px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('RIDER', 300, 78); g.font = '700 54px Fredoka, Arial Rounded MT Bold, sans-serif'; g.fillText('PICK-UP', 300, 148);
      // a little scooter with a delivery box
      g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.arc(70, 150, 22, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(150, 150, 22, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(70, 150); g.lineTo(105, 150); g.lineTo(140, 80); g.lineTo(162, 80); g.stroke();
      g.fillStyle = '#ffd23a'; g.fillRect(52, 74, 54, 46);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.37), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.25 }));
    board.position.set(p.x, H + 0.5, p.z - 0.4); board.rotation.x = -0.25;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 8), new THREE.MeshStandardMaterial({ color: '#b8bec4', metalness: 0.6, roughness: 0.35 }));
    post.position.set(p.x, H + 0.16, p.z - 0.42);
    this.world.add(board, post);
    // the waiting spot in front of it, out of the main queue
    const spot = canvasTex(256, 256, g => {
      g.fillStyle = 'rgba(138,78,224,0.85)'; g.beginPath(); g.roundRect(10, 10, 236, 236, 40); g.fill();
      g.fillStyle = '#ffffff'; g.font = '700 46px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('RIDERS', 128, 76); g.fillText('WAIT', 128, 130); g.fillText('HERE', 128, 184);
    });
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false }));
    mat.rotation.x = -Math.PI / 2; mat.position.set(p.x, 0.012, p.z + 1.0); mat.renderOrder = 2;
    this.world.add(mat);
  }

  private buildStreet(game: Game) {
    const put = (name: string, x: number, z: number, rot = 0) => {
      const o = this.anyPart(name); o.position.set(x, 0, z); o.rotation.y = rot; this.world.add(o); return o;
    };
    const front = GD / 2;
    const job = jobOf(game.layout).id;
    const WX = GW / 2 + 0.1;              // the side walls
    this.entrySide = job === 'rocket' ? -1 : 1;
    this.buildSideRoad(game);
    this.buildPickup(game);
    if (job === 'rocket') {
      // the rocket sign outside, and the drive-thru lane down the right side to the hatch
      put('OU_Rk_Pylon', -11.3, 1.2);
      const hatch = game.tiles.find(t => t.variant === 'hatch');
      if (hatch) { put('OU_Rk_Lane', hatch.x + 1.75, hatch.z, 0); put('OU_Rk_Speaker', hatch.x + 2.95, hatch.z + 3.2, -Math.PI / 2); }
    } else if (job === 'hen') {
      put('OU_Hn_Fence', -11.3, 4.9, 0.0);
      put('OU_Hn_Wheel', 8.1, 1.6, -Math.PI / 2 + 0.1);
    }
    // sliding doors in both side walls, with a mat inside each
    this.doors = [];
    for (const sx of [-1, 1]) {
      const leaves = [0, 1].map(k => put('OU_Shop_Door', sx * (WX - 0.16), front + 1.15 + k * 0.9, Math.PI / 2));
      this.doors.push({ leaves, x: sx * WX, z: View.DOOR_Z, open: 0 });
      put('OU_Shop_Mat', sx * (WX - 0.75), View.DOOR_Z, Math.PI / 2 * sx);
    }
    // queue barriers either side of the serving counter
    const serve = game.tiles.filter(t => t.type === 'serve' && t.variant !== 'hatch').sort((a, b) => a.x - b.x);
    if (serve.length) {
      const x0 = serve[0].x - 0.72, x1 = serve[serve.length - 1].x + 0.72;
      for (const x of [x0, x1]) put('OU_Shop_Barrier', x, front + 1.05, Math.PI / 2);
      this.buildQueueMarks(game, serve);
    }
    // along the walls: sauces and napkins on the left, the drinks fridge on the right, plants by the doors
    put('OU_Shop_Condiments', -(WX - 0.4), front + 3.55, Math.PI / 2);
    put('OU_Street_Bin', -(WX - 0.4), front + 2.85);
    put('OU_Shop_Fridge', WX - 0.48, front + 3.75, -Math.PI / 2);
    put('OU_Shop_Plant', -(WX - 0.45), front + 0.4); put('OU_Shop_Plant', WX - 0.45, front + 0.4);
    // seats out in the shop: tables in the middle, booths against the walls
    for (const [x, z] of [[-4.3, 5.2], [-1.4, 6.6], [2.1, 5.4], [4.6, 7.0], [-4.6, 8.2]] as const) put('OU_Shop_Table', x, front + z, (x * 7 % 3) * 0.2);
    for (const z of [5.4, 7.3]) { put('OU_Shop_Booth', -(WX - 0.75), front + z); put('OU_Shop_Booth', WX - 0.75, front + z); }
    put('OU_Shop_Plant', 0.9, front + 9.3); put('OU_Shop_Plant', -0.9 - 1.2, front + 9.4);
    put('OU_Shop_Mat', 0, front + 9.3);
    if (job === 'sublime') {
      put('OU_Street_ABoard', -4.4, front + 2.75, 0.35);
      put('OU_Street_Planter', -(WX - 0.45), front + 9.3); put('OU_Street_Planter', WX - 0.45, front + 9.3);
    } else if (job === 'rocket') {
      put('OU_Street_Planter', -(WX - 0.45), front + 9.3); put('OU_Street_Planter', WX - 0.45, front + 9.3);
    } else if (job === 'hen') {
      // farmhouse touches: Hetty by the front door, hay bales to sit on, the milk churn by the sauces
      put('OU_Hn_Hetty', -3.2, front + 9.2, 0.3);
      put('OU_Hn_Hay', 3.6, front + 3.6, 0.2); put('OU_Hn_Hay', -2.6, front + 4.4, -0.15);
      put('OU_Hn_Churn', -(WX - 0.4), front + 4.45);
    }
    this.browse = [[WX - 1.3, front + 3.75, 1], [-(WX - 1.15), front + 3.55, -1], [-(WX - 1.15), front + 4.2, -1], [WX - 1.3, front + 4.4, 1]];
    // glazed tiles on the customer side of the front counters, under a sunny lip, like a deli counter
    const tileTex = tex(FRONT_TEX[job] ?? FRONT_TEX.sublime);
    const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.22, envMapIntensity: 1.4 });
    const lipMat = new THREE.MeshStandardMaterial({ color: (THEMES[job] ?? {}).Sunny ?? '#ffd84a', roughness: 0.4 });
    for (const t of game.tiles) if (t.type !== 'floor' && t.r === GD - 1) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, H - 0.1), tileMat);
      panel.position.set(t.x, (H - 0.1) / 2 + 0.04, t.z + 0.503); panel.receiveShadow = true;
      const lip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.05), lipMat);
      lip.position.set(t.x, H - 0.04, t.z + 0.51); lip.castShadow = true;
      this.world.add(panel, lip);
    }
    // a sub-shop sneeze guard over any fillings on the front counter, so customers watch their sub made
    const guard = new THREE.MeshStandardMaterial({ color: '#dff3ff', roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false });
    const rail = new THREE.MeshStandardMaterial({ color: '#c9ced3', roughness: 0.3, metalness: 0.7 });
    for (const t of game.tiles) if (t.type === 'crate' && t.r === GD - 1) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.5), guard);
      g.position.set(t.x, H + 0.52, t.z + 0.12); g.rotation.x = -0.35; g.renderOrder = 3;
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 8), rail);
      r.rotation.z = Math.PI / 2; r.position.set(t.x, H + 0.61, t.z + 0.36);
      this.world.add(g, r);
    }
    // clear plastic screens all along the front counter, like a deli or sub shop: a gap under them to pass the food
    // through, thin steel posts at the joins and a rail along the top (Philip 30 Nov)
    const screenMat = new THREE.MeshStandardMaterial({ color: '#e8f6ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
    const counter = game.tiles.filter(t => t.type !== 'floor' && t.r === GD - 1).sort((a, b) => a.x - b.x);
    const SY0 = H + 0.24, SY1 = H + 0.86;
    for (const t of counter) {
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.98, SY1 - SY0), screenMat);
      sc.position.set(t.x, (SY0 + SY1) / 2, t.z + 0.44); sc.renderOrder = 4;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), rail);
      top.rotation.z = Math.PI / 2; top.position.set(t.x, SY1, t.z + 0.44);
      this.world.add(sc, top);
    }
    // posts at each end of a run of counter and at every join
    const posts = new Set<string>();
    for (const t of counter) for (const dx of [-0.5, 0.5]) posts.add(`${(t.x + dx).toFixed(2)},${t.z}`);
    for (const k of posts) {
      const [x, z] = k.split(',').map(Number);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, SY1 - H, 8), rail);
      p.position.set(x, (H + SY1) / 2, z + 0.44); p.castShadow = true;
      this.world.add(p);
    }
    this.walkers = []; this.walkerT = 1.5;
  }
  /** "wait here" spots on the floor in front of each serving tile, and an arrow from the door to the queue */
  private buildQueueMarks(game: Game, serve: Tile[]) {
    const job = jobOf(game.layout);
    const accent = job.ui?.accent ?? '#7cc63a';
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = accent; g.globalAlpha = 0.85;
    g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1; g.fillStyle = '#fffdf3';
    g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.fill();
    g.fillStyle = accent;
    // two little footprints
    for (const [x, r] of [[48, -0.12], [80, 0.12]] as const) {
      g.save(); g.translate(x, 60); g.rotate(r);
      g.beginPath(); g.ellipse(0, 4, 9, 16, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(0, -18, 7, 6, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.fillText('WAIT HERE', 64, 104);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.9 });
    for (const s of serve) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), mat);
      m.rotation.x = -Math.PI / 2; m.position.set(s.x, 0.012, s.z + 0.95); m.renderOrder = 1;
      this.world.add(m);
    }
    // a painted strip "ORDER & COLLECT" in front of the queue
    const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 64;
    const g2 = c2.getContext('2d')!;
    g2.fillStyle = accent; g2.globalAlpha = 0.85; g2.fillRect(0, 0, 512, 64);
    g2.globalAlpha = 1; g2.fillStyle = '#fffdf3'; g2.font = 'bold 38px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillText('ORDER  &  COLLECT', 256, 34);
    const t2 = new THREE.CanvasTexture(c2); t2.colorSpace = THREE.SRGBColorSpace;
    const w = Math.min(4, serve.length * 1.0 + 0.2);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 8), new THREE.MeshBasicMaterial({ map: t2, transparent: true, depthWrite: false, opacity: 0.92 }));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set((serve[0].x + serve[serve.length - 1].x) / 2, 0.012, serve[0].z + 2.35); strip.renderOrder = 1;
    this.world.add(strip);
  }
  /** the sliding doors open when anyone is near */
  private updateDoors(dt: number) {
    for (const d of this.doors) {
      let near = false;
      for (const cv of this.customers.values()) if (!cv.car && Math.abs(cv.x - d.x) < 1.9 && Math.abs(cv.z - d.z) < 1.6) near = true;
      for (const w of this.walkers) if (Math.abs(w.x - d.x) < 1.9 && Math.abs(w.z - d.z) < 1.6) near = true;
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 6);
      d.leaves[0].position.z = GD / 2 + 1.15 - d.open * 0.82;
      d.leaves[1].position.z = GD / 2 + 2.05 + d.open * 0.82;
    }
  }
  /** shoppers who come in for a drink or a sauce and leave again */
  private updateWalkers(dt: number) {
    this.walkerT -= dt;
    for (const w of this.walkers) w.root.visible = !this.show;
    if (this.walkerT <= 0 && this.walkers.length < 2 && !this.show && this.browse.length) {
      this.walkerT = 7 + Math.random() * 8;
      const names = CUSTOMER_LOOKS;
      const n = names[Math.floor(Math.random() * names.length)];
      const root = new THREE.Group();
      root.add(this.custPart(`OU_Cust_${n}_Body`), this.custPart(`OU_Cust_${n}_Head`));
      const spot = this.browse[Math.floor(Math.random() * this.browse.length)];
      const side = spot[2];
      const outX = side * (GW / 2 + 1.6), inX = side * (GW / 2 - 0.7);
      const path: [number, number][] = [[inX, View.DOOR_Z], [spot[0], spot[1]], [inX, View.DOOR_Z], [outX, View.DOOR_Z]];
      const w: Walker = { root, x: outX, z: View.DOOR_Z, dir: side, speed: (n === 'granny' || n === 'grandad' ? 0.8 : 1.15) + Math.random() * 0.3, seed: Math.random() * 10, path, wait: 2.5 + Math.random() * 3 };
      this.dynamic.add(root); this.walkers.push(w);
    }
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i];
      const tgt = w.path[0];
      if (!tgt) { w.root.removeFromParent(); this.walkers.splice(i, 1); continue; }
      const dx = tgt[0] - w.x, dz = tgt[1] - w.z, d = Math.hypot(dx, dz);
      if (d < 0.04) {
        // at the fridge or the sauces: stop and look for a moment
        if (w.path.length === 3 && w.wait > 0) { w.wait -= dt; w.root.rotation.y = Math.atan2(-w.dir, 0); w.root.position.y = 0; continue; }
        w.path.shift(); continue;
      }
      const s = Math.min(d, w.speed * dt);
      w.x += dx / d * s; w.z += dz / d * s;
      w.root.rotation.y = Math.atan2(dx, dz);
      w.root.position.set(w.x, Math.abs(Math.sin((w.x + w.z) * 3.2 + w.seed)) * 0.05, w.z);
    }
  }

  // ------------------------------------------------------------------ light for each shift
  private applyLight(n: number) {
    // 1 morning, 2 golden afternoon, 3 early evening with the lamps on, 4 bright noon
    const P = [
      { sky: '#d3ebff', hs: '#f2f7ff', hg: '#b9c79f', hi: 1.15, sun: '#fff0dc', si: 2.0, pos: [-9, 10, 6], exp: 1.06, lamps: 0 },
      { sky: '#ffcf96', hs: '#ffe0b4', hg: '#c9a97f', hi: 0.95, sun: '#ffaa55', si: 2.7, pos: [9, 7, 5], exp: 1.05, lamps: 0 },
      { sky: '#b8a9dc', hs: '#ddd6f2', hg: '#a49a86', hi: 0.75, sun: '#ff9e6a', si: 1.3, pos: [10, 5, 3], exp: 1.1, lamps: 5 },
      { sky: '#bfe6ff', hs: '#ffffff', hg: '#c2cfa6', hi: 1.3, sun: '#ffffff', si: 2.6, pos: [-2, 16, 4], exp: 1.08, lamps: 0 },
    ][Math.max(0, Math.min(3, n - 1))];
    this.scene.background = new THREE.Color(P.sky);
    this.hemi.color.set(P.hs); this.hemi.groundColor.set(P.hg); this.hemi.intensity = P.hi;
    this.sun.color.set(P.sun); this.sun.intensity = P.si; this.sun.position.set(P.pos[0], P.pos[1], P.pos[2]);
    this.renderer.toneMappingExposure = P.exp;
    for (const l of this.lamps) l.removeFromParent();
    this.lamps = [];
    if (P.lamps) {
      for (const [x, z] of [[-4, -1.2], [0, -1.2], [4, -1.2], [-2.5, 1.8], [2.5, 1.8]]) {
        const l = new THREE.PointLight('#ffc98a', P.lamps, 6.5, 1.6);
        l.position.set(x, 2.6, z);
        this.world.add(l); this.lamps.push(l);
      }
    }
  }

  // ------------------------------------------------------------------ floor: grout, shade under the counters, mess
  private mess!: { c: HTMLCanvasElement; g: CanvasRenderingContext2D; t: THREE.CanvasTexture; dirty: boolean };
  private static PX = 64;
  private buildFloorOverlay(game: Game) {
    const PX = View.PX;
    const plane = (tex: THREE.Texture, y: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(GW, GD), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1;
      this.world.add(m);
    };
    this.buildBakedShadows();
    const c = document.createElement('canvas'); c.width = GW * PX; c.height = GD * PX;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.mess = { c, g: c.getContext('2d')!, t, dirty: false };
    plane(t, 0.005);
  }
  /**
   * Soft shadows baked in Blender (tools/blender/bake.py): ambient occlusion from the counters, island,
   * shelves and walls, laid over the floor and the inside of the walls as see-through black.
   */
  private buildBakedShadows() {
    const add = (url: string, w: number, h: number, pos: [number, number, number], ry: number, rx = 0) => {
      const t = tex(url);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      m.position.set(...pos); m.rotation.set(rx, ry, 0, 'YXZ'); m.renderOrder = 1;
      this.world.add(m);
    };
    const id = LEVEL.id;
    add(aoUrl(id, 'floor'), GW, GD, [0, 0.004, 0], 0, -Math.PI / 2);
    add(aoUrl(id, 'back'), GW, 2.3, [0, 1.15, -GD / 2 + 0.035], 0);
    add(aoUrl(id, 'left'), GD, 1.0, [-GW / 2 + 0.035, 0.5, 0], Math.PI / 2);
    add(aoUrl(id, 'right'), GD, 1.0, [GW / 2 - 0.035, 0.5, 0], -Math.PI / 2);
  }
  /** crumbs, drips and footprints left on the floor as the shift goes on */
  private smudge(x: number, z: number, color: string, n: number, spread: number, size = 2.2) {
    const PX = View.PX, m = this.mess; if (!m) return;
    const cx = (x + GW / 2) * PX, cz = (z + GD / 2) * PX;
    for (let i = 0; i < n; i++) {
      m.g.fillStyle = color;
      m.g.beginPath(); m.g.arc(cx + (Math.random() - 0.5) * spread * PX, cz + (Math.random() - 0.5) * spread * PX, size * (0.6 + Math.random() * 0.8), 0, Math.PI * 2); m.g.fill();
    }
    m.dirty = true;
  }
  private footprint(x: number, z: number, face: number, side: number) {
    const PX = View.PX, m = this.mess; if (!m) return;
    const cx = (x + GW / 2) * PX + Math.cos(face) * side * 5, cz = (z + GD / 2) * PX - Math.sin(face) * side * 5;
    m.g.save(); m.g.translate(cx, cz); m.g.rotate(-face);
    m.g.fillStyle = 'rgba(90,80,60,0.07)'; m.g.beginPath(); m.g.ellipse(0, 0, 2.6, 4.4, 0, 0, Math.PI * 2); m.g.fill();
    m.g.restore();
    m.dirty = true;
  }

  // ------------------------------------------------------------------ chefs
  private skinMats = new Map<string, THREE.Material>();
  private tinted(base: THREE.Material, color: string): THREE.Material {
    const key = base.name + color;
    let m = this.skinMats.get(key);
    if (!m) { m = (base as THREE.MeshStandardMaterial).clone(); (m as THREE.MeshStandardMaterial).color = new THREE.Color(color).convertSRGBToLinear(); this.skinMats.set(key, m); }
    return m;
  }

  /** which chef (tools/blender/chef3d.py) a look wears: Sam as a young man or woman, or a co-op friend */
  private chefSet(look?: Look): string {
    if (!look) return 'sam_m';
    const own = look.name.toLowerCase();
    if (own !== 'sam' && this.chefM.scene.getObjectByName(`OU_Chef3D_${own}`)) return own;
    return look.gender === 'F' ? 'sam_f' : 'sam_m';
  }
  /**
   * A chef is a real rigged 3D model now (made from the ChatGPT turnarounds, 30 Nov). The animation code still
   * moves simple stand-in joints (body, head, arms, forearms, legs) whose rotations mean the same as before:
   * x swings forward/back, z raises out to the side, all in the chef's own frame. syncRig() turns those into
   * bone rotations every frame.
   */
  private chefModel(set: string) {
    const src = this.chefM.scene.getObjectByName(`OU_Chef3D_${set}`) ?? this.chefM.scene.getObjectByName('OU_Chef3D_sam_m');
    if (!src) throw new Error('missing chef model ' + set);
    const model = cloneSkinned(src);
    model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.scale.setScalar(1);
    model.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
    model.updateMatrixWorld(true);
    // (the loader renames the bones of every chef after the first: Hips, Hips_1, Hips_2...)
    const byName = (n: string) => { let f: THREE.Object3D | undefined; model.traverse(o => { if (!f && (o.name === n || new RegExp(`^${n}_\\d+$`).test(o.name))) f = o; }); return f; };
    const inv = new THREE.Quaternion();
    model.getWorldQuaternion(inv).invert();
    const joint = (name: string, extra = new THREE.Euler()) => {
      const bone = byName(name);
      if (!bone) return null;
      const w = new THREE.Quaternion(); bone.getWorldQuaternion(w); w.premultiply(inv);
      return { bone, rest: bone.quaternion.clone(), w, wi: w.clone().invert(), extra };
    };
    // the generated chefs stand in an A-pose; the game's "arm at rest" hangs nearly straight down
    const down = (arm: string, fore: string, side: number) => {
      const a = byName(arm), f = byName(fore);
      if (!a || !f) return 0;
      const pa = new THREE.Vector3(), pf = new THREE.Vector3();
      a.getWorldPosition(pa); f.getWorldPosition(pf);
      const d = pf.sub(pa);
      return side * (Math.atan2(Math.abs(d.x), -d.y) - 0.1);
    };
    const offL = down('LeftArm', 'LeftForeArm', 1), offR = down('RightArm', 'RightForeArm', -1);
    const hips = byName('Hips')!;
    const hp = new THREE.Vector3(); hips.getWorldPosition(hp);
    const hipsParentInv = new THREE.Quaternion(); (hips.parent ?? model).getWorldQuaternion(hipsParentInv); hipsParentInv.invert();
    const hipsScale = new THREE.Vector3(); (hips.parent ?? model).getWorldScale(hipsScale);
    const rig = {
      model, hips, hipsRest: hips.position.clone(), hipsParentInv, hipsScale: hipsScale.x, hipY: hp.y,
      joints: {
        body: joint('Spine'), head: joint('Head'),
        armL: joint('LeftArm', new THREE.Euler(0, 0, -offL)), armR: joint('RightArm', new THREE.Euler(0, 0, -offR)),
        foreL: joint('LeftForeArm'), foreR: joint('RightForeArm'), legL: joint('LeftUpLeg'), legR: joint('RightUpLeg'),
      } as Record<string, ReturnType<typeof joint>>,
    };
    return rig;
  }
  private static tmpQ = new THREE.Quaternion(); private static tmpE = new THREE.Euler(); private static tmpV = new THREE.Vector3();
  /** stand-in joints -> bones (see chefModel) */
  private syncRig(cv: ChefView) {
    const rig = cv.rig; if (!rig) return;
    const q = View.tmpQ, e = View.tmpE;
    const prox: Record<string, THREE.Object3D> = { body: cv.body, head: cv.head, armL: cv.armL, armR: cv.armR, foreL: cv.foreL, foreR: cv.foreR, legL: cv.legL, legR: cv.legR };
    for (const [k, j] of Object.entries(rig.joints)) {
      if (!j) continue;
      const r = prox[k].rotation;
      e.set(r.x + j.extra.x, r.y + j.extra.y, r.z + j.extra.z, r.order);
      // the rotation in the chef's frame, turned into the bone's own frame
      q.setFromEuler(e).premultiply(j.wi).multiply(j.w);
      j.bone.quaternion.copy(j.rest).multiply(q);
    }
    // the bob and dip of the body moves the hips
    const dy = (cv.body.position.y - (cv.hipY ?? rig.hipY)) / rig.hipsScale;
    const v = View.tmpV.set(0, dy, 0).applyQuaternion(rig.hipsParentInv);
    rig.hips.position.copy(rig.hipsRest).add(v);
  }
  /** the stand-in joints a chef's animation moves */
  private chefParts() {
    const o = () => new THREE.Object3D();
    return { body: o(), head: o(), armL: o(), armR: o(), legL: o(), legR: o(), foreL: o(), foreR: o(), handL: o(), handR: o(), openL: o(), openR: o() };
  }
  /** move a chef's arms towards a pose: shoulders (a = forward, z = out to the side), elbows (f); open is kept for
   *  the old painted chefs' open-hand swap and does nothing now that the hands are modelled */
  private poseArms(c: ChefView, k: number, aL: number, aR: number, zL: number, zR: number, fL = 0, fR = 0, _open = 0) {
    c.armL.rotation.x += (aL - c.armL.rotation.x) * k; c.armR.rotation.x += (aR - c.armR.rotation.x) * k;
    c.armL.rotation.z += (zL - c.armL.rotation.z) * k; c.armR.rotation.z += (zR - c.armR.rotation.z) * k;
    c.foreL.rotation.z += (fL - c.foreL.rotation.z) * k; c.foreR.rotation.z += (fR - c.foreR.rotation.z) * k;
  }
  private makeChef(set = 'sam_m'): ChefView {
    const root = new THREE.Group();
    const parts = this.chefParts();
    const visor = new THREE.Object3D();
    // the face is part of the model's picture; these stand in for the old eyes, brows and mouths so the blinking code has something to move
    const fg = new THREE.Group();
    const eyes = new THREE.Object3D(), browL = new THREE.Object3D(), browR = new THREE.Object3D();
    fg.add(eyes, browL, browR);
    const mouths: Record<string, THREE.Object3D> = {};
    for (const m of ['Smile', 'Grin', 'O', 'Flat']) { mouths[m] = new THREE.Object3D(); mouths[m].visible = m === 'Smile'; fg.add(mouths[m]); }
    parts.head.add(fg);
    const face: FaceView = { group: fg, eyes, browL, browR, mouths, blink: 0, nextBlink: 1 + Math.random() * 3, expr: 'Smile', browY: 0 };
    const rig = this.chefModel(set);
    root.add(rig.model);
    parts.body.position.y = rig.hipY;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012;
    root.add(ring);
    const hold = new THREE.Group();
    hold.position.set(0, 0.62, 0.36);
    root.add(hold);
    this.dynamic.add(root);
    const base: Record<string, THREE.Euler> = {};
    for (const k of ['armL', 'armR', 'legL', 'legR', 'head', 'body'] as const) base[k] = parts[k].rotation.clone();
    root.scale.setScalar(CHEF_SCALE);
    // the word over the chef's head: what the action button would do
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    label.renderOrder = 25; label.visible = false;
    this.dynamic.add(label);
    const cv: ChefView = { root, visor, ...parts, ring, hold, holdKey: '', base, chop: 0, squash: 0, hop: 0, bump: 0, step: 0, cheer: 0, label, word: '', face };
    cv.set = set; cv.hipY = rig.hipY; cv.rig = rig;
    this.rigged.add(cv);
    return cv;
  }
  /** every chef with a skeleton to keep in step with its stand-in joints */
  private rigged = new Set<ChefView>();

  /** Dress a chef: Sam as a young man or woman, or a co-op friend. */
  setLook(i: number, look: Look) { const cv = this.chefs[i]; if (cv) this.applyLook(cv, look); }
  private applyLook(cv: ChefView, look: Look) {
    const set = this.chefSet(look);
    if (cv.set === set) return;
    // swap the model, keeping where the chef stands and what it is doing
    const rig = this.chefModel(set);
    cv.rig?.model.removeFromParent();
    cv.root.add(rig.model);
    const dy = cv.body.position.y - (cv.hipY ?? rig.hipY);
    cv.rig = rig; cv.hipY = rig.hipY; cv.body.position.y = rig.hipY + dy;
    cv.set = set;
  }

  /** the action words over the chefs (on unless a touch screen shows the word on its button) */
  showLabels = true;
  private labelCache = new Map<string, THREE.Texture>();
  private labelTex(word: string, color: string) {
    const key = word + color;
    let t = this.labelCache.get(key);
    if (!t) {
      t = canvasTex(256, 80, g => {
        g.fillStyle = 'rgba(255,255,255,0.94)'; g.strokeStyle = color; g.lineWidth = 7;
        g.beginPath(); g.roundRect(8, 8, 240, 64, 30); g.fill(); g.stroke();
        g.fillStyle = '#2b3a2f'; g.font = '700 38px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(word, 128, 43);
      });
      this.labelCache.set(key, t);
    }
    return t;
  }
  /** Blink now and then, and pull a face: smile, grin, oh-no or concentrating. */
  private updateFace(cv: ChefView, dt: number, expr: 'Smile' | 'Grin' | 'O' | 'Flat', brows: 'up' | 'worried' | 'focus' | 'calm') {
    const f = cv.face;
    f.nextBlink -= dt;
    if (f.nextBlink <= 0) { f.blink = 0.14; f.nextBlink = 1.8 + Math.random() * 3.5; if (Math.random() < 0.2) f.nextBlink = 0.25; }
    f.blink = Math.max(0, f.blink - dt);
    const wide = expr === 'O' ? 1.18 : 1;
    f.eyes.scale.set(wide, f.blink > 0 ? 0.12 : expr === 'Flat' ? 0.8 * wide : wide, wide);
    if (expr !== f.expr) { f.mouths[f.expr].visible = false; f.mouths[expr].visible = true; f.expr = expr; }
    const tilt = brows === 'worried' ? -0.38 : brows === 'focus' ? 0.26 : 0;
    const lift = brows === 'up' ? 0.018 : brows === 'worried' ? 0.012 : brows === 'focus' ? -0.01 : 0;
    const k = Math.min(1, dt * 14);
    f.browL.rotation.z += (tilt - f.browL.rotation.z) * k;
    f.browR.rotation.z += (-tilt - f.browR.rotation.z) * k;
    f.browL.position.y += (f.browY + lift - f.browL.position.y) * k;
    f.browR.position.y += (f.browY + lift - f.browR.position.y) * k;
  }
  /** every chef gives a little hop (the start of a shift) */
  hopAll() { this.chefs.forEach((c, i) => setTimeout(() => { c.hop = 1; }, i * 120)); }

  // ------------------------------------------------------------------ title: the shop with its shutter down, two chefs waving
  private shutter: { frame: THREE.Object3D; curtain: THREE.Object3D; t: number } | null = null;
  private titleOn = false;
  private titleDish: Kind[] = ['roll', 'ham', 'cheese'];
  private titleOpen = 2;           // 0 = shutter down, 1 = rolled right up, 2 = frame gone too (the title now opens on an open shop)
  private titleChefs: ChefView[] = [];
  private titleLooks: Look[] = [];
  private titleT = 0;
  private static SHUT_H = 2.3;
  private buildShutter() {
    const frame = this.part(this.street, 'OU_Street_ShutterFrame');
    const curtain = this.part(this.street, 'OU_Street_Shutter');
    const z = GD / 2 + 0.62;
    frame.position.set(0, 0, z); curtain.position.set(0, 0, z);
    // the curtain disappears into the roll box as it goes up
    const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), View.SHUT_H + 0.02);
    curtain.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.material = (m.material as THREE.Material).clone();
      (m.material as THREE.Material).clippingPlanes = [clip];
      m.castShadow = false;
    });
    frame.traverse(o => { (o as THREE.Mesh).castShadow = false; });
    this.world.add(frame, curtain);
    this.shutter = { frame, curtain, t: 0 };
    this.titleChefs = [];
    this.placeShutter();
    if (this.titleOn) this.makeTitleChefs();
  }
  private placeShutter() {
    const sh = this.shutter; if (!sh) return;
    const o = this.titleOpen;
    sh.curtain.position.y = Math.min(1, o) * View.SHUT_H;
    sh.curtain.visible = o < 1;
    // once it is right up, the roll box and posts lift away so they never hide the counter
    const lift = Math.max(0, o - 1) * 4;
    sh.frame.position.y = lift; sh.frame.visible = o < 1.99;
  }
  /** new title chefs straight away (the chef picker in the menu) */
  refreshTitle(looks: Look[]) { this.titleLooks = looks; if (this.titleOn) this.makeTitleChefs(); }
  private makeTitleChefs() {
    for (const c of this.titleChefs) c.root.removeFromParent();
    this.titleChefs = [];
    // behind the front counter, serving: the customers queue on the shop floor in front of them (Philip 30 Nov)
    const sx = this.narrow ? 1.6 : 2.7;
    const spots: [number, number][] = [[-sx, 0.22], [sx, -0.22]];
    spots.forEach(([x, ry], i) => {
      const c = this.makeChef();
      const look = this.titleLooks[i]; if (look) this.applyLook(c, look);
      c.ring.visible = false; c.label.visible = false;
      c.root.position.set(x, 0, GD / 2 - 1.2); c.root.rotation.y = ry;
      // the chef on the left is serving: a finished dish held out over the counter
      if (i === 0) {
        c.root.rotation.y = 0.08;
        const dish = this.makePlate(this.titleDish);
        dish.traverse(o => { if ((o as THREE.Sprite).isSprite) o.visible = false; });   // no ingredient bubble over the chef's face
        dish.scale.multiplyScalar(0.62);
        c.hold.add(dish);
      }
      this.titleChefs.push(c);
    });
  }
  /** the title screen: shutter down and chefs waving (on), or roll it up and head in (off) */
  setTitle(on: boolean, looks: Look[] = this.titleLooks) {
    this.titleLooks = looks;
    if (on === this.titleOn) return;
    this.titleOn = on;
    this.titleT = 0;
    // the shop is open on the title: shutter up, the counter and kitchen behind the two waving chefs
    if (on) { this.titleOpen = 2; this.placeShutter(); this.makeTitleChefs(); this.camMode = 'title'; this.snapCamera(); }
    else this.camMode = 'fit';
  }
  private updateTitle(dt: number, t: number) {
    this.titleT += dt;
    // on the way into the game the two title chefs throw their hands up, then pop off in gold stars
    if (!this.titleOn && this.titleChefs.length && this.titleT > 0.55) {
      for (const c of this.titleChefs) { this.starBurst(c.root.position.x, 1.2, c.root.position.z, 4); c.root.removeFromParent(); }
      this.titleChefs = [];
    }
    this.titleChefs.forEach((c, i) => {
      const k = Math.min(1, dt * 10);
      const w = this.titleT * 7 + i * 1.7;
      let aL = 0.05, aR = 0.05, zL = -0.1, zR = 0.1, fL = 0, fR = 0, open = 0, y = 0;
      if (this.titleOn) {
        // a proper wave, one hand each, like the portrait: upper arm out to the side, forearm up from the elbow,
        // open hand facing us and swaying; a little bounce too
        if (i === 0) {
          // serving: both hands under the plate, and every few seconds it is pushed out over the counter
          const ph = (this.titleT * 0.45) % 1;
          const push = Math.sin(Math.min(1, Math.max(0, (ph - 0.55) / 0.45)) * Math.PI);
          aL = aR = -1.25 - push * 0.3; zL = -0.22; zR = 0.22;
          c.hold.position.set(0, 0.62 + push * 0.06, 0.36 + push * 0.22);
          c.body.rotation.x = push * 0.12;
        } else { aL = -0.1; zL = 1.2; fL = 1.55 + Math.sin(w) * 0.45; open = 1; }
        y = Math.abs(Math.sin(this.titleT * 3.2 + i)) * 0.05;
      } else {
        // both hands up as the game starts
        aL = aR = -0.2; zL = 2.2; zR = -2.2; fL = 0.45; fR = -0.45; open = 3; y = Math.abs(Math.sin(this.titleT * 9 + i)) * 0.22;
        c.hold.clear(); c.body.rotation.x = 0;
      }
      c.root.position.y = y;
      this.poseArms(c, k, aL, aR, zL, zR, fL, fR, open);
      c.head.rotation.z = Math.sin(this.titleT * 1.7 + i * 2) * 0.1;
      c.body.position.y = (c.hipY ?? 0.4) + Math.sin(t * 2.2 + i) * 0.008;
      this.updateFace(c, dt, this.titleOn ? (i ? 'Smile' : 'Grin') : 'Grin', 'up');
    });
  }

  // ------------------------------------------------------------------ results: Sam and Lyle the manager on the pavement
  private show: { sam: ChefView; lyle: THREE.Group; lyleHead: THREE.Object3D; stars: number; t: number } | null = null;
  showcase(look: Look, stars: number) {
    this.clearShowcase();
    const sam = this.makeChef();
    this.applyLook(sam, look);
    sam.ring.visible = false;
    sam.root.position.set(-0.35, 0, GD / 2 + 1.35);
    const lyle = new THREE.Group();
    const body = this.custPart('OU_Cust_office_Body'), head = this.custPart('OU_Cust_office_Head');
    lyle.add(body, head);
    lyle.position.set(0.8, 0, GD / 2 + 1.15); lyle.rotation.y = -0.45;
    this.dynamic.add(lyle);
    this.show = { sam, lyle, lyleHead: head, stars, t: 0 };
    for (const cv of this.customers.values()) cv.root.visible = false;
  }
  clearShowcase() {
    if (!this.show) return;
    this.show.sam.root.removeFromParent(); this.show.lyle.removeFromParent();
    this.show = null;
    for (const cv of this.customers.values()) cv.root.visible = true;
  }
  private updateShowcase(dt: number, t: number) {
    const sh = this.show; if (!sh) return;
    sh.t += dt;
    const sam = sh.sam, st = sh.stars;
    sam.root.rotation.y = 0.15;
    const k = Math.min(1, dt * 10);
    let aL = 0, aR = 0, zL = 0, zR = 0, fL = 0, fR = 0, open = 0, hx = 0, hz = 0, y = 0;
    if (st >= 2) {
      // jumping for joy, arms up
      const ph = (sh.t * 1.6) % 1;
      y = Math.sin(Math.min(1, ph / 0.55) * Math.PI) * (st === 3 ? 0.38 : 0.25);
      aL = -0.2; aR = -0.2; zL = 2.25 + Math.sin(sh.t * 10) * 0.15; zR = -2.25 + Math.sin(sh.t * 10) * 0.15; fL = 0.45; fR = -0.45; open = 3;
      if (ph < 0.02 && sh.t > 0.5) this.starBurst(sam.root.position.x, 1.3, sam.root.position.z, 3);
    } else if (st === 1) {
      // a relieved little wave
      aR = -0.1; zR = -1.2; fR = -1.55 - Math.sin(sh.t * 8) * 0.4; open = 2; aL = 0; hz = Math.sin(sh.t * 2) * 0.08;
    } else {
      // head down, arms hanging
      hx = 0.45; aL = 0.1; aR = 0.1; zL = -0.12; zR = 0.12; y = 0;
    }
    sam.root.position.y = y;
    this.poseArms(sam, k, aL, aR, zL, zR, fL, fR, open);
    sam.head.rotation.x += (hx - sam.head.rotation.x) * k; sam.head.rotation.z += (hz - sam.head.rotation.z) * k;
    sam.body.position.y = (sam.hipY ?? 0.4) + Math.sin(t * 2.2) * 0.008;
    this.updateFace(sam, dt, st >= 2 ? 'Grin' : st === 1 ? 'Smile' : 'O', st >= 2 ? 'up' : st === 1 ? 'calm' : 'worried');
    // Lyle claps (bounces), nods, or shakes his head
    const L = sh.lyleHead;
    if (st >= 2) { sh.lyle.position.y = Math.abs(Math.sin(sh.t * 7)) * 0.06; L.rotation.x = 0; L.rotation.y = 0; }
    else if (st === 1) { sh.lyle.position.y = 0; L.rotation.x = Math.max(0, Math.sin(sh.t * 4)) * 0.25; L.rotation.y = 0; }
    else { sh.lyle.position.y = 0; L.rotation.y = Math.sin(sh.t * 5) * 0.35; L.rotation.x = 0.1; }
  }

  // ------------------------------------------------------------------ food
  private foodModel(icon: string): THREE.Object3D {
    const map: Record<string, string> = {
      roll: 'OU_F_Roll', lettuce: 'OU_F_Lettuce', lettuce_chopped: 'OU_F_LettuceChopped', tomato: 'OU_F_Tomato', tomato_sliced: 'OU_F_TomatoSliced',
      cheese: 'OU_F_Cheese', cheese_sliced: 'OU_F_CheeseSliced', ham: 'OU_F_Ham', chicken_raw: 'OU_F_ChickenRaw', chicken_cooked: 'OU_F_ChickenCooked', burnt: 'OU_F_Burnt',
      bun: 'OU_F_Bun', patty_raw: 'OU_F_PattyRaw', patty_cooked: 'OU_F_PattyCooked', potato: 'OU_F_Potato', chips_raw: 'OU_F_ChipsRaw', fries: 'OU_F_Fries',
      cup: 'OU_F_Cup', shake: 'OU_F_Shake', drum_raw: 'OU_F_DrumRaw', drum_breaded: 'OU_F_DrumBreaded', drum_cooked: 'OU_F_DrumCooked',
      wings_raw: 'OU_F_WingsRaw', wings_breaded: 'OU_F_WingsBreaded', wings_cooked: 'OU_F_WingsCooked', cabbage: 'OU_F_Cabbage', slaw: 'OU_F_Slaw',
      dough: 'OU_F_Dough', biscuit: 'OU_F_Biscuit',
    };
    const o = this.part(this.food, map[icon] ?? 'OU_F_Roll');
    o.position.set(0, 0, 0);
    const g = new THREE.Group(); g.add(o); g.scale.setScalar(FOOD_SCALE);
    return g;
  }

  private itemKey(it: Item | null): string {
    if (!it) return '';
    if (it.t === 'ing') return `i:${it.kind}:${it.state}${it.perfect ? ':p' : ''}`;
    if (it.t === 'plate') return `p:${[...it.items].sort().join(',')}${it.toast ? ':t' : ''}`;
    if (it.t === 'dirty') return `d:${it.n}`;
    if (it.t === 'box') return `b:${it.kind}`;
    return 'ext';
  }

  private makeItem(it: Item): THREE.Object3D {
    if (it.t === 'ing') {
      const f = this.foodModel(ingIcon(it.kind, it.state));
      if ((it.kind === 'roll' || it.kind === 'bun') && it.state === 'cooked') this.toastTint(f, it.perfect ? 0.55 : 0.4);
      if (it.perfect) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex('star'), transparent: true, depthWrite: false }));
        s.scale.setScalar(0.16 / FOOD_SCALE); s.position.set(0.12 / FOOD_SCALE, 0.22 / FOOD_SCALE, 0); s.name = 'pstar';
        f.add(s);
      }
      return f;
    }
    if (it.t === 'box') {
      const g = new THREE.Group();
      const b = this.part(this.delivery, 'OU_Del_Box'); g.add(b);
      // a label on top saying what is inside
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(ingIcon(it.kind, 'raw')), transparent: true, depthTest: false }));
      s.scale.setScalar(0.22); s.position.set(0, 0.48, 0); s.renderOrder = 10;
      g.add(s);
      return g;
    }
    if (it.t === 'ext') { const o = this.part(this.food, 'OU_F_Extinguisher'); o.position.set(0, 0, 0); return o; }
    if (it.t === 'dirty') {
      const g = new THREE.Group();
      for (let k = 0; k < Math.min(it.n, 6); k++) { const p = this.part(this.food, 'OU_F_PlateDirty'); p.position.set(0, k * 0.035, 0); g.add(p); }
      g.scale.setScalar(1.15);
      return g;
    }
    const pl = this.makePlate(it.items);
    if (it.toast) { const bun = pl.getObjectByName('bread'); if (bun) this.toastTint(bun, 0.45); }
    return pl;
  }
  /** golden-brown toast on a roll's materials */
  private toastTint(o: THREE.Object3D, k: number) {
    const gold = new THREE.Color('#b8651e');
    o.traverse(c => {
      const m = c as THREE.Mesh;
      if (!m.isMesh || m.name === '__ink') return;
      const mm = (m.material as THREE.MeshStandardMaterial).clone();
      if (/Bread|Roll|Sub|Crust|Bun/i.test(mm.name) || /Roll|Sub/.test(m.name)) mm.color.lerp(gold, k);
      m.material = mm;
    });
  }
  /** the little "3 left" / "EMPTY" tag over a crate */
  private stockTexCache = new Map<number, THREE.Texture>();
  private stockTex(n: number) {
    let t = this.stockTexCache.get(n);
    if (!t) {
      t = canvasTex(160, 80, g => {
        const empty = n <= 0;
        g.fillStyle = empty ? '#ff5a4a' : '#ffc93a'; g.strokeStyle = '#ffffff'; g.lineWidth = 6;
        g.beginPath(); g.roundRect(5, 5, 150, 70, 30); g.fill(); g.stroke();
        g.fillStyle = empty ? '#ffffff' : '#5a3a10'; g.font = '700 34px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(empty ? 'EMPTY' : `${n} LEFT`, 80, 42);
      });
      this.stockTexCache.set(n, t);
    }
    return t;
  }

  private makePlate(items: Kind[]): THREE.Object3D {
    const g = new THREE.Group();
    // the lid (top half of the roll or bun) only goes on once the plate holds a whole menu item, so a finished
    // order looks like its menu picture and one still being built is an open sandwich showing its fillings
    // (fries and a shake sit beside a burger, so they don't count towards its lid)
    const main = (l: Kind[]) => l.filter(k => k !== 'potato' && k !== 'cup');
    const done = Object.values(RECIPES).some(r => { const m = main(r.items), have = main(items); return m.length > 1 && m.length === have.length && m.every(k => have.includes(k)); });
    const p = this.part(this.food, 'OU_F_Plate'); p.position.set(0, 0, 0); g.add(p);
    const inner = new THREE.Group(); g.add(inner);
    if (items.includes('roll')) {
      let y = 0.035;
      const bot = this.part(this.food, 'OU_F_SubBottom'); bot.position.set(0, y, 0); inner.add(bot);
      y += 0.06;
      // stacked like the menu pictures: salad at the bottom, the meat, cheese on top
      const order: [Kind, string][] = [['lettuce', 'OU_F_LayerLettuce'], ['tomato', 'OU_F_LayerTomato'], ['chicken', 'OU_F_LayerChicken'], ['ham', 'OU_F_LayerHam'], ['cheese', 'OU_F_LayerCheese']];
      for (const [k, n] of order) if (items.includes(k)) { const l = this.part(this.food, n); l.position.set(0, y, 0); inner.add(l); y += 0.028; }
      if (done) { const top = this.part(this.food, 'OU_F_SubTop'); top.position.set(0, y + 0.012, 0); inner.add(top); }
      inner.rotation.y = Math.PI / 2;
      inner.name = 'bread';
    } else if (items.includes('bun')) {
      // a burger stacked up, with fries and a shake beside it
      const stack = new THREE.Group(); stack.name = 'bread'; inner.add(stack);
      const sides = items.filter(k => k === 'potato' || k === 'cup');
      stack.position.x = sides.length ? -0.07 : 0;
      let y = 0.035;
      const bot = this.part(this.food, 'OU_F_BunBottom'); bot.position.set(0, y, 0); stack.add(bot);
      y += 0.05;
      const order: [Kind, string, number][] = [['lettuce', 'OU_F_BLayerLettuce', 0.022], ['patty', 'OU_F_BLayerPatty', 0.038], ['cheese', 'OU_F_BLayerCheese', 0.012], ['tomato', 'OU_F_BLayerTomato', 0.02]];
      for (const [k, n, h] of order) if (items.includes(k)) { const l = this.part(this.food, n); l.position.set(0, y, 0); stack.add(l); y += h; }
      if (done) { const top = this.part(this.food, 'OU_F_BunTop'); top.position.set(0, y, 0); stack.add(top); }
      stack.scale.setScalar(sides.length ? 0.85 : 1);
      sides.forEach((k, i) => {
        const f = this.foodModel(KEY_ICON[k]);
        f.scale.multiplyScalar(0.55);
        f.position.set(0.11, 0.035, (i - (sides.length - 1) / 2) * 0.12);
        inner.add(f);
      });
    } else {
      items.forEach((k, i) => {
        const f = this.foodModel(KEY_ICON[k]);
        f.scale.multiplyScalar(0.62);
        const a = (i / Math.max(1, items.length)) * Math.PI * 2;
        f.position.set(items.length > 1 ? Math.cos(a) * 0.07 : 0, 0.035, items.length > 1 ? Math.sin(a) * 0.07 : 0);
        inner.add(f);
      });
    }
    g.scale.setScalar(1.25);
    // the little picture bubble of what is on the plate
    if (items.length) {
      const icons = new THREE.Group();
      const n = items.length, w = 0.2;
      items.forEach((k, i) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(KEY_ICON[k]), depthTest: false, transparent: true }));
        s.scale.set(w, w, 1); s.position.set((i - (n - 1) / 2) * w * 0.9, 0.55, 0); s.renderOrder = 10;
        icons.add(s);
      });
      const bg = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.pillTex(), depthTest: false, transparent: true, opacity: 0.92 }));
      bg.scale.set(n * w * 0.9 + 0.1, w + 0.06, 1); bg.position.set(0, 0.55, 0); bg.renderOrder = 9;
      icons.add(bg);
      icons.scale.setScalar(1 / 1.25);
      icons.name = 'icons';
      g.add(icons);
    }
    return g;
  }

  private _pill: THREE.Texture | null = null;
  private pillTex() {
    if (!this._pill) this._pill = canvasTex(128, 64, g => {
      g.fillStyle = '#ffffff'; g.strokeStyle = '#8cd12e'; g.lineWidth = 6;
      g.beginPath(); g.roundRect(4, 4, 120, 56, 26); g.fill(); g.stroke();
    });
    return this._pill;
  }

  // ------------------------------------------------------------------ per frame
  update(game: Game, dt: number, t: number, active: boolean[] = []) {
    this.lastGame = game;
    this.updateVan(dt);
    // things on counters
    for (const tile of game.tiles) {
      if (tile.type === 'floor') continue;
      let it: Item | null = tile.item;
      // racks, the return hatch and the sink show their plates
      if (tile.type === 'rack' && tile.plates > 0 && !it) it = { t: 'plate', items: [] } as Item;
      let key = this.itemKey(it);
      if (tile.type === 'rack' && tile.plates > 0) key = 'rack:' + tile.plates;
      if (tile.type === 'return' || tile.type === 'sink') key = tile.plates > 0 ? `${tile.type}:${tile.plates}` : '';
      const cur = this.tileItems.get(tile);
      if (!cur || cur.key !== key) {
        cur?.obj?.removeFromParent();
        let obj: THREE.Object3D | null = null;
        if (key.startsWith('rack:')) {
          obj = new THREE.Group();
          for (let k = 0; k < Math.min(tile.plates, 6); k++) { const p = this.part(this.food, 'OU_F_Plate'); p.position.set(0, k * 0.03, 0); obj.add(p); }
          obj.scale.setScalar(1.15);
        } else if (key.startsWith('return:') || key.startsWith('sink:')) {
          obj = this.makeItem({ t: 'dirty', n: tile.plates });
        } else if (it?.t === 'ing' && game.choppable(tile)) {
          // the whole thing shrinks as the chopped pile grows beside it
          obj = new THREE.Group();
          const raw = this.foodModel(ingIcon(it.kind, 'raw')), cut = this.foodModel(ingIcon(it.kind, 'chopped'));
          raw.position.x = -0.06; cut.position.x = 0.1; cut.scale.setScalar(0.001);
          obj.add(raw, cut);
          obj.userData.chop = { raw, cut };
        } else if (it && tile.type === 'oven' && it.t === 'ing' && tile.variant !== 'shake' && it.state !== 'burnt') {
          obj = this.makeItem(it);
          const mats: { m: THREE.MeshStandardMaterial; c: THREE.Color }[] = [];
          obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.name !== '__ink') { const mm = (m.material as THREE.MeshStandardMaterial).clone(); m.material = mm; mats.push({ m: mm, c: mm.color.clone() }); } });
          obj.userData.cook = { mats, raw: it.state === 'raw' };
        } else if (it) obj = this.makeItem(it);
        if (obj) {
          const top = tile.type === 'bin' ? 0.7 : tile.type === 'oven' ? H + 0.07 : tile.type === 'sink' ? H - 0.02 : tile.type === 'crate' ? H + 0.31 : H + 0.005;
          obj.position.set(tile.x, top, tile.z);
          if (tile.type === 'oven') {
            if (tile.variant === 'toaster') { obj.scale.multiplyScalar(0.7); obj.position.y += 0.02; }
            else if (tile.variant === 'shake') { obj.position.y = H + 0.04; obj.position.x += Math.sin(tile.rot) * 0.2; obj.position.z += Math.cos(tile.rot) * 0.2; obj.scale.multiplyScalar(0.8); }
            else { obj.scale.multiplyScalar(0.85); obj.position.y = H + (tile.variant === 'fryer' ? 0.08 : 0.06); }
          }
          if (tile.type === 'board' || tile.type === 'counter') obj.rotation.y = tile.rot;
          this.dynamic.add(obj);
        }
        this.tileItems.set(tile, { key, obj });
      }
      // work bars
      const prog = game.progress(tile);
      const ent = this.tileItems.get(tile)!;
      if (ent.obj?.userData.chop) {
        const { raw, cut } = ent.obj.userData.chop as { raw: THREE.Object3D; cut: THREE.Object3D };
        const p = Math.min(1, prog);
        raw.scale.set(FOOD_SCALE * (1 - p * 0.55), FOOD_SCALE * (1 - p * 0.75), FOOD_SCALE * (1 - p * 0.55));
        cut.scale.setScalar(FOOD_SCALE * Math.max(0.001, Math.min(1, p * 1.25)));
      }
      if (ent.obj?.userData.cook) {
        const ck = ent.obj.userData.cook as { mats: { m: THREE.MeshStandardMaterial; c: THREE.Color }[]; raw: boolean };
        // raw chicken turns golden as it cooks; cooked chicken darkens as it gets close to burning
        const brown = new THREE.Color('#c98236'), char = new THREE.Color('#3b2a1c');
        const k = ck.raw ? Math.min(1, prog) * 0.75 : game.burnRisk(tile) * 0.8;
        for (const { m, c } of ck.mats) m.color.copy(c).lerp(ck.raw ? brown : char, k);
      }
      const showBar = prog > 0 && prog < 1 && (tile.type !== 'oven' || (tile.item?.t === 'ing' && tile.item.state === 'raw'));
      let bar = this.bars.get(tile);
      if (showBar && !bar) {
        const g = new THREE.Group();
        const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#1f2a1a', depthTest: false, transparent: true, opacity: 0.8 }));
        bg.scale.set(0.62, 0.11, 1); bg.renderOrder = 20;
        const fill = new THREE.Sprite(new THREE.SpriteMaterial({ color: '#7fe03a', depthTest: false }));
        fill.center.set(0, 0.5); fill.position.x = -0.28; fill.scale.set(0.56, 0.07, 1); fill.renderOrder = 21;
        g.add(bg, fill);
        g.position.set(tile.x, H + 0.95, tile.z);
        this.dynamic.add(g);
        bar = { g, fill }; this.bars.set(tile, bar);
      }
      if (bar) {
        // (no work bars on the title screen: they floated over the logo, top left)
        bar.g.visible = showBar && !this.titleOn;
        bar.fill.scale.x = 0.56 * Math.min(1, prog);
        (bar.fill.material as THREE.SpriteMaterial).color.set(tile.type === 'oven' ? '#ffb43a' : tile.type === 'sink' ? '#55c8ff' : '#7fe03a');
      }
      // oven glow and warnings
      const glow = this.ovenGlow.get(tile);
      if (glow) {
        const cooking = tile.item?.t === 'ing' && tile.fire <= 0;
        const m = glow.material as THREE.MeshBasicMaterial;
        m.opacity += ((cooking ? 0.55 + Math.sin(t * 9) * 0.08 : 0) - m.opacity) * Math.min(1, dt * 6);
        const risk = game.burnRisk(tile);
        const golden = game.perfectNow(tile);
        m.color.set(golden ? '#ffe25a' : risk > 0.6 || (tile.item?.t === 'ing' && tile.item.state === 'burnt') ? '#ff4a2a' : '#ff9a3a');
        if (golden) m.opacity = 0.75 + Math.sin(t * 16) * 0.2;
        let now = this.ovenNow.get(tile);
        if (golden && !now) {
          now = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.nowTex(), transparent: true, depthTest: false }));
          now.scale.set(0.84, 0.42, 1); now.renderOrder = 23; now.position.set(tile.x, H + 1.0, tile.z);
          this.dynamic.add(now); this.ovenNow.set(tile, now);
        }
        if (now) {
          now.visible = golden;
          if (golden) { const k = 1 + Math.max(0, Math.sin(t * 10)) * 0.12; now.scale.set(0.84 * k, 0.42 * k, 1); if (dt > 0 && Math.random() < dt * 10) this.spark(tile.x + (Math.random() - 0.5) * 0.5, H + 0.45, tile.z + (Math.random() - 0.5) * 0.4); }
        }
      }
      // crates show what is left once they run low
      const st = this.stockTags.get(tile);
      if (st) {
        const n = tile.stock, show = n <= 3 ? n : -1;
        if (show !== st.shown) { st.shown = show; st.tag.visible = show >= 0; if (show >= 0) (st.tag.material as THREE.SpriteMaterial).map = this.stockTex(show); }
        if (st.tag.visible) st.tag.position.y = H + 0.85 + Math.abs(Math.sin(t * (n <= 0 ? 7 : 3))) * 0.06;
        const foods = this.stations.get(tile)?.userData.foods as THREE.Object3D[] | undefined;
        if (foods) foods.forEach((f, i) => { f.visible = n > i * (game.stockMax / 3); });
      }
      if (tile.type === 'oven' && tile.item?.t === 'ing' && tile.fire <= 0 && dt > 0) {
        const risk = game.burnRisk(tile), burnt = tile.item.state === 'burnt';
        const fryer = tile.variant === 'fryer', shake = tile.variant === 'shake';
        if (burnt || risk > 0.6) { if (Math.random() < dt * (burnt ? 5 : 3.2)) this.puff(tile.x + (Math.random() - 0.5) * 0.3, H + 0.5, tile.z + (Math.random() - 0.5) * 0.2, '#6b625a', 0.07, 1.1, 0.45); }
        // soft white steam curling up off whatever is cooking (none off the cold shake machine)
        else if (!shake && Math.random() < dt * (fryer ? 6 : 4)) this.steam(tile.x + (Math.random() - 0.5) * 0.3, H + (fryer ? 0.12 : 0.45), tile.z + (Math.random() - 0.5) * 0.25);
        // sizzle: hot oil popping in the fryer basket, little gold sparks at the toaster's mouth
        if (!burnt && fryer && Math.random() < dt * 14) this.oilPop(tile.x + (Math.random() - 0.5) * 0.38, H + 0.06, tile.z + (Math.random() - 0.5) * 0.3);
        else if (!burnt && !shake && Math.random() < dt * 4) this.spark(tile.x + Math.sin(tile.rot) * 0.3, H + 0.25, tile.z + Math.cos(tile.rot) * 0.3);
      }
      if (tile.type === 'sink' && tile.plates > 0 && dt > 0 && Math.random() < dt * 2.5) this.bubble(tile.x + (Math.random() - 0.5) * 0.4, H + 0.05, tile.z + (Math.random() - 0.5) * 0.3, 0.6);
      const risky = tile.type === 'oven' && (game.burnRisk(tile) > 0.55 || (tile.item?.t === 'ing' && tile.item.state === 'burnt' && tile.fire <= 0));
      let w = this.warns.get(tile);
      if (risky && !w) {
        w = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.warnTex(), depthTest: false, transparent: true }));
        w.scale.set(0.42, 0.42, 1); w.position.set(tile.x, H + 1.15, tile.z); w.renderOrder = 22;
        this.dynamic.add(w); this.warns.set(tile, w);
      }
      if (w) { w.visible = risky && Math.sin(t * (game.burnRisk(tile) > 0.85 ? 22 : 12)) > -0.2; }
      // fire
      let fl = this.flames.get(tile);
      if (tile.fire > 0 && !fl) { fl = this.makeFlames(); fl.position.set(tile.x, tile.type === 'bin' ? 0.7 : H, tile.z); this.dynamic.add(fl); this.flames.set(tile, fl); }
      if (fl) {
        if (tile.fire <= 0) { fl.removeFromParent(); this.flames.delete(tile); }
        else {
          const s = 0.45 + 0.55 * tile.fire;
          fl.children.forEach((c, i) => {
            if (c.userData.glow) { ((c as THREE.Sprite).material as THREE.SpriteMaterial).opacity = (0.5 + Math.random() * 0.25) * s; return; }
            const [w, h] = c.userData.base as number[];
            c.scale.set(w * s * (1 + Math.sin(t * 13 + i * 2) * 0.12), h * s * (1 + Math.sin(t * 17 + i * 1.7) * 0.22 + Math.random() * 0.08), 1);
            ((c as THREE.Sprite).material as THREE.SpriteMaterial).rotation = Math.sin(t * 6 + i) * 0.12;
          });
          // dark smoke and rising embers
          if (dt > 0 && Math.random() < dt * 6) this.smoke(tile.x + (Math.random() - 0.5) * 0.3, H + 0.8, tile.z + (Math.random() - 0.5) * 0.2);
          if (dt > 0 && Math.random() < dt * 14) this.ember(tile.x + (Math.random() - 0.5) * 0.5, H + 0.3, tile.z + (Math.random() - 0.5) * 0.5);
        }
      }
    }

    // the fire's flickering light and the smoky haze that builds while anything burns
    const burning = game.tiles.filter(tl => tl.fire > 0);
    if (burning.length && !this.fireLight) { this.fireLight = new THREE.PointLight('#ff8a3a', 0, 7, 1.5); this.dynamic.add(this.fireLight); }
    if (this.fireLight) {
      if (burning.length) {
        let fx = 0, fz = 0; for (const b of burning) { fx += b.x; fz += b.z; }
        this.fireLight.position.set(fx / burning.length, H + 1.0, fz / burning.length);
        this.fireLight.intensity = (2.2 + Math.random() * 1.4) * Math.min(2, burning.length);
      } else this.fireLight.intensity *= Math.max(0, 1 - dt * 6);
    }
    this.haze += ((burning.length ? Math.min(1, 0.45 + burning.length * 0.18) : 0) - this.haze) * Math.min(1, dt * (burning.length ? 0.6 : 0.35));
    const fog = this.scene.fog as THREE.Fog;
    if (this.haze > 0.01) {
      if (!fog) this.scene.fog = new THREE.Fog('#6d6660', 10, 200);
      const f = this.scene.fog as THREE.Fog;
      f.near = 8; f.far = 200 - this.haze * 168;
    } else if (fog) this.scene.fog = null;
    if (this.sign) {
      this.sign.lit = Math.max(0, this.sign.lit - dt);
      const on = this.sign.lit > 0;
      (this.sign.halo.material as THREE.SpriteMaterial).opacity = on ? Math.min(1, this.sign.lit) * (0.55 + Math.sin(t * 10) * 0.15) : 0;
      this.sign.bulbs.forEach((b, i) => (b.material as THREE.MeshBasicMaterial).color.set(on ? ((Math.floor(t * 8) + i) % 3 === 0 ? '#fff6b0' : '#ffc93a') : '#7a6a3a'));
    }
    // where the camera leans: the middle of the cooks being played
    const live = game.chefs.filter(c => c.player >= 0);
    if (live.length) {
      let fx = 0, fz = 0;
      for (const c of live) { fx += c.x; fz += c.z; }
      this.focus.set(fx / live.length, 0, fz / live.length);
    }
    // chefs
    game.chefs.forEach((ch, i) => this.updateChef(this.chefs[i], ch, dt, t, game, active[i] ?? (ch.player >= 0)));
    // on the title the two chefs at the counter stand in for the demo kitchen's own cook, who stays out of sight
    if (this.titleOn) for (const c of this.chefs) { c.root.visible = false; c.label.visible = false; }
    else for (const c of this.chefs) c.root.visible = true;

    // target highlights for each player
    this.highlights.forEach(h => (h.visible = false));
    for (const ch of game.chefs) {
      if (ch.player < 0) continue;
      const tg = game.target(ch);
      const h = this.highlights[ch.player];
      if (!tg || !h) continue;
      h.visible = !this.titleOn;
      h.position.set(tg.x, (tg.type === 'bin' ? 0.68 : H) + 0.012, tg.z);
      const s = 0.95 + Math.sin(t * 6) * 0.03;
      h.scale.set(s, 1, s);
      ((h.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 6) * 0.2;
    }
    // the station under the mouse pointer
    if (this.hoverHl) {
      const hv = this.hover;
      this.hoverHl.visible = !!hv && !this.titleOn;
      if (hv) {
        this.hoverHl.position.set(hv.x, (hv.type === 'bin' ? 0.68 : hv.type === 'floor' ? 0 : H) + 0.014, hv.z);
        ((this.hoverHl.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 5) * 0.1;
      }
    }
    // delivery boxes: an arrow over a box waiting to be picked up, and over the crate a carried box fills
    {
      const spots: Tile[] = [];
      for (const ch of game.chefs) {
        if (ch.hold?.t !== 'box') continue;
        const k = ch.hold.kind;
        const c = game.tiles.find(t => t.type === 'crate' && t.kind === k);
        if (c && !spots.includes(c)) spots.push(c);
      }
      for (const tl of game.tiles) if (tl.item?.t === 'box' && !spots.includes(tl)) spots.push(tl);
      this.guides.forEach((g, i) => {
        const tl = spots[i];
        g.visible = !!tl && !this.titleOn;
        if (!g.visible || !tl) return;
        const bob = Math.abs(Math.sin(t * 4.2 + i));
        g.position.set(tl.x, H, tl.z);
        const arrow = g.getObjectByName('arrow')!, ring = g.getObjectByName('ring') as THREE.Mesh;
        arrow.position.y = (tl.item?.t === 'box' ? 0.6 : 1.12) + bob * 0.22;
        arrow.rotation.y = t * 2;
        ring.position.y = 0.015;
        const s = 0.9 + bob * 0.12; ring.scale.set(s, s, s);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + bob * 0.35;
      });
    }
    // a faint ghost of what you are carrying where it would land
    for (let p = 0; p < 4; p++) {
      const ch = game.chefs.find(c => c.player === p);
      const tg = ch && ch.hold ? game.target(ch) : null;
      let ok = false;
      if (ch?.hold && tg && !tg.item && tg.fire <= 0) {
        ok = tg.type === 'counter' || (tg.type === 'board' && ch.hold.t === 'ing') || (tg.type === 'oven' && ch.hold.t === 'ing' && game.ovenTakes(ch.hold, tg));
      }
      const gk = ok ? this.itemKey(ch!.hold) : '';
      let gh = this.ghosts[p];
      if (!gh || gh.key !== gk) {
        gh?.obj?.removeFromParent();
        let obj: THREE.Object3D | null = null;
        if (ok) {
          obj = this.makeItem(ch!.hold!);
          obj.getObjectByName('icons')?.removeFromParent();
          const mat = new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[p], transparent: true, opacity: 0.38, depthWrite: false });
          obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.name === '__ink') m.visible = false; else { m.material = mat; m.castShadow = false; } } });
          this.dynamic.add(obj);
        }
        gh = this.ghosts[p] = { key: gk, obj };
      }
      if (gh.obj && tg) {
        gh.obj.position.set(tg.x, (tg.type === 'oven' ? H + 0.09 : H + 0.01) + Math.sin(t * 4) * 0.02, tg.z);
        gh.obj.scale.setScalar(tg.type === 'oven' ? 0.7 : 1);
        gh.obj.rotation.y = tg.rot;
      }
    }
    // the floor mess slowly gets mopped up, and is sent to the screen a few times a second
    if (this.mess) {
      this.messT += dt;
      if (this.messT > 2) {
        this.messT = 0;
        const g = this.mess.g; g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, 0, this.mess.c.width, this.mess.c.height); g.restore();
        this.mess.dirty = true;
      }
      this.messUp += dt;
      if (this.mess.dirty && this.messUp > 0.25) { this.mess.t.needsUpdate = true; this.mess.dirty = false; this.messUp = 0; }
    }

    if (!this.show) this.updateCustomers(game, dt, t);
    this.updateWalkers(dt);
    this.updateDoors(dt);
    this.updateShowcase(dt, t);
    this.updateTitle(dt, t);
    // the chefs' skeletons follow their stand-in joints
    for (const cv of this.rigged) { if (!cv.root.parent) { this.rigged.delete(cv); continue; } this.syncRig(cv); }
    this.updateParticles(dt);
  }

  private _warn: THREE.Texture | null = null;
  private warnTex() {
    if (!this._warn) this._warn = canvasTex(128, 128, g => {
      g.fillStyle = '#ff3b2f'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.stroke();
      g.fillStyle = '#ffffff'; g.font = '900 84px Fredoka, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 64, 70);
    });
    return this._warn;
  }

  private makeFlames(): THREE.Group {
    const g = new THREE.Group();
    // layered flame sprites that flicker, round a hot core
    for (const [x, z, h, w] of [[0, 0, 1.0, 0.55], [0.17, 0.08, 0.7, 0.4], [-0.17, -0.05, 0.75, 0.42], [0.05, -0.15, 0.6, 0.34], [-0.06, 0.15, 0.55, 0.32]]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flameTex(), transparent: true, depthWrite: false }));
      sp.center.set(0.5, 0.08);
      sp.scale.set(w, h, 1); sp.position.set(x, 0, z);
      sp.userData.base = [w, h];
      g.add(sp);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowDot(), color: '#ff8a2a', transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.6, 1.6, 1); glow.position.y = 0.25; glow.userData.glow = true;
    g.add(glow);
    return g;
  }

  private updateChef(cv: ChefView, ch: Chef, dt: number, t: number, game: Game, active: boolean) {
    cv.root.position.set(ch.x, 0, ch.z);
    cv.root.rotation.y = ch.face;
    const moving = Math.min(1, ch.speed / 3.4);
    // quicker, shorter steps: the painted chefs have long legs, and a wide swing threw the feet far apart (Philip 30 Nov)
    const wk = ch.walk * 1.6;
    const sw = Math.sin(wk) * 0.36 * moving;
    const holding = !!ch.hold;
    // a little hop when an order goes out, a squash when something is picked up or put down
    cv.hop = Math.max(0, cv.hop - dt * 2.2);
    cv.bump = Math.max(0, cv.bump - dt * 6);
    const hopY = Math.sin(cv.hop * Math.PI) * 0.32;
    const squash = Math.sin(cv.bump * Math.PI) * 0.12 - (cv.hop > 0.85 ? (cv.hop - 0.85) * 0.8 : 0);
    cv.root.position.y = hopY;
    cv.root.scale.set(CHEF_SCALE * (1 + squash * 0.5), CHEF_SCALE * (1 - squash), CHEF_SCALE * (1 + squash * 0.5));
    cv.legL.rotation.x = cv.base.legL.x + sw + (cv.hop > 0 ? 0.5 * Math.sin(cv.hop * Math.PI) : 0);
    cv.legR.rotation.x = cv.base.legR.x - sw + (cv.hop > 0 ? 0.5 * Math.sin(cv.hop * Math.PI) : 0);
    const bob = Math.abs(Math.cos(wk)) * 0.035 * moving + (moving < 0.1 ? Math.sin(t * 2.2 + ch.id) * 0.006 : 0);
    // the painted chefs' hips sit higher than the old models' (their own height, not 0.4)
    cv.body.position.y = (cv.hipY ?? 0.4) + bob + (ch.dash > 0 ? -0.03 : 0);
    cv.body.rotation.x = ch.dash > 0 ? 0.35 : moving * (ch.sprint ? 0.2 : 0.1) + (holding ? -0.04 : 0);
    cv.body.rotation.z = Math.sin(wk) * 0.05 * moving;
    // footsteps: a tiny scuff of dust on each step at speed
    const stepNow = Math.floor(wk / Math.PI);
    if (stepNow !== cv.step) { cv.step = stepNow; if (moving > 0.4) { this.footprint(ch.x, ch.z, ch.face, stepNow % 2 ? 1 : -1); if (moving > 0.6 && Math.random() < 0.35) this.puff(ch.x + (Math.random() - 0.5) * 0.2, 0.04, ch.z, '#e8dcc0', 0.06, 0.35, 0.25); } }
    // arms: swing when walking, forward when carrying, chopping, washing or spraying
    let aL = -sw * 1.2, aR = sw * 1.2, zL = 0, zR = 0;
    if (holding) { aL = -1.25 + Math.sin(wk) * 0.06 * moving; aR = -1.25 - Math.sin(wk) * 0.06 * moving; zL = -0.25; zR = 0.25; }
    if (ch.action === 'chop') { cv.chop += dt * 15; aR = -1.6 + Math.abs(Math.sin(cv.chop)) * 1.0; aL = -0.9; zL = -0.3; }
    if (ch.action === 'wash') { cv.chop += dt * 11; aL = -1.05 + Math.sin(cv.chop) * 0.3; aR = -1.05 + Math.sin(cv.chop + Math.PI) * 0.3; zL = -0.25 + Math.cos(cv.chop) * 0.12; zR = 0.25 + Math.cos(cv.chop + Math.PI) * 0.12; }
    if (ch.action === 'spray') { aL = -1.35; aR = -1.35; zL = -0.3; zR = 0.3; }
    if (!holding && ch.action === 'none' && moving < 0.1) { aL = Math.sin(t * 2 + ch.id) * 0.05; aR = -aL; }
    let fL = 0, fR = 0, open = 0;
    if (cv.hop > 0 && !holding) { aL = -0.3; aR = -0.3; zL = 2.2; zR = -2.2; fL = 0.4; fR = -0.4; open = 3; }
    if (cv.cheer > 0) { cv.cheer += dt; aL = -0.25; aR = -0.25; zL = 2.2 + Math.sin(cv.cheer * 9) * 0.25; zR = -2.2 + Math.sin(cv.cheer * 9) * 0.25; fL = 0.45; fR = -0.45; open = 3; }
    const k = Math.min(1, dt * 16);
    this.poseArms(cv, k, aL, aR, zL, zR, fL, fR, open);
    // the head looks down at the work, or glances at whatever the chef is facing
    let hx = Math.sin(t * 1.7 + ch.id) * 0.03, hy = 0;
    if (ch.action === 'chop' || ch.action === 'wash') hx = 0.3 + Math.sin(cv.chop * 0.5) * 0.04;
    else if (moving < 0.1 && ch.action === 'none') { hy = Math.sin(t * 0.6 + ch.id * 2) * 0.25; }
    else if (holding) hx = 0.12;
    cv.head.rotation.x += (hx - cv.head.rotation.x) * k;
    cv.head.rotation.y += (hy - cv.head.rotation.y) * k;
    // faces: panic at a fire, concentrate on the work, grin when an order goes out
    const fire = game.tiles.some(tl => tl.fire > 0);
    if (cv.hop > 0 || cv.cheer > 0) this.updateFace(cv, dt, 'Grin', 'up');
    else if (fire && ch.action !== 'spray') this.updateFace(cv, dt, 'O', 'worried');
    else if (ch.action !== 'none') this.updateFace(cv, dt, 'Flat', 'focus');
    else if (ch.sprint) this.updateFace(cv, dt, 'Grin', 'calm');
    else this.updateFace(cv, dt, 'Smile', 'calm');
    // ring under the chef: player colour, faint for the spare chef
    const ringMat = cv.ring.material as THREE.MeshBasicMaterial;
    if (ch.player >= 0) { ringMat.color.set(PLAYER_COLORS[ch.player]); ringMat.opacity = 0.9; } else { ringMat.color.set('#ffffff'); ringMat.opacity = 0.25; }
    cv.ring.visible = active || ch.player < 0;
    const word = active && ch.player >= 0 && ch.action === 'none' && this.showLabels ? game.actionLabel(ch) : '';
    if (word !== cv.word) {
      cv.word = word;
      if (word) { (cv.label.material as THREE.SpriteMaterial).map = this.labelTex(word, PLAYER_COLORS[ch.player]); (cv.label.material as THREE.SpriteMaterial).needsUpdate = true; }
    }
    cv.label.visible = !!word;
    if (word) { cv.label.position.set(ch.x, 1.86 + cv.root.position.y, ch.z); cv.label.scale.set(0.78, 0.24, 1); }
    // what the chef carries
    const key = this.itemKey(ch.hold);
    if (key !== cv.holdKey) {
      cv.hold.clear();
      if (ch.hold) {
        const o = this.makeItem(ch.hold);
        if (ch.hold.t === 'ext') { o.rotation.y = Math.PI / 2; o.position.set(0.0, -0.25, 0.02); }
        cv.hold.add(o);
      }
      cv.holdKey = key;
      cv.squash = 1; cv.bump = 1;
    }
    cv.squash = Math.max(0, cv.squash - dt * 5);
    cv.hold.position.y = 0.62 + bob + Math.sin(cv.squash * Math.PI) * 0.05;
    cv.hold.rotation.z = Math.sin(wk) * 0.06 * moving;
    if (ch.action === 'spray' && Math.random() < dt * 40) {
      const fx = Math.sin(ch.face), fz = Math.cos(ch.face);
      const p = this.puff(ch.x + fx * 0.6, 0.75, ch.z + fz * 0.6, '#f2f6ff', 0.18, 0.5, 0.45);
      p.vx = fx * 3.2 + (Math.random() - 0.5); p.vz = fz * 3.2 + (Math.random() - 0.5); p.vy = -0.2;
    }
    if (ch.dash > 0 && Math.random() < dt * 30) this.puff(ch.x, 0.08, ch.z, '#d9c7a4', 0.16, 0.4, 0.35);
    else if (ch.sprint && Math.random() < dt * 9) this.puff(ch.x - Math.sin(ch.face) * 0.25, 0.06, ch.z - Math.cos(ch.face) * 0.25, '#e8dcc0', 0.09, 0.4, 0.3);
  }

  // ------------------------------------------------------------------ customers
  private updateCustomers(game: Game, dt: number, t: number) {
    const serveTiles = game.tiles.filter(tl => tl.type === 'serve' && tl.variant !== 'hatch').sort((a, b) => a.x - b.x);
    const open = game.tickets.filter(tk => tk.state === 'open' && !tk.car && !tk.rider);
    const cars = game.tickets.filter(tk => tk.state === 'open' && tk.car);
    const hatch = game.tiles.find(tl => tl.variant === 'hatch');
    const pickup = game.tiles.find(tl => tl.variant === 'pickup');
    const seen = new Set<number>();
    game.tickets.forEach(tk => {
      seen.add(tk.id);
      let cv = this.customers.get(tk.id);
      if (!cv) { cv = this.makeCustomer(tk); this.customers.set(tk.id, cv); }
      if (cv.car && hatch) { this.updateCar(cv, tk, cars.indexOf(tk), hatch, dt, t); return; }
      if (tk.rider && pickup) { this.updateRider(cv, tk, pickup, dt, t); return; }
      const idx = open.indexOf(tk);
      if (tk.state === 'open') {
        const slot = serveTiles[idx % serveTiles.length] ?? serveTiles[0];
        const tx = slot.x, tz = slot.z + 0.95 + Math.floor(idx / serveTiles.length) * 0.75;
        // in through the door, round the end of the queue barrier, then up to the counter
        if (!cv.inQ && Math.hypot(tx - cv.x, GD / 2 + 2.3 - cv.z) < 0.12) cv.inQ = true;
        this.walkTo(cv, tx, cv.inQ ? tz : GD / 2 + 2.3, dt, 2.2);
        cv.state = 'wait';
        const frac = tk.left / tk.total;
        const arrived = !!cv.inQ && Math.hypot(tx - cv.x, tz - cv.z) < 0.06;
        const mood = frac > 0.55 ? 0 : frac > 0.25 ? 1 : 2;
        if (mood !== cv.mood) { cv.mood = mood; (cv.bubble.material as THREE.SpriteMaterial).map = this.bubbleTex(cv.icon, mood); }
        if (arrived) {
          cv.root.rotation.y = Math.PI;
          // happy: a gentle sway; getting impatient: tapping a foot; cross: shaking the head and fuming
          if (mood === 0) { cv.root.position.y = 0; cv.root.rotation.z = Math.sin(t * 1.6 + cv.seed) * 0.03; cv.head.rotation.z = 0; }
          if (mood === 1) { cv.root.position.y = Math.max(0, Math.sin(t * 7 + cv.seed)) * 0.035; cv.root.rotation.z = 0; cv.head.rotation.z = Math.sin(t * 2 + cv.seed) * 0.05; }
          if (mood === 2) {
            cv.root.position.y = Math.max(0, Math.sin(t * 11 + cv.seed)) * 0.045;
            cv.head.rotation.z = Math.sin(t * 9 + cv.seed) * 0.16;
            cv.puffT -= dt;
            if (cv.puffT <= 0) { cv.puffT = 0.35; this.puff(cv.x + (Math.random() - 0.5) * 0.2, 1.45, cv.z, '#8a8580', 0.06, 0.6, 0.7); }
          }
        }
        cv.bubble.visible = true;
        const pulse = mood === 2 ? 1 + Math.max(0, Math.sin(t * 8)) * 0.08 : 1;
        cv.bubble.scale.set(0.62 * pulse, 0.5 * pulse, 1);
        cv.bubble.position.y = 1.65 + Math.sin(t * 2 + cv.seed) * 0.03;
      } else {
        cv.t += dt;
        const happy = tk.state === 'served';
        if (cv.state !== 'done') {
          cv.state = 'done';
          (cv.bubble.material as THREE.SpriteMaterial).map = this.bubbleTex(cv.icon, happy ? 3 : 4);
          cv.bubble.visible = true;
          if (happy) this.starBurst(cv.x, 1.5, cv.z, 4);
          else for (let i = 0; i < 3; i++) this.puff(cv.x, 1.4, cv.z, '#6d6560', 0.1, 0.7, 0.8);
        }
        cv.bubble.visible = cv.t < 1.6;
        cv.root.rotation.z = 0;
        if (happy && cv.t < 0.9) {
          cv.root.position.y = Math.abs(Math.sin(cv.t * 7)) * 0.25;
          cv.head.rotation.z = Math.sin(cv.t * 10) * 0.15;
        } else if (!happy && cv.t < 0.6) {
          // a stamp of the foot first
          cv.root.position.y = Math.abs(Math.sin(cv.t * 16)) * 0.06;
          cv.head.rotation.x = 0.35;
        } else {
          cv.root.position.y = 0;
          // back out of the queue, then off through a side door
          const side = this.entrySide < 0 ? -1 : happy ? -1 : 1;
          cv.head.rotation.x = happy ? 0 : 0.3;
          cv.head.rotation.z = 0;
          if (cv.inQ) { this.walkTo(cv, cv.x, GD / 2 + 2.35, dt, happy ? 3.2 : 1.6); if (cv.z > GD / 2 + 2.3) cv.inQ = false; }
          else this.walkTo(cv, side * (GW / 2 + 3), View.DOOR_Z, dt, happy ? 3.2 : 1.6);
        }
      }
    });
    for (const [id, cv] of this.customers) if (!seen.has(id)) { cv.root.removeFromParent(); this.customers.delete(id); }
  }

  /** a delivery rider: in by the nearest side door to the pick-up slot, waits (fidgeting as time runs out), then heads back out */
  private updateRider(cv: CustView, tk: Ticket, p: Tile, dt: number, t: number) {
    const tx = p.x, tz = p.z + 1.0, side = p.x >= 0 ? 1 : -1;
    if (tk.state === 'open') {
      this.walkTo(cv, tx, tz, dt, 2.6);
      const frac = tk.left / tk.total;
      const mood = frac > 0.5 ? 0 : frac > 0.22 ? 1 : 2;
      if (mood !== cv.mood) { cv.mood = mood; (cv.bubble.material as THREE.SpriteMaterial).map = this.bubbleTex(cv.icon, mood); }
      if (Math.hypot(tx - cv.x, tz - cv.z) < 0.06) {
        cv.root.rotation.y = Math.PI;
        // checks the phone, then taps a foot, then hops from foot to foot
        cv.root.position.y = mood === 0 ? 0 : Math.max(0, Math.sin(t * (mood === 1 ? 7 : 12) + cv.seed)) * (mood === 1 ? 0.035 : 0.05);
        cv.head.rotation.x = mood === 0 ? 0.25 + Math.sin(t * 0.8 + cv.seed) * 0.05 : 0;
        cv.head.rotation.z = mood === 2 ? Math.sin(t * 9) * 0.12 : 0;
      }
      cv.bubble.visible = true;
      const pulse = mood === 2 ? 1 + Math.max(0, Math.sin(t * 8)) * 0.08 : 1;
      cv.bubble.scale.set(0.62 * pulse, 0.5 * pulse, 1);
      cv.bubble.position.y = 1.65 + Math.sin(t * 2 + cv.seed) * 0.03;
      return;
    }
    cv.t += dt;
    const happy = tk.state === 'served';
    if (cv.state !== 'done') {
      cv.state = 'done';
      (cv.bubble.material as THREE.SpriteMaterial).map = this.bubbleTex(cv.icon, happy ? 3 : 4);
      if (happy) {
        this.starBurst(cv.x, 1.5, cv.z, 5);
        // the order goes in a paper bag in the rider's hand
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.14), new THREE.MeshStandardMaterial({ color: '#c99a5e', roughness: 0.85 }));
        bag.position.set(0.26, 0.72, 0.1); cv.root.add(bag);
      }
    }
    cv.bubble.visible = cv.t < 1.6;
    cv.head.rotation.set(happy ? 0 : 0.3, 0, 0);
    if (happy && cv.t < 0.8) { cv.root.position.y = Math.abs(Math.sin(cv.t * 7)) * 0.2; return; }
    this.walkTo(cv, side * (GW / 2 + 3), View.DOOR_Z, dt, happy ? 3.4 : 2.2);
  }

  /** a drive-thru car: queues in the lane by the hatch, honks when fed up, drives off towards the back */
  private updateCar(cv: CustView, tk: Ticket, idx: number, hatch: Tile, dt: number, t: number) {
    const laneX = hatch.x + 1.75;
    cv.root.rotation.y = Math.PI;      // facing up the lane, away from the camera
    cv.bubble.position.y = 1.75 + Math.sin(t * 2 + cv.seed) * 0.03;
    if (tk.state === 'open') {
      const tz = hatch.z + idx * 2.15;
      const dz = tz - cv.z;
      if (Math.abs(dz) > 0.02) cv.z += Math.sign(dz) * Math.min(Math.abs(dz), 3.2 * dt);
      cv.x = laneX;
      const frac = tk.left / tk.total;
      const mood = frac > 0.55 ? 0 : frac > 0.25 ? 1 : 2;
      if (mood !== cv.mood) { cv.mood = mood; (cv.bubble.material as THREE.SpriteMaterial).map = this.bubbleTex(cv.icon, mood); }
      cv.bubble.visible = idx < 3;
      // a fed-up driver bounces the car
      cv.root.position.y = mood === 2 ? Math.max(0, Math.sin(t * 11 + cv.seed)) * 0.04 : 0;
    } else {
      cv.t += dt;
      const happy = tk.state === 'served';
      if (cv.state !== 'done') {
        cv.state = 'done';
        (cv.bubble.material as THREE.SpriteMaterial).map = this.bubbleTex(cv.icon, happy ? 3 : 4);
        if (happy) this.starBurst(cv.x, 1.5, cv.z, 4);
        else for (let i = 0; i < 3; i++) this.puff(cv.x, 0.4, cv.z + 1, '#6d6560', 0.12, 0.7, 0.5);
      }
      cv.bubble.visible = cv.t < 1.4;
      if (cv.t > 0.5) { cv.z -= Math.min(9, (cv.t - 0.5) * 9) * dt; if (Math.random() < dt * 12) this.puff(cv.x, 0.25, cv.z + 0.95, '#d8d2c8', 0.08, 0.5, 0.2); }
      cv.root.position.y = 0;
    }
    cv.root.position.x = cv.x; cv.root.position.z = cv.z;
  }

  private walkTo(cv: CustView, tx: number, tz: number, dt: number, speed: number) {
    const dx = tx - cv.x, dz = tz - cv.z, d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const s = Math.min(d, speed * dt);
      cv.x += dx / d * s; cv.z += dz / d * s;
      cv.root.rotation.y = Math.atan2(dx, dz);
      cv.root.position.y = Math.abs(Math.sin(performance.now() / 110 + cv.seed)) * 0.05;
    }
    cv.root.position.x = cv.x; cv.root.position.z = cv.z;
  }

  private makeCustomer(tk: Ticket): CustView {
    const names = CUSTOMER_LOOKS;
    const n = tk.rider ? 'rider' : names[tk.customer % names.length];
    const root = new THREE.Group();
    const body = this.custPart(`OU_Cust_${n}_Body`);
    const head = this.custPart(`OU_Cust_${n}_Head`);
    root.add(body, head);
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bubbleTex(tk.recipe.icon, 0), depthTest: true, transparent: true }));
    bubble.scale.set(0.62, 0.5, 1);
    bubble.position.set(0, 1.65, 0);
    bubble.renderOrder = 5;
    root.add(bubble);
    if (tk.regular >= 0) {
      const R = REGULARS[tk.regular];
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.regularTex(R.name, this.lastGame?.hearts[tk.regular] ?? 0), transparent: true, depthTest: false }));
      tag.scale.set(0.92, 0.345, 1); tag.position.set(0, 2.16, 0); tag.renderOrder = 6;
      root.add(tag);
    }
    let x = this.entrySide * (GW / 2 + 1.6), z = View.DOOR_Z;
    if (tk.rider) {
      // a purple insulated delivery backpack, and in by the door nearest the pick-up slot
      const pack = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.26), new THREE.MeshStandardMaterial({ color: '#8a4ee0', roughness: 0.55 }));
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.28), new THREE.MeshStandardMaterial({ color: '#a979f0', roughness: 0.5 }));
      lid.position.y = 0.23;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.06, 0.27), new THREE.MeshStandardMaterial({ color: '#ffd23a', roughness: 0.5 }));
      pack.add(box, lid, stripe); pack.position.set(0, 1.0, -0.24);
      root.add(pack);
      const p = this.lastGame?.tiles.find(t => t.variant === 'pickup');
      x = (p && p.x < 0 ? -1 : 1) * (GW / 2 + 1.6);
    }
    let car: THREE.Object3D | undefined;
    const hatch = tk.car ? this.lastGame?.tiles.find(t => t.variant === 'hatch') : undefined;
    if (hatch) {
      // the driver sits in a car (only the head and shoulders show through the windows)
      car = this.part(this.stores, `OU_Rk_Car${tk.id % 3}`);
      root.add(car);
      body.position.set(0, -0.15, 0.05); head.position.set(0, -0.15, 0.05);
      body.scale.setScalar(0.85); head.scale.setScalar(0.85); body.position.y = -0.25; head.position.y = -0.25;
      x = hatch.x + 1.75; z = GD / 2 + 9;
    }
    root.position.set(x, 0, z);
    this.dynamic.add(root);
    return { car, root, head, bubble, x, z, state: 'in', t: 0, ticket: tk.id, seed: tk.id * 1.7, leaving: 0, mood: 0, icon: tk.recipe.icon, puffT: 0 };
  }

  private bubbleTexCache = new Map<string, THREE.Texture>();
  /** The order bubble over a customer's head. mood: 0 happy, 1 waiting, 2 cross, 3 served (delighted), 4 gave up */
  private bubbleTex(icon: string, mood = 0) {
    const key = icon + ':' + mood;
    let t = this.bubbleTexCache.get(key);
    if (!t) {
      const c = document.createElement('canvas'); c.width = 160; c.height = 128;
      const g = c.getContext('2d')!;
      const ring = ['#9bd85a', '#ffc93a', '#ff5a4a', '#ffd23a', '#ff5a4a'][mood];
      const face = (cx: number, cy: number) => {
        // a small round face in the corner of the bubble
        g.fillStyle = ['#ffe07a', '#ffd34a', '#ff8a6a', '#ffe07a', '#ff7a5a'][mood];
        g.strokeStyle = '#5a3a10'; g.lineWidth = 3;
        g.beginPath(); g.arc(cx, cy, 17, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#3a2a10'; g.strokeStyle = '#3a2a10'; g.lineWidth = 3; g.lineCap = 'round';
        if (mood === 3) { for (const ex of [-6, 6]) { g.beginPath(); g.arc(cx + ex, cy - 3, 4, Math.PI, 0); g.stroke(); } }
        else if (mood === 2 || mood === 4) { for (const ex of [-6, 6]) { g.beginPath(); g.moveTo(cx + ex - 4, cy - 8 + (ex < 0 ? 0 : 2)); g.lineTo(cx + ex + 4, cy - 6 + (ex < 0 ? 2 : 0)); g.stroke(); g.beginPath(); g.arc(cx + ex, cy - 2, 2.2, 0, Math.PI * 2); g.fill(); } }
        else { for (const ex of [-6, 6]) { g.beginPath(); g.arc(cx + ex, cy - 4, 2.6, 0, Math.PI * 2); g.fill(); } }
        g.beginPath();
        if (mood === 0 || mood === 3) g.arc(cx, cy + 1, 8, 0.15 * Math.PI, 0.85 * Math.PI);
        else if (mood === 1) { g.moveTo(cx - 6, cy + 7); g.lineTo(cx + 6, cy + 7); }
        else g.arc(cx, cy + 13, 7, 1.2 * Math.PI, 1.8 * Math.PI);
        g.stroke();
      };
      const draw = () => {
        g.clearRect(0, 0, 160, 128);
        g.fillStyle = '#ffffff'; g.strokeStyle = ring; g.lineWidth = 7;
        g.beginPath(); g.roundRect(8, 8, 144, 92, 30); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(70, 99); g.lineTo(80, 122); g.lineTo(92, 99); g.closePath(); g.fill();
        if (mood === 3) {
          g.drawImage(starImg, 40, 10, 80, 80);
        } else if (mood === 4) {
          g.strokeStyle = '#ff5a4a'; g.lineWidth = 12; g.lineCap = 'round';
          g.beginPath(); g.moveTo(58, 28); g.lineTo(102, 80); g.moveTo(102, 28); g.lineTo(58, 80); g.stroke();
        } else if (img.complete) g.drawImage(img, 22, 6, 116, 96);
        face(140, 24);
        tt.needsUpdate = true;
      };
      const img = new Image(); img.onload = draw; img.src = ICONS[icon];
      const starImg = new Image(); starImg.onload = draw; starImg.src = ICONS.star;
      const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace;
      draw();
      t = tt; this.bubbleTexCache.set(key, t);
    }
    return t;
  }

  // ------------------------------------------------------------------ effects
  private puffGeo = new THREE.SphereGeometry(1, 8, 6);
  puff(x: number, y: number, z: number, color: string, size: number, life: number, rise: number): Particle {
    const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
    m.position.set(x, y, z); m.scale.setScalar(size);
    this.dynamic.add(m);
    const p: Particle = { obj: m, vx: (Math.random() - 0.5) * 0.3, vy: rise, vz: (Math.random() - 0.5) * 0.3, life, max: life, spin: 0, grow: 1.2, fade: true, gravity: 0 };
    this.particles.push(p);
    return p;
  }

  private starBurst(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex('star'), transparent: true, depthTest: false }));
      const size = 0.16 + Math.random() * 0.1;
      s.scale.set(size, size, 1); s.position.set(x, y, z); s.renderOrder = 30;
      this.dynamic.add(s);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      this.particles.push({ obj: s, vx: Math.cos(a) * 1.4, vy: 2.2 + Math.random() * 1.2, vz: Math.sin(a) * 0.8, life: 0.8, max: 0.8, spin: (Math.random() - 0.5) * 6, grow: 0, fade: true, gravity: 5 });
    }
  }

  floatText(x: number, y: number, z: number, text: string, color = '#ffd23a') {
    const tx = canvasTex(256, 96, g => {
      g.font = '700 64px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = '#5a3a10'; g.strokeText(text, 128, 50);
      g.fillStyle = color; g.fillText(text, 128, 50);
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false }));
    s.scale.set(1.0, 0.375, 1); s.position.set(x, y, z); s.renderOrder = 31;
    this.dynamic.add(s);
    this.particles.push({ obj: s, vx: 0, vy: 0.9, vz: 0, life: 1.3, max: 1.3, spin: 0, grow: 0, fade: true, gravity: 0 });
  }

  private _dot: THREE.Texture | null = null;
  /** a soft round glow */
  private glowDot() {
    if (!this._dot) this._dot = canvasTex(128, 128, g => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    return this._dot;
  }
  private _flame: THREE.Texture | null = null;
  /** a teardrop flame, white-hot at the bottom */
  private flameTex() {
    if (!this._flame) this._flame = canvasTex(128, 256, g => {
      const gr = g.createRadialGradient(64, 196, 4, 64, 170, 120);
      gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.25, 'rgba(255,210,60,0.95)'); gr.addColorStop(0.5, 'rgba(255,120,20,0.95)'); gr.addColorStop(0.8, 'rgba(235,60,12,0.7)'); gr.addColorStop(1, 'rgba(200,30,10,0.15)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(64, 6); g.bezierCurveTo(100, 80, 124, 140, 116, 196); g.bezierCurveTo(108, 246, 20, 246, 12, 196); g.bezierCurveTo(4, 140, 28, 80, 64, 6); g.fill();
    });
    return this._flame;
  }
  /** TIP x4: gold stars rain over the counter and the Sub-Lime sign lights up */
  goldShower() {
    for (let i = 0; i < 36; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(i % 3 ? 'star' : 'coin'), transparent: true, depthWrite: false }));
      const size = 0.14 + Math.random() * 0.12;
      s.scale.set(size, size, 1);
      s.position.set((Math.random() - 0.5) * GW * 0.8, 3.2 + Math.random() * 1.5, (Math.random() - 0.5) * GD * 0.8);
      this.dynamic.add(s);
      this.particles.push({ obj: s, vx: (Math.random() - 0.5) * 0.4, vy: -0.5 - Math.random(), vz: 0, life: 2.2, max: 2.2, spin: (Math.random() - 0.5) * 5, grow: 0, fade: true, gravity: 1.2 });
    }
    if (this.sign) this.sign.lit = 6;
  }
  /** a dark scorch left on a counter after a fire */
  private _scorch: THREE.Texture | null = null;
  private scorch(x: number, z: number, y: number) {
    if (!this._scorch) this._scorch = canvasTex(128, 128, g => {
      for (let k = 0; k < 7; k++) {
        const cx = 64 + (Math.random() - 0.5) * 40, cy = 64 + (Math.random() - 0.5) * 40, r = 22 + Math.random() * 26;
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(30,22,16,0.55)'); gr.addColorStop(1, 'rgba(30,22,16,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: this._scorch, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * Math.PI * 2;
    m.position.set(x, y + 0.004, z); m.renderOrder = 2;
    this.world.add(m); this.scorches.push(m);
  }
  /** a soft white steam wisp: rises, swells, sways and melts away */
  private steam(x: number, y: number, z: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowDot(), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    const size = 0.16 + Math.random() * 0.1;
    s.scale.set(size, size * 1.3, 1); s.position.set(x, y, z);
    this.dynamic.add(s);
    this.particles.push({ obj: s, vx: (Math.random() - 0.5) * 0.18, vy: 0.55 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.12, life: 1.1 + Math.random() * 0.4, max: 1.5, spin: (Math.random() - 0.5) * 1.2, grow: 0.8, fade: true, gravity: -0.1, peak: 0.5 });
  }
  /** a drop of hot oil that hops out of the fryer and falls back */
  private oilPop(x: number, y: number, z: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowDot(), color: Math.random() < 0.5 ? '#ffe07a' : '#fff3c4', transparent: true, depthWrite: false }));
    const size = 0.035 + Math.random() * 0.03;
    s.scale.set(size, size, 1); s.position.set(x, y, z);
    this.dynamic.add(s);
    this.particles.push({ obj: s, vx: (Math.random() - 0.5) * 0.5, vy: 0.7 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.5, life: 0.35, max: 0.35, spin: 0, grow: 0, fade: true, gravity: 6 });
  }
  private _twinkle: THREE.Texture | null = null;
  /** a four-point twinkle that pops on a clean plate */
  private twinkle(x: number, y: number, z: number, delay = 0) {
    if (!this._twinkle) this._twinkle = canvasTex(128, 128, g => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 30);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#fff6c8';
      g.beginPath();
      g.moveTo(64, 4); g.quadraticCurveTo(70, 58, 124, 64); g.quadraticCurveTo(70, 70, 64, 124); g.quadraticCurveTo(58, 70, 4, 64); g.quadraticCurveTo(58, 58, 64, 4);
      g.fill();
    });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._twinkle, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    s.scale.set(0.001, 0.001, 1); s.position.set(x, y, z); s.renderOrder = 28;
    this.dynamic.add(s);
    // grows to full size half way through its life and shrinks away again, turning as it goes
    const life = 0.6 + delay;
    this.particles.push({ obj: s, vx: 0, vy: 0.05, vz: 0, life, max: life, spin: 2.5, grow: 0, fade: false, gravity: 0, twinkle: 0.2 });
  }
  /** a soft grey smoke wisp that swells and drifts up */
  private smoke(x: number, y: number, z: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowDot(), color: Math.random() < 0.5 ? '#5d5650' : '#77706a', transparent: true, opacity: 0, depthWrite: false }));
    const size = 0.35 + Math.random() * 0.2;
    s.scale.set(size, size, 1); s.position.set(x, y, z);
    this.dynamic.add(s);
    this.particles.push({ obj: s, vx: (Math.random() - 0.5) * 0.25, vy: 0.7 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.15, life: 1.6 + Math.random() * 0.4, max: 2.0, spin: (Math.random() - 0.5) * 1.5, grow: 0.9, fade: true, gravity: 0, peak: 0.42 });
  }
  private ember(x: number, y: number, z: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowDot(), color: Math.random() < 0.5 ? '#ffb43a' : '#ff6a1a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const size = 0.05 + Math.random() * 0.05;
    s.scale.set(size, size, 1); s.position.set(x, y, z);
    this.dynamic.add(s);
    this.particles.push({ obj: s, vx: (Math.random() - 0.5) * 0.6, vy: 0.9 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.6, life: 0.9 + Math.random() * 0.6, max: 1.5, spin: 0, grow: -0.4, fade: true, gravity: -0.3 });
  }
  private spark(x: number, y: number, z: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex('star'), transparent: true, depthWrite: false }));
    const size = 0.05 + Math.random() * 0.04;
    s.scale.set(size, size, 1); s.position.set(x, y, z);
    this.dynamic.add(s);
    this.particles.push({ obj: s, vx: (Math.random() - 0.5) * 0.8, vy: 0.8 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 0.8, life: 0.4, max: 0.4, spin: 4, grow: 0, fade: true, gravity: 3 });
  }
  /** a soap bubble that drifts up and pops */
  private bubbleMat: THREE.MeshStandardMaterial | null = null;
  private bubble(x: number, y: number, z: number, rise: number) {
    if (!this.bubbleMat) this.bubbleMat = new THREE.MeshStandardMaterial({ color: '#eaf8ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55, envMapIntensity: 2 });
    const m = new THREE.Mesh(this.puffGeo, this.bubbleMat);
    m.scale.setScalar(0.025 + Math.random() * 0.035); m.position.set(x, y, z);
    this.dynamic.add(m);
    this.particles.push({ obj: m, vx: (Math.random() - 0.5) * 0.2, vy: rise * (0.5 + Math.random() * 0.6), vz: (Math.random() - 0.5) * 0.2, life: 0.9 + Math.random() * 0.5, max: 1.4, spin: 0, grow: 0.3, fade: false, gravity: 0, shared: true });
  }
  /** tiny flecks that hop up and settle on the counter top, then fade */
  private crumbs(x: number, z: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.scale.set(0.014, 0.008, 0.014); m.position.set(x + (Math.random() - 0.5) * 0.1, H + 0.1, z + (Math.random() - 0.5) * 0.1);
      this.dynamic.add(m);
      this.particles.push({ obj: m, vx: (Math.random() - 0.5) * 0.9, vy: 0.6 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.7, life: 1.4, max: 1.4, spin: 0, grow: 0, fade: true, gravity: 6, floor: H + 0.035 });
    }
  }
  private bits(x: number, y: number, z: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color }));
      m.scale.setScalar(0.03); m.position.set(x, y, z);
      this.dynamic.add(m);
      this.particles.push({ obj: m, vx: (Math.random() - 0.5) * 1.6, vy: 1 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.6, life: 0.45, max: 0.45, spin: 0, grow: 0, fade: false, gravity: 7 });
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { p.obj.removeFromParent(); if (!p.shared) { const m = (p.obj as THREE.Mesh).material as THREE.Material; m?.dispose?.(); } this.particles.splice(i, 1); continue; }
      p.vy -= p.gravity * dt;
      p.obj.position.x += p.vx * dt; p.obj.position.y += p.vy * dt; p.obj.position.z += p.vz * dt;
      if (p.floor !== undefined && p.obj.position.y < p.floor) { p.obj.position.y = p.floor; p.vx = p.vy = p.vz = 0; p.gravity = 0; }
      if (p.grow) p.obj.scale.multiplyScalar(1 + p.grow * dt);
      if (p.spin) (p.obj as THREE.Sprite).material && (((p.obj as THREE.Sprite).material as THREE.SpriteMaterial).rotation += p.spin * dt);
      if (p.twinkle) {
        const k = Math.min(1, p.life / 0.6), f = Math.sin(Math.PI * Math.max(0, Math.min(1, 1 - k)));
        p.obj.scale.set(p.twinkle * f + 0.001, p.twinkle * f + 0.001, 1);
        ((p.obj as THREE.Sprite).material as THREE.SpriteMaterial).opacity = f;
      }
      if (p.fade) ((p.obj as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.min(1, (p.life / p.max) * 1.6, (p.max - p.life) * 4 + 0.2) * (p.peak ?? 0.9);
    }
  }

  /** the chef standing nearest a spot (who did that) */
  private chefNear(x: number, z: number): ChefView | null {
    const g = this.lastGame; if (!g) return null;
    let best = -1, bd = 1.6;
    g.chefs.forEach((c, i) => { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = i; } });
    return best >= 0 ? this.chefs[best] : null;
  }
  private tileAt(x: number, z: number) { return this.lastGame?.tiles.find(t => Math.abs(t.x - x) < 0.01 && Math.abs(t.z - z) < 0.01) ?? null; }

  fx(ev: GameEvent) {
    const CRUMB: Record<string, string> = { lettuce: '#8fd14a', tomato: '#e8432e', cheese: '#ffd34a', roll: '#e8b86a', ham: '#f29aa6', chicken: '#e9b98a', potato: '#f3e3b0', cabbage: '#bfe07a', drumstick: '#f6efe2', wings: '#f6efe2', bun: '#e9a04a', patty: '#e0707a', cup: '#e6ecf0', dough: '#f4e2bd' };
    switch (ev.e) {
      case 'honk': {
        const cv = this.customers.get(ev.ticket);
        if (cv) { this.floatText(cv.x, 1.6, cv.z - 0.6, 'HONK!', '#ff6a5a'); cv.root.position.y = 0.08; }
        break;
      }
      case 'serve': {
        this.starBurst(ev.x, H + 0.6, ev.z, 7);
        this.floatText(ev.x, H + 1.2, ev.z, `+${ev.coins}`);
        if (ev.combo > 1) setTimeout(() => this.floatText(ev.x, H + 1.65, ev.z, `TIP x${ev.combo}`, '#8cf04a'), 180);
        if (ev.bonus > 0) setTimeout(() => this.floatText(ev.x, H + 2.1, ev.z, `TOASTY +${ev.bonus}`, '#ffb43a'), 360);
        if (ev.regular >= 0) setTimeout(() => this.floatText(ev.x, H + 2.55, ev.z, 'THANKS, LOVE!', '#ff8ab0'), 540);
        const cv = this.chefNear(ev.x, ev.z); if (cv) cv.hop = 1;
        if (ev.combo >= 4 && this.lastCombo < 4) this.goldShower();
        this.lastCombo = ev.combo;
        break;
      }
      case 'chop': {
        const tile = this.tileAt(ev.x, ev.z);
        const kind = tile?.item?.t === 'ing' ? tile.item.kind : 'lettuce';
        this.bits(ev.x, H + 0.15, ev.z, CRUMB[kind], 3);
        // and a few small crumbs that hop off the knife and land on the board
        this.crumbs(ev.x, ev.z, CRUMB[kind], 3);
        if (Math.random() < 0.3) this.smudgeNear(ev.x, ev.z, CRUMB[kind]);
        break;
      }
      case 'chopped': this.starBurst(ev.x, H + 0.4, ev.z, 3); break;
      case 'washed':
        for (let i = 0; i < 6; i++) this.bubble(ev.x + (Math.random() - 0.5) * 0.4, H + 0.15, ev.z + (Math.random() - 0.5) * 0.3, 1.0);
        // squeaky clean: a couple of twinkles on the plate
        for (let i = 0; i < 3; i++) this.twinkle(ev.x + (Math.random() - 0.5) * 0.3, H + 0.18 + Math.random() * 0.1, ev.z + (Math.random() - 0.5) * 0.2, i * 0.18);
        break;
      case 'wash': for (let i = 0; i < 3; i++) this.bubble(ev.x + (Math.random() - 0.5) * 0.35, H + 0.05, ev.z + (Math.random() - 0.5) * 0.25, 0.9); if (Math.random() < 0.25) this.smudgeNear(ev.x, ev.z, 'rgba(120,170,200,0.25)'); break;
      case 'fire': this.shake = 0.25; break;
      case 'missed': this.lastCombo = 0; break;
      case 'out': { const tl = this.tileAt(ev.x, ev.z); if (tl) this.scorch(ev.x, ev.z, tl.type === 'bin' ? 0.7 : H); }
        for (let i = 0; i < 6; i++) this.puff(ev.x + (Math.random() - 0.5) * 0.5, H + 0.4, ev.z + (Math.random() - 0.5) * 0.5, '#eef2f6', 0.2, 0.9, 0.6); this.smudgeNear(ev.x, ev.z, 'rgba(230,236,240,0.5)', 10); break;
      case 'burnt': for (let i = 0; i < 4; i++) this.smoke(ev.x + (Math.random() - 0.5) * 0.3, H + 0.5, ev.z); break;
      case 'ding': this.starBurst(ev.x, H + 0.8, ev.z, 3); break;
      case 'perfect': this.starBurst(ev.x, H + 0.8, ev.z, 8); this.floatText(ev.x, H + 1.3, ev.z, 'PERFECT!', '#ffe25a'); break;
      case 'help': { const c = this.chefs[ev.chef]; if (c) c.hop = 1; this.floatText(ev.x, H + 1.5, ev.z, 'ON IT!', '#7fd8ff'); break; }
      case 'delivered': this.starBurst(ev.x, H + 0.6, ev.z, 4); this.floatText(ev.x, H + 1.4, ev.z, 'DELIVERY!', '#ffd23a'); break;
      case 'restock': this.starBurst(ev.x, H + 0.6, ev.z, 5); this.bits(ev.x, H + 0.3, ev.z, CRUMB[ev.kind], 6); this.floatText(ev.x, H + 1.3, ev.z, 'RESTOCKED!', '#8cf04a'); this.bumpNear(ev.x, ev.z); break;
      case 'empty': this.floatText(ev.x, H + 1.2, ev.z, 'EMPTY!', '#ff6a5a'); break;
      case 'vanComing': this.startVan(); break;
      case 'bin': this.bits(ev.x, 0.75, ev.z, '#8f8a80', 5); break;
      case 'wrong': this.floatText(ev.x, H + 1.0, ev.z, 'Not on order!', '#ff6a5a'); break;
      case 'add': this.starBurst(ev.x, H + 0.35, ev.z, 2); this.bumpNear(ev.x, ev.z); break;
      case 'place': this.bumpNear(ev.x, ev.z); break;
      case 'pick': {
        const tile = this.tileAt(ev.x, ev.z);
        if (tile?.type === 'crate' && tile.kind === 'roll') for (let i = 0; i < 4; i++) this.puff(ev.x + (Math.random() - 0.5) * 0.3, H + 0.3, ev.z + (Math.random() - 0.5) * 0.3, '#f6ecd6', 0.08, 0.6, 0.5);
        else if (tile?.type === 'crate' && tile.kind) this.bits(ev.x, H + 0.25, ev.z, CRUMB[tile.kind], 2);
        if (tile?.type === 'crate' && Math.random() < 0.4) this.smudgeNear(ev.x, ev.z, tile.kind === 'roll' ? 'rgba(240,225,190,0.5)' : CRUMB[tile.kind ?? 'roll']);
        this.bumpNear(ev.x, ev.z);
        break;
      }
    }
  }
  // ------------------------------------------------------------------ the delivery van
  private startVan() {
    if (this.van || !this.lastGame) return;
    const door = this.lastGame.tiles.find(t => t.type === 'door');
    if (!door) return;
    const obj = this.part(this.delivery, 'OU_Del_Van');
    obj.rotation.y = -Math.PI / 2;            // the van's nose (-X) points up the side alley (-Z)
    obj.scale.setScalar(0.9);
    this.dynamic.add(obj);
    this.van = { obj, t: 0, z: door.z };
  }
  /** 0..1: how far the camera leans left to show the van in the loading bay */
  private vanPan = 0;
  private updateVan(dt: number) {
    const v = this.van;
    const want = v && v.t > 0.8 && v.t < 7.2 ? 1 : 0;
    this.vanPan += (want - this.vanPan) * Math.min(1, dt * 1.6);
    if (!v) return;
    v.t += dt;
    const x = -GW / 2 - 1.45;
    const start = GD / 2 + 6, park = v.z - 0.4, end = -GD / 2 - 7;
    let z: number;
    if (v.t < 2.6) { const k = v.t / 2.6; z = start + (park - start) * (1 - Math.pow(1 - k, 3)); }
    else if (v.t < 6.2) z = park;
    else { const k = Math.min(1, (v.t - 6.2) / 2.4); z = park + (end - park) * k * k; }
    v.obj.position.set(x, v.t >= 2.6 && v.t < 6.2 ? Math.abs(Math.sin(v.t * 30)) * 0.008 : Math.abs(Math.sin(v.t * 18)) * 0.02, z);
    if (dt > 0 && Math.random() < dt * 6) this.puff(x, 0.25, z + 1.15, '#d8d4cc', 0.1, 0.8, 0.3);
    if (v.t > 8.8) { v.obj.removeFromParent(); this.van = null; }
  }
  private _now: THREE.Texture | null = null;
  private nowTex() {
    if (!this._now) this._now = canvasTex(160, 80, g => {
      g.fillStyle = '#ffd23a'; g.strokeStyle = '#ffffff'; g.lineWidth = 6;
      g.beginPath(); g.roundRect(5, 5, 150, 70, 30); g.fill(); g.stroke();
      g.fillStyle = '#5a3a10'; g.font = '700 40px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('NOW!', 80, 43);
    });
    return this._now;
  }
  /** a regular's name and how many hearts they give the place */
  private regularTex(name: string, hearts: number) {
    return canvasTex(256, 96, g => {
      g.fillStyle = '#fff6f9'; g.strokeStyle = '#ff7aa8'; g.lineWidth = 6;
      g.beginPath(); g.roundRect(6, 6, 244, 84, 28); g.fill(); g.stroke();
      g.fillStyle = '#5a2a3a'; g.font = '700 34px Fredoka, Arial Rounded MT Bold, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, 128, 34);
      for (let i = 0; i < 5; i++) {
        const cx = 128 + (i - 2) * 30, cy = 68;
        g.fillStyle = i < hearts ? '#ff5a8a' : '#f0d6de';
        g.beginPath(); g.moveTo(cx, cy + 9); g.bezierCurveTo(cx - 16, cy - 2, cx - 9, cy - 14, cx, cy - 6); g.bezierCurveTo(cx + 9, cy - 14, cx + 16, cy - 2, cx, cy + 9); g.fill();
      }
    });
  }

  private bumpNear(x: number, z: number) { const cv = this.chefNear(x, z); if (cv) cv.bump = 1; }
  /** crumbs land on the floor in front of a counter */
  private smudgeNear(x: number, z: number, color: string, n = 3) {
    const tile = this.tileAt(x, z); if (!tile) return;
    const fx = Math.sin(tile.rot), fz = Math.cos(tile.rot);
    this.smudge(x + fx * 0.7, z + fz * 0.7, color, n, 0.5);
  }

  /** What is under the pointer: a station (its worktop or its side), a spot on the kitchen floor, or null outside the kitchen. */
  pick(cx: number, cy: number, game: Game): { x: number; z: number; tile: Tile | null } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    // the station models themselves first (tall crates, ovens and the sink are hit where they are seen)
    const owner = new Map<THREE.Object3D, Tile>();
    for (const [t, o] of this.stations) if (t.type !== 'floor') owner.set(o, t);
    for (const h of ray.intersectObjects([...owner.keys()], true)) {
      let o: THREE.Object3D | null = h.object;
      while (o && !owner.has(o)) o = o.parent;
      const t = o ? owner.get(o)! : null;
      // (shadow and glow quads can reach over the next tile: only count a hit inside the station's own square)
      if (t && Math.abs(h.point.x - t.x) < 0.56 && Math.abs(h.point.z - t.z) < 0.56) return { x: h.point.x, z: h.point.z, tile: t };
    }
    const at = (y: number) => { const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p); };
    const top = at(H);
    if (top) { const t = game.tile(toCol(top.x), toRow(top.z)); if (t && t.type !== 'floor') return { x: top.x, z: top.z, tile: t }; }
    const f = at(0);
    if (!f) return null;
    const t = game.tile(toCol(f.x), toRow(f.z));
    if (!t) return null;
    return { x: f.x, z: f.z, tile: t.type === 'floor' ? null : t };
  }

  // ------------------------------------------------------------------ camera
  resize(w: number, h: number, pixelRatio: number) {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = 30;
    // frame the whole kitchen plus the customers in front, leaving room for the tickets at the top:
    // find the nearest camera (along a fixed 54 degree view) that still shows every key point
    const pitch = THREE.MathUtils.degToRad(54);
    const pts = [
      [-GW / 2, 1.95, -GD / 2], [GW / 2, 1.95, -GD / 2], [-GW / 2, 0.6, GD / 2], [GW / 2, 0.6, GD / 2],
      [-2.2, 1.9, GD / 2 + 1.25], [2.2, 1.9, GD / 2 + 1.25], [-2.2, 0, GD / 2 + 1.5], [2.2, 0, GD / 2 + 1.5], [-2.2, 0, GD / 2 + 1.95], [2.2, 0, GD / 2 + 1.95], [-GW / 2, 0, GD / 2 + 0.3], [GW / 2, 0, GD / 2 + 0.3],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const top = 1 - 2 * this.topRoom, bottom = -0.97, side = 0.97;
    const target = new THREE.Vector3(0, 0.6, 0.6);
    const place = (d: number) => {
      this.camera.position.set(0, target.y + Math.sin(pitch) * d, target.z + Math.cos(pitch) * d);
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld(); this.camera.updateProjectionMatrix();
      let x = 0, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { const v = p.clone().project(this.camera); x = Math.max(x, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      return { x, y0, y1 };
    };
    let dist = 20;
    for (let pass = 0; pass < 4; pass++) {
      let lo = 4, hi = 60;
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2, b = place(mid);
        if (b.x <= side && b.y1 - b.y0 <= top - bottom) hi = mid; else lo = mid;
      }
      dist = hi;
      // slide the view so the picture sits in the free area under the tickets
      const b = place(dist);
      const want = (top + bottom) / 2, have = (b.y0 + b.y1) / 2;
      target.z += (want - have) * dist * 0.33;
    }
    place(dist);
    this.baseTarget.copy(target); this.baseDist = dist; this.basePitch = pitch;
    this.narrow = w / h < 1.25; this.short = h < 500;
    if (!this.camReady) { this.snapCamera(); this.camReady = true; }
    this.applyCamera();
  }
  private baseTarget = new THREE.Vector3(); private baseDist = 20; private basePitch = 0.94; private narrow = false; private short = false; private camReady = false;
  /** the view the camera is easing to: the whole kitchen, the shift (closer, following the cooks), the intro swoop, or the results */
  camMode: 'fit' | 'play' | 'intro' | 'results' | 'title' = 'fit';
  private cam = { target: new THREE.Vector3(), dist: 20, pitch: 0.94, yaw: 0, fov: 30 };
  private introT = 0;
  private focus = new THREE.Vector3();
  /** start the swoop from the street into the kitchen */
  swoop() { this.camMode = 'intro'; this.introT = 0; }
  private wanted(): { target: THREE.Vector3; dist: number; pitch: number; yaw: number; fov: number } {
    const b = { target: this.baseTarget.clone(), dist: this.baseDist, pitch: this.basePitch, yaw: 0, fov: 30 };
    if (this.camMode === 'play' || this.camMode === 'intro') {
      const zoom = this.narrow ? 0.93 : 0.9;
      b.dist *= zoom;
      b.target.x += THREE.MathUtils.clamp(this.focus.x * 0.32, -GW * 0.1, GW * 0.1);
      b.target.z += THREE.MathUtils.clamp(this.focus.z * 0.25, -0.5, 0.35);
      // lean over to the side road while the delivery van is in the loading bay
      b.target.x -= this.vanPan * (this.narrow ? 0.6 : 1.3);
    }
    if (this.camMode === 'intro') {
      // from street level in front of the shop, up and over the counter
      const u = Math.min(1, this.introT / 2.8), e = 1 - Math.pow(1 - u, 3);
      // (from inside the shop: the front wall is GD/2 + 10 out)
      const from = { target: new THREE.Vector3(-0.6, 1.1, GD / 2 + 0.6), dist: Math.min(8.2, this.baseDist * 0.45), pitch: 0.2, yaw: -0.55 };
      b.target.lerpVectors(from.target, b.target, e);
      b.dist = from.dist + (b.dist - from.dist) * e;
      b.pitch = from.pitch + (b.pitch - from.pitch) * e;
      b.yaw = from.yaw * (1 - e);
    }
    if (this.camMode === 'title') {
      // standing inside the shop, looking over the open counter at the two chefs serving (a wider lens, so it fits)
      b.target.set(Math.sin(this.titleT * 0.25) * 0.3, this.narrow ? 1.45 : 1.3, GD / 2 - 0.4);
      b.dist = this.narrow ? 7.2 : 6.0; b.pitch = 0.15; b.yaw = Math.sin(this.titleT * 0.18) * 0.08;
      b.fov = this.narrow ? 62 : 50;
    }
    if (this.camMode === 'results') {
      // Sam and the manager in the shop, on the left of the screen (above the panel on a narrow screen)
      b.target.set(this.narrow ? 0.2 : this.short ? 2.35 : 1.75, this.narrow ? 0.05 : 0.55, GD / 2 + 1.3);
      b.dist = this.narrow ? 6.2 : this.short ? 5.0 : 5.4; b.pitch = 0.3; b.yaw = 0.1;
    }
    return b;
  }
  private snapCamera() { const w = this.wanted(); this.cam.target.copy(w.target); this.cam.dist = w.dist; this.cam.pitch = w.pitch; this.cam.yaw = w.yaw; this.cam.fov = w.fov; }
  private applyCamera(shake = 0) {
    const c = this.cam;
    const cp = Math.cos(c.pitch);
    this.camera.position.set(c.target.x + Math.sin(c.yaw) * cp * c.dist + shake, c.target.y + Math.sin(c.pitch) * c.dist, c.target.z + Math.cos(c.yaw) * cp * c.dist);
    this.camera.lookAt(c.target);
    this.camera.fov = c.fov;
    this.camera.updateProjectionMatrix();
  }

  render(dt: number) {
    if (this.camMode === 'intro') this.introT += dt;
    const w = this.wanted();
    const k = this.camMode === 'intro' ? 1 : 1 - Math.exp(-dt * (this.camMode === 'results' ? 2.5 : this.camMode === 'fit' && !this.titleOn && this.titleOpen < 1.2 ? 1.6 : 3));
    this.cam.target.lerp(w.target, k);
    this.cam.dist += (w.dist - this.cam.dist) * k;
    this.cam.pitch += (w.pitch - this.cam.pitch) * k;
    this.cam.yaw += (w.yaw - this.cam.yaw) * k;
    this.cam.fov += (w.fov - this.cam.fov) * k;
    let s = 0;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt); s = (Math.random() - 0.5) * this.shake * 0.12; }
    this.applyCamera(s);
    this.renderer.render(this.scene, this.camera);
  }

  /** Where a world point lands on screen, in CSS pixels. */
  toScreen(x: number, y: number, z: number, w: number, h: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h };
  }
}

export { SHIFTS };
