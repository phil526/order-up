# ORDER UP!

A co-op cooking game for young chefs. Work your way up from Sub-Lime Sandwich Co. to Rocket Burger Drive-Thru and Henrietta's Fried Chicken.

**Play it:** https://phil526.github.io/order-up/

The playable page is `docs/index.html`, a single file built with `npm run build` (copy `dist/index.html` to `docs/`).
It works with a keyboard, a touch screen, or a controller, including in Edge on Xbox.

Difficulty (main menu): **Easy** has patient customers, fewer orders and no fires; **Normal** is the game as designed; **Hard** has impatient customers, more orders, faster burning and fires from the first shift, and pays 25% more into the tip jar. The numbers live in `LEVELS` in `src/sim.ts`.

**Level select** (main menu) jumps straight to any shift of any restaurant, locked or not. Coins, stars and badges count as normal; visiting a restaurant you have not been hired at does not change your job.

**First-shift tutorial** (`src/tutorial.ts`): on Sub-Lime's Opening Day a new solo player is walked through one sub step by step (a card says what to do next, a gold arrow points at the station). The clock and the customer wait until that order is served; Skip tutorial ends it, and How to play > Play the tutorial runs it again.

**Touch controls** (main menu and pause): Tap to move (the default), Joystick or D-pad (tap a station to go and use it, tap the floor to walk there; same driver as the PC mouse). Phones and tablets held upright get a "turn it sideways" card and the shift pauses; Android also locks sideways after the first tap (iPhone and iPad Safari do not let a page turn the screen).

## Building

```
npm install
npm run build          # writes dist/index.html
cp dist/index.html docs/index.html
```

The art pipeline uses Blender from `.venv` (`tools/blender/*.py`) and helpers in `tools/art/`.

Nine playable chefs (Sam boy and girl, Jo, Theo, Priya, Kenji, Alex, Mei, Arjun): turnaround sheets in `art/turn/`, rigged models in `art/gen3d/`, combined by `tools/blender/chef3d.py` into `assets/models/chef3d.glb`. `tools/art/glb_squeeze.py` stores skinned positions as 16-bit numbers and pictures as WebP so the single-file page stays under 16 MB.

## Sounds
Music and most sound effects were generated with Higgsfield on 5 Dec 2026 for a cozy, cute feel: four music loops (ElevenLabs Music v2.5; menu and one per restaurant) in `public/music/`, fetched beside the page, and 30 effects (Mirelo text-to-audio) built into `src/audio/recorded.ts`. Prompts, takes and cut points are in `tools/audio/sounds.json`; `python3 tools/audio/build.py [effects|music]` rebuilds them from `art/audio/raw/`, and `tools/audio/loopfind.py` finds whole-bar loop points. If the music files are missing the game falls back to its made-up tune. The menu tick and chime are still made in code (src/audio/chimes.ts). Serving coins, buying, missed orders, challenge done, the last 30 seconds, wrong dish, swap, HELP!, pause/unpause and a new job use "Cute & Cozy - UI SFX (Free Sample Pack)" by **Case Portman Audio** (https://caseportman.itch.io/cute-cozy-ui-sfx-free-sample-pack), royalty-free with credit required. They are trimmed, levelled mono mp3s built into src/audio/cozy.ts. The original WAVs are not in this repository and must not be shared as separate files.
