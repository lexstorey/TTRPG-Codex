#!/usr/bin/env python3
"""
tools/v4169-check.py — a Consumable tick box on player items.

v41.68 left potions and scrolls out of Who holds what by Type alone. v41.69
adds a per-item Consumable box: pre-ticked for Potion and Scroll, editable on
anything. An explicit tick (or untick) wins; an item never saved with the box
still follows its Type, so nothing logged before this release changes.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4169-check.py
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
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 412, "height": 915})
        errors = []
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403"))
        page.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not ignore(m.text) else None)
        page.on("dialog", lambda d: d.dismiss())

        page.goto(BASE, wait_until="load")
        page.wait_for_timeout(2500)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            App.selectPlayer(App.nonDmRoster()[0].name);
        """)
        page.wait_for_timeout(1200)
        page.evaluate("() => { Store.saveCloud = async () => {}; Store.saveLocal = () => {}; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.69 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 69), ver)
        me = page.evaluate("() => state.settings.playerName")

        # ------------------------------------------------------------------
        print("\nThe rule")
        rule = page.evaluate("""() => [
          More.isConsumable({ type: 'Potion' }),                       // type default
          More.isConsumable({ type: 'Ring' }),
          More.isConsumable({ type: 'Potion', consumable: false }),    // explicit untick wins
          More.isConsumable({ type: 'Ring', consumable: true }),       // explicit tick wins
          More.isConsumable({ type: 'Scroll', consumable: 'yes' }),    // junk -> type
          More.isConsumable({}), More.isConsumable(null)
        ]""")
        check("explicit box wins, otherwise Type decides",
              rule == [True, False, False, True, True, False, False], str(rule))

        # ------------------------------------------------------------------
        print("\nThe form")
        page.evaluate("""(me) => {
          state.playerItems = [
            { id:'pot', owner: me, name:'Potion of Healing', type:'Potion', rarity:'common', price:50, qty:2, note:'' },
            { id:'ring', owner: me, name:'Ring of Protection', type:'Ring', rarity:'rare', price:0, qty:1, note:'' },
            { id:'oil', owner: me, name:'Oil of Sharpness', type:'Wondrous', rarity:'very-rare', price:0, qty:1, note:'' }
          ];
          state.loot = [];
          pitemRarityFilter = 'All'; pitemOwnerFilter = 'All'; pitemSearchFilter = ''; pitemSortMode = 'default';
          App.go('treasure'); App.switchTreasurePane('players');
        }""", me)
        page.wait_for_timeout(500)

        def row():
            return page.evaluate("""(me) => {
              const m = document.querySelector('.pitem-matrix');
              const head = [...m.querySelectorAll('.pm-head-row .pm-cell')].slice(1).map(c => c.textContent.trim());
              const r = [...m.querySelectorAll('.pm-row:not(.pm-head-row)')].find(x => x.querySelector('.pm-name').textContent === App.displayName(me));
              const nums = [...r.querySelectorAll('.pm-num')].map(c => c.textContent);
              return Object.fromEntries(head.map((h, i) => [h, nums[i]]).filter(([, v]) => v));
            }""", me)

        check("before any edits: potion out, ring and oil in", row() == {"R": "1", "VR": "1"}, str(row()))

        # New item: box follows Type until touched.
        page.evaluate("() => Forms.playerItem()")
        page.wait_for_timeout(250)
        box = lambda: page.evaluate("() => document.getElementById('pitemConsumable').checked")
        check("new item (Type Other) starts unticked", box() is False)
        page.select_option("#pitemType", "Potion")
        check("picking Potion ticks it", box() is True)
        page.select_option("#pitemType", "Ring")
        check("picking Ring unticks it", box() is False)
        page.check("#pitemConsumable")
        page.select_option("#pitemType", "Wondrous")
        check("once ticked by hand, a Type change leaves it alone", box() is True)
        geo = page.evaluate("""() => { const l = document.getElementById('pitemConsumable').closest('label');
          const n = document.getElementById('pitemName'); return { cls: l.className, lw: Math.round(l.getBoundingClientRect().width), nw: Math.round(n.getBoundingClientRect().width), text: l.textContent.trim() }; }""")
        check("box is a full-width check row", "check-row" in geo["cls"] and abs(geo["lw"] - geo["nw"]) <= 2, str(geo))
        check("  and says what it does", "not counted in Who holds what" in geo["text"], geo["text"])
        page.fill("#pitemName", "Dust of Disappearance")
        page.select_option("#pitemRarity", "uncommon")
        page.evaluate("() => Actions.savePlayerItem('')")
        page.wait_for_timeout(400)
        dust = page.evaluate("() => state.playerItems.find(i => i.name === 'Dust of Disappearance')")
        check("saved Wondrous item stores consumable: true", dust and dust.get("consumable") is True, str(dust))
        check("  and stays out of U", "U" not in row(), str(row()))

        # Existing legacy potion (no flag): shows ticked; untick -> counts.
        page.evaluate("() => Forms.playerItem('pot')")
        page.wait_for_timeout(250)
        check("legacy potion opens ticked", box() is True)
        page.uncheck("#pitemConsumable")
        page.evaluate("() => Actions.savePlayerItem('pot')")
        page.wait_for_timeout(400)
        check("unticked potion stores consumable: false",
              page.evaluate("() => state.playerItems.find(i => i.id === 'pot').consumable") is False)
        check("  and now counts (qty 2) in C", row().get("C") == "2", str(row()))

        # Existing Wondrous oil: tick it -> drops out of VR.
        page.evaluate("() => Forms.playerItem('oil')")
        page.wait_for_timeout(250)
        check("Wondrous oil opens unticked", box() is False)
        page.check("#pitemConsumable")
        page.evaluate("() => Actions.savePlayerItem('oil')")
        page.wait_for_timeout(400)
        check("ticked oil drops out of VR", "VR" not in row(), str(row()))

        # ------------------------------------------------------------------
        print("\nList, sheet and footnote")
        subs = page.evaluate("() => Object.fromEntries([...document.querySelectorAll('#screen-treasure .loot-row')].map(r => [r.querySelector('.lrow-title').textContent, r.querySelector('.lrow-sub').textContent]))")
        check("oil row reads 'Very Rare consumable'", "Very Rare consumable" in subs.get("Oil of Sharpness", ""), subs.get("Oil of Sharpness"))
        check("unticked potion row has no marker", "consumable" not in subs.get("Potion of Healing", ""), subs.get("Potion of Healing"))
        check("ring row has no marker", "consumable" not in subs.get("Ring of Protection", ""), subs.get("Ring of Protection"))
        page.evaluate("() => App.openPlayerItem('oil')")
        page.wait_for_timeout(300)
        sheet_meta = page.evaluate("() => document.querySelector('.modal .loot-card .loot-meta')?.textContent || ''")
        check("item sheet shows the marker", "Very Rare consumable" in sheet_meta, sheet_meta)
        page.evaluate("() => Modal.close()")
        foot = page.evaluate("() => document.querySelector('#screen-treasure .pm-footnote')?.textContent")
        check("footnote says consumables", foot == "Consumables aren\u2019t counted here.", str(foot))

        # ------------------------------------------------------------------
        print("\nMerging, Return and Take")
        # Adding an identical potion with a different box must not merge into it.
        page.evaluate("() => Forms.playerItem()")
        page.wait_for_timeout(250)
        page.fill("#pitemName", "Potion of Healing")
        page.select_option("#pitemType", "Potion")      # auto-ticks; existing row is unticked
        page.select_option("#pitemRarity", "common")
        page.fill("#pitemPrice", "50")
        page.fill("#pitemQty", "3")
        page.evaluate("() => Actions.savePlayerItem('')")
        page.wait_for_timeout(400)
        pots = page.evaluate("() => state.playerItems.filter(i => i.name === 'Potion of Healing').map(i => [i.consumable, i.qty])")
        check("differently-ticked twins stay separate", sorted(pots, key=str) == sorted([[False, 2], [True, 3]], key=str), str(pots))
        page.evaluate("() => Forms.playerItem()")
        page.wait_for_timeout(250)
        page.fill("#pitemName", "Potion of Healing")
        page.select_option("#pitemType", "Potion")
        page.select_option("#pitemRarity", "common")
        page.fill("#pitemPrice", "50")
        page.fill("#pitemQty", "1")
        page.evaluate("() => Actions.savePlayerItem('')")
        page.wait_for_timeout(400)
        pots = page.evaluate("() => state.playerItems.filter(i => i.name === 'Potion of Healing').map(i => [i.consumable, i.qty])")
        check("same-ticked twin merges its quantity", sorted(pots, key=str) == sorted([[False, 2], [True, 4]], key=str), str(pots))

        # Return the ticked oil to ship loot, then take it back.
        page.evaluate("() => Actions.returnPlayerItem('oil')")
        page.wait_for_timeout(400)
        loot = page.evaluate("() => state.loot.find(l => l.name === 'Oil of Sharpness')")
        check("returned loot keeps the flag", loot and loot.get("consumable") is True, str(loot))
        page.evaluate("(id) => Forms.takeLoot(id)", loot["id"])
        page.wait_for_timeout(250)
        page.evaluate("(id) => Actions.confirmTakeLoot(id)", loot["id"])
        page.wait_for_timeout(400)
        back = page.evaluate("() => state.playerItems.find(i => i.name === 'Oil of Sharpness')")
        check("taking it again keeps the flag", back and back.get("consumable") is True, str(back))
        check("  so it is still out of VR", "VR" not in row(), str(row()))
        # Unflagged loot still takes by Type.
        page.evaluate("""() => { state.loot.push({ id:'lsc', name:'Scroll of Shield', type:'Scroll', rarity:'common', price:0, qty:1, note:'' }); Forms.takeLoot('lsc'); }""")
        page.wait_for_timeout(250)
        page.evaluate("() => Actions.confirmTakeLoot('lsc')")
        page.wait_for_timeout(400)
        sc = page.evaluate("() => state.playerItems.find(i => i.name === 'Scroll of Shield')")
        check("an unflagged scroll taken from loot still counts as consumable",
              sc and "consumable" not in sc and page.evaluate("(i) => More.isConsumable(i)", sc), str(sc))

        # ------------------------------------------------------------------
        print("\nOld data survives a reload")
        survived = page.evaluate("""() => {
          const s = Utils.clone(state); Store.upgradeState(s);
          return s.playerItems.map(i => [i.name, i.consumable]);
        }""")
        check("upgradeState keeps explicit flags", ["Potion of Healing", False] in survived and ["Oil of Sharpness", True] in survived, str(survived))

        for scr in ("overview", "treasure", "holdings", "codex", "maps", "fleet", "calendar", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(200)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
