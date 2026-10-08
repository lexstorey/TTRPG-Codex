#!/usr/bin/env python3
"""
tools/layout-check.py — v41.58

Companion to contrast-check.py. That one asks "can this be read"; this one asks
"does this look built on purpose".

Three defects, all found by measuring the rendered page rather than reading CSS:

  TOUCHING   Two stacked siblings, both with a visible surface (background or
             border), separated by 0-2px. They are not overlapping, but a
             parchment slab whose bottom edge is exactly the top edge of the
             next slab reads as clipping. This is the single most common
             complaint about the app's polish.

  OVERLAP    Two in-flow siblings whose boxes genuinely intersect. Absolutely
             positioned, fixed and sticky elements are skipped, because
             deliberate layering is not a bug.

  BLEED      A translucent background (alpha 0.05-0.95) sitting on a backdrop
             whose luminance is far from the surface's own colour, at an alpha
             high enough (>=0.45) to be a surface rather than a tint. This is
             the one that produced the grey slabs: .empty is a 72% parchment,
             which is invisible over a parchment card and muddy grey over the
             dark hull. Same declaration, two very different results.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/layout-check.py
"""

import json
import sys

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print("playwright is required: pip install playwright && playwright install chromium")
    sys.exit(2)

BASE = "http://localhost:8899/index.html"

# Same sweep as contrast-check.py, so the two tools agree on what "the app" is.
VIEWS = [
    ("Overview",       "App.go('overview')"),
    ("Ship/Helm",      "App.go('overview'); App.switchShipPane('helm')"),
    ("Ship/Stores",    "App.go('stores')"),
    ("Ship/Loadout",   "App.go('loadout')"),
    ("Ship/Actions",   "App.go('actions')"),
    ("Spoils/Coin",    "App.go('treasure'); App.switchTreasurePane('coin')"),
    ("Spoils/Loot",    "App.go('treasure'); App.switchTreasurePane('loot')"),
    ("Spoils/Items",   "App.go('treasure'); App.switchTreasurePane('items')"),
    ("Holdings",       "App.go('holdings')"),
    ("Codex",          "App.go('codex')"),
    ("Maps/Places",    "App.go('maps'); App.switchMapsSegment('places')"),
    ("Maps/Charts",    "App.go('maps'); App.switchMapsSegment('charts')"),
    ("Fleet (empty)",  "(()=>{state.fleetSheet.squadrons=[];state.fleetSheet.characters=[];"
                       "state.fleetSheet.flagship={name:'',admiralNpcId:'',admiralName:'',movement:'',hp:0,maxHp:0,dv:'',av:'',damage:'',notes:''};"
                       "state.fleetSheet.doctrine='';App.go('fleet');})()"),
    ("Fleet (full)",   "(()=>{const fs=state.fleetSheet;fs.doctrine='gunners';"
                       "fs.squadrons=[{id:'lc1',name:'Red Watch',shipType:'moderate',shipCount:4,armament:'medium',hp:40,specialShipIds:[]}];"
                       "fs.characters=[{id:'lc2',link:'',name:'Old Mott',notes:'Weather-witch.'}];"
                       "fs.flagship={name:'Dowager Queen',admiralNpcId:'',admiralName:'Nimbus',movement:'3 squares',hp:30,maxHp:40,dv:'16',av:'+8',damage:'2d8 + 3',notes:''};"
                       "App.go('fleet');})()"),
    # v41.64: the Council screen, seeded — the chamber's seats are absolutely
    # positioned and skipped by the overlap pass, but the summary strip, the
    # chamber frame and the legend beneath it are ordinary in-flow siblings.
    ("Council",        "(()=>{const n=(state.npcs||[]).slice(0,2);"
                       "n.forEach((x,i)=>{x.council=true;x.pirateLord=true;x.councilAllegiance=i?'allied':'hostile';});"
                       "if(n[0]) state.councilHeadNpcId=String(n[0].id);"
                       "App.go('council');})()"),
    ("Council (empty)", "(()=>{(state.npcs||[]).forEach(x=>{x.council=false;x.pirateLord=false;});"
                       "state.councilHeadNpcId='';App.go('council');})()"),
    ("Calendar",       "App.go('calendar')"),
    ("More",           "App.go('more')"),
]

# Elements that are meant to sit flush or to layer, and would otherwise be
# reported forever. Kept deliberately short: a long allowlist hides real bugs.
SKIP_CLASSES = {
    "seg", "seg-btn", "fchip", "status-chips", "nav", "bottom-nav", "topbar",
    "map-level-bar", "map-level-chip", "fleet-quick", "swipe-pill",
    "toast", "toast-action", "modal", "sheet",
}

PROBE = r"""
(() => {
  const SKIP = new Set(__SKIP__);
  const out = { touching: [], overlap: [], bleed: [] };

  const parse = c => {
    const m = String(c || '').match(/[\d.]+/g);
    if (!m) return null;
    return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 };
  };
  const lum = c => {
    const ch = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  };
  const path = el => {
    const bits = [];
    let n = el, hops = 0;
    while (n && n.nodeType === 1 && hops++ < 3) {
      let s = n.tagName.toLowerCase();
      if (n.id) { bits.unshift(s + '#' + n.id); break; }
      const cls = [...n.classList].slice(0, 2).join('.');
      if (cls) s += '.' + cls;
      bits.unshift(s);
      n = n.parentElement;
    }
    return bits.join(' > ');
  };
  const skip = el => [...el.classList].some(c => SKIP.has(c));
  const surfaced = cs => {
    const bg = parse(cs.backgroundColor);
    const hasBg = bg && bg.a > 0.05;
    const hasBorder = parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0;
    return hasBg || hasBorder || cs.backgroundImage !== 'none';
  };
  // Effective backdrop: first ancestor painting a near-opaque colour.
  const backdrop = el => {
    let n = el.parentElement;
    while (n) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0.9) return c;
      n = n.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };

  const boxes = [];
  const all = [...document.querySelectorAll('.screen.active *, #modal *, #sheet *')];
  for (const el of all) {
    if (skip(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 12) continue;

    // ---- BLEED ----
    const bg = parse(cs.backgroundColor);
    // Alpha below ~0.45 is a TINT: white-at-6% on the hull is a deliberate
    // subtle panel, not a mistake. The defect is a surface painted at high
    // alpha for one backdrop and then shown on the opposite one, which lands
    // in an ugly middle -- that is what produced the grey slabs.
    if (bg && bg.a >= 0.45 && bg.a <= 0.95 && cs.backgroundImage === 'none') {
      const back = backdrop(el);
      const surfaceLum = lum(bg);
      const backLum = lum(back);
      if (Math.abs(surfaceLum - backLum) > 0.25) {
        out.bleed.push({
          sel: path(el),
          alpha: +bg.a.toFixed(2),
          surface: `rgb(${bg.r},${bg.g},${bg.b})`,
          backdrop: `rgb(${back.r},${back.g},${back.b})`,
          delta: +Math.abs(surfaceLum - backLum).toFixed(2)
        });
      }
    }

    // ---- collect for the cross-parent pass ----
    // Two things make a box lie about where it is painted:
    //   * living inside a collapsed <details>, which still measures children;
    //   * living inside a clipping ancestor, where anything outside the clip
    //     is simply not drawn and so cannot collide with anything.
    // Both produced dozens of phantom overlaps on the first widened run.
    if (surfaced(cs) && !['absolute', 'fixed', 'sticky'].includes(cs.position)) {
      let hidden = false, clip = { top: -1e6, left: -1e6, right: 1e6, bottom: 1e6 };
      for (let n = el.parentElement; n; n = n.parentElement) {
        if (n.tagName === 'DETAILS' && !n.open) { hidden = true; break; }
        const ncs2 = getComputedStyle(n);
        if (['hidden', 'auto', 'scroll'].includes(ncs2.overflowX) ||
            ['hidden', 'auto', 'scroll'].includes(ncs2.overflowY)) {
          const nr2 = n.getBoundingClientRect();
          clip.top = Math.max(clip.top, nr2.top);
          clip.left = Math.max(clip.left, nr2.left);
          clip.right = Math.min(clip.right, nr2.right);
          clip.bottom = Math.min(clip.bottom, nr2.bottom);
        }
      }
      if (!hidden) {
        const vis = {
          top: Math.max(r.top, clip.top), left: Math.max(r.left, clip.left),
          right: Math.min(r.right, clip.right), bottom: Math.min(r.bottom, clip.bottom)
        };
        if (vis.right - vis.left > 12 && vis.bottom - vis.top > 8) boxes.push({ el, r: vis, cs });
      }
    }

    // ---- TOUCHING / OVERLAP, against the next in-flow sibling ----
    const next = el.nextElementSibling;
    if (!next || skip(next)) continue;
    const ncs = getComputedStyle(next);
    if (['absolute', 'fixed', 'sticky'].includes(cs.position)) continue;
    if (['absolute', 'fixed', 'sticky'].includes(ncs.position)) continue;
    if (ncs.display === 'none' || ncs.visibility === 'hidden') continue;
    if (!surfaced(cs) || !surfaced(ncs)) continue;
    const nr = next.getBoundingClientRect();
    if (nr.width < 24 || nr.height < 12) continue;
    // Side-by-side items are not stacked; only compare vertical neighbours.
    const sameColumn = Math.abs(nr.left - r.left) < 24 || Math.abs(nr.right - r.right) < 24;
    if (!sameColumn) continue;
    // Consecutive rows of the same component (list rows, table rows, settings
    // rows) are MEANT to sit flush and are separated by a rule, not a gap.
    // Reporting them would push the real defects -- two different components
    // whose edges merge -- down into noise.
    const sameComponent = el.tagName === next.tagName
      && [...el.classList].some(c => next.classList.contains(c));
    const separated = parseFloat(cs.borderBottomWidth) > 0 || parseFloat(ncs.borderTopWidth) > 0
      || parseFloat(cs.borderRightWidth) > 0 || parseFloat(ncs.borderLeftWidth) > 0;
    if (sameComponent && separated) continue;
    const gap = nr.top - r.bottom;
    if (gap < -2) {
      out.overlap.push({ sel: path(el), next: path(next), by: +Math.abs(gap).toFixed(1) });
    } else if (gap >= -2 && gap < 3) {
      out.touching.push({ sel: path(el), next: path(next), gap: +gap.toFixed(1) });
    }
  }

  // ---- CROSS-PARENT PASS ----
  // The sibling walk above cannot see a button in one section colliding with a
  // heading in the next, or a note landing on grid cards that overflowed their
  // container. Those live in different parents. This compares every surfaced
  // box against every other, skipping ancestor/descendant pairs (a child inside
  // its parent is not a collision) and anything deliberately layered.
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ox > 2 && oy > 2) {
        out.overlap.push({
          sel: path(a.el), next: path(b.el),
          by: +Math.min(ox, oy).toFixed(1), cross: true
        });
      } else if (ox > 24 && oy > -3 && oy <= 0) {
        // Same exemption as the sibling pass: repeated rows of one component
        // are meant to sit flush and carry a dividing rule.
        const same = a.el.tagName === b.el.tagName
          && [...a.el.classList].some(c => b.el.classList.contains(c));
        const ruled = parseFloat(a.cs.borderBottomWidth) > 0 || parseFloat(b.cs.borderTopWidth) > 0
          || parseFloat(a.cs.borderRightWidth) > 0 || parseFloat(b.cs.borderLeftWidth) > 0;
        if (same && ruled) continue;
        // Vertically flush across parents: edges merge into one another.
        out.touching.push({ sel: path(a.el), next: path(b.el), gap: +(-oy).toFixed(1), cross: true });
      }
    }
  }

  const dedupe = (rows, key) => {
    const seen = new Map();
    for (const row of rows) {
      const k = key(row);
      if (!seen.has(k)) seen.set(k, row);
    }
    return [...seen.values()];
  };
  out.touching = dedupe(out.touching, r => r.sel + '|' + r.next);
  out.overlap  = dedupe(out.overlap,  r => r.sel + '|' + r.next);
  out.bleed    = dedupe(out.bleed,    r => r.sel + '|' + r.alpha);
  return out;
})()
""".replace("__SKIP__", json.dumps(sorted(SKIP_CLASSES)))


def main():
    totals = {"touching": 0, "overlap": 0, "bleed": 0}
    findings = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(BASE, wait_until="networkidle")
        page.wait_for_function("typeof state !== 'undefined' && !!state.maps", timeout=20000)
        page.evaluate("""() => {
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            const dm = (state.roster || []).find(r => r.role === 'DM');
            if (dm) App.selectPlayer(dm.name);
            devMode = true;
        }""")
        page.wait_for_timeout(900)

        for name, nav in VIEWS:
            try:
                page.evaluate("() => { if (typeof Modal !== 'undefined' && Modal.close) Modal.close();"
                              "if (typeof MapEditor !== 'undefined' && MapEditor.mapId) MapEditor.close(); }")
                page.evaluate(f"() => {{ {nav} }}")
                page.wait_for_timeout(420)
                res = page.evaluate(PROBE)
            except Exception as exc:  # a scene that cannot open is worth knowing about
                print(f"  {name}: could not open ({exc})")
                continue

            counts = {k: len(v) for k, v in res.items()}
            for k in totals:
                totals[k] += counts[k]
            if any(counts.values()):
                findings.append((name, res))
                print(f"  {name}: {counts['touching']} touching, "
                      f"{counts['overlap']} overlapping, {counts['bleed']} bleeding")
            else:
                print(f"  {name}: clean")

        browser.close()

    print("\n" + "=" * 60)
    for name, res in findings:
        print(f"\n{name}")
        for row in res["overlap"]:
            print(f"   OVERLAP  {row['sel']}  into  {row['next']}  by {row['by']}px")
        for row in res["touching"]:
            print(f"   TOUCHING {row['sel']}  |  {row['next']}  gap {row['gap']}px")
        for row in res["bleed"]:
            print(f"   BLEED    {row['sel']}  alpha {row['alpha']} "
                  f"{row['surface']} on {row['backdrop']} (luminance delta {row['delta']})")

    total = sum(totals.values())
    print("\n" + "=" * 60)
    print(f"{totals['touching']} touching, {totals['overlap']} overlapping, {totals['bleed']} bleeding")
    if total:
        print("FAIL — layout defects found.")
        sys.exit(1)
    print("PASS — no layout defects found.")
    sys.exit(0)


if __name__ == "__main__":
    main()
