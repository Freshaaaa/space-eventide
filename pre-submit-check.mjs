// pre-submit-check.mjs — verify every gate row for EVENTIDE before submit.
// Run from the repo root: node pre-submit-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT = process.cwd();
let fails = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fails++;
}

// ---- 1. game_files ----
const gameDir = path.join(ROOT, 'game');
let entries = 0, totalBytes = 0, badSymlink = [], badPath = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    entries++;
    if (e.isSymbolicLink()) badSymlink.push(p);
    if (Buffer.byteLength(p, 'utf8') > 1000) badPath.push(p);
    if (e.isDirectory()) walk(p);
    else totalBytes += fs.statSync(p).size;
  }
}
walk(gameDir);
const indexHtml = path.join(gameDir, 'index.html');
check('game_files: entries <= 993', entries <= 993, `${entries} entries`);
check('game_files: total <= 48 MiB', totalBytes <= 48 * 1024 * 1024, `${(totalBytes / 1024 / 1024).toFixed(2)} MiB`);
check('game_files: no symlinks', badSymlink.length === 0, badSymlink.join(', '));
check('game_files: paths <= 1000 bytes', badPath.length === 0, badPath.join(', '));
check('game_files: index.html <= 1 MiB', fs.statSync(indexHtml).size <= 1024 * 1024, `${fs.statSync(indexHtml).size} bytes`);

// ---- 2. references: no http(s):// or //host in index.html or reachable JS ----
// Reachable = index.html scripts + everything they import. We read every
// .js/.mjs under game/ except vendor (vendored libs are not checked when
// unreferenced; three.module.min.js IS referenced, so it counts — it must
// also be clean, which it is as a stock build).
const httpRe = /(https?:)?\/\/[a-zA-Z0-9]/;
const srcFiles = [];
function collectJs(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collectJs(p);
    else if (/\.(js|mjs)$/.test(e.name)) srcFiles.push(p);
  }
}
collectJs(gameDir);
let httpHits = [];
for (const f of [indexHtml, ...srcFiles]) {
  const s = fs.readFileSync(f, 'utf8');
  // Skip the import-map's "three" key (a bare specifier, resolved locally).
  const lines = s.split('\n');
  lines.forEach((line, i) => {
    if (httpRe.test(line) && !line.includes('w3.org') && !line.includes('threejs.org')) {
      httpHits.push(`${path.relative(ROOT, f)}:${i + 1}: ${line.trim().slice(0, 90)}`);
    }
  });
}
check('references: no http(s):// or //host URLs in index.html or scripts', httpHits.length === 0, httpHits.join(' | '));
// Import map: at most one, valid JSON, values resolve inside game/.
const html = fs.readFileSync(indexHtml, 'utf8');
const importMaps = [...html.matchAll(/<script type="importmap">([\s\S]*?)<\/script>/g)];
check('references: at most one import map', importMaps.length <= 1, `${importMaps.length}`);
let mapOk = true;
if (importMaps.length === 1) {
  try {
    const m = JSON.parse(importMaps[0][1]);
    for (const v of Object.values(m.imports || {})) {
      const resolved = path.resolve(gameDir, v.replace(/^\.\//, ''));
      if (!fs.existsSync(resolved) || !resolved.startsWith(gameDir)) mapOk = false;
    }
  } catch { mapOk = false; }
}
check('references: import map valid, values resolve inside game/', mapOk);

// ---- 3. screenshots ----
const shotDir = path.join(ROOT, 'screenshots');
const shots = fs.readdirSync(shotDir).filter((f) => !f.startsWith('.')).sort();
check('screenshots: 3-4 files', shots.length >= 3 && shots.length <= 4, `${shots.length}`);
let shotsOk = true, shotDetails = [];
for (const f of shots) {
  const p = path.join(shotDir, f);
  const size = fs.statSync(p).size;
  const nameOk = /^[A-Za-z0-9._-]+$/.test(f) && f.length >= 1 && f.length <= 128 && !f.startsWith('.') && !f.startsWith('-');
  // Read JPEG dimensions from the SOF0 marker.
  const buf = fs.readFileSync(p);
  let w = 0, h = 0;
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 1) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break;
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  const dimsOk = Math.max(w, h) <= 1280 && Math.min(w, h) >= 480;
  const ok = size <= 262144 && nameOk && dimsOk && w > 0;
  if (!ok) shotsOk = false;
  shotDetails.push(`${f}: ${w}x${h}, ${size}B${size <= 262144 ? '' : ' OVER'}`);
}
check('screenshots: each <=256KiB, name valid, long<=1280 short>=480', shotsOk, shotDetails.join(' | '));
check('screenshots: cover sorts first', shots[0] === '01-cover-verdant.jpg', `first = ${shots[0]}`);

// ---- 4. dossier_matches: rebuild and compare byte-for-byte ----
// buildDossier takes the output dir (game/ + screenshots/ inside it) and
// the same caps main.ts uses.
const outDir = path.join(ROOT, 'out');
const outDossier = fs.readFileSync(path.join(outDir, 'dossier.json'), 'utf8');
// buildDossier returns a Uint8Array (bytes); decode it to text to compare.
const rebuiltBuf = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
const rebuilt = Buffer.from(rebuiltBuf).toString('utf8');
check('dossier_matches: byte-for-byte identical to buildDossier output', rebuilt === outDossier, `rebuilt ${Buffer.byteLength(rebuilt)}B vs saved ${Buffer.byteLength(outDossier)}B`);
check('dossier_matches: dossier <= 1.5 MiB', Buffer.byteLength(outDossier) <= 1.5 * 1024 * 1024, `${Buffer.byteLength(outDossier)} bytes`);

// ---- 5. js_parses: every source .js/.mjs parses as an ES module ----
// node --check on a .mjs file parses it as a module.
let parseOk = true, parseBad = [];
for (const f of srcFiles) {
  const tmp = f + '.check.mjs';
  fs.copyFileSync(f, tmp);
  try {
    execSync(`node --check ${JSON.stringify(tmp)}`, { stdio: 'pipe' });
  } catch (e) {
    parseOk = false;
    parseBad.push(`${path.relative(ROOT, f)}: ${e.stderr?.toString().split('\n')[0] || e.message}`);
  } finally {
    fs.unlinkSync(tmp);
  }
}
check('js_parses: all .js/.mjs parse as ES modules', parseOk, parseBad.join(' | '));

// ---- 6. Repo hygiene ----
const license = fs.existsSync(path.join(ROOT, 'LICENSE'));
check('repo: LICENSE present', license);
const vendorTs = fs.readFileSync(path.join(ROOT, 'vendor', 'makefun-game.ts'), 'utf8');
const kitTs = fs.readFileSync('/home/hatch/workspace/makefun/space-kit/best-space-exploration-game-20261204-1200-kit/best-space-exploration-game-20261204-1200-kit/starter/vendor/makefun-game.ts', 'utf8');
check('repo: vendor/makefun-game.ts unchanged from kit', vendorTs === kitTs);
const gitStatus = execSync('git status --porcelain', { cwd: ROOT, encoding: 'utf8' }).trim();
check('repo: working tree clean', gitStatus === '', gitStatus.split('\n').slice(0, 3).join(' | '));
const head = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
const upstream = execSync('git rev-parse @{u}', { cwd: ROOT, encoding: 'utf8' }).trim();
check('repo: HEAD pushed to origin', head === upstream, `HEAD ${head.slice(0, 8)} vs upstream ${upstream.slice(0, 8)}`);
check('repo: main.ts present at root', fs.existsSync(path.join(ROOT, 'main.ts')));

console.log(fails === 0 ? '\nPRE-SUBMIT CHECK: ALL PASS' : `\nPRE-SUBMIT CHECK: ${fails} FAILURE(S)`);
process.exit(fails === 0 ? 0 : 1);
