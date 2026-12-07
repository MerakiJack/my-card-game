// End-to-end smoke test: plays the real build by taps/clicks at a phone and a laptop viewport.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const PORT = 4173, URL = `http://localhost:${PORT}/`;
const SHOTS = 'tests/e2e/shots';
mkdirSync(SHOTS, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitServer() { for (let i = 0; i < 60; i++) { try { const r = await fetch(URL); if (r.ok) return; } catch {} await sleep(250); } throw new Error('preview server did not start'); }

const fail = (m) => { throw new Error(m); };

async function run(name, viewport, touch) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const tap = async (sel) => { const l = page.locator(sel).first(); await l.waitFor({ state: 'visible', timeout: 8000 }); if (touch) await l.tap(); else await l.click(); };
  const has = async (sel) => (await page.locator(sel).count()) > 0;
  const shot = async (n) => {
    await page.screenshot({ path: `${SHOTS}/${name}-${n}.png` });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) fail(`${name}/${n}: horizontal scroll (${over}px)`);
  };
  const checkTargets = async () => {
    const small = await page.evaluate(() => [...document.querySelectorAll('[data-end],[data-skill],[data-menu],.minion,.hand-slot,.champ')]
      .map((e) => { const r = e.getBoundingClientRect(); return { c: e.className, w: Math.round(r.width), h: Math.round(r.height) }; }).filter((r) => r.w < 44 || r.h < 44));
    if (small.length) fail(`${name}: tap targets under 44px: ${JSON.stringify(small.slice(0, 3))}`);
  };

  /** Plays the current battle with a simple bot using only taps. Returns 'win' | 'lose' | 'paused'. */
  async function playBattle(stopAfter = Infinity) {
    let acted = 0, skip = new Set(), skillTried = false, idle = 0;
    for (let step = 0; step < 3000; step++) {
      if (await has('[data-result]')) return await page.locator('[data-result]').getAttribute('data-result');
      if (await has('[data-keep]')) { await tap('[data-keep]'); continue; }
      if (!(await has('[data-end]:not([disabled])'))) { await sleep(60); if (++idle > 300) { await page.screenshot({ path: `${SHOTS}/${name}-stall.png` }); fail(name + ': battle stalled ' + JSON.stringify(errors)); } continue; }
      idle = 0;
      if (acted >= stopAfter) return 'paused';
      if (await has('[data-play]')) { await tap('[data-play]'); acted++; continue; }
      if (await has('.sel-bar')) {
        const t = (await has('[data-ent="2"].targetable')) ? '[data-ent="2"].targetable' : (await has('.board.enemy .targetable')) ? '.board.enemy .targetable' : (await has('.targetable')) ? '.targetable' : null;
        if (t) { await tap(t); acted++; continue; }
        const selIdx = await page.locator('.hand-slot.selected').first().getAttribute('data-hand').catch(() => null);
        if (selIdx != null) skip.add(selIdx);
        await tap('[data-cancel]'); continue;
      }
      const cards = await page.locator('.hand-slot.playable').evaluateAll((els) => els.map((e) => e.getAttribute('data-hand')));
      const pick = cards.find((c) => !skip.has(c));
      if (pick != null) { await tap(`[data-hand="${pick}"]`); continue; }
      if (await has('.board.mine .minion.ready')) { await tap('.board.mine .minion.ready'); continue; }
      if (!skillTried && (await has('[data-skill].ready'))) { skillTried = true; await tap('[data-skill]'); continue; }
      await tap('[data-end]'); skip = new Set(); skillTried = false; acted++;
    }
    fail(name + ': battle did not finish');
  }

  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('[data-champion]');
  await shot('01-start');
  await tap('[data-champion="emberkin"]');
  await tap('[data-begin]');
  await page.waitForSelector('[data-tile="Story"]');
  // speed up animations for the test; also proves the save survives a reload
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('wov.save')); s.settings.reducedMotion = true; localStorage.setItem('wov.save', JSON.stringify(s)); });
  await page.reload();
  await page.waitForSelector('[data-tile="Story"]');
  await shot('02-home');

  // --- tutorial battle, with a reload in the middle ---
  let result = null;
  for (let attempt = 0; attempt < 3 && result !== 'win'; attempt++) {
    await tap('[data-tile="Story"]');
    await page.waitForSelector('[data-node="1"]');
    if (attempt === 0) await shot('03-campaign');
    await tap('[data-node="1"]');
    await tap('[data-dialogue]'); await tap('[data-dialogue]');
    if (attempt === 0) await shot('04-encounter');
    await tap('[data-fight]');
    await page.waitForSelector('.battle');
    if (attempt === 0) {
      if (!(await has('[data-tip]'))) fail(name + ': tutorial tip missing');
      await playBattle(4);
      await shot('05-battle');
      await checkTargets();
      await sleep(400); // let the debounced save land
      await page.reload();
      await page.waitForSelector('.battle'); // a reload on the battle screen drops straight back into the fight
      await page.goto(URL + '#/home'); await page.reload();
      await page.waitForSelector('[data-resume]');
      await shot('06-resume');
      await tap('[data-resume]');
      await page.waitForSelector('.battle');
    }
    result = await playBattle();
    await shot('07-result-' + attempt);
    await tap('[data-continue]');
    await tap('[data-back]');
    await page.waitForSelector('[data-tile="Story"]');
  }
  if (result !== 'win') fail(name + ': could not win the tutorial in 3 attempts');
  const gold = +(await page.locator('[data-gold]').first().innerText()).trim();
  if (gold !== 140) fail(`${name}: expected 140 gold after tutorial, got ${gold}`);

  // --- open a pack ---
  await tap('[data-tile="Shop"]');
  await tap('[data-buy]');
  await page.waitForSelector('[data-pack-card]');
  await tap('[data-pack-card="0"]');
  await tap('[data-reveal-all]');
  await sleep(500);
  await shot('08-pack');
  await tap('[data-pack-done]');
  if (+(await page.locator('[data-gold]').first().innerText()).trim() !== 40) fail(name + ': pack did not cost 100 gold');
  await tap('[data-back]');

  // --- build and save a deck ---
  await tap('[data-tile="Decks"]');
  await tap('[data-copy]');
  await page.waitForSelector('[data-deck-count]');
  await tap('text=Deck list');
  await tap('.deck-line');
  if ((await page.locator('[data-deck-count]').innerText()).trim() !== '23/24') fail(name + ': removing a card failed');
  await tap('text=Cards');
  await page.locator('.pool-card .card:not(.dim)').first().waitFor();
  await tap('.pool-card .card:not(.dim)');
  if ((await page.locator('[data-deck-count]').innerText()).trim() !== '24/24') fail(name + ': adding a card failed');
  await shot('09-builder');
  await tap('[data-deck-done]');
  await sleep(400);
  await page.reload();
  await page.waitForSelector('[data-edit]');
  await shot('10-decks');
  await tap('[data-back]');

  // --- other screens ---
  await tap('[data-tile="Collection"]'); await page.waitForSelector('.card-grid .card'); await shot('11-collection');
  await tap('.card-grid .card'); await page.waitForSelector('.modal.detail'); await shot('12-card-detail'); await tap('.modal .btn:last-child'); await tap('[data-back]');
  await tap('[data-tile="Quests"]'); await page.waitForSelector('.quest'); await shot('13-quests'); await tap('[data-back]');
  await tap('[data-tile="Challenges"]'); await shot('14-challenges');
  await tap('[data-tile="Trials"]'); await tap('[data-trial="1"]'); await page.waitForSelector('.battle'); await shot('15-trial');
  // solve trial 1 by hand: both small minions into the Guard, then the giant goes face
  const mine = page.locator('.board.mine .minion');
  for (const i of [0, 1]) { await (touch ? mine.nth(i).tap() : mine.nth(i).click()); await tap('.board.enemy .targetable'); await page.waitForSelector('[data-end]:not([disabled])'); }
  await page.locator('.board.mine .minion.ready').first().waitFor();
  await tap('.board.mine .minion.ready'); await tap('[data-ent="2"].targetable');
  await page.waitForSelector('[data-result="win"]');
  await shot('16-trial-solved');
  await tap('[data-continue]');
  await tap('[data-back]');
  await tap('[data-tile="Gauntlet"]'); await tap('[data-champion="tideborn"]'); await page.waitForSelector('[data-offer]'); await shot('17-draft');
  for (let i = 0; i < 12; i++) { await tap('[data-offer="0"]'); await sleep(30); }
  await page.waitForSelector('[data-run]'); await shot('18-gauntlet');
  await tap('[data-back]');
  await tap('[data-tile="Daily"]'); await page.waitForSelector('[data-fight]'); await shot('19-daily'); await tap('[data-back]'); await tap('[data-back]');
  await tap('[data-tile="Settings"]'); await shot('20-settings');
  await tap('[data-export]'); await page.waitForSelector('textarea'); await tap('.modal .btn:last-child');

  if (errors.length) fail(`${name}: console errors: ${errors.slice(0, 3).join(' | ')}`);
  await browser.close();
  console.log(`e2e ${name}: ok`);
}

let code = 0;
try {
  await waitServer();
  await run('phone', { width: 390, height: 844 }, true);
  await run('laptop', { width: 1366, height: 768 }, false);
} catch (e) { console.error(String(e && e.stack || e)); code = 1; }
server.kill();
process.exit(code);
