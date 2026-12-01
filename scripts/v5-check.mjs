// Screenshots of the v0.5 gameplay: perfect-toast window, stock tags, the van and its box, a regular,
// the pause challenges, the shop and the results with badges.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'shots';
const W = +(process.argv[3] || 1280), Hh = +(process.argv[4] || 720);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: Hh }, deviceScaleFactor: 1, hasTouch: !!process.env.TOUCH });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(pathToFileURL(process.cwd() + '/dist/index.html').href);
await page.waitForFunction(() => window.__ou && window.__ou.mode === 'title', null, { timeout: 60000 });
const log = [];
await page.evaluate(() => { const s = window.__ou.save; s.jar = 400; s.hearts = [3, 1, 4, 2]; window.__ou.botShift(2, 1); window.__ou.fast(3.3); window.__ou.fast(40); });
// a roll in the golden window, the rolls crate down to 2 and the tomato crate empty, the van on its way
log.push(await page.evaluate(() => {
  const g = window.__ou.game;
  const ov = g.tiles.filter(t => t.type === 'oven');
  ov[0].item = { t: 'ing', kind: 'roll', state: 'cooked' }; ov[0].work = 3.6;
  for (const t of g.tiles) if (t.type === 'crate') t.stock = t.kind === 'roll' ? 2 : t.kind === 'tomato' ? 0 : t.stock;
  return 'perfectNow ' + g.perfectNow(ov[0]);
}));
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/v5_1_toast_stock.png` });
await page.evaluate(() => { const g = window.__ou.game; g.deliveries.length = 0; g.deliveries.push({ kind: 'tomato', t: 3.3, warned: false }); });
await page.evaluate(() => window.__ou.fast(3.0));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v5_2_van.png` });
log.push(await page.evaluate(() => { const g = window.__ou.game; const d = g.tiles.find(t => t.type === 'door'); return 'door ' + JSON.stringify(d.item) + ' events ok'; }));
// a regular at the counter
await page.evaluate(() => { const g = window.__ou.game; g.spawnTicket = g.spawnTicket; for (let i = 0; i < 30; i++) { const t = g.tickets.find(t => t.regular >= 0); if (t) break; g['spawnTicket'](); } });
await page.evaluate(() => window.__ou.fast(2.5));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v5_3_regular.png` });
await page.evaluate(() => window.__ou.pause());
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v5_4_pause.png` });
await page.evaluate(() => { window.__ou.game.challengeDone[0] = true; window.__ou.showResults(); });
await page.waitForTimeout(3500);
await page.screenshot({ path: `${out}/v5_5_results.png` });
await page.evaluate(() => { const s = window.__ou.save; window.__ou.showMenu(); });
await page.evaluate(() => document.querySelector('[data-i="1"]').click());
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('[data-i="0"]').click());
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v5_6_shop.png` });
await page.evaluate(() => window.__ou.showShifts());
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v5_7_shifts.png` });
log.push(await page.evaluate(() => JSON.stringify({ jar: window.__ou.save.jar, up: window.__ou.save.upgrades, badges: window.__ou.save.badges[2], hearts: window.__ou.save.hearts })));
console.log(log.join('\n'));
console.log(errors.join('\n') || 'no errors');
await browser.close();
