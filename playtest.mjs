// playtest.mjs — drives EVENTIDE like a player and checks it plays.
// Run: node playtest.mjs  (serves the game on :8080 first)
// Checks: loads clean, title -> start, thrust moves the ship and burns
// fuel, turning changes heading, brake slows it, the HUD and log update,
// and the scan prompt appears near a world. Exits non-zero on any failure.

import puppeteer from '/home/hatch/workspace/metamask/automation/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const URL = 'http://localhost:8080/game/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

const browser = await puppeteer.launch({
  executablePath: '/home/hatch/workspace/chrome/opt/google/chrome/chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,720'],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForSelector('#app canvas', { timeout: 20000 });
await sleep(2500);

// 1. Loads, title screen visible, no JS errors.
const titleVisible = await page.evaluate(() => !document.getElementById('title-screen').classList.contains('hidden'));
check('title screen shows', titleVisible);
check('no JS errors on load', errors.length === 0, errors.join(' | '));

// 2. Start the game with Enter.
await page.keyboard.press('Enter');
await sleep(500);
const mode = await page.evaluate(() => window.__eventide.mode);
check('Enter starts the game', mode === 'playing', `mode=${mode}`);

// 3. Baseline state.
const before = await page.evaluate(() => ({
  fuel: window.__eventide.fuel, speed: window.__eventide.speed,
  x: window.__eventide.pos.x, z: window.__eventide.pos.z,
  clock: window.__eventide.clock,
}));
check('starts with full fuel', before.fuel >= 99.5, `fuel=${before.fuel.toFixed(1)}`);
check('starts at rest', before.speed < 0.5, `speed=${before.speed.toFixed(2)}`);

// Headless renders slowly (software GL), so game time runs slower than
// wall time: wait for game-time conditions, never for fixed wall sleeps.
async function waitFor(fn, arg, timeoutMs = 30000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await page.evaluate(fn, arg);
    if (v) return v;
    await sleep(300);
  }
  throw new Error(`timeout waiting for ${label}`);
}

// 4. Thrust: hold W until the ship is fast, fuel has burned and it moved.
await page.keyboard.down('KeyW');
const afterThrust = await waitFor(() => {
  const e = window.__eventide;
  return e.speed > 5 && e.fuel < 97 && e.clock > 3
    ? { fuel: e.fuel, speed: e.speed, x: e.pos.x, z: e.pos.z, clock: e.clock }
    : null;
}, undefined, 60000, 'thrust to build speed and burn fuel');
await page.keyboard.up('KeyW');
check('thrust builds speed', afterThrust.speed > 5, `speed=${afterThrust.speed.toFixed(1)} m/s`);
check('thrust burns fuel', afterThrust.fuel < before.fuel - 2, `fuel ${before.fuel.toFixed(1)} -> ${afterThrust.fuel.toFixed(1)}`);
const moved = Math.hypot(afterThrust.x - before.x, afterThrust.z - before.z);
check('ship actually moves', moved > 10, `moved ${moved.toFixed(1)} units`);
check('mission clock advances', afterThrust.clock > before.clock + 3, `clock ${afterThrust.clock.toFixed(1)}s`);

// 5. Turning changes heading.
const h0 = await page.evaluate(() => window.__eventide.heading);
await page.keyboard.down('KeyA');
const h1 = await waitFor((h0) => {
  const h = window.__eventide.heading;
  return Math.abs(h - h0) > 0.5 ? h : null;
}, h0, 30000, 'heading to change');
await page.keyboard.up('KeyA');
check('turning changes heading', Math.abs(h1 - h0) > 0.5, `heading ${h0.toFixed(2)} -> ${h1.toFixed(2)}`);

// 6. Brake slows the ship.
const s0 = await page.evaluate(() => window.__eventide.speed);
await page.keyboard.down('KeyS');
const s1 = await waitFor((s0) => {
  const s = window.__eventide.speed;
  return s < s0 * 0.5 ? s : null;
}, s0, 30000, 'brake to slow the ship');
await page.keyboard.up('KeyS');
check('brake slows the ship', s1 < s0 * 0.5, `speed ${s0.toFixed(1)} -> ${s1.toFixed(1)}`);

// 7. HUD reflects the state.
const hud = await page.evaluate(() => ({
  speed: document.getElementById('speed-text').textContent,
  fuel: document.getElementById('fuel-text').textContent,
  clock: document.getElementById('clock-text').textContent,
  target: document.getElementById('target-name').textContent,
  logLines: document.getElementById('log-list').children.length,
}));
check('HUD speed text live', /m\/s/.test(hud.speed), hud.speed);
check('HUD fuel text live', /\/ 100/.test(hud.fuel), hud.fuel);
check('HUD clock live', /^T\+\d\d:\d\d$/.test(hud.clock), hud.clock);
check('HUD target named', hud.target.length > 0, hud.target);
check('log has entries', hud.logLines >= 2, `${hud.logLines} lines`);

// 8. Minimap is drawn (non-blank).
const mapNonBlank = await page.evaluate(() => {
  const cv = document.getElementById('minimap');
  const g = cv.getContext('2d');
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  let lit = 0;
  for (let i = 0; i < d.length; i += 400) if (d[i] + d[i + 1] + d[i + 2] > 30) lit++;
  return lit > 50;
});
check('minimap draws the system', mapNonBlank);

// 9. Scan prompt appears near a world (shot 3 stages it; here we verify the
//    prompt element can show by loading the staged frame and reading it).
const page2 = await browser.newPage();
await page2.goto(URL + '?shot=3', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page2.waitForSelector('#app canvas', { timeout: 20000 });
await sleep(2500);
const scan = await page2.evaluate(() => ({
  prompt: document.getElementById('prompt').textContent,
  target: document.getElementById('target-name').textContent,
  hint: document.getElementById('target-hint').textContent,
}));
check('scan prompt shows near a world', /scan/i.test(scan.prompt), `"${scan.prompt}"`);
check('target is Tempest at 62% survey', /Tempest/.test(scan.target) && /62%/.test(scan.hint), `${scan.target} — ${scan.hint}`);

// 10. v2: nav lock (T) engages and steers the ship by itself.
await page2.close();
await page.bringToFront();
await page.keyboard.press('KeyT');
await sleep(400);
const lockName = await page.evaluate(() => window.__eventide.navLock);
check('nav lock (T) engages', typeof lockName === 'string' && lockName.length > 0, `lock=${lockName}`);
const hLock0 = await page.evaluate(() => window.__eventide.heading);
const hLock1 = await waitFor((h0) => {
  const h = window.__eventide.heading;
  return Math.abs(h - h0) > 0.3 ? h : null;
}, hLock0, 30000, 'nav lock to steer the ship');
check('nav lock steers the ship', Math.abs(hLock1 - hLock0) > 0.3, `heading ${hLock0.toFixed(2)} -> ${hLock1.toFixed(2)}`);
// Steering by hand releases the lock.
await page.keyboard.down('KeyA');
await sleep(600);
await page.keyboard.up('KeyA');
const lockAfter = await page.evaluate(() => window.__eventide.navLock);
check('manual steering releases nav lock', lockAfter === null, `lock=${lockAfter}`);

// 11. v2: an anomaly spawns (first at ~18 s game time) and shows in the HUD.
const an = await waitFor(() => {
  const a = window.__eventide.anomalies;
  return a.length > 0 ? a[0] : null;
}, undefined, 120000, 'an anomaly to spawn');
check('anomaly spawns', !!an && !!an.name && an.ttl > 0, an ? `${an.name} ttl=${an.ttl.toFixed(0)}s dist=${an.dist.toFixed(0)}` : 'none');
const anLine = await page.evaluate(() => {
  const el = document.getElementById('anomaly-line');
  return { display: el.style.display, text: el.textContent };
});
check('anomaly HUD line shows', anLine.display === 'block' && /◆/.test(anLine.text), `"${anLine.text.slice(0, 60)}"`);

// 12. v2: solar flare is idle at start and the flare glow exists (off).
const flare = await page.evaluate(() => window.__eventide.flare);
check('solar flare idle at start', flare.phase === 'idle', `phase=${flare.phase}`);
const hudEls = await page.evaluate(() => ['anomaly-line', 'home-line', 'flare-line'].every((id) => !!document.getElementById(id)));
check('v2 HUD lines exist', hudEls);

// 13. No JS errors across the whole session.
check('no JS errors during play', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(failures === 0 ? '\nPLAYTEST: ALL PASS' : `\nPLAYTEST: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
