// textures.js — procedural planet and effect textures, drawn on canvas.
// No image file is loaded: every texture is generated at run time, so the
// game ships no art assets and makes no network request.

import * as THREE from 'three';

// A small deterministic PRNG so the same seed always paints the same world.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Soft radial glow, used for the sun, engine flares and atmosphere halos.
export function glowTexture(inner, outer) {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A field of stars, painted once and wrapped on a huge sphere.
export function starfieldTexture(seed = 7) {
  const c = canvas(2048, 1024);
  const g = c.getContext('2d');
  g.fillStyle = '#04050d';
  g.fillRect(0, 0, 2048, 1024);
  const rnd = mulberry32(seed);
  // v3: 7500 stars (was 5200) and stronger nebula washes, so the sky
  // never reads as empty black in a wide shot.
  for (let i = 0; i < 7500; i++) {
    const x = rnd() * 2048, y = rnd() * 1024;
    const r = rnd();
    const s = r < 0.92 ? 1 : r < 0.99 ? 2 : 3;
    const a = 0.35 + rnd() * 0.65;
    const tint = rnd();
    g.fillStyle = tint < 0.7 ? `rgba(255,255,255,${a})`
      : tint < 0.85 ? `rgba(180,200,255,${a})`
      : `rgba(255,220,170,${a})`;
    g.fillRect(x, y, s, s);
  }
  // A few faint nebula washes for depth.
  for (let i = 0; i < 14; i++) {
    const x = rnd() * 2048, y = rnd() * 1024, r = 120 + rnd() * 260;
    const hue = [220, 260, 300, 190][i % 4];
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `hsla(${hue}, 70%, 45%, 0.14)`);
    grad.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Rocky world: dark basalt with rust veins and craters.
export function rockyTexture(seed, base, vein, crater) {
  const c = canvas(1024, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 512);
  // Large soft blotches.
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 1024, y = rnd() * 512, r = 12 + rnd() * 70;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const col = rnd() < 0.5 ? vein : base;
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.10 + rnd() * 0.22;
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // Craters: dark ring with a bright rim on one side.
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 1024, y = rnd() * 512, r = 3 + rnd() * 16;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = crater;
    g.lineWidth = 1;
    g.beginPath(); g.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.7); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ocean world: deep sea, green-brown continents, white cloud wisps.
export function oceanTexture(seed) {
  const c = canvas(1024, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  const sea = g.createLinearGradient(0, 0, 0, 512);
  sea.addColorStop(0, '#0d3a5c');
  sea.addColorStop(0.5, '#0a5a7a');
  sea.addColorStop(1, '#0d3a5c');
  g.fillStyle = sea;
  g.fillRect(0, 0, 1024, 512);
  // Continents: clustered blobs.
  for (let cl = 0; cl < 9; cl++) {
    const cx = rnd() * 1024, cy = 60 + rnd() * 392;
    const n = 14 + Math.floor(rnd() * 22);
    for (let i = 0; i < n; i++) {
      const x = cx + (rnd() - 0.5) * 190, y = cy + (rnd() - 0.5) * 110;
      const r = 8 + rnd() * 34;
      g.fillStyle = rnd() < 0.6 ? '#2f6b34' : '#7a6a3f';
      g.globalAlpha = 0.85;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;
  // Ice caps.
  g.fillStyle = 'rgba(235,242,248,0.95)';
  g.fillRect(0, 0, 1024, 26);
  g.fillRect(0, 486, 1024, 26);
  // Cloud wisps.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 1024, y = rnd() * 512, w = 30 + rnd() * 90, h = 5 + rnd() * 10;
    g.fillStyle = `rgba(255,255,255,${0.10 + rnd() * 0.20})`;
    g.beginPath(); g.ellipse(x, y, w, h, (rnd() - 0.5) * 0.5, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ice world: pale blue-white with cracks and blue crevasses.
export function iceTexture(seed) {
  const c = canvas(1024, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  g.fillStyle = '#cfe4ef';
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 220; i++) {
    const x = rnd() * 1024, y = rnd() * 512, r = 10 + rnd() * 60;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rnd() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(120,170,210,0.4)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // Cracks: thin dark-blue polylines.
  g.strokeStyle = 'rgba(40,90,140,0.55)';
  for (let i = 0; i < 46; i++) {
    let x = rnd() * 1024, y = rnd() * 512;
    g.lineWidth = 1 + rnd() * 1.5;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (rnd() - 0.5) * 90; y += (rnd() - 0.5) * 60;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Gas giant: horizontal bands with turbulence. Bands are kept high
// contrast on purpose — a pale giant reads as a blank disc otherwise.
export function gasTexture(seed, bands) {
  const c = canvas(1024, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  let y = 0;
  bands.forEach((col) => {
    const h = 512 / bands.length * (0.7 + rnd() * 0.6);
    g.fillStyle = col;
    g.fillRect(0, y, 1024, h);
    y += h;
  });
  // Dark seams between bands, so the stripes read at a glance.
  g.fillStyle = 'rgba(60,30,15,0.35)';
  for (let yy = 0; yy < 512; yy += 512 / bands.length) {
    g.fillRect(0, yy, 1024, 4);
  }
  // Turbulent streaks along the bands.
  for (let i = 0; i < 240; i++) {
    const x = rnd() * 1024, yy = rnd() * 512, w = 20 + rnd() * 120, h = 2 + rnd() * 7;
    g.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`;
    g.beginPath(); g.ellipse(x, yy, w, h, 0, 0, Math.PI * 2); g.fill();
  }
  // The great storm: a dark oval with a bright rim.
  const sx = 640, sy = 300;
  const storm = g.createRadialGradient(sx, sy, 4, sx, sy, 64);
  storm.addColorStop(0, 'rgba(120,50,30,0.85)');
  storm.addColorStop(0.6, 'rgba(160,80,50,0.5)');
  storm.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = storm;
  g.beginPath(); g.ellipse(sx, sy, 64, 34, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Dark anomaly world: near-black with faint violet veins.
export function darkTexture(seed) {
  const c = canvas(1024, 512);
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  g.fillStyle = '#0b0714';
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 120; i++) {
    const x = rnd() * 1024, y = rnd() * 512, r = 8 + rnd() * 50;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(120,70,190,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // Glowing veins.
  g.strokeStyle = 'rgba(170,120,255,0.6)';
  for (let i = 0; i < 26; i++) {
    let x = rnd() * 1024, y = rnd() * 512;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 50;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
