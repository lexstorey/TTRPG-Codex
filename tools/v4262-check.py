#!/usr/bin/env python3
"""
tools/v4262-check.py — v42.62.  Treasure (design/codex-tabs/Treasure.html)

  · Codex › Other › Items is called Treasure
  · ship gold and plunder sit above Who holds what; the steppers change the
    same shipGold / plunder resources Spoils used
  · the (i) on Plunder opens the sale value sheet, with a 44px target
  · with the Ship feature off the strip is one card, the party purse
  · Spoils is gone from the nav, the templates and the feature list; going to
    it (old link, saved session) lands on Treasure
  · the Ship › Stores link row points at Treasure

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4262-check.py
"""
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
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          Utils.getResource('shipGold').qty = 1240; Utils.getResource('plunder').qty = 6;
          state.playerItems = [{ id:'pi1', name:'Cutlass', owner: App.playerNames()[0] || 'Ash', rarity:'uncommon', qty:1 }];
          state.loot = [{ id:'l1', name:'Gold idol', rarity:'rare', qty:1, price:300 }];
          Utils.invalidateDerivedCaches?.(); }""")
        ver = pg.evaluate("APP_VERSION")
        check("version is v42.62 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 62), ver)

        print("\nSpoils is gone")
        nav = pg.evaluate("() => ({ defs: Object.keys(App.NAV_DEFS), buttons: [...document.querySelectorAll('.navbtn')].map(b => b.textContent.trim()), templates: Object.values(App.NAV_TEMPLATES).flatMap(t => t.shown), features: App.featureIds() })")
        gone = ["treasure", "shiploot", "playeritems"]
        check("no Spoils, Ship Loot or My Items nav keys", not any(k in nav["defs"] for k in gone), str(nav["defs"]))
        check("  no Spoils button in the bar", "Spoils" not in nav["buttons"], str(nav["buttons"]))
        check("  no template names them", not any(k in nav["templates"] for k in gone))
        check("  no Spoils feature toggle", "treasure" not in nav["features"], str(nav["features"]))
        pg.evaluate("() => App.go('treasure')"); pg.wait_for_timeout(500)
        # v44.5: Treasure is its own category, so read the type rail, not Other's.
        landed = pg.evaluate("() => ({ screen: activeScreen, sub: document.querySelector('#screen-codex .codex-type-chips .fchip.active')?.textContent.trim() })")
        check("going to Spoils lands on Codex › Treasure", landed["screen"] == "codex" and (landed["sub"] or "").startswith("Treasure"), str(landed))

        print("\nTreasure")
        t = pg.evaluate("""() => ({ chips: [...document.querySelectorAll('.codex-entry-kind .fchip')].map(c => c.textContent.trim().replace(/\\s+\\d+$/, '')),
          cards: [...document.querySelectorAll('.treasure-coins .coin-card .coin-label')].map(c => c.firstChild.textContent.trim() + (c.querySelector('.coin-info') ? ' (i)' : '')),
          order: (() => { const c = document.querySelector('.treasure-coins'), m = document.querySelector('.codex-inventory-table .pitem-matrix'); return c && m ? c.getBoundingClientRect().bottom <= m.getBoundingClientRect().top : false; })(),
          size: parseFloat(getComputedStyle(document.querySelector('.treasure-coins .coin-value')).fontSize) })""")
        # v42.63 added Gods between Treasure and Events; v44.5 made Treasure its
        # own category, with no sub-category rail.
        check("Treasure has no sub-category rail", t["chips"] == [], str(t["chips"]))
        check("  ship gold, then plunder with its (i)", t["cards"] == ["Ship gold", "Plunder (i)"], str(t["cards"]))
        check("  above Who holds what", t["order"])
        check("  the figure is display size (24px+), not the inherited 16px", t["size"] >= 24, str(t["size"]))
        pg.click(".treasure-coins .coin-card:nth-child(1) .coin-step:nth-of-type(2)"); pg.wait_for_timeout(600)
        pg.click(".treasure-coins .coin-card:nth-child(2) .coin-step:nth-of-type(1)"); pg.wait_for_timeout(600)
        vals = pg.evaluate("() => [Utils.getResource('shipGold').qty, Utils.getResource('plunder').qty, document.querySelector('.treasure-coins .coin-card:nth-child(1) .coin-value').textContent.trim()]")
        check("+100 gold and −1 plunder change the resources and the card", vals[0] == 1340 and vals[1] == 5 and vals[2].startswith("1,340"), str(vals))
        box = pg.evaluate("() => { const r = document.querySelector('.coin-info').getBoundingClientRect(); return [r.width, r.height]; }")
        check("the (i) has a 44px target", box[0] >= 44 and box[1] >= 44, str(box))
        pg.click(".coin-info"); pg.wait_for_timeout(400)
        sheet = pg.evaluate("() => ({ title: document.getElementById('modalTitle')?.textContent, rows: [...document.querySelectorAll('#modal .plunder-row .lrow-title')].map(x => x.textContent), worth: document.querySelector('#modal .worth-row.is-total .worth-value')?.textContent })")
        check("(i) opens Plunder sale value: village, town, city", sheet["title"] == "Plunder sale value" and sheet["rows"] == ["Village", "Town", "City"], str(sheet))
        check("  worth all told = gold + plunder at 400 + unheld loot", sheet["worth"] == "3,640gp", str(sheet["worth"]))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)

        print("\nShip › Stores")
        pg.evaluate("() => { Modal.close(); App.go('stores'); }"); pg.wait_for_timeout(500)
        # v46.1: the row is the Stores board's dark "Ship gold and plunder" row (117).
        row = pg.evaluate("() => { const r = [...document.querySelectorAll('.sh-dark-row, .crossref-row')].find(x => /Ship gold/.test(x.textContent)); return r ? r.textContent.replace(/\\s+/g, ' ').trim() : ''; }")
        check("the Stores link row says Treasure", "in Treasure" in row, row)
        pg.evaluate("() => [...document.querySelectorAll('.sh-dark-row, .crossref-row')].find(x => /Ship gold/.test(x.textContent)).click()"); pg.wait_for_timeout(500)
        check("  and opens it", pg.evaluate("() => activeScreen") == "codex")

        print("\nShip feature off")
        pg.evaluate("() => { state.campaign.features = { ...(state.campaign.features || {}), ship: false }; state.campaign.gold = 75; App.openCodexTreasure(); }"); pg.wait_for_timeout(500)
        cards = pg.evaluate("() => [...document.querySelectorAll('.treasure-coins .coin-card')].map(c => c.innerText.replace(/\\s+/g, ' ').trim())")
        check("one card, the party purse", len(cards) == 1 and cards[0].startswith("Party gold") and "75" in cards[0], str(cards))

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
