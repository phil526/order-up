// Plays through the menus and a few seconds of a shift with a pretend Xbox controller, at TV size with ?xbox.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'shots';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(() => {
  const pad = { index: 0, id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })), timestamp: 0 };
  window.__pad = pad;
  navigator.getGamepads = () => [pad, null, null, null];
});
await page.goto(pathToFileURL(process.cwd() + '/dist/index.html').href + '?xbox');
await page.waitForFunction(() => window.__ou && window.__ou.mode === 'title', null, { timeout: 60000 });
await page.waitForTimeout(800);
const press = async (b, ms = 300) => { await page.evaluate(b => { window.__pad.buttons[b].pressed = true; window.__pad.buttons[b].value = 1; }, b); await page.waitForTimeout(ms); await page.evaluate(b => { window.__pad.buttons[b].pressed = false; window.__pad.buttons[b].value = 0; }, b); await page.waitForTimeout(250); };
const mode = () => page.evaluate(() => window.__ou.mode);
await page.screenshot({ path: `${out}/tv_1_title.png` });
const log = [];
await press(0); log.push(await mode());          // title -> menu
await press(0); log.push(await mode());          // Start -> join
await page.screenshot({ path: `${out}/tv_2_join.png` });
await press(0); log.push(await mode());          // Pick a shift -> shifts
await press(0); log.push(await mode());          // shift 1 -> intro
await press(0); log.push(await mode());          // Let's cook -> countdown
console.log(log.join(' | '));
await page.waitForFunction(() => window.__ou.mode === 'play', null, { timeout: 180000 });
log.push(await mode());
const before = await page.evaluate(() => { const c = window.__ou.game.chefs[0]; return [c.x, c.z]; });
await page.evaluate(() => { window.__pad.axes[0] = 1; });
await page.waitForTimeout(1200);
await page.evaluate(() => { window.__pad.axes[0] = 0; });
const after = await page.evaluate(() => { const c = window.__ou.game.chefs[0]; return [c.x, c.z]; });
log.push('moved ' + (after[0] - before[0]).toFixed(2));
await press(1); log.push('after B: ' + await mode());   // B is dash in play, must not pause or leave
await press(9); log.push('after Menu: ' + await mode());
await page.screenshot({ path: `${out}/tv_3_pause.png` });
await press(1); log.push('after B in pause: ' + await mode());
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/tv_4_play.png` });
console.log(log.join(' | '));
console.log(errors.join('\n') || 'no errors', 'url', page.url().slice(-10));
await browser.close();
