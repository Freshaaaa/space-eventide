// evt-play.mjs — play EVENTIDE v2 blind, like a player, and report what
// happened. Uses the __eventide hook to read state (no word/planet list),
// drives with keyboard only: T nav lock, W thrust, E scan, G investigate.
// Usage: node evt-play.mjs  (serves on :8080 first)
import puppeteer from '/home/hatch/workspace/metamask/automation/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const URL = 'http://localhost:8080/game/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
function say(m) { log.push(m); console.log(m); }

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
say('GAME START — mode=' + await page.evaluate(() => window.__eventide.mode));

// Helpers: read state, steer toward a bearing, hold a key.
const st = () => page.evaluate(() => ({
  mode: window.__eventide.mode,
  fuel: window.__eventide.fuel, hull: window.__eventide.hull,
  speed: window.__eventide.speed, clock: window.__eventide.clock,
  score: window.__eventide.score, surveyed: window.__eventide.surveyed,
  res: window.__eventide.res, target: window.__eventide.target,
  anomalies: window.__eventide.anomalies,
  anomaliesFound: window.__eventide.anomaliesFound,
  flare: window.__eventide.flare, navLock: window.__eventide.navLock,
  returnHome: window.__eventide.returnHome, returnTimer: window.__eventide.returnTimer,
  home: window.__eventide.home, homeBonus: window.__eventide.homeBonus,
  pos: window.__eventide.pos, heading: window.__eventide.heading,
}));
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
// Steer toward a bearing: press A or D briefly, then re-check.
async function steerTo(bearing) {
  const s = await st();
  const d = angDiff(bearing, s.heading);
  if (Math.abs(d) < 0.08) return true;
  await page.keyboard.down(d > 0 ? 'KeyA' : 'KeyD');
  await sleep(120);
  await page.keyboard.up(d > 0 ? 'KeyA' : 'KeyD');
  return false;
}

const t0 = Date.now();
let flareSeen = false, flareSurvived = false, lastFlare = 'idle';
let anomalySeen = 0, anomalyGot = 0;
let W = false;
async function holdW(on) { if (on && !W) { await page.keyboard.down('KeyW'); W = true; } if (!on && W) { await page.keyboard.up('KeyW'); W = false; } }
let E = false;
async function holdE(on) { if (on && !E) { await page.keyboard.down('KeyE'); E = true; } if (!on && E) { await page.keyboard.up('KeyE'); E = false; } }

// Engage nav lock once, then let it steer while we hold W.
await page.keyboard.press('KeyT');
await sleep(300);
say('NAV LOCK: ' + (await st()).navLock);

let surveyedSeen = 0;
let done = false;
while (Date.now() - t0 < 600000) {
  const s = await st();
  if (s.mode === 'won' || s.mode === 'lost') { done = true; break; }
  if (s.mode !== 'playing') { await sleep(300); continue; }
  // Flare tracking.
  if (s.flare.phase !== lastFlare) {
    say(`FLARE: ${lastFlare} -> ${s.flare.phase} (hull ${s.hull.toFixed(0)}, t=${s.clock.toFixed(0)}s)`);
    if (s.flare.phase === 'warn') flareSeen = true;
    if (s.flare.phase === 'idle' && lastFlare === 'active') flareSurvived = true;
    lastFlare = s.flare.phase;
  }
  // Anomaly tracking.
  if (s.anomalies.length > anomalySeen) {
    anomalySeen = s.anomalies.length;
    const a = s.anomalies[0];
    say(`ANOMALY: ${a.name} spawned, ${a.dist.toFixed(0)} units away, ttl ${a.ttl.toFixed(0)}s`);
  }
  if (s.anomaliesFound > anomalyGot) {
    anomalyGot = s.anomaliesFound;
    say(`ANOMALY: investigated! total found=${anomalyGot}, score=${s.score}`);
  }
  // Survey tracking (only when the count actually rises).
  if (s.surveyed > surveyedSeen) {
    surveyedSeen = s.surveyed;
    say(`SURVEY: ${s.surveyed}/5 done, score=${s.score}, t=${s.clock.toFixed(0)}s, fuel=${s.fuel.toFixed(0)}`);
  }
  // Return-home leg: steer to the station bearing and thrust.
  if (s.returnHome) {
    const d = angDiff(s.home.bearing, s.heading);
    if (Math.abs(d) > 0.08) {
      await holdW(false); await holdE(false);
      await steerTo(s.home.bearing);
    } else {
      await holdW(true);
    }
    if (s.home.dist < 20) say(`HOMING: ${s.home.dist.toFixed(0)} units from the Gate, bonus timer ${s.returnTimer.toFixed(0)}s`);
    await sleep(150);
    continue;
  }
  // Near an unsurveyed planet: hold E to scan.
  const t = s.target;
  if (t && t.kind === 'planet' && t.survey < 100 && t.dist < 60) {
    await holdW(false);
    await holdE(true);
    // Keep the ship near the planet while scanning (brake a little).
    if (s.speed > 4) { await page.keyboard.down('KeyS'); await sleep(200); await page.keyboard.up('KeyS'); }
    await sleep(200);
    continue;
  }
  await holdE(false);
  // Anomaly close: press G.
  if (s.anomalies.length > 0 && s.anomalies[0].dist < 12) {
    await page.keyboard.press('KeyG');
    await sleep(300);
    continue;
  }
  // Anomaly detour: one is up, we are not near a planet to scan, it
  // still has time left, and no flare is coming — steer to its bearing.
  // During a flare warning the priority is cover, not the detour.
  const an = s.anomalies[0];
  const nearPlanet = t && t.kind === 'planet' && t.survey < 100 && t.dist < 80;
  const flareComing = s.flare.phase === 'warn' || s.flare.phase === 'active';
  if (an && an.ttl > 15 && !nearPlanet && !flareComing) {
    const d = angDiff(an.bearing, s.heading);
    if (Math.abs(d) > 0.08) {
      await holdW(false); await holdE(false);
      await steerTo(an.bearing);
    } else {
      await holdW(true);
    }
    await sleep(150);
    continue;
  }
  // Otherwise: nav lock on (re-engage if lost) and thrust.
  if (!s.navLock) { await page.keyboard.press('KeyT'); await sleep(200); }
  await holdW(true);
  await sleep(200);
}
await holdW(false); await holdE(false);
const fin = await st();
say(`\nFINAL: mode=${fin.mode} score=${fin.score} surveyed=${fin.surveyed}/5 anomalies=${fin.anomaliesFound} homeBonus=${fin.homeBonus} hull=${fin.hull.toFixed(0)} fuel=${fin.fuel.toFixed(0)} clock=${fin.clock.toFixed(0)}s`);
say(`flare seen=${flareSeen} survived=${flareSurvived} | errors=${errors.length} ${errors.join(' | ')}`);
say(`resources: ferrum=${fin.res.ferrum} biomass=${fin.res.biomass} ice=${fin.res.ice} helium=${fin.res.helium} aetherium=${fin.res.aetherium}`);
await browser.close();
