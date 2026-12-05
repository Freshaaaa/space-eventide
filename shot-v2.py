#!/usr/bin/env python3
"""Regenerate EVENTIDE v2 screenshots: render ?shot=1..4 at 2560x1440 in
headless Chrome, LANCZOS downscale + UnsharpMask to 1280x720 JPEG q92.
Each must be <= 256 KiB (game-kit cap)."""
import subprocess, os, sys
from PIL import Image, ImageFilter

CHROME = '/home/hatch/workspace/chrome/opt/google/chrome/chrome'
BASE = 'http://localhost:8080/game/index.html'
OUT = '/home/hatch/workspace/makefun/space-eventide/screenshots'
NAMES = {
    1: '01-cover-verdant.jpg',
    2: '02-belt-mining.jpg',
    3: '03-tempest-scan.jpg',
    4: '04-kestrel-gate.jpg',
}
os.makedirs(OUT, exist_ok=True)
os.makedirs('/tmp/evt-shots', exist_ok=True)

for n in (1, 2, 3, 4):
    raw = f'/tmp/evt-shots/shot{n}.png'
    # Fresh profile each shot so no state leaks between frames.
    subprocess.run(['rm', '-rf', '/tmp/chrome-shot-profile'], check=False)
    cmd = [CHROME, '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
           '--disable-gpu', '--hide-scrollbars',
           '--user-data-dir=/tmp/chrome-shot-profile',
           '--window-size=2560,1440', '--screenshot=' + raw,
           '--virtual-time-budget=8000', f'{BASE}?shot={n}']
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if not os.path.exists(raw):
        print(f'shot {n}: FAILED — no png ({r.stderr[-300:]})')
        sys.exit(1)
    img = Image.open(raw).convert('RGB')
    img = img.resize((1280, 720), Image.LANCZOS)
    img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=80, threshold=2))
    dst = os.path.join(OUT, NAMES[n])
    img.save(dst, 'JPEG', quality=92)
    kb = os.path.getsize(dst) / 1024
    print(f'shot {n}: {NAMES[n]} {kb:.0f} KiB {"OK" if kb <= 256 else "OVER CAP"}')
    if kb > 256:
        sys.exit(1)
print('all 4 screenshots done')
