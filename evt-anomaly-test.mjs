// evt-anomaly-test.mjs — verify the anomaly investigate (G) works.
// Start the game, wait for an anomaly, steer to its bearing, press G
// when close, and confirm +60 score and a resource sample.
// Usage: node evt-anomaly-test.mjs  (serves on :8080 first)
import puppeteer from '/home/hatch/workspace/metamask/automation/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const URL = 'http://localhost:8080/game/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
await page.keyboard.press('Enter');
await sleep(500);

const st = () => page.evaluate(() => ({
  mode: window.__eventide.mode,
  score: window.__eventide.score,
  anomalies: window.__eventide.anomalies,
  anomaliesFound: window.__eventide.anomaliesFound,
  res: window.__eventide.res,
  heading: window.__eventide.heading,
  speed: window.__eventide.speed,
  clock: window.__eventide.clock,
}));
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Wait for an anomaly (first spawns ~18 s game time).
console.log('waiting for an anomaly…');
let an = null;
const t0 = Date.now();
while (Date.now() - t0 < 300000) {
  const s = await st();
  if (s.anomalies.length > 0) { an = s.anomalies[0]; break; }
  await sleep(500);
}
if (!an) { console.log('FAIL — no anomaly spawned in 5 min'); await browser.close(); process.exit(1); }
console.log(`anomaly: ${an.name}, dist ${an.dist.toFixed(0)}, ttl ${an.ttl.toFixed(0)}s`);
const scoreBefore = (await st()).score;
const resBefore = (await st()).res;

// Steer to its bearing and thrust; press G when within 12.
let W = false;
const t1 = Date.now();
let investigated = false;
while (Date.now() - t1 < 300000) {
  const s = await st();
  if (s.mode !== 'playing') break;
  if (s.anomaliesFound > 0) { investigated = true; break; }
  if (s.anomalies.length === 0) { console.log('anomaly faded before we reached it'); break; }
  const a = s.anomalies[0];
  if (a.dist < 12) {
    if (W) { await page.keyboard.up('KeyW'); W = false; }
    await page.keyboard.press('KeyG');
    await sleep(400);
    continue;
  }
  const d = angDiff(a.bearing, s.heading);
  if (Math.abs(d) > 0.08) {
    if (W) { await page.keyboard.up('KeyW'); W = false; }
    await page.keyboard.down(d > 0 ? 'KeyA' : 'KeyD');
    await sleep(120);
    await page.keyboard.up(d > 0 ? 'KeyA' : 'KeyD');
  } else if (!W) {
    await page.keyboard.down('KeyW'); W = true;
  }
  await sleep(150);
}
if (W) await page.keyboard.up('KeyW');
const fin = await st();
const scoreGain = fin.score - scoreBefore;
console.log(`investigated=${investigated} found=${fin.anomaliesFound} score +${scoreGain} (was ${scoreBefore}, now ${fin.score})`);
console.log(`res: ferrum ${resBefore.ferrum}->${fin.res.ferrum}, ice ${resBefore.ice}->${fin.res.ice}, aetherium ${resBefore.aetherium}->${fin.res.aetherium}`);
console.log(`errors=${errors.length} ${errors.join(' | ')}`);
const ok = investigated && scoreGain === 60;
console.log(ok ? 'ANOMALY INVESTIGATE: PASS' : 'ANOMALY INVESTIGATE: FAIL');
await browser.close();
process.exit(ok ? 0 : 1);
