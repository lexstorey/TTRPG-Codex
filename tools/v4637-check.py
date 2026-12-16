#!/usr/bin/env python3
"""
tools/v4637-check.py — v46.37 (Dave, 2026-12-16): Battle › Fleet's squadron
rows read like Ship › Fleet's table.

  1  one header row AV · Damage · DV · Hits above the squadrons (and the flagship)
  2  each row: the commodore's face, the name over "commodore · 3 heavy · heavy
     guns", then the four figures in that order, each under its heading
  3  the hits bar and "N of M afloat · hp/max" under them
  4  at 360, 390 and 1280px nothing spills: the figures fit, the name keeps
     at least 50px, and the row stays one button (tap still opens the sheet)

Synthetic records only. Run:
  python3 -m http.server 8899   (app root)
  python3 tools/v4637-check.py
"""
import json
import os
import sys
import importlib.util

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("v4636", os.path.join(HERE, "v4636-check.py"))
v4636 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4636)
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


MEASURE = """() => {
  const card = document.querySelector('section.sbt-card[aria-labelledby=btSq]');
  const cols = card && card.querySelector('.sbt-sq-cols');
  const row = card && card.querySelector('.sbt-squad');
  if (!cols || !row) return null;
  const mid = el => Math.round(el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2);
  const cells = row.querySelector('.sbt-sq-cells');
  const name = row.querySelector('.sbt-sq-name');
  const r = row.getBoundingClientRect(), c = cells.getBoundingClientRect();
  return {
    heads: [...cols.children].map(x => x.textContent),
    headMid: [...cols.children].map(mid),
    cells: [...cells.children].map(x => x.textContent),
    cellMid: [...cells.children].map(mid),
    face: !!row.querySelector('.fl-face'),
    faceText: row.querySelector('.fl-face')?.textContent || '',
    name: name.querySelector('b').textContent,
    sub: name.querySelector('small')?.textContent || '',
    nameW: Math.round(name.getBoundingClientRect().width),
    inside: c.right <= r.right + 0.5 && c.left >= r.left,
    overflow: [...cells.children].some(x => x.scrollWidth > x.clientWidth + 1),
    bar: !!row.querySelector('.sh-bar .sh-fill'),
    foot: row.querySelector('.sbt-sq-foot')?.textContent || '',
    flagHeads: [...(document.querySelector('.sbt-flagship .sbt-sq-cols') || {children: []}).children].map(x => x.textContent),
    flagSub: document.querySelector('.sbt-flagship .sbt-sq-name small')?.textContent || '',
  };
}"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        for w, h in [(360, 780), (390, 844), (1280, 900)]:
            pg = b.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce")
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE, wait_until="load")
            pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof Battle !== 'undefined'", timeout=20000)
            pg.wait_for_timeout(600)
            pg.evaluate(v4636.SETUP)
            pg.evaluate("""() => { state.npcs = (state.npcs || []).concat([{ id: 'npcM', name: 'Merril Pegsworthy' }]);
              state.fleetSheet.squadrons[0].commodoreLink = 'npc:npcM'; }""")
            pg.evaluate("() => AppNav.pick('ship', 'actions')")
            pg.wait_for_timeout(600)
            m = pg.evaluate(MEASURE)
            tag = f"@{w}"
            check(f"1 {tag} the header reads AV · Damage · DV · Hits", bool(m) and m["heads"] == ["AV", "Damage", "DV", "Hits"], json.dumps(m and m["heads"]))
            if not m:
                pg.close()
                continue
            check(f"1 {tag} the flagship has the same header", m["flagHeads"] == ["AV", "Damage", "DV", "Hits"], json.dumps(m["flagHeads"]))
            check(f"2 {tag} the commodore's face", m["face"] and m["faceText"] == "MP", m["faceText"])
            check(f"2 {tag} name over commodore · ships · guns", m["name"] == "Drale’s Eagles" and m["sub"] == "Merril Pegsworthy · 3 heavy · heavy guns", json.dumps([m["name"], m["sub"]]))
            check(f"2 {tag} the flagship's line has no count", m["flagSub"] == "light · light guns", m["flagSub"])
            check(f"2 {tag} figures in order", m["cells"] == ["+7", "2d8 + 2", "15", "60"], json.dumps(m["cells"]))
            check(f"2 {tag} each under its heading", all(abs(a - c) <= 2 for a, c in zip(m["headMid"], m["cellMid"])), json.dumps([m["headMid"], m["cellMid"]]))
            check(f"3 {tag} the bar and the afloat line under them", m["bar"] and m["foot"] == "3 of 3 afloat · 60/60", m["foot"])
            check(f"4 {tag} the figures fit the row", m["inside"] and not m["overflow"], json.dumps([m["inside"], m["overflow"]]))
            check(f"4 {tag} the name keeps 50px", m["nameW"] >= 50, str(m["nameW"]))
            pg.click(".sbt-squad:has-text('Drale')")
            pg.wait_for_timeout(300)
            check(f"4 {tag} a tap opens the squadron", "Take a hit" in pg.evaluate("() => document.querySelector('#modal').innerText"))
            pg.close()
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
