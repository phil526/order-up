// Screenshots the solo/co-op choice, developer mode and each layout preview.
// node scripts/dev-check.mjs [outdir] [width] [height]   (TOUCH=1 for a touch screen)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { pathToFileURL } from 'url';
import fs from 'fs';
const out = process.argv[2] || 'shots', W = +(process.argv[3] || 1280), H = +(process.argv[4] || 720);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const touch = !!process.env.TOUCH;
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(pathToFileURL(process.cwd() + '/dist/index.html').href);
await page.waitForFunction(() => window.__ou && window.__ou.mode === 'title', null, { timeout: 60000 });
const tag = `${W}x${H}${touch ? 't' : ''}`;
const key = async (k, wait = 500) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };
await key('Space', 1500);
await page.screenshot({ path: `${out}/${tag}_d1_menu.png` });
await key('Space');
await page.screenshot({ path: `${out}/${tag}_d2_howplay.png` });
await key('Escape');
for (let i = 0; i < 6; i++) await key('ArrowDown', 150);
await key('Space', 800);
await page.screenshot({ path: `${out}/${tag}_d3_dev.png` });
for (let l = 0; l < 4; l++) {
  await key('Space', 2500);
  await page.screenshot({ path: `${out}/${tag}_d4_layout${l}.png` });
  await key('Space', 3500);
  await page.screenshot({ path: `${out}/${tag}_d5_watch${l}.png` });
  await key('Escape', 400); await key('Escape', 400);
  await key('ArrowRight', 200);
}
console.log(tag, 'mode', await page.evaluate(() => window.__ou.mode), errors.length ? errors.join('\n') : 'no errors');
await browser.close();
