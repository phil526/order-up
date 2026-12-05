// A simple cook that plays a shift on its own, for the automatic checks and for balancing the
// star targets. It reads the game state each frame and returns the buttons a player would press.
import { GD, GW, Kind, KINDS, LEVEL, nextStation, parseTile, plateKey, toCol, toRow, tileX, tileZ } from './level';
import { noInput, type Box, type Chef, type Game, type Ing, type Plate, type PlayerInput, type Tile, type Ticket } from './sim';

const isCounterLike = (t: Tile) => t.type === 'counter';

export class Bot {
  protected cool = 0;
  /** what the bot is doing, for debugging */
  doing = '';
  constructor(public chefId: number) {}

  think(g: Game, dt: number): PlayerInput {
    this.cool = Math.max(0, this.cool - dt);
    const ch = g.chefs.find(c => c.id === this.chefId)!;
    const out = noInput();
    const plan = this.plan(g, ch);
    if (!plan) { this.doing = 'idle'; return out; }
    const [tile, act, why] = plan;
    this.doing = why;
    if (this.steer(g, ch, tile, out)) {
      if (act === 'grab') { if (this.cool <= 0) { out.grab = true; this.cool = 0.18; } }
      else out.use = true;
    }
    return out;
  }

  // ------------------------------------------------------------------ deciding
  protected plan(g: Game, ch: Chef): [Tile, 'grab' | 'use', string] | null {
    const h = ch.hold;
    const tiles = g.tiles;
    const empty = (pred: (t: Tile) => boolean) => this.nearest(ch, tiles.filter(t => pred(t) && !t.item && t.fire <= 0));
    const putDown = (why: string): [Tile, 'grab', string] | null => { const t = empty(isCounterLike); return t ? [t, 'grab', why] : null; };

    // fire first
    const fire = this.nearest(ch, tiles.filter(t => t.fire > 0));
    if (fire) {
      if (h?.t === 'ext') return [fire, 'use', 'spray'];
      if (h) return putDown('drop for fire');
      const ext = tiles.find(t => t.item?.t === 'ext');
      return ext ? [ext, 'grab', 'get extinguisher'] : null;
    }
    if (h?.t === 'ext') return putDown('put extinguisher back');
    const restock = boxPlan(g, ch, this, 2);
    if (restock) return restock;

    const open = g.openTickets();
    // the plate being built, and the order it is for
    const plates = tiles.filter(t => t.item?.t === 'plate' && t.type !== 'serve' && t.fire <= 0);
    let A: Tile | null = null; let ticket: Ticket | null = null;
    let best = -1;
    for (const p of plates) {
      const items = (p.item as Plate).items;
      if (!items.length) continue;
      const tk = open.find(o => items.every(k => o.recipe.items.includes(k)));
      if (tk && items.length > best) { best = items.length; A = p; ticket = tk; }
    }
    if (h?.t === 'plate' && h.items.length) {
      const tk = open.find(o => h.items.every(k => o.recipe.items.includes(k)));
      if (!tk) { const bin = tiles.find(t => t.type === 'bin')!; return [bin, 'grab', 'bin wrong plate']; }
      ticket = tk; A = null;
    }
    if (!ticket) ticket = open[0] ?? null;
    if (!A && !(h?.t === 'plate')) A = this.nearest(ch, plates.filter(p => !(p.item as Plate).items.length && p.type === 'counter'));
    // plates with fillings that fit no order go in the bin
    if (!h) {
      const stale = plates.find(p => (p.item as Plate).items.length && !open.some(o => (p.item as Plate).items.every(k => o.recipe.items.includes(k))));
      if (stale && open.length) return [stale, 'grab', 'pick stale plate'];
    }
    const sink = tiles.find(t => t.type === 'sink')!;
    const ret = tiles.find(t => t.type === 'return')!;
    const rack = tiles.find(t => t.type === 'rack')!;

    if (h?.t === 'dirty') return [sink, 'grab', 'dirty to sink'];
    if (!ticket) {
      if (!h && sink.plates > 0) return [sink, 'use', 'wash'];
      if (!h && ret.plates > 0) return [ret, 'grab', 'fetch dirty'];
      return null;
    }
    const need = ticket.recipe.items;
    const onA = A ? (A.item as Plate).items : [];
    const heldPlate = h?.t === 'plate' ? h : null;
    const have = heldPlate ? heldPlate.items : onA;
    const missing = need.filter(k => !have.includes(k));
    // drive-thru orders go out of the hatch, the rest over the front counter
    const serve = this.nearest(ch, tiles.filter(t => g.servesAt(t, ticket!))) ?? this.nearest(ch, tiles.filter(t => t.type === 'serve' && !t.variant))!;

    if (heldPlate) {
      if (!missing.length) return [serve, 'grab', 'serve'];
      // put it down to build on
      return putDown('put plate down');
    }
    if (h?.t === 'ing') {
      const key = plateKey(h.kind, h.state);
      if (h.state === 'burnt') return [tiles.find(t => t.type === 'bin')!, 'grab', 'bin burnt'];
      if (key) {
        if (need.includes(key) && A && g.canAdd(A.item as Plate, key) && missing.includes(key)) return [A, 'grab', 'add ' + key];
        if (!A) return putDown('hold ' + key + ' (no plate)');
        return putDown('spare ' + key);
      }
      const nx = nextStation(h.kind, h.state);
      if (nx) { const b = empty(t => t.type === nx.type && t.variant === nx.v); return b ? [b, 'grab', 'to ' + nx.v] : putDown(nx.v + ' busy'); }
    }
    // empty hands
    if (!A) {
      const clean = this.nearest(ch, tiles.filter(t => t.item?.t === 'plate' && !(t.item as Plate).items.length));
      if (clean) return [clean, 'grab', 'take plate'];
      if (rack.plates > 0) return [rack, 'grab', 'plate from rack'];
      if (sink.plates > 0) return [sink, 'use', 'wash'];
      if (ret.plates > 0) return [ret, 'grab', 'fetch dirty'];
    }
    if (!missing.length && A) return [A, 'grab', 'pick finished plate'];
    // burnt food left in an oven is taken to the bin
    const burnt = tiles.find(t => t.type === 'oven' && t.item?.t === 'ing' && t.item.state === 'burnt' && t.fire <= 0);
    if (burnt) return [burnt, 'grab', 'clear burnt'];
    // prepared pieces lying about
    for (const k of missing) {
      const ready = this.nearest(ch, tiles.filter(t => t !== A && t.item?.t === 'ing' && plateKey(t.item.kind, t.item.state) === k && t.fire <= 0));
      if (ready) return [ready, 'grab', 'pick ready ' + k];
    }
    // chop what is on a board
    const raw = this.nearest(ch, tiles.filter(t => g.choppable(t) && missing.includes((t.item as Ing).kind)));
    if (raw) return [raw, 'use', 'chop'];
    // half-made or left-about pieces (cut chips, breaded chicken, dough on a counter) to their next station
    for (const k of missing) {
      const half = this.nearest(ch, tiles.filter(t => isLoose(t) && (t.item as Ing).kind === k && t.fire <= 0 && hasFree(g, t)));
      if (half) return [half, 'grab', 'pick half-made ' + k];
    }
    // fetch the next missing thing: chicken first (it takes longest), then what needs chopping
    const cooking = (k: Kind) => tiles.some(t => t.item?.t === 'ing' && t.item.kind === k && t.fire <= 0
      && ((t.type === 'oven' && t.item.state !== 'burnt' && !plateKey(k, t.item.state)) || g.choppable(t) || isLoose(t)));
    const order = [...missing].sort((a, b) => rank(a) - rank(b));
    for (const k of order) {
      if (KINDS[k].cook && cooking(k)) continue;
      const crate = tiles.find(t => t.type === 'crate' && t.kind === k)!;
      if (crate.stock <= 0 && !crate.item) continue;   // waiting for the van
      return [crate, 'grab', 'fetch ' + k];
    }
    // waiting on the oven: wash plates meanwhile
    if (sink.plates > 0) return [sink, 'use', 'wash while cooking'];
    if (ret.plates > 0) return [ret, 'grab', 'fetch dirty'];
    const oven = tiles.find(t => t.type === 'oven' && t.item?.t === 'ing' && missing.includes(t.item.kind)) ?? tiles.find(t => t.type === 'oven' && t.item?.t === 'ing');
    return oven ? [oven, 'use', 'wait for oven'] : null;
  }

  nearestTile(ch: Chef, list: Tile[]) { return this.nearest(ch, list); }
  private walkable(c: number, r: number) { const row = LEVEL.grid[r]; return !!row && c >= 0 && c < row.length && parseTile(row[c]).type === 'floor'; }
  protected nearest(ch: Chef, list: Tile[]): Tile | null {
    let best: Tile | null = null, bd = 1e9;
    for (const t of list) {
      // only counters a chef can stand next to (corners boxed in by other counters are out of reach)
      if (t.type !== 'floor' && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => this.walkable(t.c + dc, t.r + dr))) continue;
      const d = Math.hypot(t.x - ch.x, t.z - ch.z); if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  // ------------------------------------------------------------------ moving
  /** Walk to a floor cell beside the tile and face it. Returns true once facing it. */
  protected steer(g: Game, ch: Chef, tile: Tile, out: PlayerInput): boolean {
    if (g.target(ch) === tile) {
      const dx = tile.x - ch.x, dz = tile.z - ch.z, l = Math.hypot(dx, dz);
      out.mx = dx / l * 0.2; out.mz = dz / l * 0.2;
      return true;
    }
    // go round another chef standing in the way when there is another way round
    const others = new Set(g.chefs.filter(o => o !== ch).map(o => toRow(o.z) * GW + toCol(o.x)));
    const path = this.path(g, toCol(ch.x), toRow(ch.z), tile, others) ?? this.path(g, toCol(ch.x), toRow(ch.z), tile);
    if (!path) return false;
    if (path.length <= 1) {
      // in the cell: centre a little, then push towards the station to turn and face it
      const cx = tileX(path[0][0]), cz = tileZ(path[0][1]);
      const off = Math.hypot(cx - ch.x, cz - ch.z);
      const dx = tile.x - ch.x, dz = tile.z - ch.z, l = Math.hypot(dx, dz);
      // (another chef standing in the middle of the cell? then turn from where we are)
      const crowded = g.chefs.some(o => o !== ch && Math.hypot(o.x - cx, o.z - cz) < 0.45);
      if (off > (crowded ? 0.6 : 0.28)) { out.mx = (cx - ch.x) / off; out.mz = (cz - ch.z) / off; }
      else { out.mx = dx / l * 0.5; out.mz = dz / l * 0.5; }
      return false;
    }
    const [nc, nr] = path[1];
    const dx = tileX(nc) - ch.x, dz = tileZ(nr) - ch.z, l = Math.hypot(dx, dz) || 1;
    out.mx = dx / l; out.mz = dz / l;
    return false;
  }

  protected path(g: Game, c0: number, r0: number, tile: Tile, avoid?: Set<number>): [number, number][] | null {
    const goal = (c: number, r: number) => Math.abs(c - tile.c) + Math.abs(r - tile.r) === 1;
    const key = (c: number, r: number) => r * GW + c;
    const prev = new Map<number, number>();
    const q: [number, number][] = [[c0, r0]];
    prev.set(key(c0, r0), -1);
    while (q.length) {
      const [c, r] = q.shift()!;
      if (goal(c, r)) {
        const out: [number, number][] = [];
        let k = key(c, r);
        while (k >= 0) { out.unshift([k % GW, Math.floor(k / GW)]); k = prev.get(k)!; }
        return out;
      }
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= GW || nr >= GD || g.solid(nc, nr) || prev.has(key(nc, nr)) || avoid?.has(key(nc, nr))) continue;
        prev.set(key(nc, nr), key(c, r));
        q.push([nc, nr]);
      }
    }
    return null;
  }
}

/**
 * Deliveries: carry a held box to its crate, or fetch a box (from the back door or wherever it was left)
 * for a crate that is down to `low` or fewer.
 */
function boxPlan(g: Game, ch: Chef, b: Bot, low: number): [Tile, 'grab', string] | null {
  const h = ch.hold;
  if (h?.t === 'box') {
    const crate = g.tiles.find(t => t.type === 'crate' && t.kind === h.kind)!;
    if (!crate.item) return [crate, 'grab', 'restock ' + h.kind];
    const spot = b.nearestTile(ch, g.tiles.filter(t => t.type === 'counter' && !t.item && t.fire <= 0));
    return spot ? [spot, 'grab', 'park box'] : null;
  }
  if (h) return null;
  const boxes = g.tiles.filter(t => t.item?.t === 'box' && t.fire <= 0 && g.tiles.some(c => c.type === 'crate' && c.kind === (t.item as Box).kind && c.stock <= low));
  const box = b.nearestTile(ch, boxes);
  return box ? [box, 'grab', 'fetch box'] : null;
}

/** a piece of food on a counter or board that still needs a station, and is not already being worked on there */
const isLoose = (t: Tile) => t.type !== 'oven' && t.type !== 'crate' && t.item?.t === 'ing' && t.item.state !== 'burnt'
  && !!nextStation(t.item.kind, t.item.state) && !(t.type === 'board' && t.variant === KINDS[t.item.kind].prep && t.item.state === 'raw');
/** is the station this loose piece needs next free? */
const hasFree = (g: Game, t: Tile) => {
  const it = t.item as Ing, nx = nextStation(it.kind, it.state)!;
  return g.tiles.some(o => o.type === nx.type && o.variant === nx.v && !o.item && o.fire <= 0);
};
const rank = (k: Kind) => (KINDS[k].cook ? 0 : KINDS[k].prep ? 1 : 2);

/**
 * Playing alone, the chef you are not controlling helps out. In order:
 * puts out fires straight away; on a HELP! call cooks your orders like a second player for 15 s;
 * takes food out of the oven in its golden NOW! window; carries in delivery boxes; keeps clean plates
 * coming; sets plates up with a roll and adds the parts it can; preps ahead (chops and cooks what the
 * open orders still need); washes up; and otherwise waits in the corner out of the way.
 * Walks a little slower than a player (and never sprints), except when you shout for help.
 */
/** what each helper chef is heading for, so several helpers (bought in the shop) share the work out */
const CLAIMS = new WeakMap<Game, Map<number, Tile>>();

export class Helper extends Bot {
  private hurry = false;
  /** tiles another helper is already heading for */
  private taken = new Set<Tile>();
  constructor() { super(-1); }
  protected nearest(ch: Chef, list: Tile[]): Tile | null {
    const mine = list.filter(t => !this.taken.has(t));
    return super.nearest(ch, mine.length ? mine : list);
  }
  thinkFor(g: Game, ch: Chef, dt: number): PlayerInput {
    this.cool = Math.max(0, this.cool - dt);
    const out = noInput();
    let claims = CLAIMS.get(g); if (!claims) { claims = new Map(); CLAIMS.set(g, claims); }
    this.taken = new Set([...claims].filter(([id]) => id !== ch.id && g.chefs.find(c => c.id === id)?.player === -1).map(([, t]) => t));
    const plan = this.helperPlan(g, ch);
    if (plan) claims.set(ch.id, plan[0]); else claims.delete(ch.id);
    if (!plan) {
      // wait out of the way: each helper has its own spot along the right-hand side
      const n = g.chefs.filter(c => c.player === -1).indexOf(ch);
      const spot = this.waitSpot(g, Math.max(0, n));
      this.doing = 'waiting';
      if (g.target(ch) !== spot) this.steer(g, ch, spot, out);
    } else {
      const [tile, act, why] = plan;
      this.doing = why;
      if (this.steer(g, ch, tile, out)) {
        if (act === 'grab') { if (this.cool <= 0) { out.grab = true; this.cool = this.hurry ? 0.2 : 0.3; } }
        else out.use = true;
      }
    }
    const pace = this.hurry ? 0.95 : 0.78;
    out.mx *= pace; out.mz *= pace;
    return out;
  }
  private helperPlan(g: Game, ch: Chef): [Tile, 'grab' | 'use', string] | null {
    const h = ch.hold, tiles = g.tiles;
    const sink = tiles.find(t => t.type === 'sink')!;
    const ret = tiles.find(t => t.type === 'return')!;
    const rack = tiles.find(t => t.type === 'rack')!;
    const bin = tiles.find(t => t.type === 'bin')!;
    const free = (pred: (t: Tile) => boolean) => this.nearest(ch, tiles.filter(t => pred(t) && !t.item && t.fire <= 0));
    const putDown = (why: string): [Tile, 'grab', string] | null => { const t = free(t => t.type === 'counter'); return t ? [t, 'grab', why] : null; };
    this.hurry = false;

    // 4. fires: straight for the spray
    const fire = this.nearest(ch, tiles.filter(t => t.fire > 0));
    if (fire) {
      this.hurry = true;
      if (h?.t === 'ext') return [fire, 'use', 'spray'];
      if (h) return putDown('drop for fire');
      const ext = tiles.find(t => t.item?.t === 'ext');
      return ext ? [ext, 'grab', 'get spray'] : null;
    }
    if (h?.t === 'ext') {
      const home = g.tile(LEVEL.extinguisher[0], LEVEL.extinguisher[1]);
      return home && !home.item ? [home, 'grab', 'spray back'] : putDown('spray down');
    }
    // 5. HELP!: cook the orders like a second player for a while
    if (g.helpCall > 0) { this.hurry = true; return this.plan(g, ch); }

    if (h?.t === 'dirty') return [sink, 'grab', 'dirty to sink'];
    const box = boxPlan(g, ch, this, 0);
    if (box) return box;

    const open = g.openTickets();
    const platesOn = tiles.filter(t => t.item?.t === 'plate' && t.type !== 'serve' && t.fire <= 0);
    const fitsOrder = (items: Kind[], k: Kind) => !items.includes(k) && open.some(o => o.recipe.items.includes(k) && items.every(i => o.recipe.items.includes(i)));
    const started = platesOn.filter(t => (t.item as Plate).items.length > 0);
    const emptyPlates = platesOn.filter(t => !(t.item as Plate).items.length && t.type === 'counter');
    const plateFor = (k: Kind) => {
      const list = started.filter(t => g.canAdd(t.item as Plate, k) && fitsOrder((t.item as Plate).items, k));
      // anything can also start a fresh plate, when an order has no plate going yet
      if (!list.length && started.length < open.length && open.some(o => o.recipe.items.includes(k))) return this.nearest(ch, emptyPlates);
      return this.nearest(ch, list);
    };
    // the spot to leave prepared food: a free counter near the plates
    const plateArea = LEVEL.plates[0];
    const nearPlates = (why: string): [Tile, 'grab', string] | null => {
      let best: Tile | null = null, bd = 1e9;
      for (const t of tiles) {
        if (t.type !== 'counter' || t.item || t.fire > 0) continue;
        if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => g.tile(t.c + dc, t.r + dr)?.type === 'floor')) continue;
        const d = Math.hypot(t.c - plateArea[0], t.r - plateArea[1]);
        if (d < bd) { bd = d; best = t; }
      }
      return best ? [best, 'grab', why] : putDown(why);
    };

    if (h?.t === 'plate') {
      if (h.items.length) return putDown('plate down');
      // a clean plate: set it out for an order, or stack it
      return emptyPlates.length + started.length < open.length + 1 ? nearPlates('set out plate') : [rack, 'grab', 'plate to rack'];
    }
    if (h?.t === 'ing') {
      if (h.state === 'burnt') return [bin, 'grab', 'bin burnt'];
      const key = plateKey(h.kind, h.state);
      if (key) { const p = plateFor(key); return p ? [p, 'grab', 'add ' + key] : nearPlates('leave ' + key); }
      const nx = nextStation(h.kind, h.state);
      if (nx) { const b = free(t => t.type === nx.type && t.variant === nx.v); return b ? [b, 'grab', 'to ' + nx.v] : nearPlates(nx.v + ' busy'); }
      return putDown('put down');
    }
    if (h) return putDown('put it down');

    // 3. the oven: out in the golden window, never left to burn
    for (const t of tiles) {
      if (t.type !== 'oven' || t.item?.t !== 'ing' || t.fire > 0) continue;
      if (t.item.state === 'burnt') return [t, 'grab', 'clear burnt'];
      if (t.item.state !== 'cooked') continue;
      const [cook] = g.ovenTimes(t);
      if (g.perfectNow(t) || t.work >= cook + g.perfectTime) return [t, 'grab', 'oven out at NOW!'];
      if (cook - t.work < 1.6) return [t, 'use', 'watch the oven'];
    }
    // chop anything waiting on a board
    const onBoard = this.nearest(ch, tiles.filter(t => g.choppable(t) && t.fire <= 0));
    if (onBoard) return [onBoard, 'use', 'chop'];
    // keep clean plates coming
    const clean = emptyPlates.length + rack.plates;
    if (clean < 2 && sink.plates > 0 && !this.taken.has(sink)) return [sink, 'use', 'wash'];
    if (clean < 2 && ret.plates > 0 && !this.taken.has(ret)) return [ret, 'grab', 'fetch dirty'];

    // what the open orders still need, minus what is already made or on the way
    const need = new Map<Kind, number>();
    const add = (k: Kind, n: number) => need.set(k, (need.get(k) ?? 0) + n);
    for (const o of open) for (const k of o.recipe.items) add(k, 1);
    for (const t of platesOn) for (const k of (t.item as Plate).items) add(k, -1);
    for (const c of g.chefs) {
      if (c.hold?.t === 'plate') for (const k of c.hold.items) add(k, -1);
      if (c.hold?.t === 'ing' && c.hold.state !== 'burnt') add(c.hold.kind, -1);
    }
    for (const t of tiles) if (t.item?.t === 'ing' && t.item.state !== 'burnt') add(t.item.kind, -1);

    // 2. set plates up: prepared food lying about goes onto a plate that wants it
    const loose = tiles.filter(t => t.item?.t === 'ing' && t.type !== 'oven' && t.fire <= 0 && plateKey(t.item.kind, t.item.state));
    for (const t of loose) {
      const it = t.item as Ing;
      if (plateFor(plateKey(it.kind, it.state)!)) return [t, 'grab', 'pick up ' + it.kind];
    }
    // ... half-made pieces (cut chips, breaded chicken) into a free cooker
    const half = this.nearest(ch, tiles.filter(t => isLoose(t) && t.fire <= 0 && hasFree(g, t)));
    if (half) return [half, 'grab', 'half-made on'];
    // ... a roll or bun on a plate for an order with no plate going, and ham onto plates that want it
    const direct = (Object.keys(KINDS) as Kind[]).filter(k => !KINDS[k].prep && !KINDS[k].cook);
    const starter = direct.find(k => (need.get(k) ?? 0) > 0 && (k === 'roll' || k === 'bun'));
    if (starter && started.length < open.length && emptyPlates.length) {
      const crate = tiles.find(t => t.type === 'crate' && t.kind === starter && (t.stock > 0 || t.item));
      if (crate) return [crate, 'grab', 'fetch ' + starter];
    }
    if (started.length < open.length && !emptyPlates.length && rack.plates > 0) return [rack, 'grab', 'plate from rack'];
    for (const k of direct) {
      if ((need.get(k) ?? 0) <= 0 || !plateFor(k)) continue;
      const crate = tiles.find(t => t.type === 'crate' && t.kind === k && (t.stock > 0 || t.item));
      if (crate) return [crate, 'grab', 'fetch ' + k];
    }
    // 1. prep ahead: cook and chop what the orders still need
    const order = (Object.keys(Object.fromEntries(need)) as Kind[]).filter(k => (need.get(k) ?? 0) > 0 && (KINDS[k].cook || KINDS[k].prep)).sort((a, b) => rank(a) - rank(b));
    for (const k of order) {
      const nx = nextStation(k, 'raw')!;
      if (!free(t => t.type === nx.type && t.variant === nx.v)) continue;
      const crate = tiles.find(t => t.type === 'crate' && t.kind === k && (t.stock > 0 || t.item));
      if (crate) return [crate, 'grab', 'prep ' + k];
    }
    // the washing up (one helper at the sink at a time)
    if (sink.plates > 0 && !this.taken.has(sink)) return [sink, 'use', 'wash'];
    if (ret.plates > 0 && !this.taken.has(ret)) return [ret, 'grab', 'fetch dirty'];
    return null;
  }
  /** a free floor spot to wait on, down the right-hand side, a different one for each helper */
  private waitSpot(g: Game, n: number): Tile {
    const spots: Tile[] = [];
    for (let c = GW - 1; c >= 0 && spots.length < 6; c--) for (let r = GD - 2; r >= 1 && spots.length < 6; r--) {
      const t = g.tile(c, r); if (t && t.type === 'floor') spots.push(t);
    }
    return spots[n % Math.max(1, spots.length)] ?? g.tile(GW - 1, GD - 2)!;
  }
}
