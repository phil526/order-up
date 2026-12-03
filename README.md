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

The game loads the **packed** models in `assets/models/packed/` (about 60% smaller: meshoptimizer geometry compression and WebP pictures). After Blender writes a model to `assets/models/`, run `scripts/pack-models.sh assets/models assets/models/packed` so the game picks it up.
