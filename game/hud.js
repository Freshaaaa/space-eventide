// hud.js — the ship's interface: resource readouts, the discovery log,
// the target callout and the top-down map. One job: make the state of the
// survey readable at a glance, in the fiction's own voice.

export function buildHud() {
  const el = (id) => document.getElementById(id);
  return {
    fuelBar: el('fuel-fill'),
    fuelText: el('fuel-text'),
    speedText: el('speed-text'),
    clockText: el('clock-text'),
    surveyText: el('survey-text'),
    surveyFill: el('survey-fill'),
    resList: el('res-list'),
    logList: el('log-list'),
    targetName: el('target-name'),
    targetDist: el('target-dist'),
    targetHint: el('target-hint'),
    prompt: el('prompt'),
    banner: el('banner'),
    map: el('minimap'),
    anomalyLine: el('anomaly-line'),
    flareLine: el('flare-line'),
    homeLine: el('home-line'),
  };
}

// v2: the active anomaly, the return-home countdown, and the flare state.
// One line each, under the survey bar, so the new systems are always visible.
export function renderAnomaly(hud, anomaly, shipPos, returnHome, returnTimer) {
  if (hud.anomalyLine) {
    if (anomaly) {
      const d = shipPos.distanceTo(anomaly.pos) * 4.2;
      hud.anomalyLine.textContent = `◆ ${anomaly.name} — ${Math.round(d)} km · ${Math.ceil(anomaly.ttl)}s left · G to investigate`;
      hud.anomalyLine.style.display = 'block';
    } else {
      hud.anomalyLine.style.display = 'none';
    }
  }
  if (hud.homeLine) {
    if (returnHome) {
      hud.homeLine.textContent = `⬢ RETURN TO KESTREL GATE — homecoming bonus ${Math.ceil(returnTimer)}s`;
      hud.homeLine.style.display = 'block';
    } else {
      hud.homeLine.style.display = 'none';
    }
  }
}

export function setFlare(hud, phase, timer) {
  if (!hud.flareLine) return;
  if (phase === 'warn') {
    hud.flareLine.textContent = `☀ SOLAR FLARE IN ${Math.ceil(timer)}s — seek cover`;
    hud.flareLine.style.display = 'block';
    hud.flareLine.className = 'warn';
  } else if (phase === 'active') {
    hud.flareLine.textContent = `☀ SOLAR FLARE — in open space your hull burns`;
    hud.flareLine.style.display = 'block';
    hud.flareLine.className = 'active';
  } else {
    hud.flareLine.style.display = 'none';
  }
}

// The resource panel: fuel as a bar, the rest as counted lines.
export function renderResources(hud, res) {
  hud.fuelBar.style.width = `${Math.max(0, Math.min(100, res.fuel))}%`;
  hud.fuelBar.classList.toggle('low', res.fuel < 25);
  hud.fuelText.textContent = `${Math.round(res.fuel)} / 100`;
  const rows = [
    ['Ferrum', res.ferrum, 'FE'],
    ['Biomass', res.biomass, 'BIO'],
    ['Water ice', res.ice, 'H2O'],
    ['Helium-3', res.helium, 'He3'],
    ['Aetherium', res.aetherium, 'AE'],
  ];
  hud.resList.innerHTML = rows.map(([name, n, tag]) =>
    `<div class="res-row"><span class="res-tag">${tag}</span><span class="res-name">${name}</span><span class="res-n">${n}</span></div>`).join('');
}

// Survey progress: how many of the five worlds are fully mapped.
export function renderSurvey(hud, done, total) {
  hud.surveyText.textContent = `${done} / ${total} worlds surveyed`;
  hud.surveyFill.style.width = `${(done / total) * 100}%`;
}

export function renderFlight(hud, speed, clockSec) {
  hud.speedText.textContent = `${speed.toFixed(1)} m/s`;
  const m = Math.floor(clockSec / 60);
  const s = Math.floor(clockSec % 60);
  hud.clockText.textContent = `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// The discovery log: newest first, capped at six lines.
export function logLine(hud, text, kind = 'info') {
  const li = document.createElement('div');
  li.className = `log-line ${kind}`;
  li.textContent = text;
  hud.logList.prepend(li);
  while (hud.logList.children.length > 6) hud.logList.lastChild.remove();
}

export function setTarget(hud, name, dist, hint) {
  hud.targetName.textContent = name;
  hud.targetDist.textContent = dist == null ? '' : `${dist.toFixed(0)} km`;
  hud.targetHint.textContent = hint || '';
}

export function setPrompt(hud, text) {
  hud.prompt.textContent = text || '';
  hud.prompt.style.display = text ? 'block' : 'none';
}

let bannerTimer = 0;
export function banner(hud, text, sub = '') {
  hud.banner.innerHTML = `<div class="banner-title">${text}</div>${sub ? `<div class="banner-sub">${sub}</div>` : ''}`;
  hud.banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => hud.banner.classList.remove('show'), 3200);
}

// Top-down map: sun, orbits, worlds, station, belt and the ship.
export function drawMinimap(hud, sys, shipPos, shipHeading, anomaly) {
  const cv = hud.map;
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height, C = W / 2;
  const scale = (C - 8) / 340; // world units -> map px
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(6,10,22,0.85)';
  g.fillRect(0, 0, W, H);
  const px = (x) => C + x * scale;
  const pz = (z) => C + z * scale;
  // Orbit rings.
  g.strokeStyle = 'rgba(90,110,150,0.4)';
  g.lineWidth = 1;
  for (const p of sys.planets) {
    g.beginPath(); g.arc(C, C, p.orbit * scale, 0, Math.PI * 2); g.stroke();
  }
  // Belt.
  g.strokeStyle = 'rgba(150,130,100,0.35)';
  g.beginPath(); g.arc(C, C, 222 * scale, 0, Math.PI * 2); g.stroke();
  // Sun.
  g.fillStyle = '#ffd9a0';
  g.beginPath(); g.arc(C, C, 5, 0, Math.PI * 2); g.fill();
  // Station.
  g.fillStyle = '#7dffb0';
  g.beginPath(); g.arc(px(sys.station.position.x), pz(sys.station.position.z), 3, 0, Math.PI * 2); g.fill();
  // Worlds: surveyed ones are gold, the rest pale.
  for (const p of sys.planets) {
    g.fillStyle = p.survey >= 100 ? '#c9a227' : '#9db4d8';
    g.beginPath(); g.arc(px(p.mesh.position.x), pz(p.mesh.position.z), p.survey >= 100 ? 4 : 3, 0, Math.PI * 2); g.fill();
  }
  // v2: the active anomaly — a gold diamond, so it reads at a glance.
  if (anomaly) {
    g.fillStyle = '#ffd24a';
    const ax = px(anomaly.pos.x), az = pz(anomaly.pos.z);
    g.beginPath(); g.moveTo(ax, az - 5); g.lineTo(ax + 5, az); g.lineTo(ax, az + 5); g.lineTo(ax - 5, az); g.closePath(); g.fill();
  }
  // The ship: a small triangle pointing along its heading.
  g.save();
  g.translate(px(shipPos.x), pz(shipPos.z));
  g.rotate(Math.atan2(Math.sin(shipHeading), Math.cos(shipHeading)) + Math.PI / 2);
  g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 5); g.lineTo(-4, 5); g.closePath(); g.fill();
  g.restore();
}
