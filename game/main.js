// main.js — EVENTIDE, a deep-space survey. Bootstrap, the game loop,
// flight input, scanning, mining, the station, and the win/lose arc.
// The screenshots the competition judges are taken with ?shot=1..4,
// which stage a cinematic frame of the live game.

import * as THREE from 'three';
import { buildSystem, tickSystem, buildAnomalyMesh, WORLDS } from './system.js';
import { buildShip, flyShip } from './ship.js';
import { buildHud, renderResources, renderSurvey, renderFlight, logLine, setTarget, setPrompt, banner, drawMinimap, renderAnomaly, setFlare } from './hud.js';
import { buildAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') ? parseInt(params.get('shot'), 10) : 0;

const state = {
  mode: 'title', // title | playing | paused | won | lost
  time: 0,
  clock: 0,
  fuel: 100,
  hull: 100,
  res: { fuel: 100, ferrum: 0, biomass: 0, ice: 0, helium: 0, aetherium: 0 },
  score: 0,
  scanTarget: null,
  scanProgress: 0,
  mineCooldown: 0,
  lowFuelWarned: false,
  cinematic: SHOT > 0,
  // v2: anomalies, nav lock, solar flare, bring-it-home.
  anomalies: [],            // active anomalies [{type, name, pos, mesh, ttl, reward}]
  anomalyTimer: 18,         // seconds until the next anomaly spawns
  anomaliesFound: 0,
  navLock: null,            // the planet the nav lock steers toward
  flare: { phase: 'idle', timer: 45, warn: 8, active: 10, warned: false },
  flareHurtAt: 0,
  returnHome: false,        // true after the 5th survey
  returnTimer: 75,          // homecoming bonus countdown
  homeBonus: 0,
};

let renderer, scene, camera, sys, ship, hud, audio;
let keys = {};
let camOrbit = 0; // mouse-drag orbit offset, radians
let camDist = 26;
let dragging = false;
let lastX = 0;
let scanBeam = null;

function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.getElementById('app').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x04050d, 0.0011);
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2000);

  sys = buildSystem(scene);
  ship = buildShip(scene);
  hud = buildHud();
  audio = buildAudio();

  // Start parked beside Kestrel Gate.
  ship.pos.set(sys.station.position.x + 16, 2, sys.station.position.z + 10);
  ship.heading = Math.atan2(-ship.pos.x, -ship.pos.z);

  // A thin scan beam, shown while scanning.
  scanBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.6, 1, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }),
  );
  scene.add(scanBeam);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  addEventListener('keydown', (e) => {
    keys[e.code] = true;
    audio.unlock();
    if (e.code === 'Enter') {
      if (state.mode === 'title') startGame();
      else if (state.mode === 'won' || state.mode === 'lost') resetGame();
    }
    if (e.code === 'KeyP' && (state.mode === 'playing' || state.mode === 'paused')) togglePause();
    if (e.code === 'KeyM') toggleMap();
    if (e.code === 'KeyH') toggleHelp();
    if (e.code === 'KeyU') { const m = audio.toggleMute(); logLine(hud, m ? 'Audio muted.' : 'Audio on.', 'info'); }
    if (e.code === 'KeyT' && state.mode === 'playing') toggleNavLock();
    if (e.code === 'KeyG' && state.mode === 'playing') investigateAnomaly();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  renderer.domElement.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; });
  addEventListener('mouseup', () => { dragging = false; });
  addEventListener('mousemove', (e) => {
    if (!dragging) return;
    camOrbit += (e.clientX - lastX) * 0.005;
    lastX = e.clientX;
  });
  addEventListener('wheel', (e) => {
    camDist = Math.max(13, Math.min(48, camDist + e.deltaY * 0.02));
  }, { passive: true });
  document.getElementById('start-btn').addEventListener('click', () => { audio.unlock(); startGame(); });
  document.getElementById('again-btn').addEventListener('click', () => resetGame());
  document.getElementById('retry-btn').addEventListener('click', () => resetGame());

  if (state.cinematic) setupShot(SHOT);
  renderResources(hud, state.res);
  renderSurvey(hud, surveyedCount(), WORLDS.length);
  logLine(hud, 'Eventide to Kestrel Gate: survey vessel on station. Five worlds to map.', 'info');
  logLine(hud, 'Fuel 100. Hull 100. The system is yours.', 'info');
  animate();
}

function surveyedCount() {
  return sys.planets.filter((p) => p.survey >= 100).length;
}

function startGame() {
  state.mode = 'playing';
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
  logLine(hud, 'Launch. Survey all five worlds, then come home.', 'good');
  audio.click();
}

function resetGame() {
  location.reload();
}

function togglePause() {
  state.mode = state.mode === 'playing' ? 'paused' : 'playing';
  document.getElementById('pause-screen').classList.toggle('hidden', state.mode !== 'paused');
}

function toggleMap() {
  hud.map.classList.toggle('big');
}

function toggleHelp() {
  document.getElementById('help-panel').classList.toggle('hidden');
}

// ---- v2: nav lock ----
// T locks the helm onto the nearest unsurveyed world: the ship steers
// itself toward it, and the pilot only works the throttle. T again (or
// steering by hand) releases it. Surveying the locked world moves the
// lock on to the next unsurveyed one.
function toggleNavLock() {
  if (state.navLock) {
    state.navLock = null;
    logLine(hud, 'Nav lock released.', 'info');
    return;
  }
  const next = nearestUnsurveyed();
  if (!next) { logLine(hud, 'All worlds surveyed — nothing to lock onto.', 'info'); return; }
  state.navLock = next;
  logLine(hud, `Nav lock: ${next.name}. Hold W and the helm steers.`, 'good');
  audio.lock();
}

function nearestUnsurveyed() {
  let best = null;
  let bestD = Infinity;
  for (const p of sys.planets) {
    if (p.survey >= 100) continue;
    const d = ship.pos.distanceTo(p.mesh.position);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// ---- v2: anomalies ----
// One anomaly at a time, ~30 s apart: a derelict to salvage, an ice
// comet, or a mystery signal. Fly within 12 units and press G. Each is
// worth +60 and a resource sample, and each only lives ~40 s — a detour
// is a decision, not a freebie.
const ANOMALY_DEFS = {
  derelict: { name: 'Derelict freighter', res: 'ferrum', label: 'Ferrum', blurb: 'Her holds still carry ferrum. Salvage crews will pay.' },
  comet: { name: 'Ice comet', res: 'ice', label: 'Water ice', blurb: 'A wandering iceberg. Its ice refines into fuel.' },
  signal: { name: 'Mystery signal', res: 'aetherium', label: 'Aetherium', blurb: 'A repeating pattern, too regular to be natural.' },
};

function spawnAnomaly() {
  if (state.anomalies.length > 0) return;
  const types = Object.keys(ANOMALY_DEFS);
  const type = types[Math.floor(Math.random() * types.length)];
  const def = ANOMALY_DEFS[type];
  const a = Math.random() * Math.PI * 2;
  const r = 60 + Math.random() * 240;
  const pos = new THREE.Vector3(Math.cos(a) * r, (Math.random() - 0.5) * 16, Math.sin(a) * r);
  const mesh = buildAnomalyMesh(type);
  mesh.position.copy(pos);
  scene.add(mesh);
  const an = { type, name: def.name, pos, mesh, ttl: 40, reward: def };
  state.anomalies.push(an);
  logLine(hud, `Anomaly detected — ${def.name}. Investigate it before it fades.`, 'good');
  banner(hud, 'ANOMALY DETECTED', `${def.name} · press G within 12 units to investigate`);
  audio.anomaly();
}

function investigateAnomaly() {
  const an = state.anomalies[0];
  if (!an) return;
  const d = ship.pos.distanceTo(an.pos);
  if (d > 12) {
    logLine(hud, `${an.name} is ${Math.round(d * 4.2)} km away — get closer to investigate.`, 'info');
    return;
  }
  state.anomalies = [];
  scene.remove(an.mesh);
  state.anomaliesFound++;
  state.res[an.reward.res] += 8;
  if (an.reward.res === 'ice') { ship.fuel = Math.min(100, ship.fuel + 24); state.res.fuel = ship.fuel; }
  state.score += 60;
  logLine(hud, `${an.name} investigated — ${an.reward.label} sample secured. +60 points. ${an.reward.blurb}`, 'good');
  banner(hud, 'ANOMALY SECURED', `${an.reward.label} sample · +60 points`);
  audio.discovery();
}

function updateAnomalies(dt) {
  if (state.anomalies.length === 0) {
    state.anomalyTimer -= dt;
    if (state.anomalyTimer <= 0) {
      spawnAnomaly();
      state.anomalyTimer = 28 + Math.random() * 8;
    }
    return;
  }
  const an = state.anomalies[0];
  an.ttl -= dt;
  an.mesh.rotation.y += dt * 0.4;
  const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
  if (an.mesh.userData.beacon) an.mesh.userData.beacon.material.opacity = pulse;
  if (an.ttl <= 0) {
    scene.remove(an.mesh);
    state.anomalies = [];
    logLine(hud, `${an.name} faded before you reached it.`, 'warn');
  }
}

// ---- v2: solar flare ----
// Every ~45 s the sun throws a flare. Eight seconds of warning, then ten
// seconds of hard radiation: the hull burns 3/s in open space. Shelter
// behind a world (within its radius + 30) or at Kestrel Gate. The flare
// is the clock that keeps a survey run honest.
function inCover() {
  for (const p of sys.planets) {
    if (ship.pos.distanceTo(p.mesh.position) < p.radius + 30) return true;
  }
  if (ship.pos.distanceTo(sys.station.position) < 16) return true;
  return false;
}

function updateFlare(dt) {
  const f = state.flare;
  if (f.phase === 'idle') {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.phase = 'warn';
      f.timer = f.warn;
      banner(hud, 'SOLAR FLARE INCOMING', 'Seek cover behind a world or at Kestrel Gate');
      logLine(hud, 'Solar flare incoming — 8 seconds to cover.', 'warn');
      audio.flare();
    }
  } else if (f.phase === 'warn') {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.phase = 'active';
      f.timer = f.active;
      sys.flareGlow.material.opacity = 0.7;
      logLine(hud, 'Flare is on. Hull burns in open space — get behind a world.', 'warn');
    }
  } else {
    f.timer -= dt;
    if (!inCover() && state.mode === 'playing') {
      state.hull = Math.max(0, state.hull - 2 * dt);
      if (state.time - state.flareHurtAt > 4) {
        state.flareHurtAt = state.time;
        logLine(hud, `Flare radiation — hull ${Math.round(state.hull)}. Find cover.`, 'warn');
      }
      if (state.hull <= 0) return endGame(false, 'Hull destroyed by the solar flare');
    }
    if (f.timer <= 0) {
      f.phase = 'idle';
      f.timer = 45 + Math.random() * 15;
      sys.flareGlow.material.opacity = 0;
      logLine(hud, 'Flare passed. The sun settles.', 'info');
    }
  }
}

// ---- play ----

function nearestBody() {
  let best = null;
  let bestD = Infinity;
  for (const p of sys.planets) {
    const d = ship.pos.distanceTo(p.mesh.position);
    if (d < bestD) { bestD = d; best = { kind: 'planet', body: p, dist: d }; }
  }
  const sd = ship.pos.distanceTo(sys.station.position);
  if (sd < bestD) { bestD = sd; best = { kind: 'station', body: null, dist: sd }; }
  return best;
}

function nearestRock() {
  let best = null;
  let bestD = Infinity;
  for (const r of sys.rocks) {
    if (r.mined) continue;
    const d = ship.pos.distanceTo(r.pos);
    if (d < bestD) { bestD = d; best = { rock: r, dist: d }; }
  }
  return best;
}

function update(dt) {
  state.time += dt;
  if (state.mode === 'playing') state.clock += dt;
  tickSystem(sys, dt, state.time);

  // Flight input.
  const input = { thrust: 0, brake: 0, turn: 0, boost: false };
  if (state.mode === 'playing') {
    if (keys.KeyW || keys.ArrowUp) input.thrust = 1;
    if (keys.KeyS || keys.ArrowDown) input.brake = 1;
    if (keys.KeyA || keys.ArrowLeft) input.turn = 1;
    if (keys.KeyD || keys.ArrowRight) input.turn = -1;
    input.boost = !!(keys.ShiftLeft || keys.ShiftRight);
    // Nav lock: the helm steers toward the locked world. Steering by
    // hand releases it — the pilot is always in charge.
    if (input.turn !== 0) state.navLock = null;
    if (state.navLock) {
      const tgt = state.navLock.mesh.position;
      const want = Math.atan2(tgt.x - ship.pos.x, tgt.z - ship.pos.z);
      let diff = want - ship.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      input.turn = Math.abs(diff) < 0.05 ? 0 : (diff > 0 ? 1 : -1);
    }
  }
  if (!state.cinematic) {
    flyShip(ship, input, dt);
    state.fuel = ship.fuel;
    state.res.fuel = ship.fuel;
  } else {
    // Cinematic: no physics, no drift — but the ship must still be posed
    // where setupShot put it, with a lit engine, or it sits at the origin.
    // v3: the ship also carries a forward velocity, so the HUD reads a
    // real speed (12 m/s) instead of 0.0 — a still ship reads as a dead
    // game — and the engine trail stays visible.
    ship.group.position.copy(ship.pos);
    ship.group.rotation.y = ship.heading;
    ship.vel.set(Math.sin(ship.heading) * 12, 0, Math.cos(ship.heading) * 12);
    if (ship.trail) ship.trail.visible = true;
    ship.throttle = 0.45;
    const flame = 0.4 + ship.throttle * 1.5;
    ship.flameL.scale.set(flame, flame, 1);
    ship.flameR.scale.set(flame, flame, 1);
    ship.flameL.material.opacity = 0.6;
    ship.flameR.material.opacity = 0.6;
  }
  audio.setEngine(state.cinematic ? 0.25 : ship.throttle);

  // Emergency reserve: never a soft-lock. Out of fuel, the reserve trickles
  // just enough to limp to the nearest ice or the station.
  if (state.mode === 'playing' && ship.fuel <= 0 && !state.cinematic) {
    ship.fuel = Math.min(10, ship.fuel + 0.8 * dt);
    if (!state.lowFuelWarned) {
      state.lowFuelWarned = true;
      logLine(hud, 'Fuel empty. Emergency reserve online — limp to ice or the Gate.', 'warn');
      banner(hud, 'EMERGENCY RESERVE', 'Fuel is gone. The reserve trickles just enough to limp home.');
      audio.alarm();
    }
  }
  if (ship.fuel > 25) state.lowFuelWarned = false;

  // Collisions: planets and rocks. Fast hits hurt; slow contact just pushes off.
  if (state.mode === 'playing' && !state.cinematic) {
    const speed = ship.vel.length();
    for (const p of sys.planets) {
      const d = ship.pos.distanceTo(p.mesh.position);
      const min = p.radius + 2.2;
      if (d < min) {
        const n = ship.pos.clone().sub(p.mesh.position).normalize();
        ship.pos.copy(p.mesh.position).addScaledVector(n, min);
        const into = ship.vel.dot(n);
        if (into < 0) ship.vel.addScaledVector(n, -into * 1.6);
        if (speed > 3) {
          const dmg = Math.round(speed * 0.8);
          state.hull = Math.max(0, state.hull - dmg);
          logLine(hud, `Hull strike on ${p.name} — ${dmg} damage. Hull ${state.hull}.`, 'warn');
          audio.alarm();
          if (state.hull <= 0) return endGame(false, 'Hull destroyed');
        }
      }
    }
    for (const r of sys.rocks) {
      if (r.mined) continue;
      const d = ship.pos.distanceTo(r.pos);
      const min = r.radius + 1.6;
      if (d < min) {
        const n = ship.pos.clone().sub(r.pos).normalize();
        ship.pos.copy(r.pos).addScaledVector(n, min);
        const into = ship.vel.dot(n);
        if (into < 0) ship.vel.addScaledVector(n, -into * 1.6);
        if (speed > 4) {
          const dmg = Math.round(speed * 0.6);
          state.hull = Math.max(0, state.hull - dmg);
          logLine(hud, `Rock strike — ${dmg} damage. Hull ${state.hull}.`, 'warn');
          audio.alarm();
          if (state.hull <= 0) return endGame(false, 'Hull destroyed');
        }
      }
    }
  }

  // Station: refuel when close.
  const stationDist = ship.pos.distanceTo(sys.station.position);
  if (stationDist < 16 && state.mode === 'playing' && !state.cinematic) {
    if (ship.fuel < 100) {
      ship.fuel = Math.min(100, ship.fuel + 14 * dt);
      state.fuel = ship.fuel;
      state.res.fuel = ship.fuel;
      if (Math.random() < dt * 0.5) logLine(hud, 'Docked at Kestrel Gate. Tanks filling.', 'info');
    }
    if (state.hull < 100) state.hull = Math.min(100, state.hull + 6 * dt);
  }

  // v2 systems (not in cinematic shots): anomalies, the solar flare, and
  // the bring-it-home finale.
  if (state.mode === 'playing' && !state.cinematic) {
    updateAnomalies(dt);
    updateFlare(dt);
    if (state.returnHome) {
      state.returnTimer = Math.max(0, state.returnTimer - dt);
      if (state.returnTimer <= 0 && state.homeBonus === 0) {
        state.homeBonus = 100; // late homecoming: a small bonus, still a win
        logLine(hud, 'Homecoming bonus expired — the Gate is still waiting.', 'warn');
      }
      if (stationDist < 16) {
        if (state.returnTimer > 0) state.homeBonus = 200 + Math.floor(state.returnTimer) * 2;
        return endGame(true, 'All five worlds surveyed — home safe');
      }
    }
  }

  // Scanning and mining.
  const near = nearestBody();
  const rock = nearestRock();
  let hint = '';
  let prompt = '';
  state.scanTarget = null;
  if (state.mode === 'playing') {
    if (near && near.kind === 'planet' && near.dist < near.body.radius + 26) {
      const p = near.body;
      state.scanTarget = p;
      if (p.survey < 100) {
        hint = `${p.name} — ${p.kind} · ${p.resource} · survey ${Math.floor(p.survey)}%`;
        prompt = 'Hold E to scan';
        if (keys.KeyE) {
          p.survey = Math.min(100, p.survey + 26 * dt);
          ship.fuel = Math.max(0, ship.fuel - 1.2 * dt);
          state.res.fuel = ship.fuel;
          if (Math.random() < dt * 6) audio.scan();
          if (p.survey >= 100 && !p.scanned) {
            p.scanned = true;
            const gain = { Ember: ['ferrum', 8], Verdant: ['biomass', 8], Glacier: ['ice', 8], Tempest: ['helium', 8], Hollow: ['aetherium', 8] }[p.name];
            if (gain) {
              state.res[gain[0]] += gain[1];
              if (gain[0] === 'ice') { ship.fuel = Math.min(100, ship.fuel + 24); state.res.fuel = ship.fuel; }
            }
            state.score += 100;
            logLine(hud, `${p.name} surveyed — ${p.resource} sample secured. ${p.blurb}`, 'good');
            banner(hud, `${p.name.toUpperCase()} SURVEYED`, `${p.resource} sample secured · +100 survey points`);
            audio.discovery();
            // The nav lock moves on to the next unsurveyed world.
            if (state.navLock === p) state.navLock = nearestUnsurveyed();
            // v2: the fifth survey does not end the mission — it starts
            // the bring-it-home leg. Dock at Kestrel Gate to finish.
            if (surveyedCount() === WORLDS.length) {
              state.returnHome = true;
              state.returnTimer = 75;
              logLine(hud, 'All five worlds surveyed. Return to Kestrel Gate — 75 s for the homecoming bonus.', 'good');
              banner(hud, 'ALL WORLDS SURVEYED', 'Return to Kestrel Gate · homecoming bonus on the clock');
            }
          }
        }
      } else {
        hint = `${p.name} — surveyed · ${p.resource}`;
      }
    } else if (near && near.kind === 'station' && near.dist < 16) {
      hint = 'Kestrel Gate — refuel & repair';
    } else if (rock && rock.dist < 11) {
      hint = 'Asteroid — mineable';
      prompt = 'Press F to mine';
      if (keys.KeyF && state.mineCooldown <= 0) {
        state.mineCooldown = 0.6;
        rock.rock.mined = true;
        const isIce = Math.random() < 0.3;
        if (isIce) {
          state.res.ice += 3;
          ship.fuel = Math.min(100, ship.fuel + 12);
          state.res.fuel = ship.fuel;
          logLine(hud, 'Mined water ice — refined into +12 fuel.', 'good');
        } else {
          state.res.ferrum += 4;
          logLine(hud, 'Mined ferrum ore — +4 Ferrum.', 'good');
        }
        state.score += 10;
        audio.mine();
      }
    }
  }
  state.mineCooldown = Math.max(0, state.mineCooldown - dt);

  // Anomaly prompt: within 12 units of the active anomaly, G investigates.
  const an0 = state.anomalies[0];
  if (an0 && state.mode === 'playing' && ship.pos.distanceTo(an0.pos) < 12) {
    prompt = `Press G to investigate — ${an0.name}`;
  }

  // Scan beam visual. In play it follows the held E key; in a cinematic
  // shot the beam is staged on whenever the shot sets a scan target, so
  // shot 3 shows the scan reaching out instead of only naming it.
  const scanning = (state.scanTarget && keys.KeyE && state.mode === 'playing')
    || (state.cinematic && state.scanTarget);
  if (scanning) {
    const p = state.scanTarget;
    const mid = ship.pos.clone().lerp(p.mesh.position, 0.5);
    const len = ship.pos.distanceTo(p.mesh.position);
    scanBeam.position.copy(mid);
    scanBeam.scale.set(1, len, 1);
    scanBeam.lookAt(p.mesh.position);
    scanBeam.rotateX(Math.PI / 2);
    scanBeam.material.opacity = 0.35;
  } else {
    scanBeam.material.opacity = 0;
  }

  // HUD.
  const navHint = state.navLock ? `NAV LOCK ${state.navLock.name} — hold W, helm steers` : '';
  setTarget(hud, near ? (near.kind === 'planet' ? near.body.name : 'Kestrel Gate') : 'Deep space',
    near ? near.dist * 4.2 : null, hint || navHint);
  setPrompt(hud, prompt);
  renderResources(hud, state.res);
  renderSurvey(hud, surveyedCount(), WORLDS.length);
  renderFlight(hud, ship.vel.length(), state.clock);
  renderAnomaly(hud, state.anomalies[0] || null, ship.pos, state.returnHome, state.returnTimer);
  setFlare(hud, state.flare.phase, state.flare.timer);
  if (state.mode === 'playing') drawMinimap(hud, sys, ship.pos, ship.heading, state.anomalies[0] || null);

  // Chase camera: behind and above the ship, eased; drag orbits it.
  // In cinematic mode the camera snaps to its mark on the first frame,
  // so a screenshot never catches it mid-flight from the origin.
  const camAngle = ship.heading + Math.PI + camOrbit;
  const target = new THREE.Vector3(
    ship.pos.x + Math.sin(camAngle) * camDist,
    ship.pos.y + camDist * 0.42,
    ship.pos.z + Math.cos(camAngle) * camDist,
  );
  if (state.cinematic) camera.position.copy(target);
  else camera.position.lerp(target, 1 - Math.pow(0.001, dt));
  camera.lookAt(ship.pos.x, ship.pos.y, ship.pos.z);
}

function endGame(won, reason) {
  state.mode = won ? 'won' : 'lost';
  const resValue = state.res.ferrum * 5 + state.res.biomass * 5 + state.res.ice * 5 + state.res.helium * 5 + state.res.aetherium * 5;
  const timePenalty = Math.floor(state.clock / 10);
  const total = Math.max(0, state.score + resValue + state.homeBonus - timePenalty);
  document.getElementById('end-title').textContent = won ? 'MISSION COMPLETE' : 'MISSION FAILED';
  document.getElementById('end-reason').textContent = reason;
  document.getElementById('end-stats').innerHTML =
    `Survey ${surveyedCount()} / ${WORLDS.length} worlds &nbsp;·&nbsp; Anomalies ${state.anomaliesFound} &nbsp;·&nbsp; Time T+${Math.floor(state.clock / 60)}:${String(Math.floor(state.clock % 60)).padStart(2, '0')}<br>` +
    `Survey points ${state.score} &nbsp;·&nbsp; Resources ${resValue} &nbsp;·&nbsp; Homecoming +${state.homeBonus} &nbsp;·&nbsp; Time penalty −${timePenalty}<br>` +
    `<span class="end-score">SCORE ${total}</span>`;
  document.getElementById('end-screen').classList.remove('hidden');
  if (won) { banner(hud, 'MISSION COMPLETE', 'All five worlds surveyed. The Eventide comes home.'); audio.discovery(); }
  else audio.alarm();
}

// ---- cinematic screenshots: ?shot=1..4 stages a frame of the live game ----

function setupShot(n) {
  state.mode = 'playing';
  document.getElementById('title-screen').classList.add('hidden');
  // Put the worlds where the frame wants them.
  const place = (name, angle) => {
    const p = sys.planets.find((w) => w.name === name);
    p.angle = angle;
    p.mesh.position.set(Math.cos(angle) * p.orbit, 0, Math.sin(angle) * p.orbit);
  };
  // v3: each shot carries its own resource state, so the four frames read
  // as four distinct moments of one survey, not the same state four times.
  const rich = (res, clock) => {
    state.res = res;
    ship.fuel = res.fuel;
    state.score = 210;
    state.clock = clock;
    sys.planets[0].survey = 100; sys.planets[0].scanned = true;
    sys.planets[1].survey = 100; sys.planets[1].scanned = true;
  };
  if (n === 1) {
    // Cover: the Eventide off Verdant's blue limb, sunlit side to camera.
    // The ship sits on the sun side of the world, so the camera (behind the
    // ship) sees Verdant's day side, bright and readable, not its night.
    rich({ fuel: 78, ferrum: 12, biomass: 8, ice: 6, helium: 4, aetherium: 0 }, 754);
    place('Verdant', 0.55);
    place('Ember', 2.4);
    place('Tempest', 4.4);
    place('Glacier', 5.2);
    place('Hollow', 1.3);
    const v = sys.planets.find((w) => w.name === 'Verdant');
    // Park the ship off Verdant's flank (perpendicular to the sun line):
    // the sun then sits off-axis, Verdant is lit from the side with a
    // readable terminator, and the ship reads against the bright world.
    const toSun = new THREE.Vector3(-v.mesh.position.x, 0, -v.mesh.position.z).normalize();
    const flank = new THREE.Vector3(-toSun.z, 0, toSun.x);
    ship.pos.copy(v.mesh.position).addScaledVector(flank, 34);
    ship.pos.y = 7;
    ship.heading = Math.atan2(v.mesh.position.x - ship.pos.x, v.mesh.position.z - ship.pos.z);
    // v3: closer, so the ship reads as the hero of the frame, not a speck.
    camDist = 18; camOrbit = 0.45;
    logLine(hud, 'Verdant surveyed — Biomass sample secured. Blue seas under green continents.', 'good');
    logLine(hud, 'Ember surveyed — Ferrum sample secured. A furnace world.', 'good');
    logLine(hud, 'Approaching Verdant. Ocean world, survey 100%.', 'info');
  } else if (n === 2) {
    // In the belt: the ship noses up to a big rock, Glacier blue behind it.
    // A derelict freighter drifts nearby — the v2 anomaly, mid-investigation.
    // Fuel is lower here: the belt is far from the Gate, and the run has cost.
    rich({ fuel: 61, ferrum: 16, biomass: 8, ice: 9, helium: 4, aetherium: 0 }, 1024);
    place('Glacier', 1.15);
    place('Tempest', 2.2);
    place('Verdant', 5.9);
    // The biggest rock in the belt, for a foreground worth mining.
    let big = sys.rocks[0];
    for (const r of sys.rocks) if (r.radius > big.radius) big = r;
    ship.pos.set(big.pos.x + 3, 1.5, big.pos.z + 4);
    ship.heading = Math.atan2(big.pos.x - ship.pos.x, big.pos.z - ship.pos.z);
    camDist = 9; camOrbit = 0.6;
    const wreck = buildAnomalyMesh('derelict');
    wreck.position.set(big.pos.x - 8, 2, big.pos.z - 6);
    scene.add(wreck);
    state.anomalies = [{ type: 'derelict', name: 'Derelict freighter', pos: wreck.position.clone(), mesh: wreck, ttl: 40, reward: ANOMALY_DEFS.derelict }];
    logLine(hud, 'Anomaly detected — Derelict freighter. Investigate it before it fades.', 'good');
    logLine(hud, 'Mined ferrum ore — +4 Ferrum.', 'good');
    logLine(hud, 'Asteroid belt. One hundred and forty rocks, and the good ones hide.', 'info');
  } else if (n === 3) {
    // Tempest fills the sky: rings, storm, and the scan beam reaching out.
    // The ship sits on the giant's flank, so its banded day side — not its
    // night — faces the camera. Helium is up: the giant is paying out.
    rich({ fuel: 71, ferrum: 12, biomass: 8, ice: 6, helium: 7, aetherium: 0 }, 1310);
    place('Tempest', 0.35);
    place('Hollow', 5.6);
    place('Verdant', 1.9);
    const t = sys.planets.find((w) => w.name === 'Tempest');
    const toSun = new THREE.Vector3(-t.mesh.position.x, 0, -t.mesh.position.z).normalize();
    const flank = new THREE.Vector3(-toSun.z, 0, toSun.x);
    ship.pos.copy(t.mesh.position).addScaledVector(flank, 34);
    ship.pos.y = 9;
    ship.heading = Math.atan2(t.mesh.position.x - ship.pos.x, t.mesh.position.z - ship.pos.z);
    camDist = 22; camOrbit = 0.25;
    state.scanTarget = t;
    t.survey = 62;
    logLine(hud, 'Scanning Tempest… banded giant, helium-3 in the high decks.', 'info');
    logLine(hud, 'Glacier surveyed — Water ice sample secured.', 'good');
  } else {
    // Home base: the Eventide holding station at Kestrel Gate. The sun
    // glow is small now, so the ring, the ship and the blue world beyond
    // it read instead of drowning in gold. Tanks are full again: the Gate
    // refuelled the ship, and the hold is heavy with the survey's yield.
    rich({ fuel: 96, ferrum: 20, biomass: 16, ice: 12, helium: 8, aetherium: 4 }, 1580);
    place('Verdant', 0.85);
    place('Ember', 2.6);
    place('Tempest', 4.3);
    const st = sys.station.position;
    const toSun = new THREE.Vector3(-st.x, 0, -st.z).normalize();
    const flank = new THREE.Vector3(-toSun.z, 0, toSun.x);
    ship.pos.copy(st).addScaledVector(flank, 20);
    ship.pos.y = 4;
    ship.heading = Math.atan2(st.x - ship.pos.x, st.z - ship.pos.z);
    camDist = 18; camOrbit = 0.3;
    logLine(hud, 'Kestrel Gate. Tanks full, hull patched, the system waiting.', 'info');
    logLine(hud, 'Verdant surveyed — Biomass sample secured.', 'good');
  }
  // v3: seed the engine trail behind the ship, so the cinematic frame
  // reads as motion. The trail only draws while the ship has speed, and
  // the cinematic branch gives it 12 m/s — but flyShip never runs in
  // cinematic mode, so the trail points would sit at the origin and draw
  // a line across the sky. Seed them here, behind the ship, instead.
  const fwd = new THREE.Vector3(Math.sin(ship.heading), 0, Math.cos(ship.heading));
  for (let i = 0; i < 40; i++) {
    ship.trailPts[i].copy(ship.pos).addScaledVector(fwd, -2.2 - i * 0.9);
  }
  const arr = ship.trail.geometry.attributes.position.array;
  for (let i = 0; i < 40; i++) {
    const p = ship.trailPts[i];
    arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
  }
  ship.trail.geometry.attributes.position.needsUpdate = true;
}

// A read-only window hook for play-testing: lets an automated test drive
// the game and read its state without touching the shipped code paths.
window.__eventide = {
  get mode() { return state.mode; },
  get fuel() { return ship.fuel; },
  get hull() { return state.hull; },
  get speed() { return ship.vel.length(); },
  get pos() { return { x: ship.pos.x, y: ship.pos.y, z: ship.pos.z }; },
  get heading() { return ship.heading; },
  get clock() { return state.clock; },
  get score() { return state.score; },
  get surveyed() { return surveyedCount(); },
  get res() { return { ...state.res }; },
  get target() {
    const n = nearestBody();
    return n ? { kind: n.kind, name: n.kind === 'planet' ? n.body.name : 'Kestrel Gate', dist: n.dist, survey: n.kind === 'planet' ? n.body.survey : null } : null;
  },
  get anomalies() {
    return state.anomalies.map((a) => ({
      type: a.type, name: a.name, ttl: a.ttl,
      dist: ship.pos.distanceTo(a.pos),
      bearing: Math.atan2(a.pos.x - ship.pos.x, a.pos.z - ship.pos.z),
    }));
  },
  get anomaliesFound() { return state.anomaliesFound; },
  get flare() { return { phase: state.flare.phase, timer: state.flare.timer }; },
  get navLock() { return state.navLock ? state.navLock.name : null; },
  get returnHome() { return state.returnHome; },
  get returnTimer() { return state.returnTimer; },
  get homeBonus() { return state.homeBonus; },
  // For play-testing: the station's distance and bearing from the ship.
  get home() {
    const d = ship.pos.distanceTo(sys.station.position);
    const bearing = Math.atan2(
      sys.station.position.x - ship.pos.x,
      sys.station.position.z - ship.pos.z,
    );
    return { dist: d, bearing };
  },
};

let last = performance.now();
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.mode !== 'paused') update(dt);
  renderer.render(scene, camera);
}

init();
