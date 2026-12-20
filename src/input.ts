// Keyboards (one or two players), up to four controllers and the touch screen, turned into one
// PlayerInput per player. Each player owns one device; menus listen to every device.
import { noInput, type PlayerInput } from './sim';
import { XBOX } from './platform';

export type Device = 'kb1' | 'kb2' | 'kb' | 'touch' | `pad${number}`;
export interface MenuInput { dx: number; dy: number; confirm: boolean; back: boolean; pause: boolean; by: Device | null; backBy: Device | null }

const DEAD = 0.24;
const stick = (x: number, y: number): [number, number] => {
  const l = Math.hypot(x, y);
  if (l < DEAD) return [0, 0];
  const k = Math.min(1, (l - DEAD) / (0.92 - DEAD)) / l;
  return [x * k, y * k];
};

interface Prev { grab: boolean; dash: boolean; swap: boolean; help: boolean }

export class Input {
  private keys = new Set<string>();
  private menu: MenuInput = { dx: 0, dy: 0, confirm: false, back: false, pause: false, by: null, backBy: null };
  private padPrev: Record<number, { x: number; y: number; a: boolean; b: boolean; start: boolean; t: number }> = {};
  private prev: Record<string, Prev> = {};
  private axisSeen: Record<number, boolean[]> = {};
  /** the floating move stick on a touch screen */
  private tStick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private tBtn = { grab: false, use: false, dash: false, swap: false, act: false, help: false };
  private swapPulse = false;
  /** a tap on the other chef (touch screens) swaps to them */
  pulseSwap() { this.swapPulse = true; }
  touchDevice = false;
  /** the device that last did something, for the button hints */
  lastDevice: Device = XBOX ? 'pad0' : 'kb';
  private stickEl!: HTMLElement; private knobEl!: HTMLElement;
  /** the D-pad touch setting: a fixed see-through pad, 8 ways, instead of the floating stick */
  private dpad = false; private dpadEl!: HTMLElement;
  setDpad(on: boolean) { this.dpad = on; this.touchLayer.classList.toggle('usepad', on); this.tStick = null; this.stickEl?.classList.remove('on'); this.paintPad(0, 0); }
  /** the Tap setting: no stick or pad, a tap on the kitchen sends the chef there (main.ts drives it) */
  tap = false;
  setTap(on: boolean) { this.tap = on; this.touchLayer.classList.toggle('usetap', on); this.tStick = null; this.stickEl?.classList.remove('on'); }
  /** light the arms being pressed */
  private paintPad(dx: number, dy: number) {
    if (!this.dpadEl) return;
    for (const [k, on] of [['u', dy < 0], ['d', dy > 0], ['l', dx < 0], ['r', dx > 0]] as const) this.dpadEl.querySelector('.' + k)!.classList.toggle('on', on);
  }
  /** the D-pad's direction for a finger at (x, y): 8 ways, nothing in the middle */
  private padDir(x: number, y: number): [number, number] {
    const r = this.dpadEl.getBoundingClientRect();
    const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.12) return [0, 0];
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return [Math.round(Math.cos(a * Math.PI / 4)), Math.round(Math.sin(a * Math.PI / 4))];
  }
  /** set by main: true while a shift is being played (touch buttons show) */
  onTouchPause: () => void = () => {};

  constructor(private touchLayer: HTMLElement) {
    window.addEventListener('keydown', e => {
      if (e.key && e.key.startsWith('Gamepad')) {
        // some Xbox browsers send the controller as keys; keep them from the browser (B = "back")
        e.preventDefault();
        if (e.repeat || this.pads().length) return;
        const m = this.menu;
        switch (e.key) {
          case 'GamepadDPadUp': case 'GamepadLeftThumbstickUp': m.dy = -1; break;
          case 'GamepadDPadDown': case 'GamepadLeftThumbstickDown': m.dy = 1; break;
          case 'GamepadDPadLeft': case 'GamepadLeftThumbstickLeft': m.dx = -1; break;
          case 'GamepadDPadRight': case 'GamepadLeftThumbstickRight': m.dx = 1; break;
          case 'GamepadA': m.confirm = true; m.by = 'pad0'; break;
          case 'GamepadB': m.back = true; m.backBy = 'pad0'; break;
          case 'GamepadMenu': case 'GamepadView': m.pause = true; break;
        }
        return;
      }
      const block = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Slash'];
      if (block.includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const m = this.menu;
      const left = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyF', 'KeyE', 'ShiftLeft', 'KeyQ'].includes(e.code);
      const dev: Device = left ? 'kb1' : 'kb2';
      this.lastDevice = 'kb';
      switch (e.code) {
        case 'ArrowUp': case 'KeyW': m.dy = -1; break;
        case 'ArrowDown': case 'KeyS': m.dy = 1; break;
        case 'ArrowLeft': case 'KeyA': m.dx = -1; break;
        case 'ArrowRight': case 'KeyD': m.dx = 1; break;
        case 'Space': case 'KeyF': m.confirm = true; m.by = 'kb1'; break;
        case 'Enter': case 'Period': m.confirm = true; m.by = 'kb2'; break;
        case 'Escape': case 'Backspace': m.back = true; m.backBy = dev; m.pause = e.code === 'Escape'; break;
        case 'KeyP': m.pause = true; break;
      }
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.tStick = null; });
    this.initTouch();
  }

  // ---------------------------------------------------------------- touch
  private initTouch() {
    const layer = this.touchLayer;
    this.touchDevice = !XBOX && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
    this.stickEl = layer.querySelector('.stick') as HTMLElement;
    this.knobEl = layer.querySelector('.knob') as HTMLElement;
    this.dpadEl = layer.querySelector('.dpad') as HTMLElement;
    const zone = layer.querySelector('.zone') as HTMLElement;
    const R = 58;
    const place = () => {
      const s = this.tStick; if (!s) return;
      if (this.dpad) { const [dx, dy] = this.padDir(s.x, s.y); this.paintPad(dx, dy); return; }
      let dx = s.x - s.ox, dy = s.y - s.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx = dx / l * R; dy = dy / l * R; }
      this.stickEl.style.left = (s.ox - 70) + 'px'; this.stickEl.style.top = (s.oy - 70) + 'px'; this.stickEl.style.bottom = 'auto';
      this.stickEl.classList.add('on');
      this.knobEl.style.transform = `translate(${dx}px,${dy}px)`;
    };
    zone.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && !this.touchDevice) return;
      this.touchDevice = true; this.lastDevice = 'touch';
      if (this.tap) return;
      if (this.dpad) {
        // only a press on or near the pad counts
        const r = this.dpadEl.getBoundingClientRect();
        if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) > r.width * 0.85) return;
      }
      if (!this.tStick) { this.tStick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }; place(); }
      e.preventDefault();
    });
    window.addEventListener('pointermove', e => { const s = this.tStick; if (s && s.id === e.pointerId) { s.x = e.clientX; s.y = e.clientY; place(); } });
    const up = (e: PointerEvent) => {
      const s = this.tStick;
      if (s && s.id === e.pointerId) {
        this.tStick = null; this.stickEl.classList.remove('on'); this.paintPad(0, 0);
        this.stickEl.style.left = ''; this.stickEl.style.top = ''; this.stickEl.style.bottom = ''; this.knobEl.style.transform = '';
      }
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    for (const el of Array.from(layer.querySelectorAll<HTMLElement>('[data-btn]'))) {
      const name = el.dataset.btn as keyof typeof this.tBtn | 'pause';
      const on = (e: PointerEvent) => {
        e.preventDefault(); e.stopPropagation();
        this.touchDevice = true; this.lastDevice = 'touch';
        el.classList.add('on');
        if (name === 'pause') this.onTouchPause(); else this.tBtn[name] = true;
      };
      const off = () => { el.classList.remove('on'); if (name !== 'pause') this.tBtn[name] = false; };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
    }
    layer.addEventListener('touchstart', e => { if ((e.target as HTMLElement).closest('#touch')) e.preventDefault(); }, { passive: false });
  }

  // ---------------------------------------------------------------- pads
  pads(): Gamepad[] {
    const list = navigator.getGamepads ? ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads()) : [];
    const out: Gamepad[] = [];
    for (const p of list) if (p && p.connected && p.axes.length >= 2 && p.buttons.length >= 4) out.push(p);
    return out;
  }
  private pad(i: number): Gamepad | null {
    const list = navigator.getGamepads ? ((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads()) : [];
    const p = list[i];
    return p && p.connected ? p : null;
  }

  private pollPadMenu() {
    const now = performance.now();
    for (const p of this.pads()) {
      const prev = this.padPrev[p.index] || (this.padPrev[p.index] = { x: 0, y: 0, a: false, b: false, start: false, t: 0 });
      const btn = (i: number) => !!p.buttons[i] && p.buttons[i].pressed;
      let x = Math.abs(p.axes[0]) > 0.55 ? Math.sign(p.axes[0]) : 0;
      let y = Math.abs(p.axes[1]) > 0.55 ? Math.sign(p.axes[1]) : 0;
      if (p.mapping === 'standard') { if (btn(14)) x = -1; if (btn(15)) x = 1; if (btn(12)) y = -1; if (btn(13)) y = 1; }
      if (x !== prev.x || y !== prev.y || ((x || y) && now - prev.t > 260)) {
        if (x) this.menu.dx = x; if (y) this.menu.dy = y;
        prev.t = now;
      }
      prev.x = x; prev.y = y;
      const a = btn(0), b = btn(1), start = btn(9) || btn(8) || (btn(10) && btn(11));
      if (a && !prev.a) { this.menu.confirm = true; this.menu.by = `pad${p.index}`; this.lastDevice = `pad${p.index}`; }
      if (b && !prev.b) { this.menu.back = true; this.menu.backBy = `pad${p.index}`; }
      if (start && !prev.start) this.menu.pause = true;
      if (a || b || x || y) this.lastDevice = `pad${p.index}`;
      prev.a = a; prev.b = b; prev.start = start;
    }
  }

  /** Menu actions since the last call (edge-triggered). */
  takeMenu(): MenuInput {
    this.pollPadMenu();
    const m = this.menu;
    this.menu = { dx: 0, dy: 0, confirm: false, back: false, pause: false, by: null, backBy: null };
    return m;
  }

  // ---------------------------------------------------------------- play
  private raw(dev: Device): PlayerInput {
    const inp = noInput();
    const has = (c: string) => this.keys.has(c);
    if (dev === 'kb1' || dev === 'kb') {
      inp.mx = (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0);
      inp.mz = (has('KeyS') ? 1 : 0) - (has('KeyW') ? 1 : 0);
      inp.act = has('Space');
      inp.grab = has('KeyF');
      inp.use = has('KeyE') || has('KeyG');
      inp.dash = has('ShiftLeft');
      inp.swap = has('KeyQ') || has('Tab');
      inp.help = has('KeyH');
    }
    if (dev === 'kb2' || dev === 'kb') {
      const mx = (has('ArrowRight') ? 1 : 0) - (has('ArrowLeft') ? 1 : 0);
      const mz = (has('ArrowDown') ? 1 : 0) - (has('ArrowUp') ? 1 : 0);
      if (mx || mz) { inp.mx = mx; inp.mz = mz; }
      inp.act = inp.act || has('Enter') || has('Period');
      inp.grab = inp.grab || has('KeyJ');
      inp.use = inp.use || has('Slash') || has('KeyK') || has('ControlRight');
      inp.dash = inp.dash || has('ShiftRight') || has('KeyL');
      inp.swap = inp.swap || has('Comma');
      inp.help = inp.help || has('Semicolon');
    }
    if (dev === 'touch') {
      const s = this.tStick;
      if (s && this.dpad) {
        const [dx, dy] = this.padDir(s.x, s.y);
        if (dx || dy) { const l = Math.hypot(dx, dy); inp.mx = dx / l; inp.mz = dy / l; }
      } else if (s) {
        const dx = (s.x - s.ox) / 58, dy = (s.y - s.oy) / 58, l = Math.hypot(dx, dy);
        if (l > 0.18) { inp.mx = l > 1 ? dx / l : dx; inp.mz = l > 1 ? dy / l : dy; }
      }
      inp.act = this.tBtn.act; inp.grab = this.tBtn.grab; inp.use = this.tBtn.use; inp.dash = this.tBtn.dash; inp.swap = this.tBtn.swap || this.swapPulse; inp.help = this.tBtn.help;
      this.swapPulse = false;
    }
    if (dev.startsWith('pad')) {
      const p = this.pad(+dev.slice(3));
      if (p) {
        const [lx, ly] = stick(p.axes[0] || 0, p.axes[1] || 0);
        const btn = (i: number) => !!p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.35);
        inp.mx = lx; inp.mz = ly;
        if (p.mapping === 'standard') { if (btn(14)) inp.mx = -1; if (btn(15)) inp.mx = 1; if (btn(12)) inp.mz = -1; if (btn(13)) inp.mz = 1; }
        inp.act = btn(0);
        inp.use = btn(2) || btn(7);
        inp.dash = btn(1) || btn(6);
        inp.swap = btn(3) || btn(5);
        inp.help = btn(4);
        if (inp.act || inp.use || inp.dash || Math.hypot(lx, ly) > 0.3) this.lastDevice = dev;
      }
    }
    return inp;
  }

  /** One input per player; grab, dash and swap fire once per press. */
  poll(devices: Device[]): PlayerInput[] {
    return devices.map(dev => {
      const inp = this.raw(dev);
      const prev = this.prev[dev] || (this.prev[dev] = { grab: false, dash: false, swap: false, help: false });
      const out = { ...inp, grab: inp.grab && !prev.grab, dash: inp.dash && !prev.dash, swap: inp.swap && !prev.swap, help: !!inp.help && !prev.help };
      prev.grab = inp.grab; prev.dash = inp.dash; prev.swap = inp.swap; prev.help = !!inp.help;
      return out;
    });
  }

  /** Forget held buttons, so the press that starts a shift does not also grab. */
  settle(devices: Device[]) {
    for (const dev of devices) { const i = this.raw(dev); this.prev[dev] = { grab: i.grab, dash: i.dash, swap: i.swap, help: !!i.help }; }
  }

  label(dev: Device): string {
    if (dev === 'kb') return 'Keyboard';
    if (dev === 'kb1') return 'Keyboard (WASD)';
    if (dev === 'kb2') return 'Keyboard (arrows)';
    if (dev === 'touch') return 'Touch screen';
    return 'Controller ' + (+dev.slice(3) + 1);
  }
}
