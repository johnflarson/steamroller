// Plays the finished build (dist/) in a real browser engine, framed the way the site frames it.
// Usage: node tests/browser/play.mjs [folder for screenshots]
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const dist = new URL('../../dist/', import.meta.url).pathname;
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const BASE = '/games/steamroller/';
const host = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Host</title>
<style>body{margin:0;background:#001D20}header{height:56px}iframe{display:block;width:100%;border:0;height:calc(100dvh - 56px)}</style>
<header></header><iframe title="Steamroller" src="${BASE}"></iframe>`;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(host);
  const file = normalize(path.replace(BASE, '/')).replace(/\/$/, '/index.html');
  try {
    const body = await readFile(join(dist, file));
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const problems = [];

async function open(name, width, height, { touch = false, calm = true, speed = 12, seed = 1 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1,
    reducedMotion: calm ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const fail = (what) => problems.push(`${name}: ${what}`);
  page.on('pageerror', (e) => fail(`error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && fail(`console: ${m.text()}`));
  page.on('requestfailed', (r) => fail(`request failed: ${r.url()}`));
  // Same dice every run, and shorter waits so a whole game takes seconds.
  await page.addInitScript(({ speed, seed }) => {
    let s = seed;
    Math.random = () => ((s = (s * 48271) % 2147483647) / 2147483647);
    const later = window.setTimeout.bind(window);
    window.setTimeout = (f, ms = 0, ...a) => later(f, ms / speed, ...a);
  }, { speed, seed });
  await page.goto(url);
  const frame = page.frames()[1] ?? (await page.waitForEvent('frameattached'));
  await frame.waitForSelector('#setup .seat');
  await frame.evaluate(() => document.fonts.ready);
  const shot = (step) => shots && page.screenshot({ path: join(shots, `${name}-${step}.png`) });
  const check = async (step, { scroll = false } = {}) => {
    const r = await frame.evaluate(() => {
      const root = document.documentElement;
      const out = [];
      const seen = [...document.querySelectorAll('button, input, h1, p, .lane, #board')].filter((e) => !e.closest('.sr, dialog:not([open])') && e.getClientRects().length && !e.matches('.sr'));
      for (const e of seen) {
        const b = e.getBoundingClientRect();
        if (b.left < -0.5 || b.right > innerWidth + 0.5) out.push(`${e.id || e.className || e.tagName} runs off the side`);
        if (e.matches('button:not(.cell), input') && (b.height < 43.5 || b.width < 43.5)) out.push(`${e.id || e.textContent.trim()} is only ${b.width.toFixed(0)}x${b.height.toFixed(0)}`);
        if (e.matches('#headline .rest') === false && e.matches('#drum-text, .rest') && e.scrollWidth > e.clientWidth) out.push(`${e.id} text is cut off`);
      }
      const hint = document.querySelector('#hint');
      if (hint.getClientRects().length && hint.scrollWidth > hint.clientWidth) out.push(`hint cut off: ${hint.textContent}`);
      const rest = document.querySelector('#headline .rest');
      if (rest?.getClientRects().length && rest.getBoundingClientRect().right > document.querySelector('#quit').getBoundingClientRect().left + 1) out.push(`headline too long: ${rest.parentElement.textContent}`);
      for (const e of document.querySelectorAll('#headline .nm, .who')) if (e.getClientRects().length && e.textContent.length <= 8 && e.scrollWidth > e.clientWidth) out.push(`name cut off: ${e.textContent} in ${e.className}`);
      const board = document.querySelector('#board'), drum = document.querySelector('#drum');
      if (board.getClientRects().length) {
        const a = board.getBoundingClientRect(), d = drum.getBoundingClientRect();
        if (a.left < d.right && d.left < a.right && a.top < d.bottom && d.top < a.bottom) out.push('board and Roll button overlap');
      }
      return { out, tall: root.scrollHeight - innerHeight, wide: root.scrollWidth - innerWidth };
    });
    for (const o of new Set(r.out)) fail(`${step}: ${o}`);
    if (r.wide > 0) fail(`${step}: scrolls sideways by ${r.wide}px`);
    if (!scroll && r.tall > 0) fail(`${step}: scrolls down by ${r.tall}px`);
  };
  const audit = async (step) => {
    await frame.addScriptTag({ path: axe }).catch(async () => frame.evaluate(await readFile(axe, 'utf8')));
    const found = await frame.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target + ' ' + (n.any[0]?.message ?? '')).join(' | ')}`));
    for (const v of found) fail(`${step}: accessibility ${v}`);
  };
  return { page, frame, shot, check, audit, fail, press: (l) => (touch ? l.tap() : l.click()), close: () => context.close() };
}

const drum = '#drum:not([disabled])';
/** Waits until the game needs the person: to roll, to press Next, or because it's over. */
const turn = (f) => f.waitForSelector(drum).then(() => f.getAttribute('#drum', 'data-mode'));

async function wholeGame(name, w, h, opts, setup) {
  const g = await open(name, w, h, opts);
  const { frame: f } = g;
  await g.check('start screen', { scroll: h < 560 });
  await g.audit('start screen');
  await g.shot('1-start');
  await setup?.(g);
  await g.press(f.locator('.setup .start'));
  let rolls = 0, scored = 0, mode;
  while ((mode = await turn(f)) !== 'again') {
    if (mode === 'next') {
      await g.check('scored');
      if (!scored++) await g.shot('4-scored');
      await g.press(f.locator(drum));
      continue;
    }
    if (rolls === 0) { await g.check('ready'); await g.shot('2-ready'); }
    await g.press(f.locator(drum));
    await f.waitForSelector('.cell.open');
    const state = await f.evaluate(() => ({
      die: document.querySelector('#drum-text').textContent.match(/\d/)[0],
      open: [...document.querySelectorAll('.cell.open')].map((c) => c.textContent),
      missed: [...document.querySelectorAll('.cell:not(.open):not(.owned):not(.used)')].map((c) => c.textContent),
    }));
    if (state.open.some((n) => n !== state.die)) g.fail('a claimable cell shows the wrong number');
    if (state.missed.includes(state.die)) g.fail('a free matching cell is not claimable');
    if (rolls === 0) {
      await g.audit('rolled');
      // Forced: Playwright won't touch aria-disabled cells, but a player's finger can.
      await f.locator('.cell.dim').first()[opts.touch ? 'tap' : 'click']({ force: true });
      const hint = await f.textContent('#hint');
      if (!/^That’s a \d\. Claim any \d\.$/.test(hint)) g.fail(`wrong tap says: ${hint}`);
    }
    await g.check(`claim ${rolls + 1}`);
    if (rolls === 5) await g.shot('3-claim');
    // Prefer a cell that touches one already held, so the person scores too.
    const pick = await f.evaluate(() => {
      const n = Number(getComputedStyle(document.querySelector('#board')).getPropertyValue('--n'));
      const mine = [...document.querySelectorAll('.cell.owned.rose')].map((c) => +c.dataset.i);
      const near = (a, b) => Math.max(Math.abs(((a / n) | 0) - ((b / n) | 0)), Math.abs((a % n) - (b % n))) === 1;
      const open = [...document.querySelectorAll('.cell.open')].map((c) => +c.dataset.i);
      return open.sort((a, b) => mine.filter((m) => near(m, b)).length - mine.filter((m) => near(m, a)).length)[0];
    });
    await g.press(f.locator(`.cell[data-i="${pick}"]`));
    if (++rolls > 80) { g.fail('no end after 80 rolls'); break; }
  }
  const end = await f.textContent('#say');
  if (!/win|tie/.test(end)) g.fail(`ending says: ${end}`);
  await g.check('over');
  await g.audit('over');
  await g.shot('5-over');
  await g.press(f.locator(drum));
  await turn(f);
  // The starting player moves round, so computers may have taken a cell each already.
  if (await f.locator('.cell.owned, .paved').count() >= (await f.locator('.lane').count())) g.fail('play again kept old cells');
  console.log(`${name}: ${rolls} rolls by people, ${scored} scores, "${end}"`);
  await g.close();
}

const players = (n, ...people) => async ({ frame: f, press }) => {
  await press(f.locator(`[data-count="${n}"]`));
  for (let i = 0; i < n; i++) await press(f.locator(`[data-seat="${i}"][data-kind="${people.includes(i) ? 'person' : 'computer'}"]`));
};

async function keyboardOnly() {
  const g = await open('keyboard', 1280, 800, { seed: 5 });
  const { page, frame: f } = g;
  await f.focus('#name-0');
  await page.keyboard.press('Enter');
  for (let k = 0; k < 4; k++) {
    const mode = await turn(f);
    await f.waitForFunction(() => document.activeElement?.id === 'drum', null, { timeout: 2000 }).catch(() => (k ? g.fail('focus is not on the Roll button') : f.focus('#drum')));
    await page.keyboard.press('Enter');
    if (mode !== 'roll') continue;
    await f.waitForSelector('.cell.open');
    const ok = await f.waitForFunction(() => document.activeElement?.matches('.cell.open'), null, { timeout: 2000 }).catch(() => null);
    if (!ok) g.fail('focus does not move to a claimable cell');
    const before = await f.evaluate(() => document.activeElement.dataset.i);
    await page.keyboard.press(Number(before) % 10 === 9 ? 'ArrowLeft' : 'ArrowRight');
    if ((await f.evaluate(() => document.activeElement.dataset.i)) === before) g.fail('arrow keys do not move');
    if (k === 1) await g.shot('claim');
    await f.focus('.cell.open');
    await page.keyboard.press('Space');
  }
  // Leaving a running game asks first.
  await turn(f);
  await f.focus('#quit');
  await page.keyboard.press('Enter');
  if (!(await f.evaluate(() => document.querySelector('#leave').open))) g.fail('no question before leaving');
  await g.audit('dialog');
  await g.shot('leave');
  await page.keyboard.press('Escape');
  if (await f.evaluate(() => document.querySelector('#game').hidden)) g.fail('Escape left the game');
  await f.focus('#quit');
  await page.keyboard.press('Enter');
  await f.click('#leave .start');
  if (await f.evaluate(() => document.querySelector('#setup').hidden)) g.fail('New game did not go to the start screen');
  console.log('keyboard: done');
  await g.close();
}

/** Full-speed animation: the die tumbles, the roller paves the line and nothing is left behind. */
async function withMotion() {
  const g = await open('motion', 1280, 800, { calm: false, speed: 1.6, seed: 11 });
  const { frame: f, page } = g;
  await players(2)(g);
  await f.click('.setup .start');
  await f.waitForSelector('.die.tumbling');
  await f.waitForSelector('.roller', { timeout: 60000 });
  await g.shot('paving');
  await f.waitForSelector('.roller', { state: 'detached' });
  if (!(await f.locator('.paved').count())) g.fail('no bar after paving');
  console.log('motion: done');
  await g.close();
}

/** Normal speed with every animation: how long one person waits while three computers play. */
async function pace() {
  const g = await open('pace', 390, 664, { touch: true, calm: false, speed: 1, seed: 31 });
  const { frame: f } = g;
  await players(4, 0)(g);
  await f.tap('.setup .start');
  const waits = [];
  while (waits.length < 6) {
    const mode = await f.waitForSelector(drum, { timeout: 25000 }).then(() => f.getAttribute('#drum', 'data-mode'));
    if (mode === 'again') break;
    if (mode === 'roll') {
      await f.tap(drum);
      await f.waitForSelector('.cell.open');
      await f.locator('.cell.open').first().tap();
      // A scored line shows Next after the roller has passed.
      await f.waitForFunction(() => /Next|is up/.test(document.querySelector('#drum-text').textContent));
      if ((await f.getAttribute('#drum', 'data-mode')) === 'next') await f.tap(drum);
    }
    const from = Date.now();
    await f.waitForSelector('#drum:not([disabled])', { timeout: 25000 });
    waits.push((Date.now() - from) / 1000);
    await g.check(`after wait ${waits.length}`);
  }
  console.log(`pace: waits for three computers, in seconds: ${waits.map((w) => w.toFixed(1)).join(', ')}`);
  if (Math.max(...waits) > 16) g.fail('a person waits more than 16 seconds');
  await g.close();
}

/** Turning the phone mid-game keeps the same board. */
async function turnedPhone() {
  const g = await open('turned', 390, 664, { touch: true, seed: 3 });
  const { frame: f, page } = g;
  await f.tap('.setup .start');
  await turn(f);
  const read = () => f.evaluate(() => [...document.querySelectorAll('.cell')].map((c) => c.textContent).join(''));
  const before = await read();
  await page.setViewportSize({ width: 844, height: 390 });
  await f.waitForSelector('[data-mode=wide]');
  if ((await read()) !== before) g.fail('turning the phone changed the board');
  await g.check('sideways');
  await g.shot('sideways');
  console.log('turned: done');
  await g.close();
}

const runs = {
  desktop: [1440, 900, { seed: 21 }],
  'desktop-4': [1280, 800, { seed: 22 }, players(4, 0, 2)],
  phone: [390, 664, { touch: true, seed: 23 }],
  'phone-4': [390, 844, { touch: true, seed: 24 }, players(4, 0, 1)],
  'small-phone': [360, 616, { touch: true, seed: 25 }, players(3, 0)],
  'short-phone': [375, 553, { touch: true, seed: 26 }],
  sideways: [844, 390, { touch: true, seed: 27 }, players(4, 0)],
  tablet: [768, 1024, { touch: true, seed: 28 }],
  laptop: [1280, 656, { seed: 29 }, players(2, 0, 1)],
  keyboard: keyboardOnly,
  motion: withMotion,
  turned: turnedPhone,
  pace,
};
// Three at a time: each is its own browser context. ONLY=phone,motion runs just those.
const only = process.env.ONLY?.split(',');
const queue = Object.entries(runs).filter(([name]) => !only || only.includes(name));
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let next; (next = queue.shift()); ) {
    const [name, run] = next;
    await (Array.isArray(run) ? wholeGame(name, ...run) : run()).catch((e) => problems.push(`${name}: ${String(e.message).split('\n').slice(0, 8).join(' ')}`));
  }
}));
await browser.close();
server.close();
console.log(problems.length ? `\n${problems.length} problems:\n- ${[...new Set(problems)].join('\n- ')}` : '\nNo problems.');
process.exitCode = problems.length ? 1 : 0;
