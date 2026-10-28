#!/usr/bin/env python3
"""
tools/v4503-check.py — v45.3 (design/structure step 6: module rules).

  1  parts follow their module: Fleet and Captain's Favour need Ship,
     Crafting needs Calendar (and Settings greys their toggles)
  2  Ship off: Treasure shows Party gold and no plunder; Ships leaves the
     Codex rail and the All page; Ship back on restores both
  3  Calendar off: Events leave the Codex (Other keeps Gods) and Crafting
     goes; back on restores them
  4  the DM hides Codex categories in Campaign app settings: Handouts leaves
     the rail, the All count drops, an open hidden category falls back to
     All; People, Quests and Places can't be hidden; a player can't save
  5  the council is a row at the top of Organisations and opens the board
  6  every switch hides only: the campaign's records are identical after
     everything is switched off and on again

Synthetic state only. Run:  python3 -m http.server 8899   (app root)
                            python3 tools/v4503-check.py
"""
import json
import re
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  state.npcs = [{ id: 'n1', name: 'Tessa Fairwind', council: true, councilAllegiance: 'allied', status: 'Alive' }, { id: 'n2', name: 'Kerdak Bonefist', council: true, councilAllegiance: 'hostile', status: 'Alive' }, { id: 'n3', name: 'Sandara', status: 'Alive' }];
  state.councilHeadNpcId = 'n2';
  state.quests = [{ id: 'q1', title: 'Find the map', status: 'Active' }];
  state.locations = [{ id: 'l1', name: 'Quent', kind: 'Settlement' }];
  state.orgs = [{ id: 'o1', name: 'The Free Captains' }];
  state.ships = [{ id: 's1', name: 'Wormwood', status: 'Active' }];
  state.handouts = [{ id: 'h1', name: 'Letter' }];
  state.gods = [{ id: 'g1', name: 'Besmara' }];
  state.timeEvents = [{ id: 'e1', name: 'Storm', day: 30, hour: 0, completed: false, secret: false, visible: true, notes: '' }];
  state.crafting = state.crafting || [];
  Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true); state.campaign.codexCategories = {};
  await Actions.commit('seed'); }"""
RECORDS = "() => JSON.stringify(['npcs','quests','locations','orgs','ships','handouts','gods','timeEvents','loot','playerItems','fleet','crafting','resources'].map(k => (state[k] || []).map(r => { const { updatedAt, ...rest } = r || {}; return rest; })).concat([state.councilHeadNpcId]))"
RAIL = "() => [...document.querySelectorAll('#screen-codex .codex-type-chips .fchip')].filter(c => getComputedStyle(c).display !== 'none' && c.getClientRects().length).map(c => (/setCodexOverviewType\\('(\\w+)'\\)/.exec(c.getAttribute('onclick') || '') || [])[1])"
ALL = "() => { const c = document.querySelector('#screen-codex .codex-type-chips .fchip'); return c ? c.textContent.replace(/\\s+/g, ' ').trim() : ''; }"


def codex(pg, t="all"):
    pg.evaluate(f"() => {{ App.go('codex'); App.setCodexOverviewType('{t}'); }}")
    pg.wait_for_timeout(450)


def feature(pg, k, on):
    pg.evaluate(f"async () => {{ state.campaign.features['{k}'] = {'true' if on else 'false'}; await Actions.commit('t'); }}")
    pg.wait_for_timeout(250)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof Forms.codexCategories === 'function'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate(SEED); pg.wait_for_timeout(300)
        before = pg.evaluate(RECORDS)
        codex(pg)
        rail0, all0 = pg.evaluate(RAIL), pg.evaluate(ALL)
        check("everything on: the full rail", all(t in rail0 for t in ["quest", "npc", "ship", "location", "org", "treasure", "handout", "god", "event"]), json.dumps(rail0))

        # 1
        r = pg.evaluate("() => { const f = state.campaign.features, o = {}; f.ship = false; o.ship = [App.featureEnabled('fleet'), App.featureEnabled('favour'), App.featureBlockers('fleet')]; f.ship = true;"
                        " f.calendar = false; o.cal = [App.featureEnabled('crafting'), App.featureBlockers('crafting')]; f.calendar = true; return o; }")
        check("1 Fleet and Favour need Ship", r["ship"][:2] == [False, False] and r["ship"][2] == ["Ship"], json.dumps(r["ship"]))
        check("1 Crafting needs Calendar", r["cal"][0] is False and r["cal"][1] == ["Calendar"], json.dumps(r["cal"]))

        # 2 Ship off
        feature(pg, "ship", False)
        codex(pg, "treasure")
        tre = pg.inner_text("#screen-codex")
        check("2 Ship off: Party gold, no plunder", "Party gold" in tre and "Plunder" not in tre and "Ship gold" not in tre, tre[:200])
        check("2 Ship off: the Ships chip is not drawn", "ship" not in pg.evaluate(RAIL) and "Ships" not in tre, json.dumps(pg.evaluate(RAIL)))
        codex(pg)
        rail, allc = pg.evaluate(RAIL), pg.evaluate(ALL)
        check("2 Ship off: Ships leaves the rail and the All count", "ship" not in rail and allc != all0 and not pg.locator("#codexOverviewBody", has_text="Wormwood").count(), json.dumps([rail, allc, all0]))
        feature(pg, "ship", True); codex(pg)
        check("2 Ship back on: Ships returns", pg.evaluate(RAIL) == rail0 and pg.evaluate(ALL) == all0)

        # 3 Calendar off
        feature(pg, "calendar", False); codex(pg, "god")
        oth = pg.inner_text("#codexOverviewBody")
        # v46.11: Gods and Events are their own categories (they were Other's).
        check("3 Calendar off: Gods stays, the Events chip goes", "Besmara" in oth and "event" not in pg.evaluate(RAIL), json.dumps(pg.evaluate(RAIL)))
        check("3 Calendar off: Crafting goes", pg.evaluate("() => App.featureEnabled('crafting') === false && App.screenEnabled('crafting') === false"))
        feature(pg, "calendar", True); codex(pg, "event")
        check("3 Calendar back on: Events return", "Storm" in pg.inner_text("#codexOverviewBody"))

        # 4 categories
        codex(pg, "handout")
        pg.evaluate("() => Forms.campaignAdmin()"); pg.wait_for_timeout(200)
        # v46.0: Campaign setup (115).
        check("4 Campaign setup has Codex categories", pg.locator("#screen-more .st-row .st-row-title", has_text="Codex categories").count() == 1)
        pg.evaluate("() => Forms.codexCategories()"); pg.wait_for_timeout(200)
        boxes = pg.evaluate("() => [...document.querySelectorAll('#modal [data-codex-cat]')].map(b => b.dataset.codexCat)")
        check("4 People, Quests and Places aren't offered", not {"npc", "quest", "location"} & set(boxes) and "handout" in boxes, json.dumps(boxes))
        pg.uncheck("#modal [data-codex-cat='handout']"); pg.click("#modal button.primary"); pg.wait_for_timeout(500)
        # v46.0.1: Campaign setup is a page of the Settings screen, so go back to the Codex to read the rail.
        pg.evaluate("() => App.go('codex')"); pg.wait_for_timeout(500)
        rail = pg.evaluate(RAIL)
        check("4 Handouts hidden: off the rail, open view falls back to All", "handout" not in rail and pg.evaluate("() => App.currentCodexType()") == "all", json.dumps(rail))
        check("4 the All count drops", pg.evaluate(ALL) != all0, pg.evaluate(ALL))
        check("4 saved as campaign data", pg.evaluate("() => state.campaign.codexCategories") == {"handout": False})
        pg.evaluate("() => { Forms.codexCategories(); }"); pg.wait_for_timeout(200)
        pg.check("#modal [data-codex-cat='handout']"); pg.click("#modal button.primary"); pg.wait_for_timeout(400)
        check("4 switched back on, Handouts return", "handout" in pg.evaluate(RAIL) and pg.evaluate("() => state.campaign.codexCategories") == {})
        pg.evaluate("""() => { App.selectPlayer(App.nonDmRoster()[0].name); Forms.codexCategories(); }"""); pg.wait_for_timeout(200)
        check("4 a player can't open it", pg.locator("#modal [data-codex-cat]").count() == 0)
        pg.evaluate("() => { App.selectPlayer(App.dmRosterEntry().name); Modal.close(); }")

        # 5 council
        codex(pg, "org")
        row = pg.locator("#codexOverviewBody .codex-council-row")
        # v46.6 (design/council Entry): the row is the council card, "2 Pirate Lords · head: …".
        check("5 the council is a row at the top of Organisations", row.count() == 1 and "2 Pirate Lords" in row.inner_text() and "Kerdak" in row.inner_text(), row.inner_text() if row.count() else "")
        check("5 it comes before the organisations", pg.evaluate("() => { const r = document.querySelector('.codex-council-row'); const o = [...document.querySelectorAll('#codexOverviewBody .lrow, #codexOverviewBody .codex-entry-row')].find(e => e.textContent.includes('Free Captains')); return !!r && !!o && !!(r.compareDocumentPosition(o) & 4); }"))
        row.click(); pg.wait_for_timeout(500)
        check("5 it opens the council board", pg.evaluate("() => !!document.querySelector('#modal .cn-page')"))
        pg.evaluate("() => Modal.close()")

        # 6 data untouched
        for k in ["ship", "calendar", "fleet", "favour", "crafting", "bastions"]:
            feature(pg, k, False)
        pg.evaluate("async () => { state.campaign.codexCategories = { org: false, treasure: false, handout: false, player: false, god: false }; await Actions.commit('cats'); }")
        codex(pg)
        check("6 almost everything off: People, Quests, Places remain", set(pg.evaluate(RAIL)) == {"all", "quest", "npc", "location"}, json.dumps(pg.evaluate(RAIL)))
        for k in ["ship", "calendar", "fleet", "favour", "crafting", "bastions"]:
            feature(pg, k, True)
        pg.evaluate("async () => { state.campaign.codexCategories = {}; await Actions.commit('cats'); }")
        check("6 the campaign's records are identical afterwards", pg.evaluate(RECORDS) == before)
        codex(pg)
        check("6 and the Codex reads as at the start", pg.evaluate(RAIL) == rail0 and pg.evaluate(ALL) == all0)
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
