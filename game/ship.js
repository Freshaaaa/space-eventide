// ship.js — the survey vessel Eventide: its model and its flight.
// One job: build a ship you recognise at a glance, and move it like a
// thing with mass — thrust, drift, and a brake that actually bites.

import * as THREE from 'three';
import { glowTexture } from './textures.js';

export function buildShip(scene) {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.35, metalness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.5, metalness: 0.7 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.4, metalness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0e2a4a, roughness: 0.1, metalness: 0.9 });

  // Hull: a tapered nose, a spine, and a tail block.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 12), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = -2.1;
  ship.add(nose);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 2.6, 12), hullMat);
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.1;
  ship.add(body);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.1), darkMat);
  tail.position.z = 1.6;
  ship.add(tail);
  // Canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), glassMat);
  canopy.scale.set(1, 0.55, 1.5);
  canopy.position.set(0, 0.42, -0.6);
  ship.add(canopy);
  // Swept wings with gold tips.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.09, 1.1), hullMat);
    wing.position.set(side * 1.5, -0.05, 0.9);
    wing.rotation.z = side * -0.12;
    wing.rotation.y = side * 0.35;
    ship.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 1.0), accentMat);
    tip.position.set(side * 2.6, 0.12, 1.25);
    tip.rotation.y = side * 0.35;
    ship.add(tip);
  }
  // Twin engines.
  for (const side of [-1, 1]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.9, 12), darkMat);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(side * 0.55, 0, 1.9);
    ship.add(eng);
  }
  // Engine glow sprites, brightened with throttle.
  const flameMat = new THREE.SpriteMaterial({
    map: glowTexture('rgba(140,220,255,1)', 'rgba(0,80,255,0)'),
    transparent: true, depthWrite: false,
  });
  const flameL = new THREE.Sprite(flameMat.clone());
  flameL.position.set(-0.55, 0, 2.6);
  flameL.scale.set(1.1, 1.1, 1);
  ship.add(flameL);
  const flameR = new THREE.Sprite(flameMat.clone());
  flameR.position.set(0.55, 0, 2.6);
  flameR.scale.set(1.1, 1.1, 1);
  ship.add(flameR);
  // A work light on the hull, so the ship always reads — even on a
  // world's night side, the vessel that carries the story stays visible.
  const workLight = new THREE.PointLight(0xfff0d0, 30, 30, 1.2);
  workLight.position.set(0, 4, -4);
  ship.add(workLight);
  // A small navigation light.
  const nav = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,80,80,1)', 'rgba(0,0,0,0)'),
    transparent: true, depthWrite: false,
  }));
  nav.scale.set(0.7, 0.7, 1);
  nav.position.set(0, 0.5, 1.6);
  ship.add(nav);

  // Engine trail: a fading line of the ship's last 40 positions, so a
  // hard burn reads as motion even against empty space.
  const TRAIL_N = 40;
  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new Float32Array(TRAIL_N * 3);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
    color: 0x7fd8ff, transparent: true, opacity: 0.55,
  }));
  trail.frustumCulled = false;
  scene.add(trail);
  const trailPts = [];
  for (let i = 0; i < TRAIL_N; i++) trailPts.push(new THREE.Vector3(0, 2, 0));

  scene.add(ship);

  return {
    group: ship,
    flameL, flameR, trail, trailPts,
    // Flight state. The ship has mass: thrust adds velocity, space keeps it.
    pos: new THREE.Vector3(0, 2, 0),
    vel: new THREE.Vector3(),
    heading: 0,
    throttle: 0,
    fuel: 100,
  };
}

// Fly the ship one tick. `input` is {thrust, brake, turn, boost} in -1..1.
// Returns the fuel burned this tick.
export function flyShip(s, input, dt) {
  const MAX_SPEED = 38;
  const THRUST = 20;
  const TURN = 1.9;
  let burned = 0;
  if (input.turn !== 0) s.heading += input.turn * TURN * dt;
  const boost = input.boost ? 2.4 : 1;
  if (input.thrust > 0 && s.fuel > 0) {
    const a = THRUST * boost * input.thrust;
    s.vel.x += Math.sin(s.heading) * a * dt;
    s.vel.z += Math.cos(s.heading) * a * dt;
    burned = (input.boost ? 2.6 : 0.85) * dt * input.thrust;
    s.throttle = Math.min(1, s.throttle + dt * 4);
  } else {
    s.throttle = Math.max(0, s.throttle - dt * 3);
  }
  if (input.brake > 0 && s.fuel > 0) {
    const damp = Math.pow(0.12, dt); // strong retro burn, not a hard stop
    s.vel.multiplyScalar(damp);
    burned += 0.35 * dt * input.brake;
  }
  // Cap speed, then drift.
  if (s.vel.length() > MAX_SPEED) s.vel.setLength(MAX_SPEED);
  s.pos.addScaledVector(s.vel, dt);
  s.fuel = Math.max(0, s.fuel - burned);
  // Pose: nose points along the heading, banked into the turn.
  s.group.position.copy(s.pos);
  s.group.rotation.y = s.heading;
  s.group.rotation.z = -input.turn * 0.45;
  s.group.rotation.x = Math.sin(s.heading * 0) + (input.thrust > 0 ? -0.06 : 0);
  const flame = 0.4 + s.throttle * 1.5;
  s.flameL.scale.set(flame, flame, 1);
  s.flameR.scale.set(flame, flame, 1);
  s.flameL.material.opacity = 0.25 + s.throttle * 0.75;
  s.flameR.material.opacity = 0.25 + s.throttle * 0.75;
  // Trail: record the tail position each tick; the line follows the ship.
  if (s.trail && s.trailPts) {
    const tail = s.pos.clone().addScaledVector(new THREE.Vector3(Math.sin(s.heading), 0, Math.cos(s.heading)), -2.2);
    s.trailPts.push(tail);
    if (s.trailPts.length > 40) s.trailPts.shift();
    const arr = s.trail.geometry.attributes.position.array;
    for (let i = 0; i < 40; i++) {
      const p = s.trailPts[Math.min(i, s.trailPts.length - 1)];
      arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
    }
    s.trail.geometry.attributes.position.needsUpdate = true;
    // The trail only reads while moving; hide it at rest.
    s.trail.visible = s.vel.length() > 2;
  }
  return burned;
}
