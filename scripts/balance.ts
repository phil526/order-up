// Plays every shift with bots (1 to 3 cooks) and prints the coins, to set the star targets.
import { Game } from '../src/sim';
import { Bot, Helper } from '../src/bot';
import { SHIFTS, setLayout, setRestaurant } from '../src/level';
if (process.env.JOB) setRestaurant(process.env.JOB);
if (process.env.LAYOUT) setLayout(process.env.LAYOUT);

const players = +(process.argv[2] ?? 1);
for (let s = 0; s < SHIFTS.length; s++) {
  for (const seed of [1, 2, 3]) {
    const g = new Game(s, players, seed);
    g.started = true;
    if (players === 1 && !process.env.NOHELP) { const hp = new Helper(); g.helper = (gg, ch, dt) => hp.thinkFor(gg, ch, dt); }
    const bots = g.chefs.filter(c => c.player >= 0).map(c => new Bot(c.id));
    const dt = 1 / 60;
    let stuck = 0, lastDoing = '';
    const counts: Record<string, number> = {};
    while (!g.over) {
      const inputs = bots.map(b => b.think(g, dt));
      g.step(dt, inputs);
      for (const e of g.events) counts[e.e] = (counts[e.e] ?? 0) + 1;
      g.events.length = 0;
      if (bots[0].doing === lastDoing) stuck += dt; else { stuck = 0; lastDoing = bots[0].doing; }
      if (stuck > 25) { console.log('  stuck on', lastDoing, 'at', g.time.toFixed(1)); stuck = -1e9; }
    }
    console.log(`shift ${s + 1} seed ${seed} players ${players}: coins ${g.coins} served ${g.served} missed ${g.missed} fires ${g.fires} stars ${g.starsFor()} targets ${SHIFTS[s].stars.join('/')}`, JSON.stringify({ wrong: counts.wrong ?? 0, nope: counts.nope ?? 0, burnt: counts.burnt ?? 0, restock: counts.restock ?? 0, empty: counts.empty ?? 0, perfect: counts.perfect ?? 0, regulars: g.regularsServed, badges: g.challengeDone.filter(Boolean).length }));
  }
}
