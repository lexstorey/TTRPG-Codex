#!/usr/bin/env python3
"""
tools/v4601-check.py — v46.1 Ship (design/ship Main, Stores, Loadout, Actions,
Fleet, Favour, Damage, Adjust, Desktop; IMPLEMENTATION step 12).

  1  Helm: the alert banner (hull at N%, the count to watch), six tiles with
     the board's figures, the Parts list (no part without hit points)
  2  a part opens the Damage sheet: Now / After, Damage · Repair, presets,
     lumber; Save repairs and spends lumber, or deals damage
  3  Stores: the Hold by weight, Ship gold and plunder (→ Treasure), the
     three pills, stepper rows; a number opens the Adjust sheet, whose
     Add · Use · Set to and presets change it, with a note in the log
  4  Loadout: the ship's four arcs, an arc's slots as rows, the four rows
     below (weapons in combat, the hold, flags, modifications)
  5  Actions: today's duties as tick boxes (a tap toggles one), the combat
     card with Initiative and its chips (each opens its board), references
  6  Fleet: three figures, the four rows with their buttons, party vessels
  7  Favour: the berths header, a row per officer with five berths and the
     word for where they stand ("Steady", not "On an Even Keel"); a tap
     moves them
  8  the strip says the kind of ship and its captain, set from Stats
  9  desktop: tiles three across beside Parts and Stats, the alert and
     kind · captain in the page header
 10  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4601-check.py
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


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof ShipScreens !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
          App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
          const cap = (state.officers || []).find(o => o.role === 'Captain'); if (cap) cap.name = App.nonDmRoster()[0].name;
          state.ship.kind = 'Brigantine'; state.dailyDuties.forEach(d => d.done = false); }""")
        go = lambda ch: (pg.evaluate(f"() => AppNav.pick('ship', '{ch}')"), pg.wait_for_timeout(500))

        # 1
        go("helm")
        h = pg.evaluate("""() => ({ alert: document.querySelector('.sh-alert')?.innerText || '',
          tiles: [...document.querySelectorAll('.sh-tile')].map(t => [t.querySelector('.sh-tile-label').textContent, t.querySelector('.sh-tile-value b').textContent]),
          parts: [...document.querySelectorAll('.sh-part .sh-part-name')].map(e => e.textContent),
          want: state.shipSystems.filter(s => s.maxHp > 0).length,
          hull: Rules.shipSystem('hull') })""")
        hull = h["hull"]
        pct = round(hull["hp"] / hull["maxHp"] * 100)
        check("1 the banner: hull at N%, the count to watch", f"Hull at {pct}%" in h["alert"] and "to watch" in h["alert"], h["alert"])
        check("1 six tiles", [t[0] for t in h["tiles"]] == ["Supplies", "Crew", "Morale", "Hull", "Cargo", "Infamy"] and h["tiles"][3][1] == str(hull["hp"]), json.dumps(h["tiles"]))
        check("1 Parts: every part with hit points, no Ram", len(h["parts"]) == h["want"] and "Ram" not in h["parts"], json.dumps(h["parts"]))

        # 2
        pg.click(".sh-part:has-text('Hull')"); pg.wait_for_timeout(300)
        d = pg.evaluate("() => ({ title: document.querySelector('#modal .sh-sheet-head h3')?.textContent, seg: [...document.querySelectorAll('#modal .sh-seg button')].map(b => b.textContent), on: document.querySelector('#modal .sh-seg .is-on')?.textContent, presets: [...document.querySelectorAll('#modal .sh-presets button')].map(b => b.textContent), lumber: !!document.getElementById('shUseLumber'), bottom: Math.round(document.getElementById('modal').getBoundingClientRect().bottom) })")
        check("2 the Damage sheet: Damage · Repair, presets, lumber", d["title"] == "Hull" and d["seg"] == ["Damage", "Repair"] and d["on"] == "Repair" and d["presets"][:3] == ["5", "10", "25"] and d["presets"][3].startswith("All") and d["lumber"], json.dumps(d))
        check("2 it sits at the bottom on a phone", d["bottom"] >= 840, str(d["bottom"]))
        pg.click("#modal .sh-presets button:has-text('10')")
        before = pg.evaluate("() => [Rules.shipSystem('hull').hp, Utils.getResource('lumber').qty]")
        after_txt = pg.inner_text("#modal .sh-after")
        pg.click("#shPartSave"); pg.wait_for_timeout(500)
        after = pg.evaluate("() => [Rules.shipSystem('hull').hp, Utils.getResource('lumber').qty]")
        check("2 Repair 10 mends 10 and spends 10 lumber", after == [before[0] + 10, before[1] - 10] and f"After: {before[0] + 10}" in after_txt, f"{before} → {after}; {after_txt}")
        pg.evaluate("() => ShipScreens.part('helm', 'damage')"); pg.wait_for_timeout(200)
        hb = pg.evaluate("() => Rules.shipSystem('helm').hp")
        pg.click("#modal .sh-presets button:has-text('5') >> nth=0"); pg.click("#shPartSave"); pg.wait_for_timeout(400)
        check("2 Damage 5 takes 5", pg.evaluate("() => Rules.shipSystem('helm').hp") == hb - 5)

        # 3
        go("stores")
        s = pg.evaluate("() => ({ hold: document.querySelector('.sh-hold')?.innerText || '', coins: document.querySelector('.sh-dark-row')?.innerText || '', pills: [...document.querySelectorAll('.sh-pills button')].map(b => b.textContent.replace(/\\s+/g, ' ').trim()), rows: [...document.querySelectorAll('.sh-store b')].map(e => e.textContent) })")
        check("3 the Hold, Ship gold and plunder, three pills, stepper rows", "Hold" in s["hold"] and "Supplies" in s["hold"] and "kept in Treasure" in s["coins"] and [x.split(' ')[0] for x in s["pills"]] == ["Stores", "Ammo", "Consumables"] and "Supplies" in s["rows"], json.dumps(s))
        q0 = pg.evaluate("() => Utils.getResource('supplies').qty")
        pg.click(".sh-store:has-text('Supplies') .sh-step-qty"); pg.wait_for_timeout(300)
        a = pg.evaluate("() => ({ trio: [...document.querySelectorAll('#modal .sh-trio small')].map(e => e.textContent), seg: [...document.querySelectorAll('#modal .sh-seg button')].map(b => b.textContent), presets: [...document.querySelectorAll('#modal .sh-presets button')].map(b => b.textContent) })")
        check("3 the Adjust sheet: Now · Change · After, Add · Use · Set to", a["trio"] == ["Now", "Change", "After"] and a["seg"] == ["Add", "Use", "Set to"] and a["presets"] == ["+1", "+10", "Other"], json.dumps(a))
        # v46.15: no +40 and no log note; taps add up (+10 four times is +40).
        for _ in range(4): pg.click("#modal .sh-presets button:has-text('+10')")
        line = pg.inner_text("#modal .sh-line")
        pg.click("#shAdjustSave"); pg.wait_for_timeout(500)
        q1 = pg.evaluate("() => Utils.getResource('supplies').qty")
        check("3 +10 four times adds 40 and says how long they last", q1 == q0 + 40 and f"{q0 + 40} supplies last" in line, f"{q0} → {q1}; {line}")
        pg.click(".sh-store:has-text('Supplies') .sh-step-qty"); pg.wait_for_timeout(200)
        pg.click("#modal .sh-seg button:has-text('Set to')"); pg.fill("#shAdjustAmount", "100"); pg.click("#shAdjustSave"); pg.wait_for_timeout(400)
        check("3 Set to 100", pg.evaluate("() => Utils.getResource('supplies').qty") == 100)
        pg.click(".sh-pills button:has-text('Ammo')"); pg.wait_for_timeout(200)
        check("3 the Ammo pill", pg.evaluate("() => ShipScreens.storesTab()") == "ammo" and pg.locator(".sh-pills button.is-on:has-text('Ammo')").count() == 1)

        # 4 (v46.22: 126's Loadout — sides as rows, a side's slots on its own page)
        go("loadout")
        l = pg.evaluate("() => ({ sides: [...document.querySelectorAll('.ld-side .ld-line b')].map(e => e.textContent), rows: [...document.querySelectorAll('.ld-col > .ld-row .ld-text > b')].map(e => e.textContent) })")
        check("4 the four sides", l["sides"] == ["Bow", "Port", "Starboard", "Stern"], json.dumps(l))
        check("4 modifications, then the hold and flags", len(l["rows"]) == 2 and l["rows"][0].startswith("Modifications · ") and l["rows"][1].startswith("In the hold · "), json.dumps(l["rows"]))
        pg.click(".ld-side:has-text('Port')"); pg.wait_for_timeout(200)
        check("4 Port opens by deck", pg.locator(".ld-decks button").count() == 4 and pg.evaluate("() => Loadout.view().arc") == "Left")
        pg.evaluate("() => Loadout.open('aboard')"); pg.wait_for_timeout(200)
        check("4 the hold and flags page lists the flags", pg.locator(".ld-row:has(.ld-flag)").count() == pg.evaluate("() => (state.falseFlags || []).length"))
        pg.evaluate("() => Loadout.back()")

        # 5 (v46.22: Actions is Battle; the duties are on its Sailing stage, the boards on Combat)
        go("actions")
        pg.evaluate("() => Battle.setStage('sailing')"); pg.wait_for_timeout(400)
        t = pg.evaluate("() => ({ boxes: document.querySelectorAll('.sbt-duty').length, n: state.dailyDuties.length, count: document.querySelector('#btDuties small')?.textContent })")
        check("5 a row per duty, the count", t["boxes"] == t["n"] and t["count"] == f"0 of {t['n']}", json.dumps(t))
        pg.click(".sbt-duty >> nth=0"); pg.wait_for_timeout(400)
        check("5 a tap ticks a duty", pg.evaluate("() => state.dailyDuties[0].done") is True and pg.locator(".sbt-duty.is-done").count() == 1)
        pg.evaluate("() => Battle.setStage('combat')"); pg.wait_for_timeout(400)
        refs = pg.evaluate("() => [...document.querySelectorAll('.sbt-refs .sbt-row-text b')].map(e => e.textContent)")
        check("5 the boards", refs == ["Impositions", "Weapons and ram", "Special ammunition", "Abilities and false flags"], json.dumps(refs))
        pg.click(".sbt-refs .sbt-row:has-text('Weapons and ram')"); pg.wait_for_timeout(300)
        check("5 a row opens its board", "Weapons" in pg.inner_text("#modalTitle"))
        pg.evaluate("() => Modal.close()")

        # 6 (v46.22: 125's Fleet)
        go("fleet")
        f = pg.evaluate("() => ({ head: !!document.querySelector('.fl-head h2'), top: [...document.querySelectorAll('.fl-top .fl-text > b')].map(e => e.textContent), vessels: document.querySelectorAll('.fl-vessel').length, want: (state.fleet || []).filter(x => (x.kind || '').toLowerCase() === 'ship').length, old: !!document.querySelector('#screen-fleet .screen-title') })")
        check("6 the fleet's name, Doctrine and Flagship", f["head"] and f["top"][0].startswith("Doctrine") and f["top"][1].startswith("Flagship") and not f["old"], json.dumps(f))
        check("6 a row per party vessel", f["vessels"] == f["want"], json.dumps(f))

        # 7
        go("favour")
        v = pg.evaluate("() => ({ head: document.querySelector('.sh-favour-head h2')?.textContent, icons: document.querySelectorAll('.sh-berth-icons .cx-icon').length, rows: [...document.querySelectorAll('.sh-officer')].map(r => [r.querySelector('b').textContent, r.querySelector('small').textContent, r.querySelectorAll('.sh-berth').length]), n: App.captainFavorCrew().length, text: document.getElementById('screen-favour').innerText })")
        check("7 the berths header and a row per officer", v["head"].endswith("read of the officers") and v["icons"] == 5 and len(v["rows"]) == v["n"] and all(r[2] == 5 for r in v["rows"]), json.dumps(v)[:300])
        check("7 Steady, not On an Even Keel", "Even Keel" not in v["text"] and any(r[1] == "Steady" for r in v["rows"]), json.dumps(v["rows"]))
        first = pg.evaluate("() => App.captainFavorCrew()[0].id")
        pg.click(f".sh-officer[data-favour-row='{first}'] .sh-berth[data-level='3']"); pg.wait_for_timeout(400)
        check("7 a tap moves them", pg.evaluate(f"() => App.captainFavorLevel('{first}')") == 3 and pg.inner_text(f".sh-officer[data-favour-row='{first}'] small") == "Trusted")

        # 8
        go("helm")
        aside = pg.evaluate("() => document.querySelector('#groupStrip .gs-aside')?.textContent || ''")
        cap = pg.evaluate("() => App.displayName(App.nonDmRoster()[0].name)")
        check("8 the strip: kind · captain", aside.startswith(f"Brigantine · Captain {cap}"), aside)
        pg.evaluate("() => Forms.shipStats()"); pg.wait_for_timeout(200)
        pg.fill("#shipKind", "Sloop"); pg.evaluate("() => Actions.saveShipStats()"); pg.wait_for_timeout(400)
        check("8 Stats sets the kind of ship", pg.evaluate("() => state.ship.kind") == "Sloop")

        # 9
        pg.set_viewport_size({"width": 1280, "height": 800}); pg.wait_for_timeout(300)
        go("helm")
        k = pg.evaluate("""() => { const t = [...document.querySelectorAll('.sh-tile')].map(e => e.getBoundingClientRect()); const parts = document.querySelector('.sh-parts').getBoundingClientRect();
          return { row1: t.slice(0, 3).every(r => Math.abs(r.top - t[0].top) < 2), beside: parts.left > t[2].right, stats: getComputedStyle(document.querySelector('.sh-stats')).display !== 'none',
            sub: document.querySelector('#deskHead .dk-sub')?.textContent || '', aside: document.querySelector('#deskHead .sh-alert-chip')?.textContent || '', banner: getComputedStyle(document.querySelector('.sh-screen > .sh-alert')).display }; }""")
        check("9 desktop: tiles three across, Parts and Stats beside them", k["row1"] and k["beside"] and k["stats"], json.dumps(k))
        check("9 desktop: kind · captain and the alert in the header", k["sub"].startswith("Sloop · Captain") and "to watch" in k["aside"] and k["banner"] == "none", json.dumps(k))

        # 10
        check("10 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
