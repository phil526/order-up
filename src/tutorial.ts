// The first-shift tutorial (Philip, 5 Dec 2026: "the first level, do a tooltip and a mini tutorial how to make the
// sandwiches"). While it runs the clock and the customer wait (Game.tutorial); a speech bubble points at the
// station to use next, worked out afresh every frame from what is on the counters and in the chef's hands, so it
// keeps up whatever order the player does things in (and whatever the helper chefs do).
import { KINDS, plateKey, type Kind } from './level';
import type { Chef, Game, Plate, Tile } from './sim';

/** title: the order being made (the card's heading); text: the one thing to do next */
export interface TutStep { title: string; text: string; tile: Tile | null }

const NAME: Partial<Record<Kind, string>> = { roll: 'a roll', ham: 'some ham', cheese: 'the cheese', lettuce: 'a lettuce', tomato: 'a tomato' };
const nameOf = (k: Kind) => NAME[k] ?? KINDS[k].name;

/** The next thing to do for the first open order, and the station it happens at. btn: the action button's name. */
export function tutorialStep(g: Game, ch: Chef, btn: string): TutStep | null {
  const tk = g.openTickets().find(t => !t.car && !t.rider);
  if (!tk) return { title: "LET'S MAKE A SUB!", text: 'Here comes your first customer...', tile: null };
  const want = tk.recipe.items;
  const dist = (t: Tile) => Math.hypot(t.x - ch.x, t.z - ch.z);
  const nearest = (list: Tile[]) => list.sort((a, b) => dist(a) - dist(b))[0] ?? null;
  const fits = (p: Plate) => p.items.every(k => want.includes(k));
  const done = (p: Plate) => p.items.length === want.length && fits(p);
  const ready = (t: Tile, k: Kind) => t.item?.t === 'ing' && t.item.kind === k && plateKey(k, t.item.state) === k;
  const counter = (t: Tile) => t.type === 'counter' || t.type === 'board';
  // the plate being built: in the chef's hands, or the fullest suitable plate on a counter
  const held = ch.hold;
  const plates = g.tiles.filter(t => counter(t) && t.item?.t === 'plate' && fits(t.item));
  const platedAt = nearest(plates.filter(t => (t.item as Plate).items.length === Math.max(...plates.map(p => (p.item as Plate).items.length))));
  const plate: Plate | null = held?.t === 'plate' && fits(held) ? held : (platedAt?.item as Plate | undefined) ?? null;
  const serveAt = nearest(g.tiles.filter(t => t.type === 'serve' && t.variant !== 'hatch' && t.variant !== 'pickup'));
  const title = `${tk.recipe.name.toUpperCase()}: ${want.map(k => KINDS[k].name).join(' + ').toUpperCase()}`;
  const step = (text: string, tile: Tile | null): TutStep => ({ title, text, tile });

  if (held?.t === 'plate') {
    if (done(held)) return step(`All done: take the plate to the counter and press ${btn} to SERVE it.`, serveAt);
    const missing = want.filter(k => !held.items.includes(k));
    const at = nearest(g.tiles.filter(t => missing.some(k => ready(t, k))));
    if (at) return step(`Walk the plate over to the ${KINDS[(at.item as { kind: Kind }).kind].name} and press ${btn} to ADD it.`, at);
    return step(`Put the plate down on a counter with ${btn} while you get the rest.`, nearest(g.tiles.filter(t => t.type === 'counter' && !t.item)));
  }
  if (held?.t === 'ing') {
    const k = held.kind, key = plateKey(k, held.state);
    if (!want.includes(k)) return step(`This order doesn't need ${nameOf(k)}. Drop it in the bin with ${btn}.`, nearest(g.tiles.filter(t => t.type === 'bin')));
    if (key) {
      const target = platedAt ?? nearest(g.tiles.filter(t => t.type === 'rack' && t.plates > 0));
      return step(`Now put ${nameOf(k)} on the plate: walk to it and press ${btn}.`, target);
    }
    if (KINDS[k].prep) return step(`${nameOf(k)[0].toUpperCase() + nameOf(k).slice(1)} needs slicing first. Put it on a chopping board with ${btn}.`, nearest(g.tiles.filter(t => t.type === 'board' && t.variant === KINDS[k].prep && !t.item)));
    return null;
  }
  if (held) return null;
  // hands free
  if (plate && done(plate) && platedAt) return step(`It's ready! Pick up the plate with ${btn}.`, platedAt);
  const missing = want.filter(k => !plate?.items.includes(k));
  const onBoard = nearest(g.tiles.filter(t => g.choppable(t) && t.item?.t === 'ing' && missing.includes(t.item.kind)));
  if (onBoard) return step(`HOLD ${btn} at the board to chop until the bar fills up.`, onBoard);
  const lying = nearest(g.tiles.filter(t => t.type !== 'crate' && missing.some(k => ready(t, k))));
  if (lying) return step(`Pick up ${nameOf((lying.item as { kind: Kind }).kind)} with ${btn}.`, lying);
  const k = missing[0];
  if (!k) return null;
  const crate = nearest(g.tiles.filter(t => t.type === 'crate' && t.kind === k));
  return step(`Go to the ${KINDS[k].name} crate and press ${btn} to take ${nameOf(k)}.`, crate);
}

