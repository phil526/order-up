// Playing with a mouse (PC): click a station to walk over and use it, click the floor to walk there,
// right-click to dash towards the pointer, middle-click to swap chefs (playing alone with a helper).
// Clicking a board, the sink or a fire (with the extinguisher) keeps chopping, washing or spraying until it is done.
// It reuses the bots' route finding, so the chef walks round the counters on the way.
import { Bot } from './bot';
import { GD, GW, tileX, tileZ, toCol, toRow } from './level';
import { noInput, type Chef, type Game, type PlayerInput, type Tile } from './sim';

export class MouseDriver extends Bot {
  /** the station clicked, or null */
  private tile: Tile | null = null;
  /** a spot on the floor clicked, or null */
  private floor: { x: number; z: number } | null = null;
  /** the left button is down */
  down = false;
  private tapped = false;
  private working = false;
  private stuck = 0;
  private lastD = 1e9;
  private dashTo: { x: number; z: number } | null = null;
  private swap = false;
  /** true once the mouse has been used this shift (keyboard hints mention it) */
  used = false;

  constructor() { super(-1); }

  clear() { this.tile = null; this.floor = null; this.tapped = false; this.working = false; this.stuck = 0; this.lastD = 1e9; }
  /** a left click on a tile (a station) or a floor point */
  click(g: Game, hit: { x: number; z: number; tile: Tile | null }) {
    this.used = true;
    this.clear();
    if (hit.tile && hit.tile.type !== 'floor') this.tile = hit.tile;
    else this.floor = { x: hit.x, z: hit.z };
    void g;
  }
  dash(x: number, z: number) { this.used = true; this.dashTo = { x, z }; }
  swapChef() { this.used = true; this.swap = true; }
  get busy() { return !!(this.tile || this.floor); }

  /** The mouse's input for the chef player 1 is controlling, or null when it has nothing to do. */
  drive(g: Game, ch: Chef, dt: number): PlayerInput | null {
    const out = noInput();
    let any = false;
    if (this.swap) { out.swap = true; this.swap = false; any = true; }
    if (this.dashTo) {
      const dx = this.dashTo.x - ch.x, dz = this.dashTo.z - ch.z, l = Math.hypot(dx, dz) || 1;
      out.mx = dx / l; out.mz = dz / l; out.dash = true; this.dashTo = null;
      return out;
    }
    if (this.tile) {
      any = true;
      const t = this.tile;
      const d = Math.hypot(t.x - ch.x, t.z - ch.z);
      // give up if the chef has not got any closer for a while (blocked in)
      if (d < this.lastD - 0.02) { this.lastD = d; this.stuck = 0; } else this.stuck += dt;
      if (this.stuck > 2.5 && !this.working) { this.clear(); return out; }
      if (this.steer(g, ch, t, out)) {
        const ctx = g.useContext(ch, t);
        if (ctx) {
          // chop, wash or spray until it is done (or the button is let go after holding it)
          out.act = true; this.working = true; this.stuck = 0;
        } else if (this.working) {
          this.clear();
        } else if (!this.tapped) {
          out.act = true; this.tapped = true;
        } else {
          this.clear();
        }
      }
      return out;
    }
    if (this.floor) {
      any = true;
      const f = this.floor;
      const d = Math.hypot(f.x - ch.x, f.z - ch.z);
      if (d < 0.12) { this.clear(); return out; }
      if (d < this.lastD - 0.02) { this.lastD = d; this.stuck = 0; } else this.stuck += dt;
      if (this.stuck > 1.5) { this.clear(); return out; }
      const c = toCol(f.x), r = toRow(f.z);
      const here = toCol(ch.x) === c && toRow(ch.z) === r;
      if (!here && c >= 0 && r >= 0 && c < GW && r < GD) {
        const goal = g.tile(c, r);
        const p = goal ? this.path(g, toCol(ch.x), toRow(ch.z), goal) : null;
        if (p && p.length > 1) {
          const [nc, nr] = p[1];
          const dx = tileX(nc) - ch.x, dz = tileZ(nr) - ch.z, l = Math.hypot(dx, dz) || 1;
          out.mx = dx / l; out.mz = dz / l;
          return out;
        }
      }
      const dx = f.x - ch.x, dz = f.z - ch.z;
      out.mx = dx / d; out.mz = dz / d;
      if (d < 0.5) { out.mx *= 0.6; out.mz *= 0.6; }
      return out;
    }
    return any ? out : null;
  }
}
