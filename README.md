# ORDER UP!

A co-op cooking game for young chefs. Work your way up from Sub-Lime Sandwich Co. to Rocket Burger Drive-Thru and Henrietta's Fried Chicken.

**Play it:** https://phil526.github.io/order-up/

The playable page is `docs/index.html`, a single file built with `npm run build` (copy `dist/index.html` to `docs/`).
It works with a keyboard, a touch screen, or a controller, including in Edge on Xbox.

## Building

```
npm install
npm run build          # writes dist/index.html
cp dist/index.html docs/index.html
```

The art pipeline uses Blender from `.venv` (`tools/blender/*.py`) and helpers in `tools/art/`.

Nine playable chefs (Sam boy and girl, Jo, Theo, Priya, Kenji, Alex, Mei, Arjun): turnaround sheets in `art/turn/`, rigged models in `art/gen3d/`, combined by `tools/blender/chef3d.py` into `assets/models/chef3d.glb`. `tools/art/glb_squeeze.py` stores skinned positions as 16-bit numbers and pictures as WebP so the single-file page stays under 16 MB.

## Sounds
Most sound effects are made in code (src/audio/audio.ts). Serving coins, buying, missed orders, challenge done, the last 30 seconds, wrong dish, swap, HELP!, pause/unpause and a new job use "Cute & Cozy - UI SFX (Free Sample Pack)" by **Case Portman Audio** (https://caseportman.itch.io/cute-cozy-ui-sfx-free-sample-pack), royalty-free with credit required. They are trimmed, levelled mono mp3s built into src/audio/cozy.ts. The original WAVs are not in this repository and must not be shared as separate files.
