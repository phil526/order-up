// The jobs (restaurants), their kitchens, menus and shifts, and how each food is prepared.
// Sub-Lime Sandwich Co. is the first job; finishing its five shifts brings two job offers:
// Rocket Burger Drive-Thru and Henrietta's Fried Chicken (made-up places, no real brands).
import sublime from '../levels/sublime.json';
import line from '../levels/line.json';
import deli from '../levels/deli.json';
import twin from '../levels/twin.json';
import rocket from '../levels/rocket.json';
import hen from '../levels/hen.json';

export type Kind =
  | 'roll' | 'lettuce' | 'tomato' | 'cheese' | 'ham' | 'chicken'
  | 'bun' | 'patty' | 'potato' | 'cup'
  | 'drumstick' | 'wings' | 'cabbage' | 'dough';
export type TileType = 'counter' | 'floor' | 'crate' | 'board' | 'oven' | 'sink' | 'rack' | 'return' | 'bin' | 'serve' | 'door';
/**
 * Station variants: a board is a knife board or a flour tray (for breading); an "oven" is anything that
 * cooks on a timer: the toaster oven, the grill, the fryer or the shake machine; a serve tile is the
 * front counter or a drive-thru hatch.
 */
export type Variant = '' | 'knife' | 'flour' | 'toaster' | 'grill' | 'fryer' | 'shake' | 'hatch' | 'pickup';

export interface LevelDef {
  id: string; name: string; grid: string[]; legend: Record<string, string>;
  plates: [number, number][]; extinguisher: [number, number]; spawns: [number, number][];
  /** where the Extra cooker upgrade goes (a plain counter on the back wall) and what it is */
  extraOven: [number, number]; extraVariant?: Variant; blurb: string;
}

export type IngState = 'raw' | 'chopped' | 'cooked' | 'burnt';

/**
 * How each food is made ready. prep: the board it is cut or breaded on (raw -> 'chopped').
 * cook: the cooker it goes in next (-> 'cooked'). toast: optional, a raw piece can be toasted there for a
 * bonus. times: seconds to cook, then (once cooked) seconds until it burns.
 * icons: the picture for each state.
 */
export interface KindDef {
  prep?: 'knife' | 'flour'; cook?: 'toaster' | 'grill' | 'fryer' | 'shake'; toast?: 'toaster' | 'grill';
  times?: [number, number];
  icons: Partial<Record<IngState, string>>;
  /** what a delivery box or crate of it is called */
  name: string;
}
export const KINDS: Record<Kind, KindDef> = {
  roll: { toast: 'toaster', times: [3.2, 6], icons: { raw: 'roll' }, name: 'rolls' },
  lettuce: { prep: 'knife', icons: { raw: 'lettuce', chopped: 'lettuce_chopped' }, name: 'lettuce' },
  tomato: { prep: 'knife', icons: { raw: 'tomato', chopped: 'tomato_sliced' }, name: 'tomatoes' },
  cheese: { prep: 'knife', icons: { raw: 'cheese', chopped: 'cheese_sliced' }, name: 'cheese' },
  ham: { icons: { raw: 'ham' }, name: 'ham' },
  chicken: { cook: 'toaster', times: [6, 9], icons: { raw: 'chicken_raw', cooked: 'chicken_cooked' }, name: 'chicken' },
  bun: { toast: 'grill', times: [2.6, 6], icons: { raw: 'bun' }, name: 'buns' },
  patty: { cook: 'grill', times: [6, 9], icons: { raw: 'patty_raw', cooked: 'patty_cooked' }, name: 'patties' },
  potato: { prep: 'knife', cook: 'fryer', times: [5, 8], icons: { raw: 'potato', chopped: 'chips_raw', cooked: 'fries' }, name: 'potatoes' },
  cup: { cook: 'shake', times: [3, 1e9], icons: { raw: 'cup', cooked: 'shake' }, name: 'cups' },
  drumstick: { prep: 'flour', cook: 'fryer', times: [7, 8], icons: { raw: 'drum_raw', chopped: 'drum_breaded', cooked: 'drum_cooked' }, name: 'drumsticks' },
  wings: { prep: 'flour', cook: 'fryer', times: [5.5, 8], icons: { raw: 'wings_raw', chopped: 'wings_breaded', cooked: 'wings_cooked' }, name: 'wings' },
  cabbage: { prep: 'knife', icons: { raw: 'cabbage', chopped: 'slaw' }, name: 'cabbages' },
  dough: { cook: 'toaster', times: [5, 9], icons: { raw: 'dough', cooked: 'biscuit' }, name: 'dough' },
};
/** the state a food is in when it is ready to go on a plate */
export const readyState = (k: Kind): IngState => (KINDS[k].cook ? 'cooked' : KINDS[k].prep ? 'chopped' : 'raw');
/** the state a food must be in to go in its cooker */
export const cookFrom = (k: Kind): IngState => (KINDS[k].prep ? 'chopped' : 'raw');
/** What a prepared ingredient is called on a plate, or null if it still needs work. */
export function plateKey(kind: Kind, state: IngState): Kind | null {
  if (state === 'burnt') return null;
  const d = KINDS[kind];
  if (d.toast && (state === 'raw' || state === 'cooked')) return kind;
  return state === readyState(kind) ? kind : null;
}
/** Where a food in this state goes next to get ready: a board or a cooker (and which kind), or null. */
export function nextStation(kind: Kind, state: IngState): { type: 'board' | 'oven'; v: Variant } | null {
  const d = KINDS[kind];
  if (state === 'raw' && d.prep) return { type: 'board', v: d.prep };
  if (d.cook && state === cookFrom(kind)) return { type: 'oven', v: d.cook };
  return null;
}
/** foods that need cutting or breading, and foods that need cooking (any cooker) */
export const CHOPPABLE = (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].prep);
export const COOKABLE = (Object.keys(KINDS) as Kind[]).filter(k => KINDS[k].cook);
/** The icon picture for an ingredient in a state. */
export function ingIcon(kind: Kind, state: IngState): string {
  if (state === 'burnt') return 'burnt';
  const ic = KINDS[kind].icons;
  return ic[state] ?? (state === 'cooked' ? ic.raw! : ic.chopped ?? ic.raw!);
}
/** The icon for a prepared ingredient as it appears on a plate and a ticket. */
export const KEY_ICON = Object.fromEntries((Object.keys(KINDS) as Kind[]).map(k => [k, ingIcon(k, readyState(k))])) as Record<Kind, string>;

export interface Recipe { id: string; name: string; items: Kind[]; coins: number; icon: string }

export const RECIPES: Record<string, Recipe> = {
  hamcheese: { id: 'hamcheese', name: 'Ham & Cheese', items: ['roll', 'ham', 'cheese'], coins: 20, icon: 'sub_hamcheese' },
  veggie: { id: 'veggie', name: 'Garden Veggie', items: ['roll', 'lettuce', 'tomato'], coins: 20, icon: 'sub_veggie' },
  chicken: { id: 'chicken', name: 'Hot Chicken', items: ['roll', 'chicken', 'lettuce'], coins: 26, icon: 'sub_chicken' },
  club: { id: 'club', name: 'The Big Club', items: ['roll', 'ham', 'cheese', 'tomato', 'lettuce'], coins: 34, icon: 'sub_club' },
  // Rocket Burger Drive-Thru
  classic: { id: 'classic', name: 'Rocket Classic', items: ['bun', 'patty', 'cheese'], coins: 22, icon: 'burger_classic' },
  moon: { id: 'moon', name: 'Moon Burger', items: ['bun', 'patty', 'lettuce', 'tomato'], coins: 28, icon: 'burger_moon' },
  burgerfries: { id: 'burgerfries', name: 'Burger & Fries', items: ['bun', 'patty', 'potato'], coins: 30, icon: 'burger_fries' },
  friesshake: { id: 'friesshake', name: 'Fries & Shake', items: ['potato', 'cup'], coins: 22, icon: 'fries_shake' },
  blastoff: { id: 'blastoff', name: 'Blast-Off Meal', items: ['bun', 'patty', 'cheese', 'potato', 'cup'], coins: 44, icon: 'burger_meal' },
  // Henrietta's Fried Chicken
  drumchips: { id: 'drumchips', name: 'Drumstick & Chips', items: ['drumstick', 'potato'], coins: 26, icon: 'hen_drumchips' },
  wingslaw: { id: 'wingslaw', name: 'Wings & Slaw', items: ['wings', 'cabbage'], coins: 22, icon: 'hen_wingslaw' },
  biscuitbox: { id: 'biscuitbox', name: 'Wings & Biscuit', items: ['wings', 'dough'], coins: 26, icon: 'hen_wingbiscuit' },
  farmhouse: { id: 'farmhouse', name: 'Farmhouse Plate', items: ['drumstick', 'potato', 'cabbage'], coins: 34, icon: 'hen_farmhouse' },
  bucket: { id: 'bucket', name: 'The Big Bucket', items: ['drumstick', 'wings', 'potato', 'cabbage'], coins: 44, icon: 'hen_bucket' },
};

export interface ShiftDef {
  n: number; name: string; blurb: string; recipes: string[];
  seconds: number; every: number; patience: number; maxTickets: number; stars: [number, number, number];
  /** share of orders that come by car to the drive-thru hatch (Rocket Burger) */
  cars?: number;
}

/** Lyle's challenges: three optional goals per shift, each worth a badge. */
export type Challenge =
  | { k: 'serve'; n: number } | { k: 'nomiss' } | { k: 'nofire' } | { k: 'combo'; n: number }
  | { k: 'recipe'; id: string; n: number } | { k: 'perfect'; n: number } | { k: 'toast'; n: number }
  | { k: 'regular'; n: number } | { k: 'restock'; n: number } | { k: 'cars'; n: number };

/** A job: one restaurant with its own kitchen, boss, menu, five shifts and look. */
export interface Restaurant {
  id: string; name: string; short: string; kind: string; blurb: string;
  /** the manager who runs the place, sets the challenges and keeps the shop */
  boss: string; bossTitle: string;
  /** what the boss says after a shift, by stars 0-3 */
  quotes: [string, string, string, string];
  layout: string; logo: string; mascot: string;
  /** the plate word in challenge text: subs, burgers, meals */
  dish: string;
  shifts: ShiftDef[]; challenges: Challenge[][];
  /** colours for the menus (accent, dark text) */
  ui: { accent: string; dark: string; soft: string };
}

export const RESTAURANTS: Restaurant[] = [
  {
    id: 'sublime', name: 'Sub-Lime Sandwich Co.', short: 'Sub-Lime', kind: 'Sandwich bar', dish: 'subs',
    blurb: 'Your first job. Build subs to order: chop the salad, slice the cheese, toast the chicken.',
    boss: 'Lyle', bossTitle: 'the manager', layout: 'sublime', logo: 'logo_sublime', mascot: 'mascot',
    quotes: ['Lyle, the manager: "Well... the oven\'s still standing. Same time tomorrow?"', 'Lyle: "Not bad, kid. The regulars noticed."', 'Lyle: "Now THAT is how you run a sandwich counter!"', 'Lyle: "Have you done this before? Be honest."'],
    ui: { accent: '#8cd12e', dark: '#2f6b3a', soft: '#eaf8d4' },
    shifts: [
      { n: 1, name: 'Opening Day', blurb: 'Ham & cheese and garden veggie subs. Chop the salad, slice the cheese!', recipes: ['hamcheese', 'veggie'], seconds: 150, every: 28, patience: 120, maxTickets: 3, stars: [45, 100, 150] },
      { n: 2, name: 'Hot Chicken Tuesday', blurb: 'Chicken goes in the toaster oven. Take it out before it burns!', recipes: ['hamcheese', 'veggie', 'chicken'], seconds: 180, every: 19, patience: 110, maxTickets: 4, stars: [80, 180, 280] },
      { n: 3, name: 'The Big Club', blurb: 'Five fillings in one sub. Work as a team!', recipes: ['hamcheese', 'veggie', 'chicken', 'club'], seconds: 200, every: 18, patience: 100, maxTickets: 4, stars: [100, 210, 320] },
      { n: 4, name: 'Lunch Rush', blurb: 'The whole street wants lunch at once. Keep the plates coming!', recipes: ['hamcheese', 'veggie', 'chicken', 'club'], seconds: 210, every: 13, patience: 75, maxTickets: 5, stars: [110, 230, 350] },
      { n: 5, name: 'Saturday Big Order', blurb: 'The football club, the school trip and the regulars, all on one Saturday. Finish this and the job offers come in!', recipes: ['hamcheese', 'veggie', 'chicken', 'club'], seconds: 240, every: 12, patience: 80, maxTickets: 5, stars: [140, 280, 420] },
    ],
    challenges: [
      [{ k: 'serve', n: 6 }, { k: 'nomiss' }, { k: 'combo', n: 3 }],
      [{ k: 'recipe', id: 'chicken', n: 3 }, { k: 'perfect', n: 2 }, { k: 'nofire' }],
      [{ k: 'recipe', id: 'club', n: 2 }, { k: 'regular', n: 2 }, { k: 'toast', n: 3 }],
      [{ k: 'serve', n: 10 }, { k: 'restock', n: 3 }, { k: 'nomiss' }],
      [{ k: 'serve', n: 13 }, { k: 'perfect', n: 4 }, { k: 'combo', n: 4 }],
    ],
  },
  {
    id: 'rocket', name: 'Rocket Burger Drive-Thru', short: 'Rocket Burger', kind: 'Burger drive-thru', dish: 'burgers',
    blurb: 'Patties on the grill, fries in the fryer, shakes in the machine. Cars queue at the hatch and honk when they get fed up!',
    boss: 'Captain Cosmo', bossTitle: 'the manager', layout: 'rocket', logo: 'logo_rocket', mascot: 'mascot_rocket',
    quotes: ['Captain Cosmo: "Houston, we have a problem. Several problems."', 'Captain Cosmo: "Steady flight, cadet. Steady flight."', 'Captain Cosmo: "Now THAT is a smooth landing!"', 'Captain Cosmo: "Out of this world! Have a badge. Have two!"'],
    ui: { accent: '#ff8a2a', dark: '#1d3a6e', soft: '#fff0de' },
    shifts: [
      { n: 1, name: 'Launch Day', blurb: 'Rocket Classics: a bun, a patty off the grill and a slice of cheese. Toast the bun on the grill for a bonus!', recipes: ['classic', 'moon'], seconds: 160, every: 28, patience: 120, maxTickets: 3, stars: [50, 110, 170] },
      { n: 2, name: 'Fry Night', blurb: 'Chop the potatoes, then into the fryer. Fries and shakes, burgers and fries!', recipes: ['classic', 'friesshake', 'burgerfries'], seconds: 180, every: 19, patience: 110, maxTickets: 4, stars: [90, 190, 290] },
      { n: 3, name: 'Drive-Thru Opens', blurb: 'Cars pull up at the hatch on the right. Their orders go out of the hatch, not the front!', recipes: ['classic', 'moon', 'friesshake', 'burgerfries'], seconds: 200, every: 17, patience: 100, maxTickets: 5, stars: [100, 220, 340], cars: 0.4 },
      { n: 4, name: 'Blast-Off Meals', blurb: 'The big meal: burger, cheese, fries AND a shake. Work as a team!', recipes: ['classic', 'burgerfries', 'friesshake', 'blastoff'], seconds: 210, every: 17, patience: 100, maxTickets: 5, stars: [110, 240, 370], cars: 0.4 },
      { n: 5, name: 'Moon Rush', blurb: 'Everyone in town wants a burger at once, and the cars keep coming.', recipes: ['classic', 'moon', 'burgerfries', 'friesshake', 'blastoff'], seconds: 240, every: 13, patience: 85, maxTickets: 5, stars: [140, 290, 440], cars: 0.5 },
    ],
    challenges: [
      [{ k: 'serve', n: 6 }, { k: 'toast', n: 3 }, { k: 'nofire' }],
      [{ k: 'recipe', id: 'burgerfries', n: 3 }, { k: 'perfect', n: 3 }, { k: 'combo', n: 3 }],
      [{ k: 'cars', n: 4 }, { k: 'nomiss' }, { k: 'regular', n: 2 }],
      [{ k: 'recipe', id: 'blastoff', n: 2 }, { k: 'restock', n: 3 }, { k: 'serve', n: 10 }],
      [{ k: 'cars', n: 7 }, { k: 'combo', n: 4 }, { k: 'nomiss' }],
    ],
  },
  {
    id: 'hen', name: "Henrietta's Fried Chicken", short: "Henrietta's", kind: 'Fried chicken shop', dish: 'meals',
    blurb: 'Bread the chicken in flour, then into the fryer. The fryers boil over fast, so keep the spray handy!',
    boss: 'Henrietta', bossTitle: 'the owner', layout: 'hen', logo: 'logo_hen', mascot: 'mascot_hen',
    quotes: ['Henrietta: "Well, butter my biscuit. That was a muddle, sugar."', 'Henrietta: "Not bad at all. Hetty approves."', 'Henrietta: "Finger-lickin\' fine work, honey!"', 'Henrietta: "Best fryer cook this side of the river!"'],
    ui: { accent: '#e9a320', dark: '#7a2e1a', soft: '#fff3d6' },
    shifts: [
      { n: 1, name: 'Hatching Day', blurb: 'Roll the drumsticks in flour, fry them golden, and chop the chips. Watch the fryers!', recipes: ['drumchips', 'wingslaw'], seconds: 160, every: 28, patience: 120, maxTickets: 3, stars: [50, 110, 170] },
      { n: 2, name: 'Biscuit Morning', blurb: 'Biscuit dough goes in the oven. Wings and a warm biscuit, coming up!', recipes: ['drumchips', 'wingslaw', 'biscuitbox'], seconds: 180, every: 19, patience: 110, maxTickets: 4, stars: [90, 190, 290] },
      { n: 3, name: 'Farmhouse Feast', blurb: 'Drumstick, chips AND slaw on one plate.', recipes: ['drumchips', 'wingslaw', 'biscuitbox', 'farmhouse'], seconds: 200, every: 18, patience: 100, maxTickets: 5, stars: [100, 220, 330] },
      { n: 4, name: 'Bucket Night', blurb: 'The Big Bucket: drumstick, wings, chips and slaw. Keep every fryer busy!', recipes: ['drumchips', 'wingslaw', 'farmhouse', 'bucket'], seconds: 220, every: 18, patience: 105, maxTickets: 5, stars: [110, 240, 370] },
      { n: 5, name: 'County Fair', blurb: 'The whole county turns up hungry. Every dish on the menu, all at once.', recipes: ['drumchips', 'wingslaw', 'biscuitbox', 'farmhouse', 'bucket'], seconds: 240, every: 14, patience: 90, maxTickets: 5, stars: [140, 290, 440] },
    ],
    challenges: [
      [{ k: 'serve', n: 6 }, { k: 'nofire' }, { k: 'combo', n: 3 }],
      [{ k: 'recipe', id: 'biscuitbox', n: 3 }, { k: 'perfect', n: 3 }, { k: 'nomiss' }],
      [{ k: 'recipe', id: 'farmhouse', n: 2 }, { k: 'regular', n: 2 }, { k: 'nofire' }],
      [{ k: 'recipe', id: 'bucket', n: 2 }, { k: 'restock', n: 3 }, { k: 'serve', n: 9 }],
      [{ k: 'serve', n: 12 }, { k: 'perfect', n: 5 }, { k: 'combo', n: 4 }],
    ],
  },
];

/** The job being played: its shifts and challenges. setRestaurant switches all of these (and the kitchen). */
export let JOB: Restaurant = RESTAURANTS[0];
export let SHIFTS: ShiftDef[] = JOB.shifts;
export let CHALLENGES: Challenge[][] = JOB.challenges;

/** The regulars: the same faces come back shift after shift (they follow you from job to job). */
export interface Regular { name: string; cust: number; line: string }
export const REGULARS: Regular[] = [
  { name: 'Doreen', cust: 3, line: 'Every day at noon, rain or shine.' },
  { name: 'Big Kev', cust: 4, line: 'Builds houses. Eats like one.' },
  { name: 'Meena', cust: 5, line: 'Twenty minutes for lunch. Not twenty-one.' },
  { name: 'Mo', cust: 1, line: 'Student. Counts every coin.' },
];
/** customer looks (0-17, see CUSTOMER_LOOKS in view.ts) for walk-ins: everyone but the regulars' own looks */
export const WALK_INS = Array.from({ length: 18 }, (_, k) => k).filter(k => !REGULARS.some(r => r.cust === k));

export function challengeText(c: Challenge): string {
  switch (c.k) {
    case 'serve': return `Serve ${c.n} orders`;
    case 'nomiss': return 'Miss no orders';
    case 'nofire': return 'No fires';
    case 'combo': return `Reach a TIP x${c.n} streak`;
    case 'recipe': return `Serve ${c.n} ${RECIPES[c.id].name.replace(/^The /, '')}${JOB.id === 'sublime' ? ' subs' : 's'}`;
    case 'perfect': return `Take out ${c.n} things at NOW! (perfect)`;
    case 'toast': return `Serve ${c.n} with a toasted ${JOB.id === 'rocket' ? 'bun' : 'roll'}`;
    case 'regular': return `Serve ${c.n} regulars`;
    case 'restock': return `Restock ${c.n} crates`;
    case 'cars': return `Serve ${c.n} cars at the drive-thru`;
  }
}

/** Shop upgrades, bought between shifts with the coins in the tip jar (they work in every job). */
export interface Upgrade { id: string; name: string; text: string; cost: number }
export const UPGRADES: Upgrade[] = [
  { id: 'timer', name: 'Oven timer', text: 'The perfect NOW! window lasts a second longer.', cost: 100 },
  { id: 'crates', name: 'Bigger crates', text: 'Crates hold half as much again, so they run out less.', cost: 120 },
  { id: 'tap', name: 'Turbo tap', text: 'Wash plates a third faster.', cost: 150 },
  { id: 'knife', name: 'Sharp knife', text: 'Chop and bread a third faster.', cost: 180 },
  { id: 'shoes', name: 'Comfy trainers', text: 'Every chef walks a little faster.', cost: 220 },
  { id: 'oven', name: 'Extra cooker', text: 'One more toaster, grill or fryer on the back wall.', cost: 300 },
];

/**
 * Kitchen layouts. All share the 14 x 8 room; only the counters move. Each job has its own kitchen;
 * the other Sub-Lime layouts are previews in Developer mode until they are added (inGame).
 */
export type Layout = LevelDef & { inGame: boolean; job: string };
export const LAYOUTS: Layout[] = [
  { ...(sublime as unknown as LevelDef), inGame: true, job: 'sublime' },
  { ...(line as unknown as LevelDef), inGame: false, job: 'sublime' },
  { ...(deli as unknown as LevelDef), inGame: false, job: 'sublime' },
  { ...(twin as unknown as LevelDef), inGame: false, job: 'sublime' },
  { ...(rocket as unknown as LevelDef), inGame: true, job: 'rocket' },
  { ...(hen as unknown as LevelDef), inGame: true, job: 'hen' },
];
export let LEVEL: LevelDef = LAYOUTS[0];
/** switch the kitchen layout used by the next new Game */
export function setLayout(id: string) { LEVEL = LAYOUTS.find(l => l.id === id) ?? LAYOUTS[0]; }
/** switch job: its shifts, challenges and kitchen */
export function setRestaurant(id: string) {
  JOB = RESTAURANTS.find(r => r.id === id) ?? RESTAURANTS[0];
  SHIFTS = JOB.shifts; CHALLENGES = JOB.challenges;
  setLayout(JOB.layout);
}
export const jobOf = (layoutId: string) => RESTAURANTS.find(r => r.id === (LAYOUTS.find(l => l.id === layoutId)?.job ?? 'sublime'))!;
export const GW = LAYOUTS[0].grid[0].length;
export const GD = LAYOUTS[0].grid.length;
/** World position of a tile's centre. */
export const tileX = (c: number) => c - GW / 2 + 0.5;
export const tileZ = (r: number) => r - GD / 2 + 0.5;
export const toCol = (x: number) => Math.floor(x + GW / 2);
export const toRow = (z: number) => Math.floor(z + GD / 2);

/** legend values: counter, floor, crate:<kind>, board[:flour], oven[:grill|fryer|shake], serve[:hatch], ... */
export function parseTile(ch: string, legend = LEVEL.legend): { type: TileType; kind?: Kind; variant: Variant } {
  const v = legend[ch] ?? 'counter';
  if (v.startsWith('crate:')) return { type: 'crate', kind: v.slice(6) as Kind, variant: '' };
  const [type, variant] = v.split(':') as [TileType, Variant | undefined];
  const dflt: Variant = type === 'board' ? 'knife' : type === 'oven' ? 'toaster' : '';
  return { type, variant: variant ?? dflt };
}
