#!/usr/bin/env python3
"""
tools/v4623-check.py — v46.23 manning the ship, and device Back inside a screen
(126-loadout.js, 124-battle.js, 22-device-back.js, 127-view-back.js).

  1  the crew bar: crew, sailing, guns and spare match Rules (crewBalance),
     on Loadout and on a side page
  2  a switch says what it costs ("3 crew"); switching one on moves the bar
     and shows "+3 at the guns"
  3  going short asks first: Leave it keeps it off, Man it anyway mans it;
     the bar turns red with "N short"
  4  readiness: "1 more light ballista manned and starboard can broadside",
     "Broadside ready" once four are manned
  5  Man all · Stand down act on the deck shown; Man what we can mans the
     hardest-hitting weapons that fit the crew left after sailing
  6  the weapon picker says what fitting it takes and leaves
  7  Battle's crew tile says "N short" and opens Loadout
  8  device Back: a Loadout page → Loadout → the tab before → out of Ship;
     Events → Calendar; a Table tab → the one before
  9  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4623-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SETUP = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
  App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  // every side empty, then: starboard top 1-6 light ballistae, three manned
  state.weaponSlots.forEach(s => { s.weaponId = 'none'; s.manned = false; });
  state.weaponSlots.filter(s => s.arc === 'Right').forEach(s => { const m = s.position.match(/^Top ([1-6])$/); if (m) { s.weaponId = 'ballista-light'; s.manned = Number(m[1]) <= 3; } });
  const bow = state.weaponSlots.find(s => s.arc === 'Front'); bow.weaponId = 'catapult-standard'; bow.manned = false;
  state.ship.currentCrew = 50; state.ship.operatingCrewRequired = 30;
}"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof Loadout !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        ev = pg.evaluate
        ev(SETUP)
        ev("() => AppNav.pick('codex', 'all')")
        pg.wait_for_timeout(300)
        ev("() => AppNav.pick('ship', 'helm')")
        pg.wait_for_timeout(300)
        ev("() => AppNav.pick('ship', 'loadout')")
        pg.wait_for_timeout(400)
        bar = lambda: ev("() => document.querySelector('.ld-crew .ld-crew-line').textContent.replace(/\\s+/g, ' ').trim()")

        # 1 — 50 crew, 30 to sail, 3 ballistae × 3 = 9 at the guns → 11 spare
        t = bar()
        check("1 the crew bar on Loadout", t.startswith("Crew 50") and "sailing 30 · guns 9 · 11 spare" in t, t)
        check("1 it agrees with Rules", ev("() => Rules.crewBalance()") == 11)
        ev("() => Loadout.open('side', 'Right')")
        pg.wait_for_timeout(300)
        check("1 and on a side page", "11 spare" in bar(), bar())

        # 2
        sw = ev("() => [...document.querySelectorAll('.ld-slot .ld-switch')].map(l => l.textContent.replace(/\\s+/g, ' ').trim())")
        check("2 each switch says its crew", len(sw) == 6 and all(x == "Manned3 crew" for x in sw), json.dumps(sw))
        pg.locator(".ld-slot input[role=switch]").nth(3).check()
        pg.wait_for_timeout(400)
        t = bar()
        check("2 switching one on moves the bar", "guns 12 · 8 spare" in t and "+3 at the guns" in t, t)

        # 4 (four manned now)
        band = ev("() => document.querySelector('.ld-band').textContent")
        check("4 four manned: broadside ready", "broadside ready" in band, band)
        pg.locator(".ld-slot input[role=switch]").nth(3).uncheck()
        pg.wait_for_timeout(400)
        band = ev("() => document.querySelector('.ld-band').textContent")
        check("4 three manned: says what's missing", "1 more light ballista manned and starboard can broadside" in band, band)

        # 3 — leave 1 spare, then try to man a 3-crew weapon
        ev("() => { state.ship.currentCrew = 40; Render.all(); }")
        pg.wait_for_timeout(300)
        pg.locator(".ld-slot input[role=switch]").nth(4).check()
        pg.wait_for_timeout(400)
        asked = ev("() => document.getElementById('modal')?.textContent || ''")
        check("3 going short asks first", "Man it anyway" in asked and "2 short" in asked, asked[:160])
        pg.click("#modal button:has-text('Leave it')")
        pg.wait_for_timeout(400)
        check("3 Leave it keeps it off", ev("() => state.weaponSlots.find(s => s.arc === 'Right' && s.position === 'Top 5').manned") is False
              and pg.locator(".ld-slot input[role=switch]").nth(4).is_checked() is False)
        pg.locator(".ld-slot input[role=switch]").nth(4).check()
        pg.wait_for_timeout(400)
        pg.click("#modal button:has-text('Man it anyway')")
        pg.wait_for_timeout(400)
        t = bar()
        check("3 Man it anyway mans it, and the bar says how short", ev("() => state.weaponSlots.find(s => s.arc === 'Right' && s.position === 'Top 5').manned") is True
              and "2 short" in t and ev("() => document.querySelector('.ld-crew').classList.contains('is-short')"), t)

        # 5
        ev("() => { state.ship.currentCrew = 80; Render.all(); }")
        pg.wait_for_timeout(300)
        pg.click(".ld-quick button:has-text('Man all')")
        pg.wait_for_timeout(400)
        check("5 Man all mans the deck shown", ev("() => state.weaponSlots.filter(s => s.arc === 'Right' && s.weaponId !== 'none').every(s => s.manned)"))
        pg.click(".ld-quick button:has-text('Stand down')")
        pg.wait_for_timeout(400)
        check("5 Stand down stands it down", ev("() => state.weaponSlots.filter(s => s.arc === 'Right' && s.weaponId !== 'none').every(s => !s.manned)"))
        # 30 to sail, 40 crew → 10 for the guns: the catapult (25 dmg, 5 crew) first, then one ballista (3)
        ev("() => { state.ship.currentCrew = 40; Loadout.back(); }")
        pg.wait_for_timeout(300)
        pg.click(".ld-quick button:has-text('Man what we can')")
        pg.wait_for_timeout(400)
        r = ev("() => ({ bow: state.weaponSlots.find(s => s.arc === 'Front' && s.weaponId !== 'none').manned, balls: state.weaponSlots.filter(s => s.arc === 'Right' && s.manned).length, spare: Rules.crewBalance() })")
        check("5 Man what we can: hardest-hitting first, within the crew", r == {"bow": True, "balls": 1, "spare": 2}, json.dumps(r))

        # 6
        slot = ev("() => state.weaponSlots.find(s => s.arc === 'Right' && s.weaponId === 'none' && /^Top/.test(s.position)).id")
        ev(f"() => {{ Loadout.pick('{slot}'); Loadout.choose('ballista-heavy'); }}")
        pg.wait_for_timeout(300)
        line = ev("() => document.querySelector('.ld-pick-crew')?.textContent || ''")
        check("6 the picker says what it takes and leaves", line == "Takes 4 crew · leaves 2 short" and ev("() => document.querySelector('.ld-pick-crew').classList.contains('is-short')"), line)
        ev("() => Modal.close()")

        # 7
        ev("() => { state.ship.currentCrew = 30; AppNav.pick('ship', 'actions'); }")
        pg.wait_for_timeout(400)
        tile = ev("() => document.querySelector('.sbt-vital[data-vital=\"crew\"]').textContent.replace(/\\s+/g, ' ').trim()")
        check("7 Battle's crew tile says how short", tile == "8 short30", tile)
        pg.click(".sbt-vital[data-vital='crew']")
        pg.wait_for_timeout(500)
        check("7 and opens Loadout", ev("() => App.shipPane()") == "loadout" and ev("() => !!document.querySelector('.ld-crew.is-short')"))

        # 8 — Codex → Helm → Loadout → Battle → Loadout → a side, then Back
        ev("() => { state.ship.currentCrew = 80; AppNav.pick('codex', 'all'); }")
        pg.wait_for_timeout(300)
        for ch in ("helm", "loadout"):
            ev(f"() => AppNav.pick('ship', '{ch}')")
            pg.wait_for_timeout(300)
        ev("() => Loadout.open('side', 'Left')")
        pg.wait_for_timeout(200)

        def back():
            ev("() => history.back()")
            pg.wait_for_timeout(450)
            return ev("() => ({ screen: activeScreen, pane: App.shipPane(), view: Loadout.view().kind })")
        s1 = back()
        check("8 Back from a side goes to Loadout", s1 == {"screen": "overview", "pane": "loadout", "view": "main"}, json.dumps(s1))
        s2 = back()
        check("8 then to the tab before (Helm)", s2["screen"] == "overview" and s2["pane"] == "helm", json.dumps(s2))
        s3 = back()
        check("8 then out of Ship", s3["screen"] == "codex", json.dumps(s3))
        ev("() => { AppNav.pick('calendar', 'calendar'); }")
        pg.wait_for_timeout(300)
        ev("() => AppNav.pick('calendar', 'events')")
        pg.wait_for_timeout(300)
        ev("() => history.back()")
        pg.wait_for_timeout(450)
        check("8 Events → Calendar", ev("() => activeScreen === 'calendar' && App.calendarView() === 'calendar'"))
        ev("() => AppNav.pick('table', 'party')")
        pg.wait_for_timeout(300)
        ev("() => AppNav.pick('table', 'dice')")
        pg.wait_for_timeout(300)
        ev("() => history.back()")
        pg.wait_for_timeout(450)
        check("8 a Table tab → the one before", ev("() => activeScreen === 'admin' && App.tableView() === 'party'"))
        ev("() => history.back()")
        pg.wait_for_timeout(450)
        check("8 then the screen before (Calendar)", ev("() => activeScreen") == "calendar")

        check("9 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
