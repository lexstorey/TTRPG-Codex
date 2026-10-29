#!/usr/bin/env python3
"""
tools/app-icons-build.py — v46.15. Renders the home-screen icons from
design/codex-plus-icon.svg (Chromium at 1254px, then a Lanczos downscale):

  android-chrome-192x192.png / -512x512.png            purpose "any", book at 82%
  android-chrome-maskable-192x192.png / -512x512.png   purpose "maskable", book at 68%

Alex: the launcher icon looked "too zoomed in" — Android crops a maskable icon to
its shape, so the book needs room around it. The favicons and apple-touch-icon
are not touched.

Run:  python3 tools/app-icons-build.py
"""
import base64, io, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from PIL import Image
svg = open(os.path.join(ROOT, 'design', 'codex-plus-icon.svg')).read()
uri = 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()
def wrap(scale):
    # the book's centre is (627, 598); scale about it and put it back at the middle
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1254 1254" width="1254" height="1254"><rect width="1254" height="1254" fill="#26170F"/>
<g transform="translate(627 640) scale({scale}) translate(-627 -598)"><image href="{uri}" width="1254" height="1254"/></g></svg>'''
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1254, 'height': 1254})
    for name, scale in (('any', 0.82), ('maskable', 0.68)):
        pg.set_content(f'<html><body style="margin:0;background:#26170F">{wrap(scale)}</body></html>')
        pg.wait_for_timeout(300)
        out[name] = Image.open(io.BytesIO(pg.screenshot(clip={'x':0,'y':0,'width':1254,'height':1254}))).convert('RGB')
    b.close()
R = ROOT + os.sep
for size in (192, 512):
    out['any'].resize((size, size), Image.LANCZOS).save(f'{R}android-chrome-{size}x{size}.png', optimize=True)
    out['maskable'].resize((size, size), Image.LANCZOS).save(f'{R}android-chrome-maskable-{size}x{size}.png', optimize=True)
print('ok')
