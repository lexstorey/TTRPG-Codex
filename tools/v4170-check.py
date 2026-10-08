#!/usr/bin/env python3
"""
tools/v4170-check.py — Requires attunement box, and Consumable / Attunement
filters on Player Items.

The attunement box is a plain flag: unticked by default, untouched by Type,
shown on the row and sheet, carried through Return and Take, and it does not
change the Who holds what counts. The two filters live in the Filter & sort
sheet, narrow the list and the chip counts, and show up in "Showing X of Y"
and the filter dot.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4170-check.py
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
        check("version is v41.70 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 70), ver)
        me, other = page.evaluate("() => { const n = App.playerNames(); return [state.settings.playerName, n.find(x => x !== state.settings.playerName)]; }")

        page.evaluate("""([me, other]) => {
          state.playerItems = [
            { id:'pot',    owner: me,    name:'Potion of Healing',   type:'Potion',   rarity:'common',    price:50, qty:2, note:'' },
            { id:'ring',   owner: me,    name:'Ring of Protection',  type:'Ring',     rarity:'rare',      price:0,  qty:1, note:'', attunement:true },
            { id:'oil',    owner: me,    name:'Oil of Sharpness',    type:'Wondrous', rarity:'very-rare', price:0,  qty:1, note:'', consumable:true },
            { id:'candle', owner: me,    name:'Candle of Invocation', type:'Wondrous', rarity:'very-rare', price:0, qty:1, note:'', consumable:true, attunement:true },
            { id:'cloak',  owner: other, name:'Cloak of Protection', type:'Wondrous', rarity:'uncommon',  price:0,  qty:1, note:'', attunement:true },
            { id:'rope',   owner: other, name:'Silk rope',           type:'Other',    rarity:'mundane',   price:1,  qty:1, note:'' }
          ];
          state.loot = [];
          pitemRarityFilter = 'All'; pitemOwnerFilter = 'All'; pitemSearchFilter = ''; pitemSortMode = 'default';
          App.go('treasure'); App.switchTreasurePane('players');
        }""", [me, other])
        page.wait_for_timeout(500)

        titles = lambda: page.evaluate("() => [...document.querySelectorAll('#screen-treasure .loot-row .lrow-title')].map(t => t.textContent).sort()")
        subs = lambda: page.evaluate("() => Object.fromEntries([...document.querySelectorAll('#screen-treasure .loot-row')].map(r => [r.querySelector('.lrow-title').textContent, r.querySelector('.lrow-sub').textContent]))")

        # ------------------------------------------------------------------
        print("\nThe rule and the markers")
        rule = page.evaluate("() => [More.requiresAttunement({attunement:true}), More.requiresAttunement({attunement:false}), More.requiresAttunement({}), More.requiresAttunement({attunement:'yes'}), More.requiresAttunement(null)]")
        check("only an explicit true requires attunement", rule == [True, False, False, False, False], str(rule))
        s = subs()
        check("attuned ring row ends with Attunement, after the quantity", s["Ring of Protection"].endswith("×1 · Attunement"), s["Ring of Protection"])
        check("candle row carries both markers", "Very Rare consumable · ×1 · Attunement" in s["Candle of Invocation"], s["Candle of Invocation"])
        vis = page.evaluate("""() => { const r = [...document.querySelectorAll('#screen-treasure .loot-row')].find(x => x.querySelector('.lrow-title').textContent === 'Candle of Invocation');
          const sub = r.querySelector('.lrow-sub'); const range = document.createRange(); const t = sub.firstChild;
          const i = t.textContent.indexOf('×1'); range.setStart(t, i); range.setEnd(t, i + 2);
          return range.getBoundingClientRect().right <= sub.getBoundingClientRect().right; }""")
        check("  and its quantity is still visible at 412px", vis)
        check("potion row has no Attunement", "Attunement" not in s["Potion of Healing"], s["Potion of Healing"])
        page.evaluate("() => App.openPlayerItem('ring')")
        page.wait_for_timeout(300)
        sheet_meta = page.evaluate("() => document.querySelector('.modal .loot-card .loot-meta')?.textContent || ''")
        check("item sheet says Requires attunement", "Requires attunement" in sheet_meta, sheet_meta)
        page.evaluate("() => Modal.close()")
        cnt = page.evaluate("""(me) => { const m = document.querySelector('.pitem-matrix');
          const head = [...m.querySelectorAll('.pm-head-row .pm-cell')].slice(1).map(c => c.textContent.trim());
          const r = [...m.querySelectorAll('.pm-row:not(.pm-head-row)')].find(x => x.querySelector('.pm-name').textContent === App.displayName(me));
          return Object.fromEntries([...r.querySelectorAll('.pm-num')].map((c, i) => [head[i], c.textContent]).filter(([, v]) => v)); }""", me)
        check("attunement doesn't change the table (ring still counts; consumables still don't)", cnt == {"R": "1"}, str(cnt))

        # ------------------------------------------------------------------
        print("\nThe form")
        page.evaluate("() => Forms.playerItem()")
        page.wait_for_timeout(250)
        att = lambda: page.evaluate("() => document.getElementById('pitemAttunement').checked")
        check("new item starts unticked", att() is False)
        geo = page.evaluate("""() => { const l = document.getElementById('pitemAttunement').closest('label'), c = document.getElementById('pitemConsumable').closest('label');
          return { cls: l.className, text: l.textContent.trim(), w: Math.round(l.getBoundingClientRect().width), cw: Math.round(c.getBoundingClientRect().width), below: l.getBoundingClientRect().top >= c.getBoundingClientRect().bottom }; }""")
        check("full-width check row under Consumable", "check-row" in geo["cls"] and geo["w"] == geo["cw"] and geo["below"], str(geo))
        check("  labelled Requires attunement", geo["text"] == "Requires attunement", geo["text"])
        page.select_option("#pitemType", "Ring")
        check("Type doesn't tick it", att() is False)
        page.check("#pitemAttunement")
        page.select_option("#pitemType", "Potion")
        check("Type doesn't untick it either", att() is True)
        page.fill("#pitemName", "Periapt of Wound Closure")
        page.select_option("#pitemType", "Wondrous")
        page.select_option("#pitemRarity", "uncommon")
        page.evaluate("() => Actions.savePlayerItem('')")
        page.wait_for_timeout(400)
        per = page.evaluate("() => state.playerItems.find(i => i.name === 'Periapt of Wound Closure')")
        check("saves attunement: true", per and per.get("attunement") is True, str(per))
        page.evaluate("() => Forms.playerItem('pot')")
        page.wait_for_timeout(250)
        check("legacy potion opens unticked", att() is False)
        page.evaluate("() => Actions.savePlayerItem('pot')")
        page.wait_for_timeout(400)
        check("saving it stores attunement: false", page.evaluate("() => state.playerItems.find(i => i.id === 'pot').attunement") is False)
        page.evaluate("() => Forms.playerItem('ring')")
        page.wait_for_timeout(250)
        check("attuned ring opens ticked", att() is True)
        page.evaluate("() => Modal.close()")

        # ------------------------------------------------------------------
        print("\nThe filters")
        def open_sheet():
            page.evaluate("() => { Modal.close(); App.openPitemFilters(); }")
            page.wait_for_timeout(250)
        open_sheet()
        opts = page.evaluate("() => ({ c: [...document.querySelectorAll('#pitemConsumableFilter option')].map(o => o.textContent), a: [...document.querySelectorAll('#pitemAttuneFilter option')].map(o => o.textContent) })")
        check("Consumable filter offers Any / only / not", opts["c"] == ["Any", "Consumables only", "Not consumables"], str(opts["c"]))
        check("Attunement filter offers Any / requires / not", opts["a"] == ["Any", "Requires attunement", "No attunement"], str(opts["a"]))

        state = lambda: page.evaluate("""() => ({
          showing: document.querySelector('#screen-treasure .loot-showing')?.textContent || '',
          dot: document.querySelector('#screen-treasure .rail-icon-btn[aria-label^="Sort and filter"]').textContent.includes('•'),
          chips: [...document.querySelectorAll('#screen-treasure .status-chips .fchip')].map(c => c.textContent.replace(/\\s+/g,' ').trim()) })""")

        page.select_option("#pitemConsumableFilter", "yes")
        page.wait_for_timeout(250)
        check("Consumables only", titles() == ["Candle of Invocation", "Oil of Sharpness", "Potion of Healing"], str(titles()))
        st = state()
        check("  shows 'Showing 3 of 7' and the filter dot", "Showing 3 of 7" in st["showing"] and st["dot"], str(st))
        check("  chip counts follow the filter", "All 3" in st["chips"] and "Very Rare 2" in st["chips"], str(st["chips"]))
        page.select_option("#pitemConsumableFilter", "no")
        page.wait_for_timeout(250)
        check("Not consumables", titles() == ["Cloak of Protection", "Periapt of Wound Closure", "Ring of Protection", "Silk rope"], str(titles()))
        page.select_option("#pitemConsumableFilter", "All")
        page.select_option("#pitemAttuneFilter", "yes")
        page.wait_for_timeout(250)
        check("Requires attunement", titles() == ["Candle of Invocation", "Cloak of Protection", "Periapt of Wound Closure", "Ring of Protection"], str(titles()))
        page.select_option("#pitemAttuneFilter", "no")
        page.wait_for_timeout(250)
        check("No attunement", titles() == ["Oil of Sharpness", "Potion of Healing", "Silk rope"], str(titles()))
        page.select_option("#pitemAttuneFilter", "yes")
        page.select_option("#pitemConsumableFilter", "yes")
        page.wait_for_timeout(250)
        check("both together intersect", titles() == ["Candle of Invocation"], str(titles()))
        page.evaluate("(o) => { pitemAttuneFilter = 'yes'; pitemConsumableFilter = 'All'; pitemOwnerFilter = o; Render.treasure(); }", other)
        page.wait_for_timeout(250)
        check("combines with the owner filter", titles() == ["Cloak of Protection"], str(titles()))
        page.evaluate("() => { pitemOwnerFilter = 'All'; Render.treasure(); App.setPitemRarity('rare'); }")
        page.wait_for_timeout(250)
        check("combines with a rarity chip", titles() == ["Ring of Protection"], str(titles()))
        page.evaluate("() => App.setPitemRarity('rare')")
        open_sheet()
        page.select_option("#pitemConsumableFilter", "yes")
        page.wait_for_timeout(200)
        page.click(".modal button:has-text('Clear all')")
        page.wait_for_timeout(300)
        cleared = page.evaluate("() => [pitemConsumableFilter, pitemAttuneFilter, document.querySelectorAll('#screen-treasure .loot-row').length]")
        check("Clear all resets both", cleared == ["All", "All", 7], str(cleared))
        st = state()
        check("  and the dot and 'Showing' line go", not st["dot"] and not st["showing"], str(st))

        # ------------------------------------------------------------------
        print("\nMerging, Return and Take")
        page.evaluate("() => Forms.playerItem()")
        page.wait_for_timeout(250)
        page.fill("#pitemName", "Ring of Protection")
        page.select_option("#pitemType", "Ring")
        page.select_option("#pitemRarity", "rare")
        page.fill("#pitemPrice", "0")
        page.evaluate("() => Actions.savePlayerItem('')")          # unticked vs attuned original
        page.wait_for_timeout(400)
        rings = page.evaluate("() => state.playerItems.filter(i => i.name === 'Ring of Protection').length")
        check("differently-attuned twins stay separate", rings == 2, str(rings))
        page.evaluate("() => Actions.returnPlayerItem('ring')")
        page.wait_for_timeout(400)
        loot = page.evaluate("() => state.loot.find(l => l.name === 'Ring of Protection')")
        check("returned loot keeps attunement", loot and loot.get("attunement") is True, str(loot))
        page.evaluate("(id) => { Forms.takeLoot(id); }", loot["id"])
        page.wait_for_timeout(250)
        page.evaluate("(id) => Actions.confirmTakeLoot(id)", loot["id"])
        page.wait_for_timeout(400)
        back = page.evaluate("() => state.playerItems.filter(i => i.name === 'Ring of Protection').map(i => !!i.attunement).sort()")
        check("taking it again keeps attunement", back == [False, True], str(back))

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
