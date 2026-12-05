// The rules of a shift: chefs, counters, ingredients, plates, orders, fire and the score.
// Pure game state, no drawing: main.ts steps it with each player's input and the renderer reads it.
import {
  CHALLENGES, GD, GW, Kind, IngState, KINDS, LEVEL, RECIPES, REGULARS, Recipe, SHIFTS,
  ShiftDef, TileType, type Challenge, type Variant, cookFrom, parseTile, plateKey, tileX, tileZ, toCol, toRow,
  WALK_INS,
} from './level';

/** perfect: taken out of the oven right in the golden window */
export interface Ing { t: 'ing'; kind: Kind; state: IngState; perfect?: boolean }
/** toast: the roll was toasted; perfect: how many things on it came out of the oven perfectly */
export interface Plate { t: 'plate'; items: Kind[]; toast?: boolean; perfect?: number }
export interface Dirty { t: 'dirty'; n: number }
export interface Ext { t: 'ext' }
/** a cardboard box of fresh stock from the delivery van, carried to its crate */
export interface Box { t: 'box'; kind: Kind }
export type Item = Ing | Plate | Dirty | Ext | Box;

export interface Tile {
  c: number; r: number; x: number; z: number; type: TileType; kind?: Kind;
  /** which board, cooker or till this is (see Variant in level.ts) */
  variant: Variant;
  item: Item | null;
  /** chopping or cooking progress, seconds */
  work: number;
  fire: number;          // 0 = no fire, otherwise how much spraying it still needs (1 = fresh)
  fireAge: number;
  /** an oven whose fire was put out stays off until its burnt food is taken out */
  doused: boolean;
  plates: number;        // clean plates on a rack, dirty plates on the return hatch or in the sink
  /** what is left in a crate */
  stock: number;
  /** facing direction of the station front (towards the floor), radians about Y */
  rot: number;
}

/**
 * One player's buttons for a frame. `act` is the one smart button (held): a tap picks up, puts down or
 * serves, and holding it at a board, the sink or a fire (with the extinguisher) chops, washes or sprays.
 * `grab` (a press) and `use` (held) are the separate buttons the keyboard and controllers keep as a backup.
 */
export interface PlayerInput { mx: number; mz: number; grab: boolean; use: boolean; dash: boolean; swap: boolean; act: boolean; help?: boolean }
export const noInput = (): PlayerInput => ({ mx: 0, mz: 0, grab: false, use: false, dash: false, swap: false, act: false });

export interface Chef {
  id: number; x: number; z: number; vx: number; vz: number; face: number;
  hold: Item | null; dash: number; dashCool: number;
  /** what the chef is doing with the use button this frame */
  action: 'none' | 'chop' | 'wash' | 'spray';
  walk: number; speed: number; bump: number;
  /** player number controlling this chef, or -1 when idle (solo's spare chef) */
  player: number;
  look: number;
  /** the action button was down last frame (a tap acts once) */
  actPrev: boolean;
  /** seconds spent running the same way: after a moment the chef breaks into a sprint */
  runT: number;
  sprint: boolean;
  lastDir: number;
}

/** regular: index into REGULARS, or -1 for a passer-by */
export interface Ticket { id: number; recipe: Recipe; left: number; total: number; born: number; customer: number; state: 'open' | 'served' | 'missed'; doneAt: number; regular: number;
  /** a drive-thru order: it comes by car and goes out of the hatch; honked: the driver has honked */
  car: boolean; honked?: boolean;
  /** a delivery rider's order: bagged at the rider pick-up slot, a bonus if it is ready before they go */
  rider?: boolean }

/** What the player brings to a shift: shop upgrades and how much each regular likes the place (0-5 hearts). */
/** alone: one cook and no helper chef in the kitchen (orders come a little slower to make up for it).
 *  helpers: playing solo, how many helper chefs (bought in the shop, 1-4) cook alongside. */
export interface GameOpts { upgrades?: string[]; hearts?: number[]; alone?: boolean; helpers?: number; level?: Level }

/** Difficulty (Philip, 5 Dec 2026: "easy, normal, hard"). Normal is the game as it was.
 *  patience: how long customers wait; every: time between orders; tickets: change to the most orders at once;
 *  burn: how long cooked food sits before it burns; calm: every shift is calm (no fires, a missed order costs
 *  nothing) or none is; jar: share of the shift's coins that goes into the tip jar. */
export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Record<Level, { name: string; blurb: string; patience: number; every: number; tickets: number; burn: number; calm: boolean | null; jar: number }> = {
  easy: { name: 'Easy', blurb: 'Patient customers, fewer orders, no fires', patience: 1.4, every: 1.3, tickets: -1, burn: 1.6, calm: true, jar: 1 },
  normal: { name: 'Normal', blurb: 'The kitchen as it should be', patience: 1, every: 1, tickets: 0, burn: 1, calm: null, jar: 1 },
  hard: { name: 'Hard', blurb: 'Impatient customers, more orders, fires from day one, +25% tips', patience: 0.8, every: 0.82, tickets: 1, burn: 0.7, calm: false, jar: 1.25 },
};

export type GameEvent =
  | { e: 'pick'; x: number; z: number } | { e: 'place'; x: number; z: number } | { e: 'chop'; x: number; z: number }
  | { e: 'chopped'; x: number; z: number } | { e: 'ding'; x: number; z: number } | { e: 'warn'; x: number; z: number }
  | { e: 'burnt'; x: number; z: number } | { e: 'fire'; x: number; z: number } | { e: 'out'; x: number; z: number }
  | { e: 'serve'; x: number; z: number; coins: number; tip: number; combo: number; ticket: number; bonus: number; regular: number }
  | { e: 'perfect'; x: number; z: number } | { e: 'ready'; x: number; z: number }
  | { e: 'vanComing' } | { e: 'delivered'; x: number; z: number } | { e: 'restock'; x: number; z: number; kind: Kind }
  | { e: 'empty'; x: number; z: number } | { e: 'challenge'; i: number }
  | { e: 'wrong'; x: number; z: number } | { e: 'order'; ticket: number } | { e: 'missed'; ticket: number }
  | { e: 'wash'; x: number; z: number } | { e: 'washed'; x: number; z: number } | { e: 'dash'; x: number; z: number; chef: number }
  | { e: 'bin'; x: number; z: number } | { e: 'add'; x: number; z: number } | { e: 'nope'; x: number; z: number }
  | { e: 'return'; x: number; z: number } | { e: 'rider'; ticket: number } | { e: 'riderGone'; ticket: number } | { e: 'honk'; ticket: number } | { e: 'swap'; chef: number } | { e: 'help'; x: number; z: number; chef: number } | { e: 'last30' } | { e: 'end' };

const RADIUS = 0.3;
const FIRE_TIME = 4;       // after it burns
const PERFECT = 2.2;       // seconds of golden window once something is cooked
const DELIVERY = 8;        // seconds from a crate running low to the box at the back door
const LOW = 3;             // a crate this low calls the van
const RETURN_DELAY = 6;
const SPREAD = 7;
const RIDER_FIRST = 35;    // seconds into a shift before the first delivery rider can turn up
const RIDER_EVERY = 50;    // then about this often (give or take 15 s), one at a time
// Gentler start to every job (Philip, 4 Dec 2026: the first shifts were too hard).
const CALM_UNTIL = 2;      // shifts 1-2: no fires, and a missed order costs nothing
const WASH_FROM = 2;       // shift 1: plates come back clean, no washing up
const RIDER_FROM = 3;      // delivery riders from shift 3

export class Game {
  /** which kitchen layout this shift is in (LEVEL.id) */
  readonly layout = LEVEL.id;
  tiles: Tile[] = [];
  chefs: Chef[] = [];
  tickets: Ticket[] = [];
  events: GameEvent[] = [];
  shift: ShiftDef;
  time = 0;
  left: number;
  coins = 0;
  served = 0;
  missed = 0;
  tips = 0;
  combo = 0;
  bestCombo = 0;
  fires = 0;
  /** stats for Lyle's challenges */
  perfects = 0; toasted = 0; restocks = 0; regularsServed = 0; bonus = 0; cars = 0; riders = 0; riderCoins = 0;
  servedBy: Record<string, number> = {};
  /** how each regular got on this shift: +1 served, -1 missed */
  regularLog: { r: number; ok: boolean }[] = [];
  challenges: Challenge[];
  challengeDone: boolean[] = [false, false, false];
  /** stock deliveries on their way: kind and seconds until the van arrives */
  deliveries: { kind: Kind; t: number; warned: boolean }[] = [];
  doorQueue: Kind[] = [];
  upgrades: Set<string>;
  hearts: number[];
  stockMax: number;
  speed: number; chopTime: number; washTime: number; perfectTime: number;
  over = false;
  started = false;
  /** when playing alone, the chef you are not controlling helps out (washing up); set by main */
  helper: ((g: Game, ch: Chef, dt: number) => PlayerInput) | null = null;
  /** seconds left on a HELP! call: the helper chef cooks your orders like a second player */
  helpCall = 0;
  /** the first-shift tutorial: the clock and the order's patience wait, and only one order comes, until it is served */
  tutorial = false;
  endTutorial() { this.tutorial = false; this.nextTicket = Math.min(this.nextTicket, 3); }
  /** a touch tap on one particular helper: the next swap goes to that chef */
  swapTarget: number | null = null;
  private nextTicket = 0;
  private nextRider = RIDER_FIRST;
  private ticketId = 1;
  private returns: number[] = [];
  private rng: () => number;
  private lastWarn30 = false;
  /** seconds between orders, after the player count is taken into account */
  every: number;
  readonly level: Level;
  private diff: typeof LEVELS[Level];

  constructor(shiftIndex: number, public players: number, seed = 1, opts: GameOpts = {}) {
    this.shift = SHIFTS[shiftIndex];
    this.level = opts.level && LEVELS[opts.level] ? opts.level : 'normal';
    this.diff = LEVELS[this.level];
    this.challenges = CHALLENGES[shiftIndex] ?? [];
    this.upgrades = new Set(opts.upgrades ?? []);
    this.hearts = REGULARS.map((_, i) => opts.hearts?.[i] ?? 0);
    const up = (id: string) => this.upgrades.has(id);
    this.stockMax = up('crates') ? 12 : 8;
    this.speed = 3.4 * (up('shoes') ? 1.08 : 1);
    this.chopTime = 1.7 * (up('knife') ? 0.67 : 1);
    this.washTime = 1.3 * (up('tap') ? 0.67 : 1);
    this.perfectTime = PERFECT + (up('timer') ? 1 : 0);
    this.left = this.shift.seconds;
    let s = seed * 9301 + 49297;
    this.rng = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    this.every = this.shift.every * this.diff.every * (players >= 3 ? Math.pow(0.86, players - 2) : 1);
    for (let r = 0; r < GD; r++) {
      for (let c = 0; c < GW; c++) {
        const p = parseTile(LEVEL.grid[r][c]);
        this.tiles.push({ c, r, x: tileX(c), z: tileZ(r), type: p.type, kind: p.kind, variant: p.variant, item: null, work: 0, fire: 0, fireAge: 0, doused: false, plates: 0, rot: 0, stock: 0 });
      }
    }
    for (const t of this.tiles) if (t.type === 'crate') t.stock = this.stockMax;
    // the shop's third oven goes on the back wall between the ovens and the sink
    if (up('oven')) { const t = this.tile(LEVEL.extraOven[0], LEVEL.extraOven[1]); if (t && t.type === 'counter') { t.type = 'oven'; t.variant = LEVEL.extraVariant ?? 'toaster'; } }
    for (const t of this.tiles) t.rot = this.faceOf(t);
    for (const [c, r] of LEVEL.plates) this.tile(c, r)!.item = { t: 'plate', items: [] };
    const [ec, er] = LEVEL.extinguisher;
    this.tile(ec, er)!.item = { t: 'ext' };
    const helpers = players === 1 && !opts.alone ? Math.max(1, Math.min(4, opts.helpers ?? 1)) : 0;
    const chefs = players === 1 ? 1 + helpers : players;
    if (players === 1 && !helpers) this.every *= 1.2;
    const spots = this.spawnSpots(chefs);
    for (let i = 0; i < chefs; i++) {
      const [c, r] = spots[i];
      this.chefs.push({ id: i, x: tileX(c), z: tileZ(r), vx: 0, vz: 0, face: 0, hold: null, dash: 0, dashCool: 0, action: 'none', walk: 0, speed: 0, bump: 0, player: i < players ? i : -1, look: 0, actPrev: true, runT: 0, sprint: false, lastDir: 0 });
    }
    this.nextTicket = 1.5;
  }

  tile(c: number, r: number): Tile | null {
    if (c < 0 || r < 0 || c >= GW || r >= GD) return null;
    return this.tiles[r * GW + c];
  }
  solid(c: number, r: number) { const t = this.tile(c, r); return !t || t.type !== 'floor'; }

  /** Stations face the floor beside them. */
  private faceOf(t: Tile): number {
    if (t.type === 'floor') return 0;
    const dirs: [number, number, number][] = [[0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, -1, Math.PI]];
    for (const [dc, dr, a] of dirs) {
      const n = this.tile(t.c + dc, t.r + dr);
      if (n && n.type === 'floor') return a;
    }
    return t.r === GD - 1 ? Math.PI : 0;
  }

  emit(e: GameEvent) { this.events.push(e); }

  // ------------------------------------------------------------------ orders
  private spawnTicket() {
    const ids = this.shift.recipes;
    // the newest recipe of the shift turns up a little more often
    let pick = ids[Math.floor(this.rng() * ids.length)];
    if (ids.length > 2 && this.rng() < 0.25) pick = ids[ids.length - 1];
    const recipe = RECIPES[pick];
    const extra = recipe.items.length > 3 ? 20 : recipe.items.some(k => KINDS[k].cook) ? 10 : 0;
    let total = (this.shift.patience + extra) * this.diff.patience;
    let customer = WALK_INS[Math.floor(this.rng() * WALK_INS.length)], regular = -1;
    // now and then one of the regulars comes in (never two of the same at once); happier regulars wait longer
    if (this.tickets.length > 1 && this.rng() < 0.3) {
      const free = REGULARS.map((_, i) => i).filter(i => !this.openTickets().some(t => t.regular === i));
      if (free.length) { regular = free[Math.floor(this.rng() * free.length)]; customer = REGULARS[regular].cust; total *= 1 + 0.08 * this.hearts[regular]; }
    }
    // some orders come by car to the drive-thru hatch (a car never brings a regular)
    const car = !!this.shift.cars && regular < 0 && this.tiles.some(h => h.variant === 'hatch') && this.rng() < this.shift.cars
      && this.openTickets().filter(o => o.car).length < 3;
    const t: Ticket = { id: this.ticketId++, recipe, left: total, total, born: this.time, customer, state: 'open', doneAt: 0, regular, car };
    this.tickets.push(t);
    this.emit({ e: 'order', ticket: t.id });
  }
  /** where the chefs start: the layout's spots, then the nearest free floor next to them for a fifth chef */
  private spawnSpots(n: number): [number, number][] {
    const out: [number, number][] = LEVEL.spawns.slice(0, n).map(s => [s[0], s[1]]);
    const used = new Set(out.map(([c, r]) => c + ',' + r));
    for (let k = 0; out.length < n && k < 200; k++) {
      const [bc, br] = LEVEL.spawns[out.length % LEVEL.spawns.length];
      let best: [number, number] | null = null, bd = 1e9;
      for (let r = 0; r < GD; r++) for (let c = 0; c < GW; c++) {
        if (used.has(c + ',' + r) || parseTile(LEVEL.grid[r][c]).type !== 'floor') continue;
        const d = Math.abs(c - bc) + Math.abs(r - br); if (d < bd) { bd = d; best = [c, r]; }
      }
      if (!best) break;
      used.add(best[0] + ',' + best[1]); out.push(best);
    }
    while (out.length < n) out.push(LEVEL.spawns[out.length % LEVEL.spawns.length]);
    return out;
  }
  openTickets() { return this.tickets.filter(t => t.state === 'open'); }
  /** Does this serving spot take this order? Cars at the hatch, riders at their pick-up slot, people at the counter. */
  servesAt(at: Tile, tk: Ticket) { return at.type === 'serve' && (at.variant === 'hatch') === tk.car && (at.variant === 'pickup') === !!tk.rider; }
  /** a delivery rider comes in for a bagged order: less time than a sit-in customer, a bonus when it is ready in time */
  private spawnRider() {
    const ids = this.shift.recipes;
    const recipe = RECIPES[ids[Math.floor(this.rng() * ids.length)]];
    const extra = recipe.items.length > 3 ? 12 : recipe.items.some(k => KINDS[k].cook) ? 6 : 0;
    const total = Math.round((this.shift.patience * 0.6 + extra) * this.diff.patience);
    const t: Ticket = { id: this.ticketId++, recipe, left: total, total, born: this.time, customer: -1, state: 'open', doneAt: 0, regular: -1, car: false, rider: true };
    this.tickets.push(t);
    this.emit({ e: 'order', ticket: t.id }); this.emit({ e: 'rider', ticket: t.id });
  }

  // ------------------------------------------------------------------ stepping
  step(dt: number, inputs: PlayerInput[]) {
    if (this.over) return;
    this.time += dt;
    if (!this.started) return;
    if (!this.tutorial) this.left = Math.max(0, this.left - dt);
    if (this.left <= 30 && !this.lastWarn30) { this.lastWarn30 = true; this.emit({ e: 'last30' }); }

    // orders
    const open = this.openTickets();
    this.nextTicket -= dt;
    if (open.length === 0 && this.nextTicket > 2.5) this.nextTicket = 2.5;
    // delivery riders come on their own clock, one at a time, and never near the end
    if (this.shift.n >= RIDER_FROM && this.tiles.some(t => t.variant === 'pickup')) {
      this.nextRider -= dt;
      if (this.nextRider <= 0) {
        this.nextRider = RIDER_EVERY + (this.rng() - 0.5) * 30;
        if (this.left > 30 && !open.some(t => t.rider)) this.spawnRider();
      }
    }
    if (this.nextTicket <= 0 && this.left > 12 && !(this.tutorial && this.tickets.length)) {
      if (open.filter(t => !t.rider).length < this.maxTickets) this.spawnTicket();
      this.nextTicket = this.tickets.length <= 2 ? 7 * this.diff.every : this.every * (0.85 + this.rng() * 0.3);
    }
    for (const t of open) {
      if (this.tutorial) continue;
      t.left -= dt;
      if (t.car && !t.honked && t.left < t.total * 0.3) { t.honked = true; this.emit({ e: 'honk', ticket: t.id }); }
      if (t.left <= 0 && t.rider) {
        // the rider can't wait any longer and rides off: no bonus, but no telling-off either
        t.state = 'missed'; t.doneAt = this.time;
        this.emit({ e: 'riderGone', ticket: t.id });
        continue;
      }
      if (t.left <= 0) {
        t.state = 'missed'; t.doneAt = this.time;
        this.missed++;
        if (!this.calm) { this.coins = Math.max(0, this.coins - 10); this.combo = 0; }
        if (t.regular >= 0) this.regularLog.push({ r: t.regular, ok: false });
        this.emit({ e: 'missed', ticket: t.id });
      }
    }
    this.tickets = this.tickets.filter(t => t.state === 'open' || this.time - t.doneAt < 4);

    // dirty plates coming back
    for (let i = this.returns.length - 1; i >= 0; i--) {
      this.returns[i] -= dt;
      if (this.returns[i] <= 0) {
        this.returns.splice(i, 1);
        const ret = this.tiles.find(t => t.type === 'return')!;
        // early on the plates come back washed, straight onto the rack
        const rack = this.shift.n < WASH_FROM ? this.nearestOfType(ret, 'rack') : null;
        if (rack) { rack.plates++; this.emit({ e: 'washed', x: rack.x, z: rack.z }); continue; }
        ret.plates++;
        this.emit({ e: 'return', x: ret.x, z: ret.z });
      }
    }

    // chefs
    for (const ch of this.chefs) {
      const inp = ch.player >= 0 ? (inputs[ch.player] ?? noInput()) : this.helper ? this.helper(this, ch, dt) : noInput();
      this.stepChef(ch, inp, dt);
    }
    // a HELP! call in solo play
    this.helpCall = Math.max(0, this.helpCall - dt);
    if (this.players === 1 && inputs[0]?.help && this.helper) {
      this.helpCall = 15;
      const hc = this.chefs.find(c => c.player < 0);
      if (hc) this.emit({ e: 'help', x: hc.x, z: hc.z, chef: hc.id });
    }
    // swapping in solo play
    if (this.players === 1 && inputs[0]?.swap) {
      const cur = this.chefs.find(c => c.player === 0)!;
      // with several helpers, each press moves on to the next chef in the kitchen
      const i = this.chefs.indexOf(cur);
      const other = this.chefs.find(c => c.id === this.swapTarget && c !== cur) ?? (this.chefs.length > 1 ? this.chefs[(i + 1) % this.chefs.length] : null);
      this.swapTarget = null;
      if (other) {
        cur.player = -1; other.player = 0;
        other.actPrev = true; cur.runT = 0; cur.sprint = false;
        this.emit({ e: 'swap', chef: other.id });
      }
    }
    this.stepStations(dt);
    this.stepDeliveries(dt);
    this.checkChallenges(false);
    if (this.left <= 0) { this.over = true; this.checkChallenges(true); this.emit({ e: 'end' }); }
  }

  private stepChef(ch: Chef, inp: PlayerInput, dt: number) {
    ch.dashCool = Math.max(0, ch.dashCool - dt);
    ch.bump = Math.max(0, ch.bump - dt);
    let mx = inp.mx, mz = inp.mz;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    if (inp.dash && ch.dashCool <= 0) {
      ch.dash = 0.22; ch.dashCool = 0.55;
      if (ml < 0.1) { mx = Math.sin(ch.face); mz = Math.cos(ch.face); }
      this.emit({ e: 'dash', x: ch.x, z: ch.z, chef: ch.id });
    }
    // keep running the same way and the chef speeds up (no dash button needed)
    if (ml > 0.8) {
      const dir = Math.atan2(mx, mz);
      let dd = Math.abs(dir - ch.lastDir); if (dd > Math.PI) dd = Math.PI * 2 - dd;
      ch.runT = dd < 0.35 ? ch.runT + dt : 0;
      ch.lastDir = dir;
    } else ch.runT = 0;
    ch.sprint = ch.runT > 0.65;
    const boost = ch.dash > 0 ? 2.6 : ch.sprint ? 1.4 : 1;
    ch.dash = Math.max(0, ch.dash - dt);
    const target = this.speed * boost;
    const want = ch.dash > 0 ? [Math.sin(ch.face) * target, Math.cos(ch.face) * target] : [mx * target, mz * target];
    const k = 1 - Math.exp(-dt * (ml > 0.05 || ch.dash > 0 ? 16 : 22));
    ch.vx += (want[0] - ch.vx) * k;
    ch.vz += (want[1] - ch.vz) * k;
    if (ml > 0.15 && ch.dash <= 0) {
      const a = Math.atan2(mx, mz);
      let d = a - ch.face;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      ch.face += d * Math.min(1, dt * 18);
    }
    this.moveChef(ch, ch.vx * dt, ch.vz * dt);
    ch.speed = Math.hypot(ch.vx, ch.vz);
    ch.walk += ch.speed * dt * 2.4;

    // grab / put down
    const tgt = this.target(ch);
    let grab = inp.grab, use = inp.use;
    if (inp.act) {
      if (this.useContext(ch, tgt)) use = true;
      else if (!ch.actPrev) grab = true;
    }
    ch.actPrev = inp.act;
    if (grab && tgt) this.interact(ch, tgt);
    // use (chop, wash, spray), held
    ch.action = 'none';
    if (use) {
      if (ch.hold?.t === 'ext') { ch.action = 'spray'; this.spray(ch, dt); }
      else if (tgt && !ch.hold && tgt.fire <= 0) {
        if (this.choppable(tgt)) {
          const ing = tgt.item as Ing;
          ch.action = 'chop';
          const before = tgt.work;
          tgt.work += dt;
          if (Math.floor(before / 0.28) !== Math.floor(tgt.work / 0.28)) this.emit({ e: 'chop', x: tgt.x, z: tgt.z });
          if (tgt.work >= this.chopTime) { ing.state = 'chopped'; tgt.work = 0; this.emit({ e: 'chopped', x: tgt.x, z: tgt.z }); }
        } else if (tgt.type === 'sink' && tgt.plates > 0) {
          ch.action = 'wash';
          const before = tgt.work;
          tgt.work += dt;
          if (Math.floor(before / 0.4) !== Math.floor(tgt.work / 0.4)) this.emit({ e: 'wash', x: tgt.x, z: tgt.z });
          if (tgt.work >= this.washTime) {
            tgt.work = 0; tgt.plates--;
            const rack = this.nearestOfType(tgt, 'rack');
            if (rack) rack.plates++;
            this.emit({ e: 'washed', x: rack?.x ?? tgt.x, z: rack?.z ?? tgt.z });
          }
        }
      }
    }
    if (ch.action !== 'none') { ch.vx *= 0.5; ch.vz *= 0.5; }
  }

  /** Would holding the action button here chop, wash or spray (rather than pick up or put down)? */
  useContext(ch: Chef, tgt: Tile | null): 'chop' | 'wash' | 'spray' | null {
    if (ch.hold?.t === 'ext') return this.fireNear(ch) ? 'spray' : null;
    if (ch.hold || !tgt || tgt.fire > 0) return null;
    if (this.choppable(tgt)) return 'chop';
    if (tgt.type === 'sink' && tgt.plates > 0) return 'wash';
    return null;
  }
  /** a board with something raw on it that is cut (knife) or breaded (flour) here */
  choppable(t: Tile) { return t.type === 'board' && t.item?.t === 'ing' && t.item.state === 'raw' && KINDS[t.item.kind].prep === t.variant; }
  private fireNear(ch: Chef) { return this.tiles.some(t => t.fire > 0 && Math.hypot(t.x - ch.x, t.z - ch.z) < 2.4); }

  /** What the action button would do now, in a word or two for the button and the label over the chef. */
  actionLabel(ch: Chef): string {
    const tgt = this.target(ch);
    const u = this.useContext(ch, tgt);
    if (u) return u === 'chop' ? (tgt!.variant === 'flour' ? 'BREAD' : 'CHOP') : u === 'wash' ? 'WASH' : 'SPRAY';
    if (!tgt) return '';
    if (tgt.fire > 0) return '';
    const h = ch.hold;
    if (!h) {
      if (tgt.type === 'crate') return tgt.item ? 'PICK UP' : tgt.stock > 0 ? 'TAKE' : '';
      if (tgt.type === 'rack') return tgt.plates > 0 || tgt.item ? 'PLATE' : '';
      if (tgt.type === 'return') return tgt.plates > 0 ? 'PICK UP' : '';
      return tgt.item ? 'PICK UP' : '';
    }
    if (tgt.type === 'door') return '';
    if (h.t === 'box' && tgt.type === 'crate' && tgt.kind === h.kind && !tgt.item) return 'RESTOCK';
    if (tgt.type === 'bin') return h.t === 'ing' || (h.t === 'plate' && h.items.length) ? 'BIN' : '';
    if (tgt.type === 'serve') return h.t === 'plate' && h.items.length ? (tgt.variant === 'hatch' || tgt.variant === 'pickup' ? 'HAND OUT' : 'SERVE') : '';
    if (tgt.type === 'sink') return h.t === 'dirty' || (h.t === 'plate' && !h.items.length) ? 'PUT IN' : '';
    if (tgt.type === 'rack') return h.t === 'plate' && !h.items.length ? 'PUT DOWN' : '';
    if (tgt.type === 'return') return '';
    if (tgt.type === 'oven') {
      if (!tgt.item && h.t === 'ing' && this.ovenTakes(h, tgt)) return KINDS[h.kind].toast === tgt.variant ? 'TOAST' : ({ grill: 'GRILL', fryer: 'FRY', shake: 'SHAKE' } as Record<string, string>)[tgt.variant] ?? 'COOK';
      if (tgt.item?.t === 'ing' && h.t === 'plate') { const k = plateKey(tgt.item.kind, tgt.item.state); return k && this.canAdd(h, k) ? 'ADD' : ''; }
      return '';
    }
    if (tgt.type === 'board' && !tgt.item) return h.t === 'ing' ? 'PUT DOWN' : '';
    if (tgt.type === 'crate' && !tgt.item && h.t === 'plate' && tgt.stock > 0) { const k = plateKey(tgt.kind!, 'raw'); if (k && this.canAdd(h, k)) return 'ADD'; }
    if (!tgt.item) return 'PUT DOWN';
    const it = tgt.item;
    if (h.t === 'plate' && it.t === 'ing') { const k = plateKey(it.kind, it.state); if (k && this.canAdd(h, k)) return 'ADD'; }
    if (h.t === 'ing' && it.t === 'plate') { const k = plateKey(h.kind, h.state); if (k && this.canAdd(it, k)) return 'ADD'; }
    return 'SWAP';
  }

  private nearestOfType(from: Tile, type: TileType): Tile | null {
    let best: Tile | null = null, bd = 1e9;
    for (const t of this.tiles) if (t.type === type) { const d = Math.abs(t.c - from.c) + Math.abs(t.r - from.r); if (d < bd) { bd = d; best = t; } }
    return best;
  }

  private moveChef(ch: Chef, dx: number, dz: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
    for (let s = 0; s < steps; s++) {
      ch.x += dx / steps; this.resolve(ch, 'x');
      ch.z += dz / steps; this.resolve(ch, 'z');
    }
    // chefs push each other gently
    for (const o of this.chefs) {
      if (o === ch) continue;
      const ddx = ch.x - o.x, ddz = ch.z - o.z, d = Math.hypot(ddx, ddz);
      if (d > 0 && d < RADIUS * 2) {
        const p = (RADIUS * 2 - d) / 2;
        ch.x += (ddx / d) * p; ch.z += (ddz / d) * p;
        o.x -= (ddx / d) * p; o.z -= (ddz / d) * p;
        this.resolve(ch, 'x'); this.resolve(ch, 'z'); this.resolve(o, 'x'); this.resolve(o, 'z');
      }
    }
  }

  private resolve(ch: Chef, _axis?: 'x' | 'z') {
    const c0 = toCol(ch.x - RADIUS), c1 = toCol(ch.x + RADIUS), r0 = toRow(ch.z - RADIUS), r1 = toRow(ch.z + RADIUS);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!this.solid(c, r)) continue;
        const minX = c - GW / 2, maxX = minX + 1, minZ = r - GD / 2, maxZ = minZ + 1;
        const nx = Math.max(minX, Math.min(ch.x, maxX)), nz = Math.max(minZ, Math.min(ch.z, maxZ));
        const ddx = ch.x - nx, ddz = ch.z - nz, d = Math.hypot(ddx, ddz);
        if (d >= RADIUS) continue;
        if (d > 1e-6) { ch.x = nx + (ddx / d) * RADIUS; ch.z = nz + (ddz / d) * RADIUS; continue; }
        // the centre is inside the box: leave by the nearest side
        const out = [[ch.x - minX, -1, 0], [maxX - ch.x, 1, 0], [ch.z - minZ, 0, -1], [maxZ - ch.z, 0, 1]].sort((p, q) => p[0] - q[0])[0];
        ch.x += out[1] * (out[0] + RADIUS); ch.z += out[2] * (out[0] + RADIUS);
      }
    }
  }

  /** The counter tile a chef is facing. */
  target(ch: Chef): Tile | null {
    const fx = Math.sin(ch.face), fz = Math.cos(ch.face);
    const probe = this.tile(toCol(ch.x + fx * 0.7), toRow(ch.z + fz * 0.7));
    if (probe && probe.type !== 'floor') return probe;
    // otherwise the nearest station the chef is roughly facing
    const c = toCol(ch.x), r = toRow(ch.z);
    let best: Tile | null = null, bs = -1;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const t = this.tile(c + dc, r + dr);
      if (!t || t.type === 'floor') continue;
      const ddx = t.x - ch.x, ddz = t.z - ch.z, d = Math.hypot(ddx, ddz);
      if (d > 1.15) continue;
      const dot = (ddx * fx + ddz * fz) / d;
      if (dot > 0.55 && dot / d > bs) { bs = dot / d; best = t; }
    }
    return best;
  }

  /** Can this prepared ingredient join what is on the plate, for some order on this shift's menu? */
  canAdd(p: Plate, key: Kind): boolean {
    if (p.items.includes(key)) return false;
    const want = [...p.items, key];
    return this.shift.recipes.some(id => want.every(k => RECIPES[id].items.includes(k)));
  }

  private addTo(p: Plate, key: Kind, at: Tile, ing?: Ing) {
    p.items.push(key);
    if (ing && KINDS[ing.kind].toast && ing.state === 'cooked') p.toast = true;
    if (ing?.perfect) p.perfect = (p.perfect ?? 0) + 1;
    this.emit({ e: 'add', x: at.x, z: at.z });
  }
  /** move everything on one plate onto another, toast and perfect marks included */
  private pour(from: Plate, to: Plate) {
    to.items.push(...from.items); from.items = [];
    if (from.toast) to.toast = true;
    if (from.perfect) to.perfect = (to.perfect ?? 0) + from.perfect;
    from.toast = false; from.perfect = 0;
  }
  /** Can this go in this cooker (toaster, grill, fryer or shake machine)? */
  ovenTakes(i: Ing, t: Tile) {
    const d = KINDS[i.kind];
    return (d.cook === t.variant && (i.state === cookFrom(i.kind) || i.state === 'cooked')) || (d.toast === t.variant && i.state === 'raw');
  }
  ovenTimes(t: Tile): [number, number] {
    const [cook, burn] = (t.item?.t === 'ing' && KINDS[t.item.kind].times) || [6, 9];
    return [cook, burn * this.diff.burn];
  }
  /** the most sit-in orders waiting at once on this difficulty */
  get maxTickets() { return Math.max(2, this.shift.maxTickets + this.diff.tickets); }
  /** coins this shift puts in the tip jar (hard pays a little extra) */
  get jarCoins() { return Math.round(this.coins * this.diff.jar); }
  /** Is what is in this oven in its golden window right now? (a shake has no golden window) */
  perfectNow(t: Tile) {
    if (t.type !== 'oven' || t.variant === 'shake' || t.item?.t !== 'ing' || t.item.state !== 'cooked' || t.fire > 0) return false;
    const [cook] = this.ovenTimes(t);
    return t.work >= cook && t.work < cook + this.perfectTime;
  }
  /** Taking something out of the oven: if it is in the golden window it is perfect. */
  private takeFromOven(t: Tile, ing: Ing) {
    if (this.perfectNow(t)) { ing.perfect = true; this.perfects++; this.emit({ e: 'perfect', x: t.x, z: t.z }); }
  }

  private interact(ch: Chef, t: Tile) {
    if (t.fire > 0) { this.emit({ e: 'nope', x: t.x, z: t.z }); return; }
    const h = ch.hold;
    if (!h) {
      switch (t.type) {
        case 'crate':
          if (t.item) { ch.hold = t.item; t.item = null; break; }
          if (t.stock <= 0) { this.emit({ e: 'empty', x: t.x, z: t.z }); return; }
          t.stock--; ch.hold = { t: 'ing', kind: t.kind!, state: 'raw' };
          break;
        case 'door':
          if (t.item) { ch.hold = t.item; t.item = null; if (this.doorQueue.length) t.item = { t: 'box', kind: this.doorQueue.shift()! }; }
          break;
        case 'rack':
          if (t.plates > 0) { t.plates--; ch.hold = { t: 'plate', items: [] }; } else if (t.item) { ch.hold = t.item; t.item = null; }
          break;
        case 'return':
          if (t.plates > 0) { ch.hold = { t: 'dirty', n: t.plates }; t.plates = 0; } break;
        case 'serve': case 'bin': case 'sink':
          if (t.item) { ch.hold = t.item; t.item = null; } break;
        default:
          if (t.item) {
            if (t.type === 'oven' && t.item.t === 'ing') this.takeFromOven(t, t.item);
            ch.hold = t.item; t.item = null; t.work = t.type === 'board' ? t.work : 0; if (t.type === 'oven') t.work = 0;
          }
      }
      if (ch.hold) this.emit({ e: 'pick', x: t.x, z: t.z });
      return;
    }
    // holding something
    if (t.type === 'door') { this.emit({ e: 'nope', x: t.x, z: t.z }); return; }
    if (h.t === 'box' && t.type === 'crate' && t.kind === h.kind && !t.item) {
      t.stock = this.stockMax; ch.hold = null; this.restocks++;
      this.emit({ e: 'restock', x: t.x, z: t.z, kind: t.kind });
      return;
    }
    if (t.type === 'bin') {
      if (h.t === 'ing') { ch.hold = null; this.emit({ e: 'bin', x: t.x, z: t.z }); }
      else if (h.t === 'plate' && h.items.length) { h.items = []; h.toast = false; h.perfect = 0; this.emit({ e: 'bin', x: t.x, z: t.z }); }
      else this.emit({ e: 'nope', x: t.x, z: t.z });
      return;
    }
    if (t.type === 'serve') {
      if (h.t === 'plate' && h.items.length) this.serve(ch, h, t);
      else this.emit({ e: 'nope', x: t.x, z: t.z });
      return;
    }
    if (t.type === 'sink') {
      if (h.t === 'dirty') { t.plates += h.n; ch.hold = null; this.emit({ e: 'place', x: t.x, z: t.z }); }
      else if (h.t === 'plate' && !h.items.length) { t.plates += 1; ch.hold = null; this.emit({ e: 'place', x: t.x, z: t.z }); }
      else this.emit({ e: 'nope', x: t.x, z: t.z });
      return;
    }
    if (t.type === 'rack') {
      if (h.t === 'plate' && !h.items.length) { t.plates++; ch.hold = null; this.emit({ e: 'place', x: t.x, z: t.z }); }
      else this.emit({ e: 'nope', x: t.x, z: t.z });
      return;
    }
    if (t.type === 'return') { this.emit({ e: 'nope', x: t.x, z: t.z }); return; }
    if (t.type === 'oven') {
      if (!t.item && h.t === 'ing' && this.ovenTakes(h, t)) {
        t.item = h; ch.hold = null; h.perfect = false;
        t.work = h.state === 'cooked' ? (KINDS[h.kind].times?.[0] ?? 6) + this.perfectTime : 0;
        this.emit({ e: 'place', x: t.x, z: t.z }); return;
      }
      if (t.item?.t === 'ing' && h.t === 'plate') {
        const ing = t.item;
        const key = plateKey(ing.kind, ing.state);
        if (key && this.canAdd(h, key)) { this.takeFromOven(t, ing); this.addTo(h, key, t, ing); t.item = null; t.work = 0; return; }
      }
      this.emit({ e: 'nope', x: t.x, z: t.z });
      return;
    }
    if (t.type === 'crate' && !t.item && h.t === 'plate') {
      const key = plateKey(t.kind!, 'raw');
      if (key && this.canAdd(h, key)) {
        if (t.stock <= 0) { this.emit({ e: 'empty', x: t.x, z: t.z }); return; }
        t.stock--; this.addTo(h, key, t); return;
      }
    }
    // counters, boards and crate tops
    if (!t.item) {
      if (t.type === 'board' && h.t !== 'ing') { this.emit({ e: 'nope', x: t.x, z: t.z }); return; }
      t.item = h; ch.hold = null; t.work = 0;
      this.emit({ e: 'place', x: t.x, z: t.z });
      return;
    }
    const it = t.item;
    if (h.t === 'plate' && it.t === 'ing') {
      const key = plateKey(it.kind, it.state);
      if (key && this.canAdd(h, key)) { this.addTo(h, key, t, it); t.item = null; t.work = 0; return; }
    }
    if (h.t === 'ing' && it.t === 'plate') {
      const key = plateKey(h.kind, h.state);
      if (key && this.canAdd(it, key)) { this.addTo(it, key, t, h); ch.hold = null; return; }
    }
    if (h.t === 'plate' && it.t === 'plate') {
      // pour one plate's fillings onto the other when they fit together
      if (it.items.length && !h.items.length) { this.pour(it, h); this.emit({ e: 'add', x: t.x, z: t.z }); return; }
      if (h.items.length && !it.items.length) { this.pour(h, it); this.emit({ e: 'add', x: t.x, z: t.z }); return; }
      if (h.items.every(k => this.canAdd(it, k))) { this.pour(h, it); this.emit({ e: 'add', x: t.x, z: t.z }); return; }
    }
    if (h.t === 'dirty' && it.t === 'dirty') { it.n += h.n; ch.hold = null; this.emit({ e: 'place', x: t.x, z: t.z }); return; }
    // swap what is held with what is on the counter
    t.item = h; ch.hold = it; t.work = 0;
    this.emit({ e: 'place', x: t.x, z: t.z });
  }

  private serve(ch: Chef, p: Plate, at: Tile) {
    // the drive-thru hatch serves the cars, the front counter the people
    const open = this.openTickets().filter(tk => this.servesAt(at, tk));
    const match = open.find(tk => tk.recipe.items.length === p.items.length && tk.recipe.items.every(k => p.items.includes(k)));
    if (!match) { this.emit({ e: 'wrong', x: at.x, z: at.z }); return; }
    if (match.rider) {
      // the rider's bonus: the order's price, plus more the sooner it was ready (the combo is left alone)
      const bonus = 12 + Math.round(18 * Math.max(0, match.left / match.total)) + (p.toast ? 4 : 0) + (p.perfect ?? 0) * 6;
      const coins = match.recipe.coins + bonus;
      this.coins += coins; this.bonus += bonus; this.served++; this.riders++; this.riderCoins += coins;
      if (p.toast) this.toasted++;
      this.servedBy[match.recipe.id] = (this.servedBy[match.recipe.id] ?? 0) + 1;
      match.state = 'served'; match.doneAt = this.time;
      ch.hold = null;
      // it goes off in a bag, so no plate comes back
      this.emit({ e: 'serve', x: at.x, z: at.z, coins, tip: 0, combo: this.combo, ticket: match.id, bonus, regular: -1 });
      return;
    }
    const first = open[0] === match;
    this.combo = first ? Math.min(4, this.combo + 1) : 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    // a regular who likes the place tips a little more
    const fond = match.regular >= 0 ? 2 * this.hearts[match.regular] : 0;
    const tip = Math.round(8 * Math.max(0, match.left / match.total)) * this.combo + fond;
    // a toasted roll and anything taken out of the oven perfectly earn a bonus
    const bonus = (p.toast ? 4 : 0) + (p.perfect ?? 0) * 6;
    const coins = match.recipe.coins + tip + bonus;
    this.coins += coins; this.tips += tip; this.bonus += bonus; this.served++;
    if (p.toast) this.toasted++;
    if (match.car) this.cars++;
    this.servedBy[match.recipe.id] = (this.servedBy[match.recipe.id] ?? 0) + 1;
    if (match.regular >= 0) { this.regularsServed++; this.regularLog.push({ r: match.regular, ok: true }); }
    match.state = 'served'; match.doneAt = this.time;
    ch.hold = null;
    // a car drives off with its food in a bag, so only plates served at the front come back dirty
    if (!match.car) this.returns.push(RETURN_DELAY);
    this.emit({ e: 'serve', x: at.x, z: at.z, coins, tip, combo: this.combo, ticket: match.id, bonus, regular: match.regular });
  }

  private spray(ch: Chef, dt: number) {
    const fx = Math.sin(ch.face), fz = Math.cos(ch.face);
    for (const t of this.tiles) {
      if (t.fire <= 0) continue;
      const dx = t.x - ch.x, dz = t.z - ch.z, d = Math.hypot(dx, dz);
      if (d > 2.0) continue;
      if (d > 0.4 && (dx * fx + dz * fz) / d < 0.55) continue;
      t.fire -= dt / 1.1;
      if (t.fire <= 0) { t.fire = 0; t.fireAge = 0; t.doused = true; this.emit({ e: 'out', x: t.x, z: t.z }); }
    }
  }

  private stepStations(dt: number) {
    for (const t of this.tiles) {
      if (t.type === 'oven' && !t.item) t.doused = false;
      if (t.type === 'oven' && t.item?.t === 'ing' && t.fire <= 0 && !t.doused) {
        const ing = t.item;
        const [cook, burn] = this.ovenTimes(t);
        const before = t.work;
        t.work += dt;
        if ((ing.state === 'raw' || ing.state === 'chopped') && t.work >= cook) { ing.state = 'cooked'; this.emit({ e: 'ding', x: t.x, z: t.z }); }
        // a soft ping as the golden window is about to close
        if (ing.state === 'cooked' && before < cook + this.perfectTime - 0.6 && t.work >= cook + this.perfectTime - 0.6) this.emit({ e: 'ready', x: t.x, z: t.z });
        if (ing.state === 'cooked' && t.work >= cook + burn - 3 && Math.floor(before * 2) !== Math.floor(t.work * 2)) this.emit({ e: 'warn', x: t.x, z: t.z });
        if (ing.state === 'cooked' && t.work >= cook + burn) { ing.state = 'burnt'; this.emit({ e: 'burnt', x: t.x, z: t.z }); }
        // a fryer boils over twice as fast
        if (ing.state === 'burnt' && t.work >= cook + burn + (t.variant === 'fryer' ? FIRE_TIME / 2 : FIRE_TIME)) this.ignite(t);
      }
      if (t.fire > 0) {
        t.fireAge += dt;
        if (t.item?.t === 'ing') t.item.state = 'burnt';
        if (t.fireAge >= SPREAD) {
          t.fireAge = 0;
          const near = this.tiles.filter(n => n.fire <= 0 && n.type !== 'floor' && n.type !== 'serve' && n.type !== 'bin' && Math.abs(n.c - t.c) + Math.abs(n.r - t.r) === 1);
          if (near.length) this.ignite(near[Math.floor(this.rng() * near.length)]);
        }
      }
    }
  }

  private ignite(t: Tile) {
    if (t.fire > 0 || this.calm) return;
    t.fire = 1; t.fireAge = 0; this.fires++;
    this.emit({ e: 'fire', x: t.x, z: t.z });
  }

  /** the first shifts of a job: no fires and no telling-off for a missed order */
  get calm() { return this.diff.calm ?? this.shift.n <= CALM_UNTIL; }
  starsFor(coins = this.coins) { return this.shift.stars.filter(s => coins >= s).length; }
  /** progress 0..1 of the work on a tile, for the little bars */
  progress(t: Tile): number {
    if (t.type === 'board') return t.work / this.chopTime;
    if (t.type === 'sink') return t.work / this.washTime;
    if (t.type === 'oven' && t.item?.t === 'ing') return Math.min(1, t.work / this.ovenTimes(t)[0]);
    return 0;
  }
  /** 0..1 how close something in the oven is to burning (after it is cooked) */
  burnRisk(t: Tile): number {
    if (t.type !== 'oven' || t.item?.t !== 'ing' || t.item.state !== 'cooked') return 0;
    const [cook, burn] = this.ovenTimes(t);
    return Math.max(0, Math.min(1, (t.work - cook) / burn));
  }

  // ------------------------------------------------------------------ deliveries
  /** Is a box of this kind already on its way, waiting at the door or somewhere in the kitchen? */
  private boxOut(kind: Kind) {
    return this.deliveries.some(d => d.kind === kind) || this.doorQueue.includes(kind)
      || this.tiles.some(t => t.item?.t === 'box' && t.item.kind === kind)
      || this.chefs.some(c => c.hold?.t === 'box' && c.hold.kind === kind);
  }
  private stepDeliveries(dt: number) {
    for (const t of this.tiles) if (t.type === 'crate' && t.stock <= LOW && !this.boxOut(t.kind!)) this.deliveries.push({ kind: t.kind!, t: DELIVERY, warned: false });
    const door = this.tiles.find(t => t.type === 'door');
    for (let i = this.deliveries.length - 1; i >= 0; i--) {
      const d = this.deliveries[i];
      d.t -= dt;
      // the van shows up a few seconds before the box is put down
      if (!d.warned && d.t <= 3.2) { d.warned = true; this.emit({ e: 'vanComing' }); }
      if (d.t <= 0) {
        this.deliveries.splice(i, 1);
        if (!door) continue;
        if (!door.item) door.item = { t: 'box', kind: d.kind }; else this.doorQueue.push(d.kind);
        this.emit({ e: 'delivered', x: door.x, z: door.z });
      }
    }
  }

  // ------------------------------------------------------------------ Lyle's challenges
  /** How far along a challenge is, and whether it has failed (for the no-miss kinds). */
  challengeProgress(c: Challenge): { n: number; of: number; failed: boolean } {
    switch (c.k) {
      case 'serve': return { n: this.served, of: c.n, failed: false };
      case 'nomiss': return { n: this.missed ? 0 : 1, of: 1, failed: this.missed > 0 };
      case 'nofire': return { n: this.fires ? 0 : 1, of: 1, failed: this.fires > 0 };
      case 'combo': return { n: this.bestCombo, of: c.n, failed: false };
      case 'recipe': return { n: this.servedBy[c.id] ?? 0, of: c.n, failed: false };
      case 'perfect': return { n: this.perfects, of: c.n, failed: false };
      case 'toast': return { n: this.toasted, of: c.n, failed: false };
      case 'regular': return { n: this.regularsServed, of: c.n, failed: false };
      case 'restock': return { n: this.restocks, of: c.n, failed: false };
      case 'cars': return { n: this.cars, of: c.n, failed: false };
    }
  }
  private checkChallenges(end: boolean) {
    this.challenges.forEach((c, i) => {
      if (this.challengeDone[i]) return;
      const p = this.challengeProgress(c);
      const judgedAtEnd = c.k === 'nomiss' || c.k === 'nofire';
      if (judgedAtEnd ? end && !p.failed : p.n >= p.of) { this.challengeDone[i] = true; this.emit({ e: 'challenge', i }); }
    });
  }
}
