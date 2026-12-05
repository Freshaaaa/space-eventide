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
- **v2: anomalies** (derelict / comet / signal, +60 + sample, press G),
  **nav lock (T)** to the nearest unsurveyed world, **solar flares** (shelter
  or burn), and a **bring-it-home** finale (+200 + 2/s left). Max speed 38,
  boost 2.4×. Nebula sky, dust field, engine trail.
- All art is procedural: canvas textures (mulberry32-seeded), no fetched
  assets, no network at runtime. Three.js r170 is vendored
  (`game/vendor/three.module.min.js`, listed as vendored in the dossier).

## v2 rebuild (5 Des, after R1: rank 8655/8971, 30.68% — gap to top 50 huge)

R1 showed the v1 loop was too slow and too repetitive: fly → hold E → repeat
5×, long empty transits, no surprises, instant win on the 5th survey. v2
rebuilds the loop around three new systems:

- **Anomalies (the second mechanic)** — every ~30 s one spawns: a derelict
  freighter, an ice comet, or a mystery signal. Fly within 12 units and press
  G: +60 points + a resource sample. Each lives ~40 s, so a detour is a
  decision. Shown in the HUD line, the target box, and as a gold diamond on
  the minimap.
- **Nav lock (T) + faster flight** — T locks the helm onto the nearest
  unsurveyed world; the ship steers itself, the pilot only works the
  throttle. Steering by hand releases it. Max speed 26 → 38, thrust 14 → 20,
  boost 1.8× → 2.4×. Transit stops being dead time.
- **Solar flare** — every ~45 s the sun throws a flare: 8 s warning, then
  10 s of radiation that burns 3 hull/s in open space. Shelter behind a
  world (radius + 30) or at Kestrel Gate. The flare is the clock that keeps
  a survey run honest.
- **Bring it home** — the 5th survey no longer ends the mission. It starts
  a 75 s homecoming countdown: dock at Kestrel Gate to finish, +200 plus
  2/second left (100 if late). The mission has a climax now.
- **Visual density** — three nebula washes (violet/teal/ember) so the sky
  is never just black, ~900 dust motes (speed becomes visible), and an
  engine trail behind the ship. Shot 2 stages a derelict in the belt.

## Controls

W/↑ thrust · S/↓ brake · A/D or ←/→ turn · Shift boost · E hold to scan ·
F mine · **T nav lock** · **G investigate anomaly** · P pause · M enlarge
minimap · H help · U mute · Enter start/restart. Mouse drag orbits the
camera, wheel zooms.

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
- `playtest.mjs` — automated playtest (puppeteer-core): 27 checks, all pass
  (v2: nav lock engages + steers + releases on manual steer, anomaly spawns
  + HUD line, flare idle at start, v2 HUD lines exist). Thrust 38 m/s,
  fuel 100 → 97, ship moved 99.7 units, brake 38 → 18.1, heading 2.81 →
  3.38, scan prompt + Tempest 62% verified.
- `evt-play.mjs` — blind full-game play (nav lock, scan all 5, anomalies,
  flare, return home). Run after the automated playtest.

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
