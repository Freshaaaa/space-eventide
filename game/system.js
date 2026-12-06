// system.js — the Kestrel star system: the sun, five survey worlds, the
// asteroid belt and Kestrel Gate station. One job: build the world the
// ship flies through and expose what the game needs to play in it.

import * as THREE from 'three';
import {
  glowTexture, starfieldTexture, rockyTexture, oceanTexture,
  iceTexture, gasTexture, darkTexture, mulberry32,
} from './textures.js';

// The five worlds, in order out from the sun. `survey` fills 0..100 as the
// player scans; `resource` is what the world yields.
export const WORLDS = [
  {
    id: 'ember', name: 'Ember', kind: 'Scorched rock', orbit: 70, radius: 8,
    speed: 0.020, resource: 'Ferrum', resourceIcon: 'FE', seed: 11,
    blurb: 'A furnace world. Its basalt plains are veined with ferrum ore.',
  },
  {
    id: 'verdant', name: 'Verdant', kind: 'Ocean world', orbit: 120, radius: 10,
    speed: 0.014, resource: 'Biomass', resourceIcon: 'BIO', seed: 23,
    blurb: 'Blue seas under green continents. The only living world in Kestrel.',
  },
  {
    id: 'glacier', name: 'Glacier', kind: 'Ice world', orbit: 180, radius: 9,
    speed: 0.010, resource: 'Water ice', resourceIcon: 'H2O', seed: 37,
    blurb: 'A frozen sea. Its ice refines straight into drive fuel.',
  },
  {
    id: 'tempest', name: 'Tempest', kind: 'Gas giant', orbit: 250, radius: 18,
    speed: 0.007, resource: 'Helium-3', resourceIcon: 'He3', seed: 51,
    blurb: 'A banded giant. Its storms hide helium-3 in the high cloud decks.',
  },
  {
    id: 'hollow', name: 'Hollow', kind: 'Anomaly world', orbit: 320, radius: 7,
    speed: 0.005, resource: 'Aetherium', resourceIcon: 'AE', seed: 67,
    blurb: 'Dark, quiet, wrong. Something under the crust hums with aetherium.',
  },
];

export function buildSystem(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // Starfield dome.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 24),
    new THREE.MeshBasicMaterial({ map: starfieldTexture(7), side: THREE.BackSide, fog: false }),
  );
  group.add(sky);

  // The sun: a hot sphere, a tight glow sprite, and the system's only light.
  // The glow stays modest on purpose: a huge halo washes the whole frame
  // out whenever the camera looks sunward.
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(22, 48, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }),
  );
  group.add(sun);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,220,150,1)', 'rgba(255,140,40,0)'),
    transparent: true, depthWrite: false, fog: false,
  }));
  sunGlow.scale.set(52, 52, 1);
  group.add(sunGlow);
  const light = new THREE.PointLight(0xfff2d0, 1.8, 0, 0);
  group.add(light);
  scene.add(new THREE.AmbientLight(0x334466, 0.85));

  // Orbit rings, faint, so the map reads at a glance.
  const ringMat = new THREE.LineBasicMaterial({ color: 0x4a5a7a, transparent: true, opacity: 0.35 });
  for (const w of WORLDS) {
    const pts = [];
    for (let a = 0; a <= 128; a++) {
      const t = (a / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(t) * w.orbit, 0, Math.sin(t) * w.orbit));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }

  // Planets.
  const planets = [];
  for (const w of WORLDS) {
    let map;
    if (w.id === 'ember') map = rockyTexture(w.seed, '#5a2e1e', '#8a4a26', 'rgba(255,200,140,0.5)');
    else if (w.id === 'verdant') map = oceanTexture(w.seed);
    else if (w.id === 'glacier') map = iceTexture(w.seed);
    else if (w.id === 'tempest') map = gasTexture(w.seed, ['#8a5a30', '#e8d8b0', '#6a4020', '#d8b880', '#7a4a28', '#f0e0c0']);
    else map = darkTexture(w.seed);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(w.radius, 48, 32),
      new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0.05 }),
    );
    mesh.rotation.z = 0.18;
    group.add(mesh);
    // Atmosphere halo for the worlds that have air.
    if (w.id === 'verdant' || w.id === 'glacier' || w.id === 'tempest') {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(
          w.id === 'verdant' ? 'rgba(120,180,255,0.55)' : w.id === 'glacier' ? 'rgba(200,230,255,0.5)' : 'rgba(255,200,140,0.45)',
          'rgba(0,0,0,0)'),
        transparent: true, depthWrite: false,
      }));
      halo.scale.set(w.radius * 3.4, w.radius * 3.4, 1);
      mesh.add(halo);
    }
    // Tempest wears a ring. v3: a deep gold, opaque enough to read as a
    // ring system at a glance — the old pale beige washed out to a blob —
    // plus a thin bright inner ring for definition.
    if (w.id === 'tempest') {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(w.radius * 1.5, w.radius * 2.4, 64),
        new THREE.MeshBasicMaterial({ color: 0xc9a227, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
      );
      ring.rotation.x = Math.PI / 2 - 0.35;
      mesh.add(ring);
      const inner = new THREE.Mesh(
        new THREE.RingGeometry(w.radius * 1.28, w.radius * 1.42, 64),
        new THREE.MeshBasicMaterial({ color: 0xe8c860, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
      );
      inner.rotation.x = Math.PI / 2 - 0.35;
      mesh.add(inner);
    }
    const angle = (w.seed * 0.37) % (Math.PI * 2);
    planets.push({ ...w, mesh, angle, survey: 0, scanned: false });
  }

  // Kestrel Gate station: a ring with spokes and a hub, parked near Verdant.
  const station = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0x9aa4b5, roughness: 0.45, metalness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.6, metalness: 0.7 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 1.1, 12, 48), hull);
  ring.rotation.x = Math.PI / 2;
  station.add(ring);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 9, 16), dark);
  station.add(hub);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 13.5), hull);
    spoke.rotation.y = (i * Math.PI) / 4;
    station.add(spoke);
  }
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(120,255,180,1)', 'rgba(0,0,0,0)'),
    transparent: true, depthWrite: false,
  }));
  beacon.scale.set(6, 6, 1);
  beacon.position.y = 6;
  station.add(beacon);
  const stationOrbit = 95;
  const stationAngle = 2.1;
  // Park it at its orbit now, not only once the loop ticks: setupShot
  // reads this position before the first frame, and (0,0,0) is the sun.
  station.position.set(
    Math.cos(stationAngle) * stationOrbit,
    0,
    Math.sin(stationAngle) * stationOrbit,
  );
  group.add(station);

  // Asteroid belt: one instanced mesh, 140 rocks between Glacier and Tempest.
  const beltCount = 140;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b6258, roughness: 1, metalness: 0.05 });
  const belt = new THREE.InstancedMesh(rockGeo, rockMat, beltCount);
  const dummy = new THREE.Object3D();
  const rnd = mulberry32(99);
  const rocks = [];
  for (let i = 0; i < beltCount; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 208 + rnd() * 28;
    const s = 0.8 + rnd() * 2.6;
    const pos = new THREE.Vector3(Math.cos(a) * r, (rnd() - 0.5) * 7, Math.sin(a) * r);
    dummy.position.copy(pos);
    dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    belt.setMatrixAt(i, dummy.matrix);
    rocks.push({ pos, radius: s, mined: false, spin: (rnd() - 0.5) * 0.4 });
  }
  group.add(belt);

  // Nebula: four huge colour washes far out, so the sky is never just
  // black. They sit beyond the orbits and never move. v3: a fourth,
  // magenta wash, and stronger opacity — the old three were too faint
  // to keep the frame from reading as empty black.
  const nebulae = [
    { color: 'rgba(140,90,220,0.65)', pos: [-520, 120, -480], scale: 620 },
    { color: 'rgba(40,180,200,0.55)', pos: [560, -80, -420], scale: 540 },
    { color: 'rgba(255,140,80,0.45)', pos: [-80, 60, 640], scale: 480 },
    { color: 'rgba(220,80,180,0.5)', pos: [420, 180, 520], scale: 560 },
  ];
  for (const n of nebulae) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(n.color, 'rgba(0,0,0,0)'),
      transparent: true, depthWrite: false, fog: false, opacity: 0.85,
    }));
    spr.scale.set(n.scale, n.scale, 1);
    spr.position.set(n.pos[0], n.pos[1], n.pos[2]);
    group.add(spr);
  }

  // Dust: ~1600 motes spread through the system. Flying through them is
  // what makes speed visible — without them, 38 m/s feels like standing still.
  // v3: nearly doubled and brighter, so the space between worlds reads as
  // a place, not a void.
  const dustCount = 1600;
  const dustPos = new Float32Array(dustCount * 3);
  const dustRnd = mulberry32(7);
  for (let i = 0; i < dustCount; i++) {
    const a = dustRnd() * Math.PI * 2;
    const r = 30 + dustRnd() * 380;
    dustPos[i * 3] = Math.cos(a) * r;
    dustPos[i * 3 + 1] = (dustRnd() - 0.5) * 36;
    dustPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xaac4e8, size: 0.45, sizeAttenuation: true, transparent: true, opacity: 0.55, fog: false,
  }));
  group.add(dust);

  // Solar-flare glow: a big red-orange halo around the sun, invisible
  // until a flare fires. main.js drives its opacity.
  const flareGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,90,40,0.9)', 'rgba(255,40,0,0)'),
    transparent: true, depthWrite: false, fog: false, opacity: 0,
  }));
  flareGlow.scale.set(260, 260, 1);
  group.add(flareGlow);

  return { group, sun, sunGlow, flareGlow, light, planets, station, stationOrbit, stationAngle, belt, rocks, dust };
}

// Build one anomaly's mesh. Three kinds, each readable at a glance:
// derelict — a broken ship, dark hull + green beacon; comet — an icy
// rock with a cyan glow; signal — a pulsing violet octahedron.
// Returns a Group whose userData.beacon is the pulsing glow sprite.
export function buildAnomalyMesh(type) {
  const g = new THREE.Group();
  let beaconColor = 'rgba(120,255,180,1)';
  if (type === 'derelict') {
    const hull = new THREE.MeshStandardMaterial({ color: 0x3a4152, roughness: 0.6, metalness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.7, metalness: 0.6 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 5), hull);
    g.add(spine);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 1.4), dark);
    wing.position.set(0, 0, 0.8);
    wing.rotation.z = 0.5;
    g.add(wing);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.5, 0.5, 12), hull);
    dish.position.set(0, 0.6, -2.2);
    dish.rotation.x = Math.PI / 2.5;
    g.add(dish);
  } else if (type === 'comet') {
    const ice = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 24, 18),
      new THREE.MeshStandardMaterial({ map: iceTexture(5), roughness: 0.4, metalness: 0.05 }),
    );
    g.add(ice);
    beaconColor = 'rgba(140,220,255,1)';
  } else { // signal
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1, 0),
      new THREE.MeshStandardMaterial({ color: 0x8a5ae0, roughness: 0.3, metalness: 0.6, emissive: 0x4a2a8a, emissiveIntensity: 0.8 }),
    );
    g.add(core);
    beaconColor = 'rgba(170,120,255,1)';
  }
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(beaconColor, 'rgba(0,0,0,0)'),
    transparent: true, depthWrite: false,
  }));
  beacon.scale.set(9, 9, 1);
  g.add(beacon);
  g.userData.beacon = beacon;
  return g;
}

// Advance the system one tick: planets orbit, the station drifts, rocks spin.
export function tickSystem(sys, dt, time) {
  for (const p of sys.planets) {
    p.angle += p.speed * dt;
    p.mesh.position.set(Math.cos(p.angle) * p.orbit, 0, Math.sin(p.angle) * p.orbit);
    p.mesh.rotation.y += dt * 0.05;
  }
  sys.station.position.set(
    Math.cos(sys.stationAngle + time * 0.0012) * sys.stationOrbit,
    0,
    Math.sin(sys.stationAngle + time * 0.0012) * sys.stationOrbit,
  );
  sys.station.rotation.y += dt * 0.1;
  sys.sunGlow.material.opacity = 0.9 + Math.sin(time * 0.7) * 0.08;
  // The dust field turns almost imperceptibly, so the parallax never
  // looks frozen while the ship crosses it.
  if (sys.dust) sys.dust.rotation.y += dt * 0.002;
  // A flare's halo breathes while it is on.
  if (sys.flareGlow && sys.flareGlow.material.opacity > 0) {
    const s = 260 + Math.sin(time * 6) * 18;
    sys.flareGlow.scale.set(s, s, 1);
  }
}
