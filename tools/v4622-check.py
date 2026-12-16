#!/usr/bin/env python3
"""
tools/v4622-check.py — v46.22 Ship › Battle, Fleet and Loadout (124, 125, 126;
the "Ship battle" canvas boards).

  1  the Ship strip says Battle where it said Actions; Battle draws the six
     vitals and the five stages
  2  a stage tap moves everyone: state.battle.stage, by and at are set, it is
     one commit ("Moved everyone to Chase"), the line says who and when
  3  the stage is campaign data: a remote change to it merges in (mergeStates)
  4  Combat: Next round resets the turn and remembers last round's officers;
     the action sheet shows Broadside's numbers (6 light ballistae, halved:
     fail 30, save 15) and Use sets the turn's action
  5  Combat: a condition is added and removed; a repeated officer is flagged
  6  Chase: a success while we chase moves one step closer and on a round;
     at Combat range "Go to Combat" appears
  7  Sailing: route chips, the duties toggle through Actions.toggleDuty
  8  Boarding: "Grappled with" is saved
  9  Fleet: squadron rows; a squadron opens its sheet and becomes the one acting
 10  desktop: the Ship actions list sits beside Our turn
 12  Fleet screen (125): commodore faces, "Set DV, AV"; the editor's worked-out
     figures follow size, guns and ships live; Save keeps damage taken; Add
     needs a name; the doctrine sheet sets one
 13  Loadout (126): the four sides; a side by deck; Manned switches; the
     weapon picker searches, filters by kind, fits and empties a slot
 14  Loadout: modifications Fitted · Stowed · To buy, Stow moves one; the hold
     and flags page
 15  desktop: the Fleet editor panel, the Loadout table
 11  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4622-check.py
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
  state.settings.playerName = 'Alana';
  const crew = App.nonDmRoster(); (state.officers || []).forEach((o, i) => { o.name = crew[i % crew.length].name; });
  state.battle = {}; state.dailyDuties.forEach(d => d.done = false);
  // six manned light ballistae on the port side
  state.weaponSlots.filter(s => s.arc === 'Left').forEach(s => { const top = /^Top [1-6]$/.test(s.position); s.weaponId = top ? 'ballista-light' : 'none'; s.manned = top; });
  state.fleetSheet = state.fleetSheet || {};
  state.fleetSheet.squadrons = [
    { id: 'sq1', name: 'Drale’s Eagles', shipType: 'heavy', shipCount: 3, armament: 'heavy', hp: 40, dv: '15', av: '+7', specialShipIds: [] },
    { id: 'sq2', name: 'Lucky Gamble', shipType: 'moderate', shipCount: 6, armament: 'medium', hp: 90, dv: '', av: '', specialShipIds: [] }];
}"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof Battle !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SETUP)
        pg.evaluate("() => AppNav.pick('ship', 'actions')")
        pg.wait_for_timeout(500)
        ev = pg.evaluate

        # 1
        tabs = ev("() => [...document.querySelectorAll('#groupStrip .gs-tab')].map(t => t.textContent.trim())")
        check("1 the strip says Battle", "Battle" in tabs and "Actions" not in tabs, json.dumps(tabs))
        s = ev("() => ({ vitals: [...document.querySelectorAll('.sbt-vital small')].map(x => x.textContent), stages: [...document.querySelectorAll('.sbt-stage')].map(x => x.textContent) })")
        check("1 six vitals", s["vitals"] == ["Hull", "Crew", "Morale", "Supply", "Speed", "Exh."], json.dumps(s["vitals"]))
        check("1 five stages", s["stages"] == ["Sailing", "Chase", "Combat", "Boarding", "Fleet"], json.dumps(s["stages"]))

        # 2
        n0 = ev("() => UndoHistory.stack.length")
        pg.click(".sbt-stage[data-stage='chase']")
        pg.wait_for_timeout(400)
        r = ev("() => ({ b: state.battle, log: UndoHistory.stack.slice(-2).map(e => e.label), n: UndoHistory.stack.length, line: document.querySelector('.sbt-moved').textContent, on: document.querySelector('.sbt-stage.is-on').textContent })")
        check("2 the stage is set with who and when", r["b"]["stage"] == "chase" and r["b"]["by"] == "Alana" and bool(r["b"]["at"]), json.dumps(r["b"])[:200])
        check("2 one commit, labelled", r["n"] == n0 + 1 and "Moved everyone to Chase" in json.dumps(r["log"]), json.dumps(r["log"]))
        check("2 the line says who moved it", r["line"].startswith("Alana moved everyone to Chase"), r["line"])
        check("2 Chase is lit", r["on"] == "Chase")

        # 3
        merged = ev("""() => { const base = Utils.clone(state); const local = Utils.clone(state); const remote = Utils.clone(state);
          remote.battle.stage = 'boarding'; remote.battle.by = 'Guy';
          local.battle.round = 4;
          const m = Store.mergeStates(base, local, remote); return m.battle; }""")
        check("3 a remote stage change merges with a local round", merged["stage"] == "boarding" and merged["by"] == "Guy" and merged["round"] == 4, json.dumps(merged)[:200])

        # 4
        ev("() => Battle.setStage('combat')")
        pg.wait_for_timeout(300)
        ev("() => { state.battle.turn.officers = [App.nonDmRoster()[0].name, '']; state.battle.turn.moved = true; }")
        pg.click("button.sbt-sq[aria-label='Next round']")
        pg.wait_for_timeout(300)
        t = ev("() => state.battle")
        check("4 next round resets the turn", t["round"] == 2 and not t["turn"]["moved"] and t["turn"]["officers"] == ["", ""], json.dumps(t["turn"]))
        check("4 and remembers last round's officers", t["turn"]["last"][0] == ev("() => App.nonDmRoster()[0].name"), json.dumps(t["turn"]))
        pg.click(".sbt-row:has-text('Ship action')")
        pg.wait_for_timeout(300)
        bs = ev("() => [...document.querySelectorAll('#modal .sbt-broadside')].map(x => x.textContent.replace(/\\s+/g, ' ').trim())")
        check("4 Broadside's numbers, best side first", len(bs) >= 1 and "Port · 6 × Ballista, light" in bs[0] and "fail 30" in bs[0] and "save 15" in bs[0], json.dumps(bs))
        pg.click("#modal .sbt-pick button:has-text('Full Sails')")
        pg.wait_for_timeout(150)
        pg.click("#modal button.sh-save")
        pg.wait_for_timeout(400)
        check("4 Use sets the action", ev("() => state.battle.turn.action") == "Full Sails" and ev("() => document.querySelector('.sbt-row-text b') && [...document.querySelectorAll('.sbt-row-text b')].some(x => x.textContent.includes('Ship action · Full Sails'))"))

        # 5
        pg.click(".sbt-cond.is-add")
        pg.wait_for_timeout(250)
        pg.click("#modal .sbt-row:has-text('Fire')")
        pg.wait_for_timeout(300)
        chip = ev("() => document.querySelector('.sbt-cond:not(.is-add)')?.textContent || ''")
        check("5 a condition is added with its round", chip.startswith("Fire · round 1 · put out DC 11"), chip)
        cid = ev("() => state.battle.conditions[0].id")
        ev(f"() => Battle.condition('{cid}')")
        pg.wait_for_timeout(250)
        pg.click("#modal button.sh-save")
        pg.wait_for_timeout(300)
        check("5 and removed", ev("() => state.battle.conditions.length") == 0)
        ev("() => Battle.setOfficer(0, App.nonDmRoster()[0].name)")
        pg.wait_for_timeout(300)
        check("5 a repeated officer is flagged", "Acted last round too" in ev("() => document.querySelector('.sbt-body').textContent"))

        # 6
        ev("() => Battle.setStage('chase')")
        pg.wait_for_timeout(300)
        ev("() => { state.battle.chase = { weChase: true, distance: 1, round: 1 }; Render.all(); }")
        pg.wait_for_timeout(200)
        pg.click(".sbt-results button:has-text('Success')")
        pg.wait_for_timeout(300)
        c = ev("() => state.battle.chase")
        check("6 a success while chasing closes one step", c["distance"] == 0 and c["round"] == 2, json.dumps(c))
        check("6 at Combat range, Go to Combat", ev("() => !!document.querySelector('.sbt-go')"))
        ev("() => { state.battle.chase.weChase = false; Render.all(); }")
        pg.click(".sbt-results button:has-text('Success')")
        pg.wait_for_timeout(300)
        check("6 a success while fleeing opens one step", ev("() => state.battle.chase.distance") == 1)

        # 7
        ev("() => Battle.setStage('sailing')")
        pg.wait_for_timeout(300)
        pg.click(".sbt-seg button:has-text('Danger')")
        pg.wait_for_timeout(300)
        check("7 the route is saved", ev("() => state.battle.route") == "danger")
        pg.click(".sbt-duty >> nth=0")
        pg.wait_for_timeout(300)
        check("7 a duty toggles", ev("() => state.dailyDuties[0].done") is True)

        # 8
        ev("() => Battle.setStage('boarding')")
        pg.wait_for_timeout(300)
        pg.fill("#btBoardWith", "Wormwood")
        pg.press("#btBoardWith", "Tab")
        pg.wait_for_timeout(300)
        check("8 grappled with is saved", ev("() => state.battle.boarding.with") == "Wormwood")

        # 9
        ev("() => Battle.setStage('fleet')")
        pg.wait_for_timeout(300)
        rows = ev("() => [...document.querySelectorAll('.sbt-squad')].map(x => x.textContent.replace(/\\s+/g, ' ').trim())")
        # v46.37: AV, damage, DV and hits are cells under one header row
        cells = ev("() => [...document.querySelectorAll('.sbt-squad .sbt-sq-cells')].map(c => [...c.children].map(x => x.textContent))")
        check("9 squadron rows with dice and DV/AV", len(rows) == 2 and "1d8 + 1" in rows[0] and "2 of 3 afloat" in rows[0] and cells[0] == ["+7", "1d8 + 1", "15", "40"] and cells[1][0] == "Set" and cells[1][2] == "Set", json.dumps([rows, cells]))
        pg.click(".sbt-squad >> nth=0")
        pg.wait_for_timeout(300)
        check("9 its sheet, and it is acting", ev("() => !!document.querySelector('#modal .sbt-stats') && state.battle.fleet.acting === 'sq1'"))
        pg.click("#modal button:has-text('Done, next')")
        pg.wait_for_timeout(300)
        check("9 Done passes to the next", ev("() => state.battle.fleet.acting") == "sq2")

        # 10
        pg.set_viewport_size({"width": 1280, "height": 800})
        ev("() => Battle.setStage('combat')")
        pg.wait_for_timeout(500)
        box = ev("""() => { const a = document.querySelector('.sbt-desk'), t = document.querySelector('.sbt-col'); if (!a || !t) return null;
          const ra = a.getBoundingClientRect(), rt = t.getBoundingClientRect(); return { aLeft: ra.left, tRight: rt.right, aTop: ra.top, tTop: rt.top, shown: getComputedStyle(a).display }; }""")
        check("10 Ship actions beside Our turn", bool(box) and box["shown"] != "none" and box["aLeft"] >= box["tRight"] and abs(box["aTop"] - box["tTop"]) < 4, json.dumps(box))

        # 12 Fleet screen
        pg.set_viewport_size({"width": 390, "height": 844})
        ev("() => { Modal.close(); AppNav.pick('ship', 'fleet'); }")
        pg.wait_for_timeout(500)
        rows = ev("() => [...document.querySelectorAll('.fl-squad')].map(r => ({ face: !!r.querySelector('.fl-face'), text: r.textContent.replace(/\\s+/g, ' ') }))")
        check("12 a row per squadron with a face", len(rows) == 2 and all(r["face"] for r in rows), json.dumps(rows)[:200])
        check("12 a squadron without DV and AV says so", "Set DV, AV" in rows[1]["text"] and "DV 15 · AV +7" in rows[0]["text"], json.dumps(rows)[:200])
        pg.click(".fl-squad[data-squad='sq1']")
        pg.wait_for_timeout(300)
        w0 = ev("() => document.querySelector('#flWorked').textContent.replace(/\\s+/g, ' ')")
        pg.click("#flEditor button[aria-label='One more ship']")
        pg.wait_for_timeout(150)
        pg.click("#flEditor .fl-seg[aria-label='Guns'] button:has-text('Light')")
        pg.wait_for_timeout(150)
        w1 = ev("() => document.querySelector('#flWorked').textContent.replace(/\\s+/g, ' ')")
        check("12 the worked-out figures follow the editor", "Hits60" in w0 and "Hits80" in w1 and "2d4 + 2" in w1, f"{w0} → {w1}")
        pg.click("#flEditor .fl-ed-save")
        pg.wait_for_timeout(400)
        sq = ev("() => state.fleetSheet.squadrons.find(s => s.id === 'sq1')")
        check("12 Save keeps the damage taken (20)", sq["shipCount"] == 4 and sq["armament"] == "light" and sq["hp"] == 60, json.dumps(sq)[:200])
        pg.click(".fl-add >> nth=0")
        pg.wait_for_timeout(300)
        n = ev("() => state.fleetSheet.squadrons.length")
        pg.click("#flEditor .fl-ed-save")
        pg.wait_for_timeout(300)
        check("12 Add needs a name", ev("() => state.fleetSheet.squadrons.length") == n and ev("() => !!document.getElementById('flEditor')"))
        pg.fill("#flName", "Queen Bess’ Own")
        pg.click("#flEditor .fl-ed-save")
        pg.wait_for_timeout(400)
        added = ev("() => state.fleetSheet.squadrons.at(-1)")
        check("12 and adds it at full hits", added["name"] == "Queen Bess’ Own" and added["hp"] == 45, json.dumps(added)[:160])
        ev("() => FleetScreen.doctrines()")
        pg.wait_for_timeout(300)
        pg.click("#modal .fl-doc:has-text('Damage Control')")
        pg.wait_for_timeout(150)
        pg.click("#modal button.sh-save")
        pg.wait_for_timeout(400)
        check("12 the doctrine sheet sets one", ev("() => state.fleetSheet.doctrine") == "control" and "Doctrine · Damage Control" in ev("() => document.querySelector('.fl-top').textContent"))

        # 13 Loadout
        # v46.23: going short now asks first (v4623 covers it); enough crew here to fit without asking
        ev("() => { Modal.close(); state.ship.currentCrew = 200; AppNav.pick('ship', 'loadout'); }")
        pg.wait_for_timeout(500)
        sides = ev("() => [...document.querySelectorAll('.ld-side')].map(r => r.textContent.replace(/\\s+/g, ' ').trim())")
        check("13 the four sides, Port's ballistae grouped", len(sides) == 4 and sides[1].startswith("Port") and "6 light ballistae" in sides[1], json.dumps(sides))
        pg.click(".ld-side:has-text('Port')")
        pg.wait_for_timeout(300)
        d = ev("() => ({ decks: [...document.querySelectorAll('.ld-decks button')].map(b => b.textContent), rows: document.querySelectorAll('.ld-slot').length, kinds: document.querySelectorAll('.ld-slot .ld-kind:not(.is-empty)').length })")
        check("13 Port by deck, ten slots, an icon per weapon", d["decks"][0] == "Top · 6" and d["rows"] == 10 and d["kinds"] == 6, json.dumps(d))
        pg.locator(".ld-slot >> nth=0").locator("input[role=switch]").uncheck()
        pg.wait_for_timeout(400)
        first = ev("() => Loadout.view().arc === 'Left' && state.weaponSlots.find(s => s.arc === 'Left' && s.position === 'Top 1')")
        check("13 the Manned switch saves", first and first["manned"] is False, json.dumps(first)[:160])
        empty_id = ev("() => state.weaponSlots.find(s => s.arc === 'Left' && s.weaponId === 'none' && /^Top/.test(s.position)).id")
        pg.click(f".ld-slot:has-text('Empty') >> nth=0 >> .ld-slot-main")
        pg.wait_for_timeout(300)
        pg.fill("#ldFind", "cannon")
        pg.wait_for_timeout(150)
        found = ev("() => [...document.querySelectorAll('#ldWList .ld-wrow b:first-child')].map(b => b.textContent)")
        check("13 search narrows the list", len(found) >= 4 and all("Cannon" in x for x in found), json.dumps(found))
        pg.fill("#ldFind", "")
        pg.click("#modal .ld-chips button:has-text('Catapults')")
        pg.wait_for_timeout(150)
        kinds = ev("() => [...document.querySelectorAll('#ldWList .ld-wrow .ld-line:first-child b:first-child')].map(b => b.textContent)")
        check("13 a kind chip filters", len(kinds) == 3 and all(k.startswith("Catapult") for k in kinds), json.dumps(kinds))
        pg.click("#ldWList .ld-wrow:has-text('Catapult, light')")
        pg.wait_for_timeout(150)
        label = ev("() => document.querySelector('#modal .ld-pick-foot .sh-save').textContent")
        pg.click("#modal .ld-pick-foot .sh-save")
        pg.wait_for_timeout(400)
        slot = ev(f"() => state.weaponSlots.find(s => s.id === '{empty_id}')")
        check("13 Fit fits it, manned", label == "Fit a light catapult" and slot["weaponId"] == "catapult-light" and slot["manned"] is True, f"{label} {json.dumps(slot)[:120]}")
        ev(f"() => Loadout.pick('{empty_id}')")
        pg.wait_for_timeout(300)
        pg.click("#modal button:has-text('Empty the slot')")
        pg.wait_for_timeout(400)
        check("13 Empty the slot empties it", ev(f"() => state.weaponSlots.find(s => s.id === '{empty_id}').weaponId") == "none")

        # 14 modifications, the hold and flags
        ev("() => Loadout.open('mods')")
        pg.wait_for_timeout(300)
        tabs = ev("() => [...document.querySelectorAll('.ld-seg button')].map(b => b.textContent)")
        want = ev("() => [state.fittings.filter(m => m.owned && m.equipped).length, state.fittings.filter(m => m.owned && !m.equipped).length, state.fittings.filter(m => !m.owned).length]")
        check("14 Fitted · Stowed · To buy with counts", tabs == [f"Fitted · {want[0]}", f"Stowed · {want[1]}", f"To buy · {want[2]}"], json.dumps(tabs))
        check("14 each has its picture tile", ev("() => document.querySelectorAll('.ld-mod .ld-mod-pic').length") == want[0])
        name = ev("() => document.querySelector('.ld-mod .ld-text b').textContent")
        pg.click(".ld-mod >> nth=0 >> button:has-text('Stow')")
        pg.wait_for_timeout(400)
        check("14 Stow moves it to Stowed", ev(f"() => state.fittings.find(m => m.name === {json.dumps(name)}).equipped") is False)
        ev("() => Loadout.open('aboard')")
        pg.wait_for_timeout(300)
        check("14 the hold and flags page", ev("() => document.querySelectorAll('.ld-flag').length") == ev("() => state.falseFlags.length") and "The weapon list" in ev("() => document.querySelector('.ld-screen').textContent"))

        # 15 desktop
        pg.set_viewport_size({"width": 1280, "height": 800})
        ev("() => { Loadout.back(); AppNav.pick('ship', 'loadout'); }")
        pg.wait_for_timeout(500)
        t = ev("() => ({ rows: document.querySelectorAll('.ld-trow').length, shown: getComputedStyle(document.querySelector('.ld-table')).display, phone: getComputedStyle(document.querySelector('.ld-phone')).display })")
        check("15 the Loadout table", t["rows"] >= 4 and t["shown"] != "none" and t["phone"] == "none", json.dumps(t))
        ev("() => AppNav.pick('ship', 'fleet')")
        pg.wait_for_timeout(500)
        f = ev("() => ({ panel: !!document.querySelector('.fl-panel #flEditor'), lit: document.querySelector('.fl-squad.is-on')?.dataset.squad || '' })")
        check("15 the Fleet editor is the panel", f["panel"] and bool(f["lit"]), json.dumps(f))

        check("11 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
