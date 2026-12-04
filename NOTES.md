# EVENTIDE — Deep Space Survey — Notes

A Three.js space exploration game for the make.fun "Best Space Exploration
Game" competition ($175, closes 7 Dec 2026 12:00 UTC).

## The game

Pilot the survey vessel Eventide in the Kestrel system. Scan five worlds to
100%, mine the asteroid belt, and refuel at Kestrel Gate station. Fuel and
time turn every route into a decision: scanning burns fuel, boosting burns
more, and the emergency reserve only trickles back to 10, so a bad route can
strand you far from the station. Score = survey points + resource value −
time penalty. Win by surveying all five worlds; lose by hull 0.

- Ember (rocky, Ferrum) · Verdant (ocean, Biomass) · Glacier (ice, Water
  ice — its sample also refuels +24) · Tempest (gas giant, Helium-3) ·
  Hollow (dark anomaly, Aetherium).
- Kestrel Gate station refuels +14/s and repairs +6/s within 16 units.
- Collisions bounce and damage the hull above a speed threshold.
- All art is procedural: canvas textures (mulberry32-seeded), no fetched
  assets, no network at runtime. Three.js r170 is vendored
  (`game/vendor/three.module.min.js`, listed as vendored in the dossier).

## Controls

W/↑ thrust · S/↓ brake · A/D or ←/→ turn · Shift boost · E hold to scan ·
F mine · P pause · M enlarge minimap · H help · U mute · Enter start/restart.
Mouse drag orbits the camera, wheel zooms.

## Files

- `game/index.html` — page, HUD DOM, overlays, import map.
- `game/style.css` — dark glass HUD, gold accents.
- `game/main.js` — bootstrap, loop, input, scan/mine/station/collision,
  cinematic `?shot=1..4` staging, `window.__eventide` read-only hook.
- `game/system.js` — worlds, sun, station, asteroid belt (InstancedMesh),
  orbit motion.
- `game/ship.js` — the Eventide mesh, thrust/turn/brake, banking, flames,
  work light.
- `game/hud.js` — resource bars, survey bar, flight readout, log, target,
  prompt, banner, minimap.
- `game/audio.js` — WebAudio synth (engine hum, scan/discovery/mine/click/
  alarm), mute toggle.
- `game/textures.js` — canvas-procedural textures (starfield, rocky, ocean,
  ice, gas, dark, glow).
- `main.ts` — hand-in: copies game/ + screenshots/ to /output, writes
  dossier.json via the kit's vendor/makefun-game.ts (unchanged).
- `serve.ts` — local static server for development (`node serve.ts`).
- `playtest.mjs` — automated playtest (puppeteer-core): 20 checks, all pass.
  Thrust 26 m/s, fuel 100 → 96.9, ship moved 70 units, brake 26 → 12.4,
  heading 2.81 → 3.40, scan prompt + Tempest 62% verified.

## Screenshots (screenshots/, cover first)

1. `01-cover-verdant.jpg` — Eventide closing on Verdant, blue ocean world.
2. `02-belt-mining.jpg` — mining a belt rock, "Press F to mine".
3. `03-tempest-scan.jpg` — scanning Tempest, banded giant + rings, 62%.
4. `04-kestrel-gate.jpg` — docked at Kestrel Gate station, Ember beyond.

All are real renders of the game's own code (staged via `?shot=`), 1280×720
JPEG, ≤ 256 KiB each.

## Known quirks (fixed during development)

- The sun's glow sprite washed out any frame near the station: glow cut
  from 220 → 52 and the station is parked at its orbit in buildSystem
  (setupShot used to read it at (0,0,0) — the sun — before the first tick).
- Cinematic mode poses the ship manually each frame; flyShip is skipped
  there, so without it the ship sat at the origin inside the sun.
- Tempest's bands were too pale to read; band contrast raised and dark
  seams added.
- Headless playtest runs at low FPS (software GL), so the test waits for
  game-time conditions, not wall-clock sleeps.
