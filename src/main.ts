// ORDER UP! The page: title, menus, who is playing, the shift itself, pause and results.
import { CSS } from './ui/style';
import { skinButtons } from './ui/buttons';
import { ICONS, LOGO_ORDERUP } from './ui/icons';
import { XBOX, claimController, ARCADE, goToArcade } from './platform';
import { Input, type Device } from './input';
import { GameAudio } from './audio/audio';
import { tutorialStep } from './tutorial';
import { Game, LEVELS, type GameEvent, type Level, type PlayerInput } from './sim';
import { Bot, Helper } from './bot';
import { MouseDriver } from './mouse';
import { View, FRIENDS, PLAYER_COLORS, samLook, type Look } from './render/view';
import { CHALLENGES, KEY_ICON, KINDS, ingIcon, RECIPES, REGULARS, SHIFTS, UPGRADES, GW, challengeText, LAYOUTS, LEVEL, setLayout, parseTile, JOB, RESTAURANTS, setRestaurant, type Restaurant } from './level';

const VERSION = '0.12.1';
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------ page
const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
skinButtons();
claimController();
const app = document.getElementById('app')!;
app.innerHTML = `<canvas></canvas><div id="hud"></div><div id="touch">
  <div class="zone"></div><div class="stick"><div class="knob"></div></div>
  <div class="dpad"><i class="u"></i><i class="d"></i><i class="l"></i><i class="r"></i><b></b></div>
  <div data-btn="act"><span>GRAB</span></div>
  <div data-btn="dash"><span>DASH</span></div>
  <div data-btn="help"><span>HELP!</span></div>
</div><div id="screens"></div>`;
if (XBOX) app.classList.add('xbox');
const canvas = app.querySelector('canvas')!;
const hud = app.querySelector('#hud') as HTMLElement;
const touchLayer = app.querySelector('#touch') as HTMLElement;
const screens = app.querySelector('#screens') as HTMLElement;
const coarse = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const LOW = XBOX || coarse || params.has('low');

const input = new Input(touchLayer);
const audio = new GameAudio();
const view = new View(canvas, LOW);
const icon = (name: string) => `background-image:url(${ICONS[name]})`;

// sound can only start from a real press; on the console a controller press is not one, so A in the
// menus also calls unlock (Edge on Xbox counts it)
for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(ev, () => audio.unlock(), { passive: true, capture: true });

// ------------------------------------------------------------------ saved progress
/**
 * jar: coins banked from every shift, spent in the shop. best and badges: per job, per shift (the boss's challenges won).
 * hearts: how much each regular likes you. jobs: the restaurants you have been hired at; job: the one you are working at.
 */
interface Save {
  best: Record<string, number[]>; gender: 'M' | 'F'; seen: boolean; jar: number; upgrades: string[];
  /** helper chefs hired in the shop (0-4); they cook with you when you play solo */
  helpers?: number;
  /** which chef you play as (CHEFS index) */
  chef?: number;
  badges: Record<string, boolean[][]>; hearts: number[]; jobs: string[]; job: string;
  /** touch screens: a fixed see-through D-pad instead of the floating joystick */
  dpad?: boolean;
  /** touch screens: 'stick', 'dpad' or 'tap' (newer than dpad, which it replaces) */
  touch?: 'stick' | 'dpad' | 'tap';
  /** the player chose the touch controls themselves (otherwise Tap to move) */
  touchPicked?: boolean;
  /** the first-shift tutorial has been finished or skipped */
  tutDone?: boolean;
  /** easy, normal or hard (main menu) */
  level?: Level;
}
function loadSave(): Save {
  const s: Save = { best: {}, gender: 'M', seen: false, jar: 0, upgrades: [], badges: {}, hearts: REGULARS.map(() => 1), jobs: ['sublime'], job: 'sublime' };
  try {
    const raw = JSON.parse(localStorage.getItem('orderup.save') || '{}');
    // saves from before there was more than one job kept Sub-Lime's shifts in plain lists
    if (Array.isArray(raw.best)) raw.best = { sublime: raw.best };
    if (Array.isArray(raw.badges)) raw.badges = { sublime: raw.badges };
    Object.assign(s, raw);
  } catch { /* storage blocked */ }
  // saves from before helpers were sold already had one helper for free: keep it
  if (s.helpers == null) s.helpers = s.seen || Object.values(s.best).some(b => b.some(x => x > 0)) ? 1 : 0;
  if (!s.jobs?.length) s.jobs = ['sublime'];
  if (!s.jobs.includes(s.job)) s.job = 'sublime';
  if (params.has('all')) s.jobs = RESTAURANTS.map(r => r.id);
  // ?job=rocket starts at that job (for testing)
  const pj = params.get('job');
  if (pj && RESTAURANTS.some(r => r.id === pj)) { if (!s.jobs.includes(pj)) s.jobs.push(pj); s.job = pj; }
  return s;
}
const save = loadSave();
const store = () => { try { localStorage.setItem('orderup.save', JSON.stringify(save)); } catch { /* ignore */ } };
/** the Touch controls setting (main menu and pause menu, touch screens only) */
// Joystick, D-pad, or Tap (Philip 5 Dec 2026: "tap on point" for phones and iPads: tap a station to go and use it,
// tap the floor to walk there; it drives the chef the same way the PC mouse does)
type TouchMode = 'stick' | 'dpad' | 'tap';
// Tap to move is first and the default (Philip, 5 Dec 2026)
const TOUCH_MODES: TouchMode[] = ['tap', 'stick', 'dpad'];
const TOUCH_NAMES: Record<TouchMode, string> = { stick: 'Joystick', dpad: 'D-pad', tap: 'Tap to move' };
// a choice only counts once the player has picked it (v0.12 stored 'stick' for everyone without asking)
const touchMode = (): TouchMode => save.touchPicked && save.touch && TOUCH_MODES.includes(save.touch) ? save.touch : save.dpad ? 'dpad' : 'tap';
const moveLabel = () => `Touch controls: ${TOUCH_NAMES[touchMode()]}`;
const setTouch = (m: TouchMode) => { save.touch = m; save.dpad = m === 'dpad'; store(); input.setDpad(m === 'dpad'); input.setTap(m === 'tap'); };
const cycleTouch = (d = 1) => (save.touchPicked = true, setTouch(TOUCH_MODES[(TOUCH_MODES.indexOf(touchMode()) + d + TOUCH_MODES.length) % TOUCH_MODES.length]));
setTouch(touchMode());
/** this job's best coins and badges per shift */
const bestOf = (job = JOB) => (save.best[job.id] ??= job.shifts.map(() => 0));
const badgesOf = (job = JOB) => (save.badges[job.id] ??= job.shifts.map(() => [false, false, false]));
const starsOf = (i: number, coins = bestOf()[i] ?? 0) => SHIFTS[i].stars.filter(s => coins >= s).length;
const unlocked = (i: number) => i === 0 || params.has('all') || starsOf(i - 1) >= 1;
/** every shift of a job has at least one star */
const jobDone = (job: Restaurant) => job.shifts.every((s, i) => s.stars.some(t => (bestOf(job)[i] ?? 0) >= t));
/** the restaurants that would hire you now: both after Sub-Lime, then the other one after finishing that */
function offers(): Restaurant[] {
  const done = save.jobs.filter(id => jobDone(RESTAURANTS.find(r => r.id === id)!));
  if (!done.length) return [];
  return RESTAURANTS.filter(r => !save.jobs.includes(r.id) && (save.jobs.length === 1 ? done.includes('sublime') : done.some(d => d !== 'sublime')));
}
setRestaurant(save.job);

// ------------------------------------------------------------------ state
type Mode = 'title' | 'menu' | 'levels' | 'join' | 'shifts' | 'howto' | 'shop' | 'intro' | 'play' | 'pause' | 'results' | 'howplay' | 'dev' | 'devlayout' | 'devwatch' | 'offers';
let mode: Mode = 'title';
let game: Game;
let demo = true;                // the attract-mode kitchen behind the menus
let demoBot = new Bot(0);
let players: Device[] = [];
let botPlayers: Bot[] = [];     // test hook: bots playing instead of people
let shiftIndex = 0;
let introT = 0;
let endT = 0;
let menuSel = 0;
let menuItems: { el: HTMLElement; act: () => void; left?: () => void; right?: () => void; locked?: boolean }[] = [];
let backAct: (() => void) | null = null;
let hintT = 0;
let devPlay = false;          // a shift played from Developer mode: nothing is saved
let devShift = 0;
/** a shift picked on the Level select screen: How are you cooking? then goes straight into it (-1: none) */
let travel = -1;

/** the chefs you can play as: Sam (a young man or woman), Jo, Alex and Priya */
const CHEFS: Look[] = [samLook('M'), samLook('F'), ...FRIENDS];
const chefName = (l: Look) => l.name === 'Sam' ? `Sam (${l.gender === 'M' ? 'boy' : 'girl'})` : l.name;
const LEVEL_IDS = Object.keys(LEVELS) as Level[];
function myLevel(): Level { return save.level && LEVELS[save.level] ? save.level : 'normal'; }
function myLook(): Look { return CHEFS[(save.chef ?? (save.gender === 'F' ? 1 : 0)) % CHEFS.length]; }
/** you first, then the other chefs as friends or helpers (never a second Sam) */
function looks(): Look[] { const me = myLook(); return [me, ...CHEFS.filter(l => l !== me && !(me.name === 'Sam' && l.name === 'Sam'))]; }

/** solo with no helper chef (chosen on the "How are you cooking?" screen) */
let alone = false;
const mouse = new MouseDriver();
function newKitchen(shift: number, n: number, isDemo: boolean) {
  const solo = !isDemo && n === 1 && (alone || !save.helpers);
  game = new Game(shift, n, isDemo ? 7 : Math.floor(Math.random() * 1e6), isDemo ? {} : { upgrades: save.upgrades, hearts: save.hearts, alone: solo, helpers: save.helpers, level: myLevel() });
  app.classList.toggle('alone', solo);
  mouse.clear(); view.hover = null;
  demo = isDemo;
  view.build(game);
  const L = looks();
  game.chefs.forEach((_, i) => view.setLook(i, L[i % L.length]));
  if (n === 1 && !solo) {
    // one Helper brain per helper chef, so each keeps its own plan
    const brains = new Map<number, Helper>();
    game.helper = (g, ch, dt) => { let b = brains.get(ch.id); if (!b) { b = new Helper(); brains.set(ch.id, b); } return b.thinkFor(g, ch, dt); };
  }
  if (isDemo) { game.started = true; demoBot = new Bot(0); }
  view.camMode = 'fit';
  buildHud();
}

// ------------------------------------------------------------------ menus
function setScreen(html: string, cls = 'dim') {
  if (cls !== 'title') view.setTitle(false);
  screens.innerHTML = `<div class="screen ${cls}">${html}</div>`;
  menuItems = []; menuSel = 0; backAct = null;
}
function bindMenu(sel = 0) {
  menuItems = [];
  screens.querySelectorAll<HTMLElement>('[data-i]').forEach(el => {
    const i = +el.dataset.i!;
    el.addEventListener('pointerenter', e => { if ((e as PointerEvent).pointerType === 'mouse' && menuSel !== i) { menuSel = i; paintSel(); audio.play('tick'); } });
    el.addEventListener('click', () => { menuSel = i; paintSel(); choose(); });
  });
  menuSel = sel; paintSel();
}
function item(i: number, act: () => void, opt: { left?: () => void; right?: () => void; locked?: boolean } = {}) {
  const el = screens.querySelector<HTMLElement>(`[data-i="${i}"]`)!;
  menuItems[i] = { el, act, ...opt };
}
function paintSel() { menuItems.forEach((m, i) => m?.el.classList.toggle('sel', i === menuSel)); }
function choose() {
  const m = menuItems[menuSel]; if (!m) return;
  if (m.locked) { audio.play('nope'); return; }
  audio.play('chime');
  m.act();
}

function showTitle() {
  mode = 'title';
  setScreen(`<img class="logo" src="${LOGO_ORDERUP}" alt="ORDER UP!">
    <div class="tag">${myLook().name}'s first kitchen job. Ten restaurants. One very long ladder.</div>
    <div class="press" data-press>${input.touchDevice ? 'TAP TO START' : XBOX ? 'PRESS A' : 'PRESS SPACE, ENTER OR A'}</div>
    ${XBOX ? '<div class="note" data-xnote>Controller moving a pointer? Hold the Menu button and choose "Use game controls".</div>' : ''}
    <div class="note">v${VERSION} · Now working at: ${JOB.name} · UI sounds by Case Portman Audio</div>`, 'title');
  view.setTitle(true, looks().slice(0, 2));
  screens.querySelector('[data-press]')!.addEventListener('click', () => { audio.play('chime'); showMenu(); });
  screens.querySelector('.screen')!.addEventListener('click', e => { if (mode === 'title' && e.target === e.currentTarget) { audio.play('chime'); showMenu(); } });
  audio.playMusic('menu');
}

function showMenu(sel = 0) {
  mode = 'menu';
  if (JOB.id !== save.job) switchJob(save.job);   // back from visiting a job on Level select
  setScreen(`<img class="logo mlogo" src="${LOGO_ORDERUP}" alt="ORDER UP!">
    <div class="menu main">
      <button class="btn" data-i="0">Start a shift</button>
      <button class="btn" data-i="1">Level select</button>
      <button class="btn" data-i="2">${JOB.boss}'s shop <small>${save.jar} coins</small></button>
      <button class="btn" data-i="3">Chef: ${chefName(myLook())} <small>◀ ▶</small></button>
      <button class="btn" data-i="4" title="${LEVELS[myLevel()].blurb}">Difficulty: ${LEVELS[myLevel()].name} <small>◀ ▶</small></button>
      <button class="btn" data-i="5">How to play</button>
      <div class="pair"><button class="btn" data-i="6">Music: ${audio.musicOn ? 'On' : 'Off'}</button>
      <button class="btn" data-i="7">Sound: ${audio.sfxOn ? 'On' : 'Off'}</button></div>
      ${input.touchDevice ? `<button class="btn" data-i="8">${moveLabel()} <small>◀ ▶</small></button>` : ''}
      <button class="btn small" data-i="9">Developer mode</button>
      ${ARCADE ? '<button class="btn small" data-i="10">Back to arcade</button>' : ''}
    </div>`);
  bindMenu(sel);
  const pick = (d: number) => {
    const i = (CHEFS.indexOf(myLook()) + d + CHEFS.length) % CHEFS.length;
    save.chef = i; save.gender = CHEFS[i].gender; store();
    view.refreshTitle(looks().slice(0, 2));
    showMenu(3);
  };
  const flip = () => pick(1);
  item(0, () => { travel = -1; showHowPlay(); });
  item(1, () => showLevels());
  item(2, () => showShop(0, () => showMenu(2)));
  const level = (d: number) => {
    save.level = LEVEL_IDS[(LEVEL_IDS.indexOf(myLevel()) + d + LEVEL_IDS.length) % LEVEL_IDS.length]; store();
    showMenu(4);
  };
  item(9, () => showDev());
  if (ARCADE) item(10, goToArcade);
  if (input.touchDevice) { const tog = (d: number) => { cycleTouch(d); showMenu(8); }; item(8, () => tog(1), { left: () => tog(-1), right: () => tog(1) }); }
  item(3, flip, { left: () => pick(-1), right: () => pick(1) });
  item(4, () => level(1), { left: () => level(-1), right: () => level(1) });
  item(5, () => showHowTo());
  item(6, () => { audio.setMusic(!audio.musicOn); showMenu(6); });
  item(7, () => { audio.setSfx(!audio.sfxOn); showMenu(7); });
  paintSel();
  backAct = () => showTitle();
}

// --- solo or co-op
function showHowPlay(sel = 0) {
  mode = 'howplay';
  const dev = input.touchDevice && !input.pads().length ? 'touch' : input.lastDevice === 'kb1' || input.lastDevice === 'kb2' ? 'kb' : input.lastDevice;
  setScreen(`<div class="panel"><h2>How are you cooking?</h2>
    <div class="cards">
      <div class="card${save.helpers ? '' : ' locked'}" data-i="0"><div class="n">SOLO + ${save.helpers || ''} HELPER${save.helpers === 1 ? '' : 'S'}</div><h3>${save.helpers ? `Me and ${save.helpers === 1 ? 'my helper' : `my ${save.helpers} helpers`}` : 'No helpers yet'}</h3><p>${save.helpers ? 'Your hired helpers prep, watch the oven, wash up and put out fires. Shout HELP! when you need something. Swap to any of them.' : `Hire helper chefs in ${JOB.boss}'s shop with your tip jar coins (up to 4).`}</p></div>
      <div class="card" data-i="1"><div class="n">SOLO</div><h3>Just me</h3><p>No helper: you run the whole kitchen on your own. Orders come in a little slower.</p></div>
      <div class="card" data-i="2"><div class="n">CO-OP</div><h3>With friends</h3><p>2 to 4 cooks on one screen: controllers, or two on one keyboard. More cooks, more customers!</p></div>
    </div>
    <button class="btn" data-i="3" style="margin:8px auto 0">Back</button></div>`);
  bindMenu(sel || (save.helpers ? 0 : 1));
  const go = () => (travel >= 0 ? startShift(travel) : showShifts());
  const back = () => (travel >= 0 ? showLevels(RESTAURANTS.indexOf(JOB) * 5 + travel) : showMenu());
  item(0, () => { if (!save.helpers) { audio.play('nope'); return; } alone = false; players = [dev]; go(); });
  item(1, () => { alone = true; players = [dev]; go(); });
  item(2, () => { alone = false; showJoin(null, true); });
  item(3, back);
  paintSel();
  backAct = back;
}

// --- level select (Philip 5 Dec 2026: "quickly fast travel to different levels"): every shift of every
// restaurant, open whatever has been unlocked. Coins, stars and badges still count as normal.
function showLevels(sel = 0) {
  mode = 'levels';
  const rows = RESTAURANTS.map((r, ri) => {
    const best = save.best[r.id] ?? [];
    return `<div class="lvrow" style="--accent:${r.ui.accent}"><div class="lvjob"><img src="${ICONS[r.logo]}" alt=""><span>${r.short}</span></div>
      ${r.shifts.map((s, i) => {
        const st = s.stars.filter(t => (best[i] ?? 0) >= t).length;
        return `<button class="btn lv" data-i="${ri * 5 + i}"><small>SHIFT ${s.n}</small><b>${s.name}</b><span class="lvst">${'★'.repeat(st)}<em>${'★'.repeat(3 - st)}</em></span></button>`;
      }).join('')}</div>`;
  }).join('');
  const B = RESTAURANTS.length * 5;
  setScreen(`<div class="panel levels"><h2>Level select</h2><div class="lvgrid">${rows}</div>
    <button class="btn" data-i="${B}" style="margin:8px auto 0">Back</button></div>`);
  bindMenu(sel);
  RESTAURANTS.forEach((r, ri) => r.shifts.forEach((_, i) => item(ri * 5 + i, () => {
    visitJob(r.id);
    travel = i;
    showHowPlay();
  })));
  item(B, () => showMenu(1));
  paintSel();
  backAct = () => showMenu(1);
}

// --- developer mode: try kitchen layouts before they go in the game
const MAP_COLORS: Record<string, string> = { floor: '#f6f1df', counter: '#b9c2c9', crate: '#ffb347', board: '#c98d52', oven: '#3a3a40', sink: '#5aa8e8', rack: '#a8d8f8', return: '#9a7ad1', bin: '#5a6670', serve: '#8cd12e', door: '#ffd84a' };
const MAP_LETTER: Record<string, string> = { roll: 'R', lettuce: 'L', tomato: 'T', cheese: 'C', ham: 'H', chicken: 'K', bun: 'B', patty: 'Y', potato: 'U', cup: 'Q', drumstick: 'K', wings: 'A', cabbage: 'Q', dough: 'G' };
const OVEN_LETTER: Record<string, string> = { toaster: 'O', grill: 'G', fryer: 'F', shake: 'M' };
function miniMap(grid: string[], big = false, legend = LAYOUTS[0].legend) {
  const px = big ? 22 : 12;
  const cells = grid.map(row => [...row].map(ch => {
    const t = parseTile(ch, legend);
    const letter = t.type === 'crate' ? MAP_LETTER[t.kind!] : t.type === 'oven' ? OVEN_LETTER[t.variant] : t.type === 'board' ? (t.variant === 'flour' ? 'N' : 'X') : t.variant === 'hatch' ? 'E' : t.type === 'sink' ? 'W' : t.type === 'serve' ? '$' : t.type === 'door' ? 'V' : t.type === 'return' ? 'P' : t.type === 'bin' ? 'B' : t.type === 'rack' ? 'D' : '';
    return `<i style="background:${MAP_COLORS[t.type]}">${big ? letter : ''}</i>`;
  }).join('')).join('');
  return `<div class="minimap" style="--px:${px}px;grid-template-columns:repeat(${grid[0].length},var(--px))">${cells}</div>`;
}
function leaveDev() {
  devPlay = false;
  setRestaurant(save.job);
  if (!demo || LEVEL.id !== game.layout) newKitchen(0, 1, true);
  showMenu(9);
}
function showDev(sel = 0) {
  mode = 'dev';
  const cards = LAYOUTS.map((l, i) => `<div class="card dev" data-i="${i}"><div class="n">${l.inGame ? 'IN THE GAME' : 'PREVIEW'}</div><h3>${l.name}</h3>${miniMap(l.grid, false, l.legend)}<p>${l.blurb}</p></div>`).join('');
  setScreen(`<div class="panel" style="padding:20px 36px"><h2 style="margin:0">Developer mode</h2><p style="margin:2px 0 0">Kitchen layouts. Try one before it goes in the game. Nothing here touches your saves.</p></div>
    <div class="cards">${cards}</div>
    <div class="row"><button class="btn" data-i="${LAYOUTS.length}">Back</button></div>`);
  bindMenu(sel);
  LAYOUTS.forEach((_, i) => item(i, () => showDevLayout(i)));
  item(LAYOUTS.length, leaveDev);
  paintSel();
  backAct = leaveDev;
}
function showDevLayout(i: number, sel = 0) {
  mode = 'devlayout';
  const l = LAYOUTS[i];
  if (LEVEL.id !== l.id || !demo) { setRestaurant(l.job); setLayout(l.id); newKitchen(0, 1, true); }
  devShift = Math.min(devShift, SHIFTS.length - 1);
  const s = SHIFTS[devShift];
  setScreen(`<div class="panel devpanel"><div class="n" style="color:var(--orange);font-weight:700;letter-spacing:.08em">DEVELOPER MODE · ${l.inGame ? 'IN THE GAME' : 'PREVIEW'}</div>
    <h2 style="margin:0">${l.name}</h2>${miniMap(l.grid, true, l.legend)}
    <div class="menu" style="margin-top:8px">
      <button class="btn" data-i="0">Watch the bot cook here</button>
      <button class="btn" data-i="1">Play it: Shift ${s.n}, ${s.name} <small>◀ ▶</small></button>
      <button class="btn" data-i="2">Back to layouts</button>
    </div></div>`, 'devside');
  bindMenu(sel);
  const shift = (d: number) => { devShift = (devShift + d + SHIFTS.length) % SHIFTS.length; showDevLayout(i, 1); };
  item(0, () => devWatch(i));
  item(1, () => {
    devPlay = true;
    const dev = input.touchDevice && !input.pads().length ? 'touch' : input.lastDevice === 'kb1' || input.lastDevice === 'kb2' ? 'kb' : input.lastDevice;
    if (!players.length) players = [dev];
    startShift(devShift);
  }, { left: () => shift(-1), right: () => shift(1) });
  item(2, () => showDev(i));
  paintSel();
  backAct = () => showDev(i);
}
function devWatch(i: number) {
  mode = 'devwatch';
  view.camMode = 'fit';
  setScreen(`<div class="devwatch"><b>${LAYOUTS[i].name}</b><button class="btn small" data-i="0">Back</button></div>`, '');
  bindMenu(0);
  item(0, () => showDevLayout(i));
  paintSel();
  backAct = () => showDevLayout(i);
}

function keysFor(dev: Device): [string, string][] {
  if (dev === 'touch') return [touchMode() === 'tap' ? ['Tap a spot', 'walk there; tap a station to use it'] : ['Left thumb', 'walk (keep going to sprint)'], ['Green button', 'tap: pick up, put down, serve'], ['Hold it', 'chop, wash plates, spray'], ['Orange button', 'dash: a quick burst of speed'], ['Blue HELP!', 'your helpers cook with you for a bit'], ['Tap a helper', 'swap to them (playing alone)'], ['Tap the clock', 'pause']];
  if (dev.startsWith('pad')) return [['Left stick', 'walk (keep going to sprint)'], ['A', 'tap: pick up, put down, serve'], ['Hold A', 'chop, wash plates, spray'], ['B or LT', 'dash'], ['LB', 'HELP! (playing alone)'], ['Y or RB', 'swap chef (playing alone)'], ['Menu', 'pause']];
  if (dev === 'kb2') return [['Arrows', 'walk (keep going to sprint)'], ['Enter', 'tap: pick up, put down, serve'], ['Hold Enter', 'chop, wash plates, spray'], ['Right Shift or L', 'dash'], [';', 'HELP! (playing alone)'], [',', 'swap chef'], ['Esc', 'pause']];
  return [['WASD', 'walk (keep going to sprint)'], ['Space', 'tap: pick up, put down, serve'], ['Hold Space', 'chop, wash plates, spray'], ['Shift', 'dash'], ['Mouse', 'click to walk there or use a station, right-click to dash'], ['H', 'HELP! (playing alone)'], ['Q', 'swap chef (playing alone)'], ['Esc', 'pause']];
}

function showHowTo() {
  mode = 'howto';
  const dev = input.touchDevice ? 'touch' : input.lastDevice;
  setScreen(`<div class="panel">
    <h2>How to play</h2>
    <p>Orders pop up at the top. Build each order on a clean plate and hand it over the front counter before the customer gives up.</p>
    <p>One button does it all: tap it to pick up, put down or serve, and hold it to chop, wash or spray. Playing alone, your second chef does the washing up until you swap to them.</p>
    <p>Chop salad and cheese on a board. Chicken goes in the toaster oven: take it out when it dings, before it burns. Toast a roll for a bonus, and take anything out while the oven glows gold (NOW!) for a perfect bonus. Dirty plates come back to the hatch: wash them in the sink.</p>
    <p>Crates run low. The van drops a box at the back door: follow the gold arrow and carry it to the crate with the same food to fill it up. Regulars remember how you treat them, the boss sets three challenges each shift, and your coins go in the tip jar for the shop.</p>
    <p>Finish all five shifts at Sub-Lime and two new places offer you a job: Rocket Burger Drive-Thru (grill, fryer, shake machine, and cars at the hatch) or Henrietta's Fried Chicken (bread the chicken in flour, then fry it).</p>
    <div class="keys">${keysFor(dev).map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div>
    <p>Up to four cooks: plug in more controllers, or share a keyboard (WASD and arrows).</p>
    <p class="credit" style="font-size:12px;opacity:.75">Sound effects include "Cute &amp; Cozy UI SFX" by Case Portman Audio.</p>
    <div class="row"><button class="btn" data-i="0">Got it</button><button class="btn" data-i="1">Play the tutorial</button></div></div>`);
  bindMenu();
  item(0, () => showMenu(5));
  item(1, () => { save.tutDone = false; store(); visitJob('sublime'); travel = 0; showHowPlay(); });
  paintSel();
  backAct = () => showMenu(5);
}

// --- Lyle's shop: upgrades bought with the coins in the tip jar
/** hiring helper chefs: up to 4, each one dearer than the last */
const MAX_HELPERS = 4;
const helperCost = () => 80 * ((save.helpers ?? 0) + 1);
function showShop(sel = 0, back: () => void = () => showMenu(2), note = '') {
  mode = 'shop';
  const H = UPGRADES.length;
  const hired = save.helpers ?? 0, full = hired >= MAX_HELPERS;
  const rows = UPGRADES.map((u, i) => {
    const owned = save.upgrades.includes(u.id);
    return `<button class="btn shopitem${owned ? ' owned' : ''}" data-i="${i}"><b>${u.name}</b><small>${u.text}</small><span>${owned ? 'OWNED' : `<i style="${icon('coin')}"></i>${u.cost}`}</span></button>`;
  }).join('') + `<button class="btn shopitem${full ? ' owned' : ''}" data-i="${H}"><b>Hire a helper <small style="display:inline">(${hired}/${MAX_HELPERS})</small></b><small>A helper chef who preps, washes up and puts out fires when you cook solo.</small><span>${full ? 'FULL TEAM' : `<i style="${icon('coin')}"></i>${helperCost()}`}</span></button>`;
  setScreen(`<div class="panel shop"><h2>${JOB.boss}'s shop</h2>
    <p class="jar"><i style="${icon('coin')}"></i> Tip jar: <b>${save.jar}</b> coins${note ? ` <em>${note}</em>` : ''}</p>
    <div class="shopgrid">${rows}</div>
    <button class="btn" data-i="${H + 1}" style="margin:8px auto 0">Back</button></div>`);
  bindMenu(sel);
  UPGRADES.forEach((u, i) => item(i, () => {
    if (save.upgrades.includes(u.id)) { audio.play('nope'); return; }
    if (save.jar < u.cost) { audio.play('nope'); showShop(i, back, `Need ${u.cost - save.jar} more`); return; }
    save.jar -= u.cost; save.upgrades.push(u.id); store();
    audio.play('buy');
    showShop(i, back, `${u.name} bought!`);
  }));
  item(H, () => {
    if (full) { audio.play('nope'); return; }
    const cost = helperCost();
    if (save.jar < cost) { audio.play('nope'); showShop(H, back, `Need ${cost - save.jar} more`); return; }
    save.jar -= cost; save.helpers = hired + 1; store();
    audio.play('buy');
    showShop(H, back, `Helper ${hired + 1} hired!`);
  });
  item(H + 1, back);
  paintSel();
  backAct = back;
}

// --- who is playing
function showJoin(first?: Device | null, coop = false) {
  mode = 'join';
  if (!coop && input.touchDevice && !input.pads().length) { players = ['touch']; showShifts(); return; }
  players = [];
  const d = first ?? (input.lastDevice === 'kb' ? 'kb' : input.lastDevice);
  addPlayer(d === 'kb1' || d === 'kb2' ? 'kb' : d);
  paintJoin();
}
function addPlayer(d: Device) {
  if (players.length >= 4) return;
  if ((d === 'kb1' || d === 'kb2') && players.includes('kb')) {
    // a second person on the same keyboard: split it into WASD and arrows
    players[players.indexOf('kb')] = d === 'kb1' ? 'kb2' : 'kb1';
  }
  if (players.includes(d)) return;
  players.push(d);
}
// a second person on the keyboard joins with F (WASD side) or J (arrows side)
window.addEventListener('keydown', e => {
  if (mode !== 'join' || e.repeat) return;
  const d: Device | null = e.code === 'KeyF' ? 'kb1' : e.code === 'KeyJ' ? 'kb2' : null;
  if (!d || players.includes(d)) return;
  addPlayer(d); audio.play('add'); paintJoin();
  setTimeout(() => input.takeMenu(), 0); // F is also a confirm key: this press only joins
});
const owns = (p: Device, by: Device) => p === by || (p === 'kb' && (by === 'kb1' || by === 'kb2'));
function paintJoin() {
  const L = looks();
  const slots = [0, 1, 2, 3].map(i => {
    const p = players[i];
    if (!p) return `<div class="slot"><span>Press <b style="color:var(--gold);font-size:20px">A</b> on a controller to join</span>${i === 1 && !input.touchDevice ? '<small>Sharing the keyboard? F joins WASD, J joins arrows</small>' : ''}</div>`;
    return `<div class="slot in" style="--pc:${PLAYER_COLORS[i]}"><div class="face">${i + 1}</div><b>${L[i].name}</b><span>${input.label(p)}</span></div>`;
  }).join('');
  setScreen(`<div class="panel" style="max-width:min(96vw,760px)"><h2>Who's cooking?</h2>
    <p>${players.length === 1 ? 'Waiting for friends. Press A on a controller to join (or start alone with a helper chef).' : `${players.length} cooks. More cooks, more customers!`}</p></div>
    <div class="slots">${slots}</div>
    <div class="row"><button class="btn" data-i="0">Pick a shift</button><button class="btn" data-i="1">Back</button></div>`);
  bindMenu();
  item(0, () => (travel >= 0 ? startShift(travel) : showShifts()));
  item(1, () => showHowPlay(1));
  paintSel();
  backAct = () => showHowPlay(1);
}

// --- picking a shift
function showShifts(sel = -1) {
  mode = 'shifts'; travel = -1;
  if (sel < 0) { sel = 0; for (let i = SHIFTS.length - 1; i >= 0; i--) if (unlocked(i)) { sel = i; break; } }
  const cards = SHIFTS.map((s, i) => {
    const lock = !unlocked(i);
    const st = starsOf(i);
    return `<div class="card${lock ? ' locked' : ''}" data-i="${i}">
      <div class="n">SHIFT ${s.n}</div><h3>${s.name}</h3>
      <div class="pics">${s.recipes.map(r => `<i style="${icon(RECIPES[r].icon)}"></i>`).join('')}</div>
      <p>${lock ? 'Earn a star on the shift before to unlock.' : s.blurb}</p>
      <div class="stars">${[0, 1, 2].map(k => `<i class="${k < st ? 'on' : ''}" style="${icon('star')}"></i>`).join('')}</div>
      <div class="badges">${[0, 1, 2].map(k => `<b class="${badgesOf()[i]?.[k] ? 'on' : ''}" title="${challengeText(CHALLENGES[i][k])}"></b>`).join('')}</div>
      <div class="note" style="color:var(--ink)">${bestOf()[i] ? `Best: ${bestOf()[i]} coins` : '&nbsp;'}</div></div>`;
  }).join('');
  const N = SHIFTS.length, rung = RESTAURANTS.indexOf(JOB) + 1;
  const offer = offers().length > 0;
  const switchTo = save.jobs.length > 1 ? RESTAURANTS.find(r => r.id === save.jobs[(save.jobs.indexOf(JOB.id) + 1) % save.jobs.length])! : null;
  setScreen(`<div class="panel jobhead" style="padding:18px 34px;--accent:${JOB.ui.accent}"><img class="joblogo" src="${ICONS[JOB.logo]}" alt=""><div><h2 style="margin:0">${JOB.name}</h2><p style="margin:0">${JOB.kind} · ${rung === 1 ? 'Your first job' : `Job ${rung}`} · ${JOB.boss}, ${JOB.bossTitle}</p></div></div>
    <div class="cards">${cards}</div>
    <div class="row">${offer ? `<button class="btn offer" data-i="${N + 3}">Job offers!</button>` : ''}${switchTo ? `<button class="btn" data-i="${N + 2}">Work at ${switchTo.short} <small>⇄</small></button>` : ''}<button class="btn" data-i="${N}">${JOB.boss}'s shop <small>${save.jar}</small></button><button class="btn" data-i="${N + 1}">Back</button></div>`);
  bindMenu(sel);
  SHIFTS.forEach((_, i) => item(i, () => startShift(i), { locked: !unlocked(i) }));
  item(N + 1, () => (players.length > 1 ? showJoin(players[0], true) : showHowPlay(0)));
  item(N, () => showShop(0, () => showShifts(sel)));
  if (switchTo) item(N + 2, () => { switchJob(switchTo.id); showShifts(-1); });
  if (offer) item(N + 3, () => showOffers());
  paintSel();
  backAct = () => (players.length > 1 ? showJoin(players[0], true) : showHowPlay(0));
}

/** go to a job for one shift from Level select: a job not hired yet is only visited, the save stays at the real job */
function visitJob(id: string) {
  if (JOB.id === id) return;
  if (save.jobs.includes(id)) switchJob(id); else { setRestaurant(id); newKitchen(0, 1, true); }
}
/** go and work somewhere else: its shifts, boss and kitchen */
function switchJob(id: string) {
  save.job = id; store();
  setRestaurant(id);
  newKitchen(0, 1, true);
}
// --- job offers: after the five Sub-Lime shifts, pick where to work next
function showOffers(sel = 0) {
  mode = 'offers';
  const list = offers();
  if (!list.length) { showShifts(); return; }
  const first = save.jobs.length === 1;
  const cards = list.map((r, i) => `<div class="card job" data-i="${i}" style="--accent:${r.ui.accent};--soft:${r.ui.soft};--dark:${r.ui.dark}">
      <img class="joblogo big" src="${ICONS[r.logo]}" alt="">
      <div class="n">${r.kind.toUpperCase()}</div><h3>${r.name}</h3>
      <div class="pics">${r.shifts[r.shifts.length - 1].recipes.map(id => `<i style="${icon(RECIPES[id].icon)}"></i>`).join('')}</div>
      <p>${r.blurb}</p><p class="boss"><b>${r.boss}</b>, ${r.bossTitle}</p></div>`).join('');
  setScreen(`<div class="panel" style="padding:18px 34px"><h2 style="margin:0">${first ? 'Job offers!' : 'Another job offer!'}</h2>
    <p style="margin:2px 0 0">${first ? 'Word got round about your sandwiches. Two places want you. Pick one: the other will still be there once you have done all five shifts at your new job.' : 'You can work here too. Switch jobs any time from the shifts screen.'}</p></div>
    <div class="cards">${cards}</div>
    <div class="row"><button class="btn" data-i="${list.length}">Not yet</button></div>`);
  bindMenu(sel);
  list.forEach((r, i) => item(i, () => { save.jobs.push(r.id); store(); switchJob(r.id); audio.play('unlock'); showShifts(0); }));
  item(list.length, () => showShifts());
  paintSel();
  backAct = () => showShifts();
}

// ------------------------------------------------------------------ the shift
function startShift(i: number) {
  shiftIndex = i;
  const n = Math.max(1, botPlayers.length || players.length);
  newKitchen(i, n, false);
  // new players get a guided first order on Sub-Lime's first shift (solo, until it is done or skipped once)
  game.tutorial = i === 0 && JOB.id === 'sublime' && n === 1 && !botPlayers.length && !devPlay && !save.tutDone;
  mode = 'intro'; introT = 0;
  const s = SHIFTS[i];
  const dev = players[0] ?? 'kb';
  setScreen(`<div class="panel">
    <div class="n" style="color:var(--orange);font-weight:700;letter-spacing:.08em">${devPlay ? `DEVELOPER MODE · ${LEVEL.name.toUpperCase()}` : JOB.name.toUpperCase()} · SHIFT ${s.n}</div>
    <h2>${s.name}</h2><p>${s.blurb}</p>
    <div class="recipes">${s.recipes.map(r => { const R = RECIPES[r]; return `<div class="recipe"><i class="sub" style="${icon(R.icon)}"></i><span>${R.name}</span>${R.items.map(k => `<i style="${icon(KEY_ICON[k])}"></i>`).join('')}</div>`; }).join('')}</div>
    ${i === 0 && !save.seen ? `<div class="keys">${keysFor(dev).slice(0, 4).map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('')}</div>` : ''}
    <div class="chall"><b>${JOB.boss}'s challenges</b>${CHALLENGES[i].map((c, k) => `<span class="${badgesOf()[i]?.[k] ? 'won' : ''}"><i></i>${challengeText(c)}</span>`).join('')}</div>
    <p style="font-size:15px">Stars at ${s.stars.join(' · ')} coins${devPlay ? '' : ` · ${LEVELS[myLevel()].name}`}</p>
    <button class="btn" data-i="0" style="margin:6px auto 0">Let's cook!</button></div>`);
  bindMenu();
  item(0, () => countdown());
  paintSel();
  backAct = () => (devPlay ? (toMenus(), showDevLayout(LAYOUTS.findIndex(l => l.id === LEVEL.id))) : travel >= 0 ? (toMenus(), showLevels(RESTAURANTS.indexOf(JOB) * 5 + i)) : showShifts(i));
  audio.playMusic('menu');
}

function countdown() {
  mode = 'intro'; introT = 0.001;
  save.seen = true; store();
  setScreen('<div class="count" data-count>3</div>', '');
  view.swoop();
  audio.play('beep');
  audio.playMusic(null);
}

function beginPlay() {
  mode = 'play';
  screens.innerHTML = '';
  game.started = true;
  view.camMode = 'play';
  view.hopAll();
  input.settle(players);
  hud.classList.add('on');
  touchLayer.classList.add('play');
  touchLayer.classList.toggle('coop', players.length > 1);
  hintT = 0;
  showBanner('GO!');
  audio.play('go');
  audio.playMusic(JOB.id);
}

function pause(quiet = false) {
  if (mode !== 'play') return;
  mode = 'pause';
  if (!quiet) audio.play('pause');
  touchLayer.classList.remove('play');
  audio.playMusic(null);
  const chall = game.challenges.map((c, k) => { const p = game.challengeProgress(c); const done = game.challengeDone[k]; return `<span class="${done ? 'won' : p.failed ? 'lost' : ''}"><i></i>${challengeText(c)}${!done && p.of > 1 ? ` <small>${Math.min(p.n, p.of)}/${p.of}</small>` : ''}</span>`; }).join('');
  setScreen(`<div class="panel"><h2>Paused</h2><div class="chall"><b>${JOB.boss}'s challenges</b>${chall}</div><div class="menu">
    <button class="btn" data-i="0">Keep cooking</button>
    <button class="btn" data-i="1">Start the shift again</button>
    <button class="btn" data-i="2">Music: ${audio.musicOn ? 'On' : 'Off'}</button>
    <button class="btn" data-i="3">Sound effects: ${audio.sfxOn ? 'On' : 'Off'}</button>
    ${input.touchDevice ? `<button class="btn" data-i="4">${moveLabel()}</button>` : ''}
    <button class="btn" data-i="5">Leave the kitchen</button>
    ${ARCADE ? '<button class="btn" data-i="6">Back to arcade</button>' : ''}</div></div>`);
  bindMenu();
  const resume = () => { audio.play('unpause'); screens.innerHTML = ''; mode = 'play'; touchLayer.classList.add('play'); input.settle(players); audio.playMusic(JOB.id, game.left <= 30 ? 1.08 : 1); };
  item(0, resume);
  item(1, () => { hud.classList.remove('on'); startShift(shiftIndex); });
  item(2, () => { audio.setMusic(!audio.musicOn); pauseSel(2); });
  item(3, () => { audio.setSfx(!audio.sfxOn); pauseSel(3); });
  if (input.touchDevice) item(4, () => { cycleTouch(1); pauseSel(4); });
  item(5, () => { hud.classList.remove('on'); toMenus(); showShifts(shiftIndex); });
  if (ARCADE) item(6, goToArcade);
  paintSel();
  backAct = resume;
}
function pauseSel(i: number) { mode = 'play'; pause(true); menuSel = i; paintSel(); }
input.onTouchPause = () => pause();
// playing alone on a touch screen: tap the other chef to swap to them
window.addEventListener('pointerdown', e => {
  if (mode !== 'play' || demo || players.length !== 1 || e.pointerType === 'mouse') return;
  let best: { id: number; d: number } | null = null;
  for (const c of game.chefs) {
    if (c.player >= 0) continue;
    const p = view.toScreen(c.x, 0.7, c.z, app.clientWidth, app.clientHeight);
    const d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
    if (d < 70 && (!best || d < best.d)) best = { id: c.id, d };
  }
  if (best) { game.swapTarget = best.id; input.pulseSwap(); swapTapAt = e.timeStamp; }
}, { capture: true });
let swapTapAt = -1;

function toMenus() {
  touchLayer.classList.remove('play');
  hud.classList.remove('on');
  newKitchen(0, 1, true);
  audio.playMusic('menu');
}

function showResults() {
  mode = 'results';
  touchLayer.classList.remove('play');
  hud.classList.remove('on');
  audio.playMusic('menu');
  const i = shiftIndex, coins = game.coins, stars = game.starsFor();
  const hadOffer = offers().length > 0;
  const best = Math.max(bestOf()[i] ?? 0, coins), newBest = coins > (bestOf()[i] ?? 0);
  // badges won, regulars' hearts and the tip jar
  const newBadges = game.challengeDone.map((d, k) => d && !badgesOf()[i]?.[k]);
  const moods: string[] = [];
  const change = REGULARS.map(() => 0);
  for (const l of game.regularLog) change[l.r] += l.ok ? 1 : -1;
  change.forEach((d, r) => {
    if (!d) return;
    const before = save.hearts[r] ?? 0, after = Math.max(0, Math.min(5, before + d));
    if (!botPlayers.length && !devPlay) save.hearts[r] = after;
    if (after !== before) moods.push(`<span class="${after > before ? 'up' : 'down'}">${REGULARS[r].name} ${after > before ? '♥+' + (after - before) : '♥−' + (before - after)}</span>`);
  });
  if (!botPlayers.length && !devPlay) {
    bestOf()[i] = best;
    save.jar += game.jarCoins;
    const bd = badgesOf();
    if (!bd[i]) bd[i] = [false, false, false];
    game.challengeDone.forEach((d, k) => { if (d) bd[i][k] = true; });
    store();
  }
  // finishing the last shift with a star brings the job offers
  const offerNow = !devPlay && !botPlayers.length && !hadOffer && offers().length > 0;
  const next = offerNow || (i + 1 < SHIFTS.length && unlocked(i + 1));
  view.showcase(myLook(), stars);
  view.camMode = 'results';
  setScreen(`<div class="panel">
    <div class="n" style="color:var(--orange);font-weight:700;letter-spacing:.08em">SHIFT ${SHIFTS[i].n} · ${SHIFTS[i].name.toUpperCase()}</div>
    <h2>Shift over!</h2>
    <div class="stars big">${[0, 1, 2].map(k => `<i class="${k < stars ? 'on' : ''}" style="${icon('star')}"></i>`).join('')}</div>
    <div class="big-coins"><i style="${icon('coin')}"></i><span data-coins>0</span></div>
    ${newBest && coins > 0 ? '<div style="color:var(--orange);font-weight:700">New best!</div>' : ''}
    <div class="stats"><span>Orders served</span><b>${game.served}</b><span>Orders missed</span><b>${game.missed}</b><span>Tips</span><b>${game.tips}</b><span>Best tip streak</span><b>x${game.bestCombo}</b>${game.fires ? `<span>Fires</span><b>${game.fires}</b>` : ''}</div>
    <div class="chall res">${game.challenges.map((c, k) => `<span class="${game.challengeDone[k] ? 'won' : 'lost'}"><i></i>${challengeText(c)}${newBadges[k] ? ' <em>NEW!</em>' : ''}</span>`).join('')}</div>
    <div class="jarline"><span><i style="${icon('coin')}"></i>+${game.jarCoins} to the tip jar${game.jarCoins > coins ? ' (hard +25%)' : ''} (${save.jar})</span>${moods.join('')}</div>
    <p class="quote">${JOB.quotes[stars]}</p>
    <div class="row">${offerNow ? '<button class="btn offer" data-i="0">Job offers!</button>' : next ? '<button class="btn" data-i="0">Next shift</button>' : ''}<button class="btn" data-i="1">Try again</button><button class="btn" data-i="2">Shop</button><button class="btn" data-i="3">Shifts</button></div></div>`, 'results');
  bindMenu(next ? 0 : 1);
  if (offerNow) item(0, () => { toMenus(); showOffers(); });
  else if (next) item(0, () => startShift(i + 1));
  item(1, () => startShift(i));
  item(2, () => { toMenus(); showShop(0, () => showShifts(i)); });
  item(3, () => { toMenus(); showShifts(i); });
  if (devPlay) {
    const li = LAYOUTS.findIndex(l => l.id === LEVEL.id);
    const back = () => { toMenus(); showDevLayout(li, 1); };
    item(2, back); item(3, back);
    const b = screens.querySelectorAll<HTMLElement>('[data-i="2"],[data-i="3"]');
    b[0].textContent = 'Developer mode'; b[1].remove(); menuItems[3] = undefined as never;
    backAct = back;
  } else backAct = () => { toMenus(); showShifts(i); };
  paintSel();
  // count the coins up, then pop the stars in one by one
  const el = screens.querySelector('[data-coins]') as HTMLElement;
  const t0 = performance.now(), dur = Math.min(1600, 400 + coins * 4);
  const tick = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    el.textContent = String(Math.round(coins * k));
    if (k < 1 && mode === 'results') requestAnimationFrame(tick);
  };
  tick();
  const starEls = screens.querySelectorAll('.stars.big i');
  starEls.forEach((s, k) => setTimeout(() => { s.classList.add('show'); if (k < stars) audio.play('star', 1, 1 + k * 0.12); }, dur + 250 + k * 380));
}

// ------------------------------------------------------------------ HUD
const ticketEls = new Map<number, HTMLElement>();
let hudToast!: HTMLElement;
let toastTimer = 0;
/** a small card that slides in at the bottom for a badge or a delivery */
function toast(html: string) {
  hudToast.innerHTML = html;
  hudToast.classList.remove('show'); void hudToast.offsetWidth; hudToast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => hudToast.classList.remove('show'), 3200);
}
let hudTut!: HTMLElement, hudTutArrow!: HTMLElement;
/** the tutorial's first order went out (or it was skipped): the clock starts */
function finishTutorial(served: boolean) {
  if (!game.tutorial) return;
  game.endTutorial();
  save.tutDone = true; store();
  view.hover = null;
  if (served) { showBanner('YOU DID IT!'); toast(`Now keep the orders coming. <b>The clock starts!</b>`); }
}
let hudCoins!: HTMLElement, hudClock!: HTMLElement, hudRing!: SVGCircleElement, hudCombo!: HTMLElement, hudHint!: HTMLElement, hudBanner!: HTMLElement, hudTickets!: HTMLElement;
function buildHud() {
  hud.innerHTML = `<div class="tickets"></div>
    <div class="clock"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="38" fill="none" stroke="#e8dfc2" stroke-width="7"/><circle data-ring cx="42" cy="42" r="38" fill="none" stroke="#8cd12e" stroke-width="7" stroke-linecap="round" stroke-dasharray="238.8" stroke-dashoffset="0"/></svg><span>0:00</span><em>II</em></div>
    <div class="combo">TIP x2</div>
    <div class="coins"><i style="${icon('coin')}"></i><span>0</span></div>
    <div class="hint off"></div><div class="banner"></div><div class="toast"></div>
    <div class="tut off"><div class="tutcard"><b>LET'S MAKE A SUB!</b><p></p><button type="button">Skip tutorial</button></div></div>
    <div class="tutarrow off">▼</div>`;
  hudTickets = hud.querySelector('.tickets')!;
  hudCoins = hud.querySelector('.coins')!;
  hudClock = hud.querySelector('.clock')!;
  hudRing = hud.querySelector('[data-ring]') as unknown as SVGCircleElement;
  hudCombo = hud.querySelector('.combo')!;
  hudHint = hud.querySelector('.hint')!;
  hudBanner = hud.querySelector('.banner')!;
  hudToast = hud.querySelector('.toast')!;
  hudTut = hud.querySelector('.tut')!; hudTutArrow = hud.querySelector('.tutarrow')!;
  hudTut.querySelector('button')!.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); finishTutorial(false); });
  // tap or click the clock to pause (there is no separate pause button)
  hudClock.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (mode === 'play') pause(); });
  ticketEls.clear();
  pendingCoins = 0; shownCoins = -1; tipBanner = false;
}
function showBanner(text: string, stay = false) {
  hudBanner.textContent = text;
  hudBanner.className = 'banner';
  void hudBanner.offsetWidth;
  hudBanner.className = 'banner ' + (stay ? 'stay' : 'show');
}
let shownCoins = -1, shownSec = -1;
let pendingCoins = 0;
let tipBanner = false;
/** coins jump off the counter where the order went out and arc into the coin total */
function flyCoins(x: number, z: number, coins: number) {
  const w = app.clientWidth, h = app.clientHeight;
  const from = view.toScreen(x, 1.3, z, w, h);
  const pill = (hudCoins.querySelector('i') as HTMLElement).getBoundingClientRect();
  const app0 = app.getBoundingClientRect();
  const tx = pill.left - app0.left + pill.width / 2, ty = pill.top - app0.top + pill.height / 2;
  const n = Math.max(3, Math.min(8, Math.round(coins / 6)));
  pendingCoins += coins;
  let left = coins;
  for (let i = 0; i < n; i++) {
    const share = i === n - 1 ? left : Math.floor(coins / n);
    left -= share;
    const el = document.createElement('i');
    el.className = 'flycoin';
    el.style.backgroundImage = `url(${ICONS.coin})`;
    hud.appendChild(el);
    const sx = from.x + (Math.random() - 0.5) * 40, sy = from.y + (Math.random() - 0.5) * 20;
    const mx = (sx + tx) / 2 + (Math.random() - 0.5) * 120, my = Math.min(sy, ty) - 80 - Math.random() * 60;
    const anim = el.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${sx}px, ${sy - 40}px) scale(1.1)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${mx}px, ${my}px) scale(1)`, offset: 0.55 },
      { transform: `translate(${tx}px, ${ty}px) scale(.7)`, opacity: 1 },
    ], { duration: 650 + i * 70, delay: i * 55, easing: 'ease-in', fill: 'forwards' });
    anim.onfinish = () => { el.remove(); pendingCoins = Math.max(0, pendingCoins - share); audio.play('tick', 0.8, 1.3 + Math.random() * 0.3); };
  }
}
let actWord = '-';
const actBtn = touchLayer.querySelector('[data-btn="act"]') as HTMLElement;
const actLabel = actBtn.querySelector('span') as HTMLElement;
function updateHud() {
  // tickets
  for (const t of game.tickets) {
    let el = ticketEls.get(t.id);
    if (!el) {
      el = document.createElement('div');
      el.className = t.car ? 'ticket car' : t.rider ? 'ticket rider' : 'ticket';
      el.innerHTML = `${t.car ? `<i class="carbadge" style="${icon('car')}"></i>` : ''}${t.rider ? `<i class="carbadge" style="${icon('bag')}"></i><em class="ridertag">RIDER</em>` : ''}<div class="pic" style="${icon(t.recipe.icon)}"></div><div class="ings">${t.recipe.items.map(k => `<i style="${icon(KEY_ICON[k])}"></i>`).join('')}</div><div class="bar"><b></b></div><div class="num"></div>`;
      hudTickets.appendChild(el);
      ticketEls.set(t.id, el);
    }
    if (t.state === 'open') {
      const k = Math.max(0, t.left / t.total);
      const b = el.querySelector('.bar b') as HTMLElement;
      b.style.width = (k * 100).toFixed(1) + '%';
      b.style.background = k > 0.5 ? '#8cd12e' : k > 0.25 ? '#ffc93a' : '#ff5a4a';
      el.classList.toggle('hurry', k < 0.22);
    } else if (!el.classList.contains(t.state)) { el.classList.remove('hurry'); el.classList.add(t.state); }
  }
  const open = game.openTickets();
  for (const [id, el] of ticketEls) {
    if (!game.tickets.some(t => t.id === id)) { el.remove(); ticketEls.delete(id); continue; }
    const n = open.findIndex(t => t.id === id);
    (el.querySelector('.num') as HTMLElement).textContent = n >= 0 ? String(n + 1) : '';
  }
  // the total counts up as the flying coins land in it
  const showNow = Math.max(0, game.coins - pendingCoins);
  if (showNow !== shownCoins) {
    if (shownCoins >= 0 && showNow > shownCoins) { hudCoins.classList.remove('pop'); void hudCoins.offsetWidth; hudCoins.classList.add('pop'); }
    shownCoins = showNow;
    (hudCoins.querySelector('span') as HTMLElement).textContent = String(showNow);
  }
  const sec = Math.ceil(game.left);
  if (sec !== shownSec) {
    shownSec = sec;
    (hudClock.querySelector('span') as HTMLElement).textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    hudClock.classList.toggle('late', sec <= 30);
  }
  const frac = game.left / game.shift.seconds;
  hudRing.setAttribute('stroke-dashoffset', String(238.8 * (1 - frac)));
  hudRing.setAttribute('stroke', game.left <= 30 ? '#ff5a4a' : '#8cd12e');
  hudCombo.textContent = `TIP x${game.combo}`;
  hudCombo.classList.toggle('on', game.combo > 1);
  // a short reminder of the buttons at the start of a shift
  const dev = players[0] ?? 'kb';
  const solo = players.length === 1;
  const show = hintT < (shiftIndex === 0 ? 30 : 10) && !game.tutorial;
  updateTutorial(dev);
  if (show) {
    const k = keysFor(dev === 'touch' ? 'touch' : dev);
    hudHint.textContent = k.filter(([, v]) => solo || !v.startsWith('switch')).slice(0, solo ? 5 : 4).map(([a, b]) => `${a}: ${b}`).join('   ·   ');
  }
  hudHint.classList.toggle('off', !show || players.length > 2);
  // the green touch button says what it will do
  const me = game.chefs.find(c => c.player === 0);
  const word = me ? game.actionLabel(me) : '';
  if (word !== actWord) { actWord = word; actLabel.textContent = word || '·'; actBtn.classList.toggle('idle', !word); }
}

/** the tutorial bubble: what to do next, with an arrow over the station to do it at */
function updateTutorial(dev: Device) {
  const me = game.tutorial ? game.chefs.find(c => c.player === 0) : null;
  const btn = dev === 'touch' ? 'the green button' : dev.startsWith('pad') ? 'A' : dev === 'kb2' ? 'Enter' : 'Space';
  const step = me ? tutorialStep(game, me, btn) : null;
  hudTut.classList.toggle('off', !step);
  if (!step) { hudTutArrow.classList.add('off'); return; }
  const p = hudTut.querySelector('p')!, b = hudTut.querySelector('b')!;
  if (p.textContent !== step.text) p.textContent = step.text;
  if (b.textContent !== step.title) b.textContent = step.title;
  if (step.tile) {
    const w = app.clientWidth, h = app.clientHeight;
    const s = view.toScreen(step.tile.x, 1.25, step.tile.z, w, h);
    hudTutArrow.style.left = s.x + 'px'; hudTutArrow.style.top = s.y + 'px';
    hudTutArrow.classList.remove('off');
    if (!mouse.busy) view.hover = step.tile;
  } else hudTutArrow.classList.add('off');
}

// ------------------------------------------------------------------ mouse (PC)
// Player 1 on a keyboard can also play with the mouse: click a station to go and use it (boards, the sink and
// fires keep going until done), click the floor to walk there, right-click to dash, middle-click to swap chefs.
const tapOn = () => mode === 'play' && !demo && !botPlayers.length && players[0] === 'touch' && touchMode() === 'tap';
const mouseOn = () => (!XBOX && mode === 'play' && !demo && !botPlayers.length && (players[0] ?? '').startsWith('kb')) || tapOn();
function withMouse(kb: PlayerInput, dt: number): PlayerInput {
  if (!mouseOn()) return kb;
  // the keyboard always wins: any key cancels where the mouse was taking the chef
  if (kb.mx || kb.mz || kb.act || kb.grab || kb.use) { mouse.clear(); return kb; }
  const ch = game.chefs.find(c => c.player === 0);
  if (!ch) return kb;
  const m = mouse.drive(game, ch, dt);
  if (tapOn() && !mouse.busy) view.hover = null;   // the tapped station glows until the chef gets there
  if (!m) return kb;
  return { ...m, dash: m.dash || kb.dash, swap: m.swap || kb.swap, help: kb.help };
}
const overGame = (e: PointerEvent) => {
  const el = e.target as HTMLElement | null;
  return !!el && (el === canvas || (!!el.closest('#touch') && !el.closest('[data-btn]')));
};
window.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || !mouseOn() || !overGame(e)) return;
  const hit = view.pick(e.clientX, e.clientY, game);
  if (e.button === 0) { mouse.down = true; if (hit) mouse.click(game, hit); }
  else if (e.button === 2) { if (hit) mouse.dash(hit.x, hit.z); }
  else if (e.button === 1) { mouse.swapChef(); e.preventDefault(); }
});
window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) mouse.down = false; });
// Tap to move (touch): a tap on the kitchen sends the chef there; the buttons still work as usual
window.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || !tapOn() || !overGame(e) || e.timeStamp === swapTapAt) return;
  const hit = view.pick(e.clientX, e.clientY, game);
  if (!hit) return;
  mouse.click(game, hit);
  view.hover = hit.tile && hit.tile.type !== 'floor' ? hit.tile : null;
});
window.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  if (!mouseOn() || !overGame(e)) { if (view.hover) { view.hover = null; canvas.style.cursor = ''; } return; }
  const hit = view.pick(e.clientX, e.clientY, game);
  view.hover = hit?.tile ?? null;
  canvas.style.cursor = hit ? 'pointer' : '';
});
canvas.addEventListener('contextmenu', e => { if (mode === 'play') e.preventDefault(); });

// ------------------------------------------------------------------ events
const SFX: Partial<Record<GameEvent['e'], string>> = {
  pick: 'pick', place: 'place', chop: 'chop', chopped: 'chopped', ding: 'ding', warn: 'warn', burnt: 'burnt', fire: 'fire', out: 'out',
  serve: 'serve', wrong: 'wrong', order: 'order', missed: 'missed', wash: 'wash', washed: 'washed', dash: 'dash', bin: 'bin', add: 'add',
  nope: 'nope', help: 'help', honk: 'van', return: 'ret', swap: 'swap', last30: 'last30', end: 'whistle',
  perfect: 'perfect', ready: 'ready', vanComing: 'van', delivered: 'dingdong', rider: 'dingdong', riderGone: 'gone', restock: 'restock', empty: 'empty', challenge: 'badge',
};
function handleEvents() {
  for (const ev of game.events) {
    if (!demo) {
      const name = SFX[ev.e];
      const pan = 'x' in ev ? (ev.x / (GW / 2)) * 0.6 : 0;
      if (name) audio.play(name, 1, 1, pan);
      if (ev.e === 'serve' && game.tutorial) finishTutorial(true);
      if (ev.e === 'serve') { flyCoins(ev.x, ev.z, ev.coins); if (ev.combo >= 4 && game.combo >= 4 && !tipBanner) { tipBanner = true; showBanner('TIP x4!'); } if (ev.combo < 4) tipBanner = false; }
      if (ev.e === 'missed') tipBanner = false;
      if (ev.e === 'challenge') toast(`<b>BADGE!</b> ${challengeText(game.challenges[ev.i])}`);
      if (ev.e === 'delivered') { const k = game.tiles.find(t => t.type === 'door')?.item; toast(k?.t === 'box' ? `<b>DELIVERY</b> <i style="${icon(ingIcon(k.kind, 'raw'))}"></i> ${KINDS[k.kind].name} at the back door. Follow the gold arrow to the ${KINDS[k.kind].name} crate!` : '<b>DELIVERY</b> A box is at the back door'); }
      if (ev.e === 'rider') toast(`<b>DELIVERY RIDER</b> <i style="${icon('bag')}"></i> A rider is waiting at the pick-up slot. Hand out their order in time for a bonus!`);
      if (ev.e === 'riderGone') toast('<b>RIDER GONE</b> The rider couldn\'t wait. No bonus this time.');
      if (ev.e === 'serve' && game.tickets.find(tk => tk.id === ev.ticket)?.rider) showBanner(`RIDER BONUS +${ev.bonus}`);
      if (ev.e === 'last30') { showBanner('30 SECONDS!'); audio.playMusic(JOB.id, 1.08); }
      if (ev.e === 'end') { showBanner("TIME'S UP!", true); endT = 0.001; audio.playMusic(null); }
    }
    view.fx(ev);
  }
  game.events.length = 0;
}

// ------------------------------------------------------------------ input
function menuInput() {
  const m = input.takeMenu();
  if (m.confirm || m.back || m.dx || m.dy) audio.unlock();
  if (mode === 'play') {
    if (m.pause || (m.back && m.backBy && !m.backBy.startsWith('pad'))) pause();
    return;
  }
  if (mode === 'title') {
    if (XBOX) { const n = screens.querySelector('[data-xnote]') as HTMLElement | null; if (n) n.style.display = input.pads().length ? 'none' : ''; }
    if (m.confirm || m.pause) { audio.play('chime'); showMenu(); }
    return;
  }
  if (mode === 'join') {
    if (m.confirm && m.by && !players.some(p => owns(p, m.by!))) { addPlayer(m.by); audio.play('add'); paintJoin(); return; }
    if (m.back && m.backBy) {
      const i = players.findIndex(p => owns(p, m.backBy!));
      if (i > 0) { players.splice(i, 1); if (players.length === 1 && (players[0] === 'kb1' || players[0] === 'kb2')) players[0] = 'kb'; audio.play('tick'); paintJoin(); return; }
    }
  }
  if (mode === 'intro' && introT > 0) { if (m.pause || m.back) { /* no skipping out mid-count */ } return; }
  if (mode === 'pause' && m.pause) { backAct?.(); return; }
  if (!menuItems.length) return;
  const horizontal = mode === 'shifts' || mode === 'join' || mode === 'results' || mode === 'shop' || mode === 'dev' || mode === 'howplay' || mode === 'offers';
  const step = mode === 'levels' ? (m.dx || m.dy * 5) : horizontal ? (m.dx || m.dy) : m.dy;
  if (step) {
    const cur = menuItems[menuSel];
    if (!horizontal && mode !== 'levels' && m.dx && (cur?.left || cur?.right)) { /* handled below */ }
    else {
      let i = menuSel;
      for (let k = 0; k < menuItems.length; k++) { i = (i + step + menuItems.length) % menuItems.length; if (menuItems[i]) break; }
      if (i !== menuSel) { menuSel = i; paintSel(); audio.play('tick'); }
    }
  }
  if (!horizontal && m.dx) { const cur = menuItems[menuSel]; const f = m.dx < 0 ? cur?.left : cur?.right; if (f) { audio.play('tick'); f(); } }
  if (m.confirm) choose();
  else if (m.back && backAct) { audio.play('tick'); backAct(); }
}

// ------------------------------------------------------------------ loop
let last = performance.now();
let elapsed = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 20, Math.max(0, (now - last) / 1000));
  last = now; elapsed += dt;
  stepFrame(dt);
}
function stepFrame(dt: number, draw = true) {
  menuInput();
  const touchUi = input.touchDevice && !input.lastDevice.startsWith('pad');
  app.classList.toggle('touchui', touchUi);
  view.showLabels = !(touchUi && players.length === 1);
  let inputs: PlayerInput[] = [];
  if (demo) {
    inputs = [demoBot.think(game, dt)];
    game.step(dt, inputs);
    if (game.over) newKitchen(0, 1, true);
  } else if (mode === 'play') {
    inputs = botPlayers.length ? botPlayers.map(b => b.think(game, dt)) : input.poll(players);
    if (!botPlayers.length && inputs.length) inputs[0] = withMouse(inputs[0], dt);
    game.step(dt, inputs);
    hintT += dt;
    if (game.chefs.some(c => c.action === 'spray')) audio.play('spray');
  } else if (mode === 'intro' && introT > 0) {
    const before = introT;
    introT += dt;
    const el = screens.querySelector('[data-count]') as HTMLElement | null;
    for (const [at, text] of [[1, '2'], [2, '1']] as [number, string][]) {
      if (before < at && introT >= at && el) { el.textContent = text; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; audio.play('beep'); }
    }
    if (introT >= 3) beginPlay();
  }
  if (!demo && mode === 'play' && endT > 0) {
    endT += dt;
    if (endT > 2.2) { endT = 0; showResults(); }
  }
  handleEvents();
  if (!demo && (mode === 'play' || mode === 'pause' || mode === 'intro')) updateHud();
  const active = game.chefs.map(c => c.player >= 0 && !demo);
  view.update(game, mode === 'pause' ? 0 : dt, elapsed, active);
  if (draw) view.render(dt);
}

function resize() {
  const w = app.clientWidth, h = app.clientHeight;
  const pr = XBOX ? 1 : Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2);
  view.topRoom = Math.min(0.2, Math.max(0.1, (h < 560 ? 64 : 100) / h));
  view.resize(w, h, pr);
}
window.addEventListener('resize', resize);

// ------------------------------------------------------------------ sideways on phones and tablets
// Philip 5 Dec 2026: iPhone and iPad should go sideways by themselves. Safari will not let a page turn the screen,
// so index.html covers an upright screen with a "turn it sideways" card and the shift pauses; where the browser
// allows it (Android), the first tap goes full screen and locks the screen sideways.
const upright = matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 1100px)');
upright.addEventListener?.('change', () => { if (upright.matches && mode === 'play') pause(); });
window.addEventListener('pointerdown', function lockSideways(e) {
  if (e.pointerType === 'mouse' || XBOX) return;
  window.removeEventListener('pointerdown', lockSideways);
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  const lock = () => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {});
  if (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)) return;   // Safari: no lock, and full screen hides nothing useful
  if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen({ navigationUI: 'hide' }).then(lock, () => {}); else lock();
});

// ------------------------------------------------------------------ test hooks
(window as any).__ou = {
  get mode() { return mode; }, get game() { return game; }, view, input, audio, save,
  /** start a shift played by n bots (no people) */
  /** start a shift for one person on the keyboard (and mouse); alone: no helper chef */
  soloShift(i: number, noHelper = false, dev: Device = 'kb') { botPlayers = []; players = [dev]; alone = noHelper; startShift(i); countdown(); },
  mouse,
  botShift(i: number, n = 1) { botPlayers = []; players = []; for (let k = 0; k < n; k++) { botPlayers.push(new Bot(k)); players.push('kb'); } startShift(i); countdown(); },
  showResults, showShifts, showMenu, pause,
  /** run the game faster than real time (bots only) */
  fast(seconds: number) { const step = 1 / 60; for (let t = 0; t < seconds; t += step) { elapsed += step; stepFrame(step, false); } },
};

// ------------------------------------------------------------------ start
(async () => {
  await view.load();
  newKitchen(0, 1, true);
  resize();
  showTitle();
  requestAnimationFrame(t => { last = t; frame(t); });
  const auto = params.get('shift');
  if (auto !== null && params.has('bot')) (window as any).__ou.botShift(+auto, +(params.get('bot') || 1));
})().catch(e => {
  app.innerHTML = `<div class="boot"><b>ORDER UP!</b><small>COULD NOT START: ${String(e && e.message || e)}</small></div>`;
  throw e;
});
