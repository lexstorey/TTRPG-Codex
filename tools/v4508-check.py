#!/usr/bin/env python3
"""
tools/v4508-check.py — v45.8 (the bottom bar, a group's channels and Menu:
design/shell Main, Sheet, Menu, CoreOnly; design/icons Main, Menu, Actions;
design/structure step 4).

  1  The Shackles' bar is Codex · Maps · Ship · Calendar · Menu, drawn with
     the approved icons; the slots follow D25 (Ship, Calendar, Holdings, the
     leftover to Table): core only → Codex · Maps · Table · Menu
  2  a group opens its last channel, remembered per campaign
  3  tapping the lit group opens its channels (the Sheet board): every
     channel with its line, "Open now" on this one; a part switched off
     leaves it; picking one goes there; Escape and device Back close it
  4  Menu: every group the viewer may see, Settings last, the DM group only
     for the DM or dev mode; the group you came from is open with its channel
     lit; groups fold and stay folded; a one-channel group opens directly;
     a dot when a bastion turn is due or an event is within a week
  5  the customiser is gone: no Customise Menu or reset row, a saved layout
     doesn't change the bar; Codex and Table are no longer switches
  6  the Codex tabs and count chips use the approved icons
  7  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4508-check.py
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


def bar(pg):
    return pg.evaluate("() => [...document.querySelectorAll('.nv-slot')].map(b => b.innerText.trim())")


def lit(pg):
    return pg.evaluate("() => document.querySelector('.nv-slot.is-on')?.dataset.group || ''")


def sheet(pg):
    return pg.evaluate("() => { const s = document.getElementById('cbSheet'); return s.hidden ? '' : s.innerText; }")


def features(pg, **flags):
    pg.evaluate(f"async () => {{ Object.assign(state.campaign.features, {json.dumps(flags)}); await Actions.commit('t'); }}")
    pg.wait_for_timeout(200)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
          localStorage.removeItem(Campaign.localKey('shackles-last-channel')); localStorage.removeItem('shackles-menu-open');
          state.campaign.currentDay = 50; state.bastionNextTurnDay = 60;
          state.timeEvents = (state.timeEvents || []).filter(e => e.completed);
          App.go('codex'); }""")
        pg.wait_for_timeout(400)

        # 1
        check("1 The Shackles: Codex · Maps · Ship · Calendar · Menu", bar(pg) == ["Codex", "Maps", "Ship", "Calendar", "Menu"], json.dumps(bar(pg)))
        icons = pg.evaluate("() => [...document.querySelectorAll('.nv-slot .cx-icon')].map(s => s.getAttribute('class').split(' ').pop())")
        check("1 the approved group icons", icons == ["cx-icon-book-open", "cx-icon-map", "cx-icon-ship-wheel", "cx-icon-calendar-days", "cx-icon-menu"], json.dumps(icons))
        check("1 Codex is lit on the Codex", lit(pg) == "codex")
        features(pg, ship=False)
        check("1 Ship off: Calendar · Holdings take the slots", bar(pg) == ["Codex", "Maps", "Calendar", "Holdings", "Menu"], json.dumps(bar(pg)))
        features(pg, calendar=False)
        check("1 Holdings only: the leftover slot goes to Table", bar(pg) == ["Codex", "Maps", "Holdings", "Table", "Menu"], json.dumps(bar(pg)))
        features(pg, bastions=False)
        check("1 core only: Codex · Maps · Table · Menu", bar(pg) == ["Codex", "Maps", "Table", "Menu"], json.dumps(bar(pg)))
        features(pg, ship=True, calendar=True, bastions=True)

        # 2
        pg.click('.nv-slot[data-group="ship"]'); pg.wait_for_timeout(400)
        check("2 Ship opens its first channel, Helm", pg.evaluate("() => [activeScreen, App.shipPane()]") == ["overview", "helm"] and lit(pg) == "ship")
        pg.evaluate("() => App.switchShipPane('stores')"); pg.wait_for_timeout(200)
        pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(300)
        pg.click('.nv-slot[data-group="ship"]'); pg.wait_for_timeout(400)
        check("2 coming back, Ship opens Stores, where you were", pg.evaluate("() => [activeScreen, App.shipPane()]") == ["overview", "stores"])
        stored = pg.evaluate("() => JSON.parse(localStorage.getItem(Campaign.localKey('shackles-last-channel')) || '{}')")
        check("2 remembered per campaign on this device", stored.get("ship") == "stores", json.dumps(stored))

        # 3
        pg.click('.nv-slot[data-group="ship"]'); pg.wait_for_timeout(250)
        t = sheet(pg)
        check("3 the lit group's second tap opens its channels",
              all(x in t for x in ("Helm", "Stores", "Loadout", "Actions", "Fleet", "Captain’s Favour", "Supplies, crew, morale, hull", "Open now")), t)
        check("3 the slot reads as open", pg.get_attribute('.nv-slot[data-group="ship"]', "aria-expanded") == "true")
        check("3 Open now is on Stores", pg.evaluate("() => document.querySelector('#cbSheet .nv-channel.is-on')?.innerText || ''").startswith("Stores"))
        pg.click("#cbSheet >> text=Fleet"); pg.wait_for_timeout(400)
        check("3 picking Fleet goes there, Ship still lit", pg.evaluate("() => activeScreen") == "fleet" and lit(pg) == "ship" and not pg.evaluate("() => CampaignBar.isOpen()"))
        features(pg, fleet=False)
        pg.click('.nv-slot[data-group="ship"]'); pg.wait_for_timeout(300)
        if not pg.evaluate("() => CampaignBar.isOpen()"):
            pg.click('.nv-slot[data-group="ship"]'); pg.wait_for_timeout(250)
        check("3 with Fleet off the sheet has five", "Fleet" not in sheet(pg) and "Loadout" in sheet(pg), sheet(pg))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
        check("3 Escape closes it", not pg.evaluate("() => CampaignBar.isOpen()"))
        pg.click('.nv-slot[data-group="ship"]'); pg.wait_for_timeout(200)
        pg.evaluate("() => window.dispatchEvent(new PopStateEvent('popstate'))"); pg.wait_for_timeout(150)
        check("3 device Back closes it", not pg.evaluate("() => CampaignBar.isOpen()"))
        features(pg, fleet=True)
        pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(300)
        pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(250)
        pg.locator("#cbSheet .nv-channel", has_text="Places").click(); pg.wait_for_timeout(400)
        check("3 the Codex sheet opens a category", pg.evaluate("() => [activeScreen, App.currentCodexType()]") == ["codex", "location"])

        # 4
        pg.evaluate("() => App.switchShipPane('loadout')"); pg.wait_for_timeout(300)
        pg.click('.nv-slot[data-group="menu"]'); pg.wait_for_timeout(400)
        m = pg.evaluate("""() => ({ groups: [...document.querySelectorAll('.mn-group .mn-group-name')].map(e => e.textContent),
          open: [...document.querySelectorAll('.mn-group[aria-expanded="true"]')].map(e => e.closest('.mn-item').dataset.group),
          here: document.querySelector('.mn-group.is-here')?.closest('.mn-item').dataset.group, on: document.querySelector('.mn-channel.is-on')?.innerText.trim(),
          head: document.querySelector('.mn-head')?.innerText, lit: document.querySelector('.nv-slot.is-on')?.dataset.group })""")
        check("4 Menu lists every group, Settings last, DM for the DM",
              m["groups"] == ["Codex", "Maps", "Ship", "Holdings", "Calendar", "Table", "DM", "Settings"], json.dumps(m))
        check("4 the group you came from is open with its channel lit", m["here"] == "ship" and m["open"] == ["ship"] and m["on"] == "Loadout", json.dumps(m))
        check("4 the head names the campaign, you and the day", "The Shackles" in (m["head"] or "") and "DM" in m["head"] and "Day 50" in m["head"] and m["lit"] == "menu", json.dumps(m))
        pg.click('.mn-item[data-group="maps"] .mn-group'); pg.wait_for_timeout(150)
        pg.click('.mn-item[data-group="ship"] .mn-group'); pg.wait_for_timeout(150)
        f = pg.evaluate("() => [...document.querySelectorAll('.mn-group[aria-expanded=\"true\"]')].map(e => e.closest('.mn-item').dataset.group)")
        check("4 groups fold and open", f == ["maps"], json.dumps(f))
        pg.click('.nv-slot[data-group="codex"]'); pg.wait_for_timeout(250)
        pg.click('.nv-slot[data-group="menu"]'); pg.wait_for_timeout(300)
        f2 = pg.evaluate("() => [...document.querySelectorAll('.mn-group[aria-expanded=\"true\"]')].map(e => e.closest('.mn-item').dataset.group)")
        check("4 and stay as you left them (Maps open, Ship folded; Codex opens as where you came from)", "maps" in f2 and "ship" not in f2 and "codex" in f2, json.dumps(f2))
        # v46.4: Table has five channels now; DM is the one-channel group.
        pg.click('.mn-item[data-group="dm"] .mn-group'); pg.wait_for_timeout(400)
        check("4 a one-channel group opens directly (DM → its screen)", pg.evaluate("() => activeScreen") == "dmscreen" and lit(pg) == "menu")
        pg.evaluate("() => { state.bastionNextTurnDay = 50; state.timeEvents.push({ id: 'ev-v4508', name: 'Pay the crew', day: 53, completed: false }); App.go('menu'); }"); pg.wait_for_timeout(300)
        dots = pg.evaluate("() => [...document.querySelectorAll('.mn-dot')].map(d => d.closest('.mn-item').dataset.group)")
        check("4 dots: a bastion turn due, an event this week", sorted(dots) == ["calendar", "holdings"], json.dumps(dots))
        pg.evaluate("() => App.selectPlayer(App.nonDmRoster()[0].name)"); pg.wait_for_timeout(200)
        pg.evaluate("() => App.go('menu')"); pg.wait_for_timeout(300)
        g = pg.evaluate("() => [...document.querySelectorAll('.mn-group .mn-group-name')].map(e => e.textContent)")
        check("4 a player has no DM group", "DM" not in g and g[-1] == "Settings", json.dumps(g))
        pg.evaluate("() => { if (!devMode) App.toggleDevMode(); App.go('menu'); }"); pg.wait_for_timeout(300)
        g = pg.evaluate("() => [...document.querySelectorAll('.mn-group .mn-group-name')].map(e => e.textContent)")
        check("4 dev mode shows the DM group", "DM" in g, json.dumps(g))
        pg.evaluate("() => { if (devMode) App.toggleDevMode(); App.selectPlayer(App.dmRosterEntry().name); }")

        # 5
        pg.evaluate("() => App.go('more')"); pg.wait_for_timeout(400)
        t = pg.inner_text("#screen-more")
        check("5 Settings has no Customise Menu or menu reset", "Customise Menu" not in t and "Reset everyone" not in t)
        pg.evaluate("""async () => { const p = App.userPrefs(); p.nav = { order: ['admin','council','codex','more'], shown: ['admin','council','more'], template: 'campaignfirst' };
          App.renderNav(); App.go('codex'); }"""); pg.wait_for_timeout(300)
        check("5 a saved layout doesn't change the bar", bar(pg) == ["Codex", "Maps", "Ship", "Calendar", "Menu"], json.dumps(bar(pg)))
        pg.evaluate("() => Forms.campaignFeatures()"); pg.wait_for_timeout(200)
        t = pg.inner_text("#modal")
        check("5 Campaign features offers no Codex or Admin switch", "Ship" in t and "\nCodex\n" not in f"\n{t}\n" and "Admin" not in t, t[:300])
        pg.evaluate("() => Modal.close()")
        r = pg.evaluate("() => { state.campaign.features.codex = false; state.campaign.features.admin = false; const r = [App.featureEnabled('codex'), App.featureEnabled('admin'), App.screenEnabled('codex')]; state.campaign.features.codex = true; state.campaign.features.admin = true; return r; }")
        check("5 Codex and Table are always on", r == [True, True, True], json.dumps(r))

        # 6
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('all'); }"); pg.wait_for_timeout(500)
        tabs = pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('.codex-type-chips .fchip')].map(c => [c.dataset.codexType || '', c.querySelector('.cx-icon')?.getAttribute('class').split(' ').pop() || '']))")
        check("6 Codex tabs use the approved icons", tabs.get("quest") == "cx-icon-scroll" and tabs.get("npc") == "cx-icon-user-round" and tabs.get("location") == "cx-icon-map-pin", json.dumps(tabs))

        # 7
        check("7 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
