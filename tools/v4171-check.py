#!/usr/bin/env python3
"""
tools/v4171-check.py — Consumable and Requires attunement on ship loot.

v41.69/70 added both tick boxes to the player item form only. v41.71 adds them
to the ship loot form, shows the same markers on loot rows and the loot sheet,
and checks that Take hands both flags to the new player item.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4171-check.py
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
        check("version is v41.71 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 71), ver)
        me = page.evaluate("() => state.settings.playerName")

        page.evaluate("""() => {
          state.playerItems = [];
          state.loot = [
            { id:'lsc',  name:'Scroll of Shield', type:'Scroll', rarity:'common', price:25, qty:2, note:'' },
            { id:'lrg',  name:'Ring of Feather Falling', type:'Ring', rarity:'rare', price:0, qty:1, note:'' }
          ];
          lootRarityFilter = 'All'; lootSearchFilter = ''; lootSortMode = 'default';
          App.go('treasure'); App.switchTreasurePane('loot');
        }""")
        page.wait_for_timeout(500)
        cbox = lambda: page.evaluate("() => document.getElementById('lootConsumable')?.checked")
        abox = lambda: page.evaluate("() => document.getElementById('lootAttunement')?.checked")

        # ------------------------------------------------------------------
        print("\nThe loot form")
        page.evaluate("() => Forms.loot()")
        page.wait_for_timeout(250)
        geo = page.evaluate("""() => { const c = document.getElementById('lootConsumable'), a = document.getElementById('lootAttunement'), n = document.getElementById('lootName');
          if (!c || !a) return null;
          const cl = c.closest('label'), al = a.closest('label');
          return { c: cl.className, a: al.className, ct: cl.textContent.trim(), at: al.textContent.trim(),
                   cw: Math.round(cl.getBoundingClientRect().width), aw: Math.round(al.getBoundingClientRect().width), nw: Math.round(n.getBoundingClientRect().width),
                   order: al.getBoundingClientRect().top >= cl.getBoundingClientRect().bottom }; }""")
        check("Add Loot has both boxes", geo is not None, str(geo))
        if geo:
            check("  as full-width check rows, Consumable then Attunement",
                  "check-row" in geo["c"] and "check-row" in geo["a"] and geo["cw"] == geo["aw"] == geo["nw"] and geo["order"], str(geo))
            check("  labelled like the player item form",
                  geo["ct"] == "Consumable \u2014 not counted in Who holds what" and geo["at"] == "Requires attunement", str(geo))
        check("new loot (Type Other) starts with both unticked", cbox() is False and abox() is False)
        page.select_option("#lootType", "Potion")
        check("picking Potion ticks Consumable", cbox() is True)
        check("  but not Attunement", abox() is False)
        page.select_option("#lootType", "Wondrous")
        check("picking Wondrous unticks Consumable", cbox() is False)
        page.check("#lootConsumable")
        page.check("#lootAttunement")
        page.select_option("#lootType", "Weapon")
        check("hand-ticked boxes survive a Type change", cbox() is True and abox() is True)
        page.fill("#lootName", "Javelin of Lightning")
        page.select_option("#lootRarity", "uncommon")
        page.evaluate("() => Actions.saveLoot('')")
        page.wait_for_timeout(400)
        jav = page.evaluate("() => state.loot.find(l => l.name === 'Javelin of Lightning')")
        check("saves consumable: true, attunement: true", jav and jav.get("consumable") is True and jav.get("attunement") is True, str(jav))

        page.evaluate("() => Forms.loot('lsc')")
        page.wait_for_timeout(250)
        check("legacy scroll opens with Consumable ticked, Attunement not", cbox() is True and abox() is False)
        page.evaluate("() => Modal.close()")
        page.evaluate("() => Forms.loot('lrg')")
        page.wait_for_timeout(250)
        page.check("#lootAttunement")
        page.evaluate("() => Actions.saveLoot('lrg')")
        page.wait_for_timeout(400)
        rg = page.evaluate("() => state.loot.find(l => l.id === 'lrg')")
        check("editing the ring stores attunement: true, consumable: false",
              rg.get("attunement") is True and rg.get("consumable") is False, str(rg))

        # ------------------------------------------------------------------
        print("\nLoot rows and sheet")
        subs = page.evaluate("() => Object.fromEntries([...document.querySelectorAll('#screen-treasure .loot-row')].map(r => [r.querySelector('.lrow-title').textContent, r.querySelector('.lrow-sub').textContent]))")
        check("scroll row reads 'Common consumable'", subs.get("Scroll of Shield") == "Scroll · Common consumable · ×2", subs.get("Scroll of Shield"))
        check("ring row ends '· Attunement'", subs.get("Ring of Feather Falling") == "Ring · Rare · ×1 · Attunement", subs.get("Ring of Feather Falling"))
        check("javelin row carries both", subs.get("Javelin of Lightning") == "Weapon · Uncommon consumable · ×1 · Attunement", subs.get("Javelin of Lightning"))
        page.evaluate("() => App.openLoot('lrg')")
        page.wait_for_timeout(300)
        # v42.59: the loot sheet is the shared record sheet; attunement is a chip.
        meta = page.evaluate("() => document.querySelector('#modal .record-sheet .rs-chips')?.textContent || document.querySelector('.modal .loot-card .loot-meta')?.textContent || ''")
        check("loot sheet says Requires attunement", "Requires attunement" in meta, meta)
        page.evaluate("() => Modal.close()")

        # ------------------------------------------------------------------
        print("\nTake hands the flags across")
        for lid in ("lrg", "lsc"):
            page.evaluate("(id) => Forms.takeLoot(id)", lid)
            page.wait_for_timeout(250)
            page.evaluate("(id) => Actions.confirmTakeLoot(id)", lid)
            page.wait_for_timeout(400)
        jid = page.evaluate("() => state.loot.find(l => l.name === 'Javelin of Lightning').id")
        page.evaluate("(id) => Forms.takeLoot(id)", jid)
        page.wait_for_timeout(250)
        page.evaluate("(id) => Actions.confirmTakeLoot(id)", jid)
        page.wait_for_timeout(400)
        got = page.evaluate("() => Object.fromEntries(state.playerItems.map(i => [i.name, [More.isConsumable(i), More.requiresAttunement(i)]]))")
        check("ring arrives attuned, not consumable", got.get("Ring of Feather Falling") == [False, True], str(got))
        check("scroll arrives consumable (by Type)", got.get("Scroll of Shield", [None])[0] is True, str(got))
        check("javelin arrives with both", got.get("Javelin of Lightning") == [True, True], str(got))
        page.evaluate("() => App.switchTreasurePane('players')")
        page.wait_for_timeout(400)
        row = page.evaluate("""(me) => { const m = document.querySelector('.pitem-matrix');
          const head = [...m.querySelectorAll('.pm-head-row .pm-cell')].slice(1).map(c => c.textContent.trim());
          const r = [...m.querySelectorAll('.pm-row:not(.pm-head-row)')].find(x => x.querySelector('.pm-name').textContent === App.displayName(me));
          return Object.fromEntries([...r.querySelectorAll('.pm-num')].map((c, i) => [head[i], c.textContent]).filter(([, v]) => v)); }""", me)
        check("Who holds what counts the ring only", row == {"R": "1"}, str(row))
        page.evaluate("() => Forms.playerItem(state.playerItems.find(i => i.name === 'Javelin of Lightning').id)")
        page.wait_for_timeout(250)
        boxes = page.evaluate("() => [document.getElementById('pitemConsumable').checked, document.getElementById('pitemAttunement').checked]")
        check("the taken javelin's player form shows both ticked", boxes == [True, True], str(boxes))
        page.evaluate("() => Modal.close()")

        # The player item form still follows Type through the shared helper.
        page.evaluate("() => Forms.playerItem()")
        page.wait_for_timeout(250)
        page.select_option("#pitemType", "Potion")
        check("player item form still ticks on Potion", page.evaluate("() => document.getElementById('pitemConsumable').checked") is True)
        page.evaluate("() => Modal.close()")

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
