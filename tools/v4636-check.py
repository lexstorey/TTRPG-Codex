#!/usr/bin/env python3
"""
tools/v4636-check.py — v46.36 (Dave's fleet list, 2026-12-16).

  1  Ship › Fleet's table on a desktop reads Squadron · AV · Damage · DV · Hits
     (attack beside damage, defence beside hits)
  2  Battle › Fleet gives the flagship a hits bar like a squadron's
  3  the damage dialog says what is left, not "At 0 hits the flagship is
     destroyed", and shows what the hit leaves as you type
  4  a hit sinks ships as the hits fall (3 × 20 = 60, hit for 20 → 2 afloat)
     and Battle shows it at once, not after the commit
  5  the squadron editor takes hits and repairs, and comes back with what
     was typed in it kept

Synthetic records only. Run:
  python3 -m http.server 8899   (app root)
  python3 tools/v4636-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SETUP = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
  App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  state.battle = { stage: 'fleet' };
  state.fleetSheet = state.fleetSheet || {};
  state.fleetSheet.flagship = Object.assign(state.fleetSheet.flagship || {}, { name: 'The Eternal', shipType: 'light', armament: 'light', hp: 10, dv: '15', av: '+5' });
  state.fleetSheet.squadrons = [
    { id: 'sq1', name: 'Drale’s Eagles', shipType: 'heavy', shipCount: 3, armament: 'heavy', hp: 60, dv: '15', av: '+7', specialShipIds: [] },
    { id: 'sq2', name: 'Lucky Gamble', shipType: 'moderate', shipCount: 6, armament: 'medium', hp: 90, dv: '15', av: '+6', specialShipIds: [] }];
}"""


def shot(pg, name):
    if SHOTS:
        pg.screenshot(path=os.path.join(SHOTS, name))


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []

        # 1 — the desktop table
        pg = b.new_page(viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof FleetScreen !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SETUP)
        pg.evaluate("() => AppNav.pick('ship', 'fleet')")
        pg.wait_for_timeout(600)
        cols = pg.evaluate("() => [...document.querySelectorAll('.fl-cols span')].map(s => s.textContent)")
        check("1 the columns are AV · Damage · DV · Hits", cols == ["Squadron", "AV", "Damage", "DV", "Hits"], json.dumps(cols))
        cells = pg.evaluate("() => [...document.querySelector('.fl-squad .fl-cells').children].map(s => s.textContent)")
        check("1 the cells follow them", cells == ["+7", "2d8 + 2", "15", "60"], json.dumps(cells))
        line = pg.evaluate("""() => { const h = [...document.querySelectorAll('.fl-cols span')].slice(1).map(s => Math.round(s.getBoundingClientRect().left));
          const c = [...document.querySelector('.fl-squad .fl-cells').children].map(s => Math.round(s.getBoundingClientRect().left)); return { h, c }; }""")
        check("1 each heading sits over its cell", all(abs(a - b) <= 4 for a, b in zip(line["h"], line["c"])), json.dumps(line))
        shot(pg, "fleet-table.png")
        pg.close()

        # 2–5 — a phone
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof Battle !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SETUP)
        pg.evaluate("() => AppNav.pick('ship', 'actions')")
        pg.wait_for_timeout(600)
        fl = pg.evaluate("""() => { const c = document.querySelector('.sbt-flagship'); return c && { bar: !!c.querySelector('.sh-bar .sh-fill'),
          w: c.querySelector('.sh-fill')?.style.width, text: c.textContent.replace(/\\s+/g, ' ').trim() }; }""")
        check("2 the flagship has a hits bar", bool(fl) and fl["bar"] and fl["w"] == "100%", json.dumps(fl))
        cells = pg.evaluate("() => [...(document.querySelector('.sbt-flagship .sbt-sq-cells') || {children: []}).children].map(x => x.textContent)")
        check("2 and its hits, AV and DV (v46.37: as cells)", bool(fl) and "10/10" in fl["text"] and cells == ["+5", "1d4 + 1", "15", "10"], json.dumps([fl, cells]))
        shot(pg, "battle-fleet.png")

        pg.click(".sbt-flagship .sbt-squad")
        pg.wait_for_timeout(300)
        t = pg.evaluate("() => document.querySelector('#modal').innerText")
        check("3 no 'At 0 hits' statement", "At 0 hits" not in t, t[:200])
        check("3 it says what is left", "Now: 10 of 10 hits" in t, t[:200])
        pg.click("#modal button:has-text('Cancel')")
        pg.wait_for_timeout(200)

        pg.click(".sbt-squad:has-text('Drale')")
        pg.wait_for_timeout(300)
        pg.click("#modal button:has-text('Take a hit')")
        pg.wait_for_timeout(300)
        t = pg.evaluate("() => document.querySelector('#modal').innerText")
        check("3 a squadron says hits, ships and what sinks one", "Now: 60 of 60 hits · 3 of 3 ships afloat" in t and "Every 20 hits lost sinks a ship" in t, t[:300])
        pg.fill("#fleetDmgAmount", "20")
        after = pg.evaluate("() => document.getElementById('fleetDmgAfter').textContent")
        check("3 typing shows what the hit leaves", after == "After: 40 of 60 hits · 2 of 3 ships afloat (1 sunk)", after)
        shot(pg, "damage.png")
        pg.click("#modal button:has-text('Apply damage')")
        pg.wait_for_timeout(300)
        r = pg.evaluate("""() => { const s = state.fleetSheet.squadrons[0]; const row = [...document.querySelectorAll('.sbt-squad')].find(x => x.textContent.includes('Drale'));
          return { hp: s.hp, afloat: Fleet.shipsAfloat(s), dice: Fleet.damageText(s), row: row && row.textContent.replace(/\\s+/g, ' ') }; }""")
        check("4 the hit sinks a ship", r["hp"] == 40 and r["afloat"] == 2 and r["dice"] == "1d8 + 1", json.dumps(r))
        check("4 Battle shows it at once", bool(r["row"]) and "2 of 3 afloat · 40/60" in r["row"], json.dumps(r))

        # 5 — the editor
        pg.evaluate("() => AppNav.pick('ship', 'fleet')")
        pg.wait_for_timeout(500)
        pg.click(".fl-squad:has-text('Drale')")
        pg.wait_for_timeout(300)
        h = pg.evaluate("() => document.querySelector('#modal .fl-hits')?.textContent.replace(/\\s+/g, ' ').trim()")
        check("5 the editor shows hits now", bool(h) and "40 of 60 · 2 of 3 afloat" in h, str(h))
        pg.fill("#flNotes", "kept while hit")
        pg.click("#modal .fl-hits button:has-text('Take a hit')")
        pg.wait_for_timeout(300)
        pg.fill("#fleetDmgAmount", "25")
        pg.click("#modal button:has-text('Apply damage')")
        pg.wait_for_timeout(400)
        e = pg.evaluate("""() => ({ hits: document.querySelector('#modal .fl-hits')?.textContent.replace(/\\s+/g, ' ').trim(),
          notes: document.getElementById('flNotes')?.value, hp: state.fleetSheet.squadrons[0].hp })""")
        check("5 a hit from the editor comes back to it", bool(e["hits"]) and "15 of 60 · 1 of 3 afloat" in e["hits"] and e["hp"] == 15, json.dumps(e))
        check("5 with what was typed kept", e["notes"] == "kept while hit", json.dumps(e))
        shot(pg, "editor.png")
        pg.click("#modal .fl-hits button:has-text('Repair')")
        pg.wait_for_timeout(300)
        pg.fill("#fleetDmgAmount", "45")
        pg.click("#modal button:has-text('Repair')")
        pg.wait_for_timeout(400)
        e = pg.evaluate("() => ({ hp: state.fleetSheet.squadrons[0].hp, hits: document.querySelector('#modal .fl-hits')?.textContent })")
        check("5 Repair brings the ships back", e["hp"] == 60 and "3 of 3 afloat" in (e["hits"] or ""), json.dumps(e))
        pg.wait_for_timeout(2800)
        check("5 the hits are committed", pg.evaluate("() => UndoHistory.stack[0] && UndoHistory.stack[0].label") == "Fleet damage")

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
