#!/usr/bin/env python3
"""
tools/v4168-check.py — potions and scrolls left out of Who holds what.

Players were logging scrolls as Mundane to keep them out of their magic item
count. The table now skips items whose Type is Potion or Scroll, at any tier,
while the list, the rarity chips, sorting and the item itself are unchanged.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4168-check.py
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
        check("version is v41.68 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 68), ver)

        me = page.evaluate("() => state.settings.playerName")
        page.evaluate("""(me) => {
          state.playerItems = [
            { id:'a', owner: me, name:'Scroll of Fireball', type:'Scroll', rarity:'uncommon', price:0, qty:3, note:'' },
            { id:'b', owner: me, name:'Potion of Healing', type:'Potion', rarity:'common', price:50, qty:4, note:'' },
            { id:'c', owner: me, name:'Potion of Storm Giant Strength', type:'Potion', rarity:'legendary', price:0, qty:1, note:'' },
            { id:'d', owner: me, name:'Old scroll (lowercase type)', type:' scroll ', rarity:'rare', price:0, qty:1, note:'' },
            { id:'e', owner: me, name:'Cloak of Elvenkind', type:'Wondrous', rarity:'uncommon', price:0, qty:1, note:'' },
            { id:'f', owner: me, name:'Ring of Protection', type:'Ring', rarity:'rare', price:0, qty:1, note:'' },
            { id:'g', owner: me, name:'Wand of Web', type:'Wand/Rod/Staff', rarity:'uncommon', price:0, qty:1, note:'' },
            { id:'h', owner: me, name:'Untyped trinket', rarity:'common', price:0, qty:1, note:'' }
          ];
          pitemRarityFilter = 'All'; pitemOwnerFilter = 'All'; pitemSearchFilter = ''; pitemSortMode = 'default';
          App.go('treasure'); App.switchTreasurePane('players');
        }""", me)
        page.wait_for_timeout(500)

        def my_row():
            return page.evaluate("""(me) => {
              const m = document.querySelector('.pitem-matrix');
              const head = [...m.querySelectorAll('.pm-head-row .pm-cell')].slice(1).map(c => c.textContent.trim());
              const row = [...m.querySelectorAll('.pm-row:not(.pm-head-row)')].find(r => r.querySelector('.pm-name').textContent === App.displayName(me));
              const nums = [...row.querySelectorAll('.pm-num')].map(c => c.textContent);
              return Object.fromEntries(head.map((h, i) => [h, nums[i]]));
            }""", me)

        row = my_row()
        # C: trinket only (potion of healing x4 skipped). U: cloak + wand (scroll x3 skipped).
        # R: ring only (lowercase ' scroll ' skipped). L: storm giant potion skipped.
        check("potions and scrolls left out, everything else counted",
              row == {"C": "1", "U": "2", "R": "1", "VR": "", "L": "", "A": ""}, str(row))

        listed = page.evaluate("() => [...document.querySelectorAll('#screen-treasure .loot-row .lrow-title')].map(t => t.textContent)")
        check("every item still listed", len(listed) == 8, str(listed))
        chips = page.evaluate("() => [...document.querySelectorAll('#screen-treasure .status-chips .fchip')].map(c => c.textContent.replace(/\\s+/g,' ').trim())")
        check("rarity chips still count potions and scrolls (they count the list)",
              "All 8" in chips and "Legendary 1" in chips and "Uncommon 3" in chips, str(chips))
        page.evaluate("() => App.setPitemRarity('legendary')")
        page.wait_for_timeout(250)
        leg = page.evaluate("() => [...document.querySelectorAll('#screen-treasure .loot-row .lrow-title')].map(t => t.textContent)")
        check("a legendary potion still filters as Legendary", leg == ["Potion of Storm Giant Strength"], str(leg))
        page.evaluate("() => App.setPitemRarity('legendary')")
        page.wait_for_timeout(250)

        foot = page.evaluate("""() => { const f = document.querySelector('#screen-treasure .pm-footnote');
          const m = document.querySelector('.pitem-matrix');
          return f && { text: f.textContent, afterMatrix: m.nextElementSibling === f, colour: getComputedStyle(f).color }; }""")
        # v41.69 reworded it to "Consumables aren't counted here."
        check("footnote sits under the table", foot and foot["afterMatrix"] and "counted here" in foot["text"], str(foot))

        # Changing Type in the real form moves an item in or out of the count.
        page.evaluate("() => Forms.playerItem('e')")
        page.wait_for_timeout(250)
        help_text = page.evaluate("() => document.querySelector('.modal .modal-form-grid')?.textContent || ''")
        check("item form explains the rule", "counted in Who holds what" in help_text, help_text[-80:])
        page.select_option("#pitemType", "Scroll")
        page.evaluate("() => Actions.savePlayerItem('e')")
        page.wait_for_timeout(400)
        check("retyping a cloak as Scroll drops it from U", my_row()["U"] == "1", str(my_row()))
        page.evaluate("() => Forms.playerItem('a')")
        page.wait_for_timeout(250)
        page.select_option("#pitemType", "Wondrous")
        page.evaluate("() => Actions.savePlayerItem('a')")
        page.wait_for_timeout(400)
        check("retyping the scroll as Wondrous counts its qty 3 in U", my_row()["U"] == "4", str(my_row()))
        stored = page.evaluate("() => state.playerItems.find(i => i.id === 'a')")
        check("  and it kept its tier and quantity", stored["rarity"] == "uncommon" and stored["qty"] in (3, "3"), str(stored))

        # Daddy mode flips the screen light; the footnote follows the hint colour.
        page.evaluate("() => { document.body.classList.add('daddy-mode'); }")
        page.wait_for_timeout(150)
        dm = page.evaluate("() => getComputedStyle(document.querySelector('.pm-footnote')).color")
        check("footnote goes dark in daddy mode", dm == "rgb(43, 23, 53)", dm)
        page.evaluate("() => { document.body.classList.remove('daddy-mode'); }")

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
