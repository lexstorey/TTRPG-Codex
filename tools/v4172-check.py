#!/usr/bin/env python3
"""
tools/v4172-check.py — item data entry quality-of-life.

  * Use one: consumables get a full-width button on the item sheet; the sheet
    refreshes in place; the last one asks first; Undo restores it.
  * Give…: hand some or all of a stack to another player; merges into an
    identical stack they already hold; the whole stack keeps its id.
  * Save & add another on Add Player Item and Add Loot, carrying owner/type.
  * Blank names and quantities under 1 are stopped on the field, with a message.
  * Shorter help text; item names capitalise on phone keyboards.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4172-check.py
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
        page.evaluate("() => { Store.saveCloud = async () => true; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.72 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 72), ver)
        me, other = page.evaluate("() => { const n = App.playerNames(); return [state.settings.playerName, n.find(x => x !== state.settings.playerName)]; }")

        def seed():
            page.evaluate("""([me, other]) => {
              Modal.close();
              state.playerItems = [
                { id:'pot',  owner: me, name:'Potion of Healing', type:'Potion', rarity:'common', price:50, qty:3, note:'Red, fizzy.', attunement:false },
                { id:'ring', owner: me, name:'Ring of Protection', type:'Ring', rarity:'rare', price:0, qty:1, note:'', attunement:true },
                { id:'gp5',  owner: me, name:'Potion of Giant Strength', type:'Potion', rarity:'rare', price:0, qty:5, note:'' },
                { id:'otw',  owner: other, name:'Potion of Giant Strength', type:'Potion', rarity:'rare', price:0, qty:1, note:'' }
              ];
              state.loot = [];
              pitemRarityFilter = 'All'; pitemOwnerFilter = 'All'; pitemSearchFilter = ''; pitemSortMode = 'default';
              pitemConsumableFilter = 'All'; pitemAttuneFilter = 'All';
              App.go('treasure'); App.switchTreasurePane('players');
              // Undo restores the last committed state; make the seed that state.
              UndoHistory.baseline = UndoHistory.snapshot();
            }""", [me, other])
            page.wait_for_timeout(400)

        item = lambda i: page.evaluate("(i) => state.playerItems.find(x => x.id === i) || null", i)
        modal_title = lambda: page.evaluate("() => document.getElementById('modalTitle')?.textContent || ''")
        modal_open = lambda: page.evaluate("() => !!document.querySelector('#modal .modal-head')")
        toast = lambda: page.evaluate("() => document.getElementById('toast')?.textContent || ''")

        # ------------------------------------------------------------------
        print("\nUse one")
        seed()
        page.evaluate("() => App.openPlayerItem('ring')")
        page.wait_for_timeout(250)
        check("no Use one on a non-consumable", page.evaluate("() => !document.querySelector('.modal .pitem-use')"))
        page.evaluate("() => { Modal.close(); App.openPlayerItem('pot'); }")
        page.wait_for_timeout(250)
        geo = page.evaluate("""() => { const u = document.querySelector('.modal .pitem-use'), c = u && u.closest('.loot-card'), a = c && c.querySelector('.list-actions');
          if (!u) return null; const ur = u.getBoundingClientRect(), cr = c.getBoundingClientRect(), ar = a.getBoundingClientRect();
          const btns = [...a.querySelectorAll('.button')].map(b => b.getBoundingClientRect());
          const overlap = btns.some((x, i) => btns.some((y, j) => i < j && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1));
          const m = document.getElementById('modal');
          return { text: u.textContent, full: Math.abs(ur.width - ar.width) < 2 && Math.abs(ur.left - ar.left) < 2, above: ur.bottom <= ar.top, h: Math.round(ur.height),
                   labels: [...a.querySelectorAll('.button')].map(b => b.textContent), overlap, sideways: m.scrollWidth - m.clientWidth }; }""")
        check("consumable sheet has a full-width Use one above the actions",
              geo and geo["text"] == "Use one" and geo["full"] and geo["above"] and geo["h"] >= 44, str(geo))
        check("action row is Edit, Give…, To ship loot, Delete",
              geo and geo["labels"] == ["Edit", "Give\u2026", "To ship loot", "Delete"], str(geo and geo["labels"]))
        check("  with no overlapping buttons or sideways scroll", geo and not geo["overlap"] and geo["sideways"] <= 0, str(geo))

        hist_before = page.evaluate("() => Modal._history.length")
        page.click(".modal .pitem-use")
        page.wait_for_timeout(300)
        check("Use one takes one off", item("pot")["qty"] == 2, str(item("pot")))
        check("  the sheet stays open and shows Qty 2", modal_title() == "Potion of Healing" and "Qty 2" in page.evaluate("() => document.querySelector('.modal .loot-meta').textContent"))
        hist_after = page.evaluate("() => Modal._history.length")
        check("  no stacked copy behind Back", hist_after == hist_before, f"{hist_before} -> {hist_after}")
        check("  toast says what happened, with Undo", "Used one Potion of Healing \u2014 2 left." in toast() and "Undo" in toast(), toast())
        page.evaluate("() => App.quickUndo()")
        page.wait_for_timeout(400)
        check("Undo puts it back", item("pot")["qty"] == 3, str(item("pot")))
        page.evaluate("() => { Modal.close(); App.openPlayerItem('pot'); }")
        page.wait_for_timeout(250)
        page.click(".modal .pitem-use")
        page.wait_for_timeout(250)
        page.click(".modal .pitem-use")
        page.wait_for_timeout(250)
        check("two taps, two used", item("pot")["qty"] == 1)
        page.click(".modal .pitem-use")
        page.wait_for_timeout(250)
        check("the last one asks first", modal_title() == "Use the last one?", modal_title())
        page.click(".modal .form-actions button:has-text('Cancel')")
        page.wait_for_timeout(250)
        check("  Cancel goes back to the sheet, nothing used", modal_title() == "Potion of Healing" and item("pot")["qty"] == 1)
        page.click(".modal .pitem-use")
        page.wait_for_timeout(250)
        page.click(".modal .form-actions button:has-text('Use it')")
        page.wait_for_timeout(350)
        check("  Use it removes the item and closes", item("pot") is None and not modal_open())
        check("  and says so", "Used the last Potion of Healing." in toast(), toast())

        # ------------------------------------------------------------------
        print("\nGive…")
        seed()
        page.evaluate("() => App.openPlayerItem('pot')")
        page.wait_for_timeout(250)
        page.click(".modal .list-actions button:has-text('Give')")
        page.wait_for_timeout(250)
        form = page.evaluate("() => ({ title: document.getElementById('modalTitle').textContent, to: [...document.querySelectorAll('#giveTo option')].map(o => o.value), qty: document.getElementById('giveQty')?.value, max: document.getElementById('giveQty')?.max })")
        check("Give form lists everyone except the owner", me not in form["to"] and other in form["to"], str(form))
        check("  quantity defaults to 1 of 3", form["qty"] == "1" and form["max"] == "3", str(form))
        page.click(".modal .form-actions button:has-text('Cancel')")
        page.wait_for_timeout(250)
        check("Cancel goes back to the sheet", modal_title() == "Potion of Healing")
        page.click(".modal .list-actions button:has-text('Give')")
        page.wait_for_timeout(250)
        page.select_option("#giveTo", other)
        page.fill("#giveQty", "0")
        page.click(".modal .form-actions button:has-text('Give')")
        page.wait_for_timeout(200)
        err = page.evaluate("() => document.getElementById('giveQtyErr')?.textContent || ''")
        check("0 is stopped on the field", err == "Between 1 and 3." and item("pot")["qty"] == 3, err)
        page.fill("#giveQty", "2")
        page.click(".modal .form-actions button:has-text('Give')")
        page.wait_for_timeout(350)
        mine = item("pot")
        theirs = page.evaluate("(o) => state.playerItems.filter(x => x.owner === o && x.name === 'Potion of Healing')", other)
        check("giving 2 of 3 leaves 1", mine["qty"] == 1, str(mine))
        check("  and they get 2, same tier, note and boxes",
              len(theirs) == 1 and theirs[0]["qty"] == 2 and theirs[0]["rarity"] == "common" and theirs[0]["note"] == "Red, fizzy." and theirs[0]["attunement"] is False and theirs[0]["id"] != "pot", str(theirs))
        check("  toast names the count and player", f"Gave 2 \u00d7 Potion of Healing to {page.evaluate('(o) => App.displayName(o)', other)}." in toast(), toast())
        # The last one merges into their stack.
        page.evaluate("() => { Modal.close(); Forms.givePlayerItem('pot'); }")
        page.wait_for_timeout(250)
        check("single item hides the quantity field", page.evaluate("() => !document.getElementById('giveQty')"))
        page.select_option("#giveTo", other)
        page.click(".modal .form-actions button:has-text('Give')")
        page.wait_for_timeout(350)
        theirs = page.evaluate("(o) => state.playerItems.filter(x => x.owner === o && x.name === 'Potion of Healing').map(x => x.qty)", other)
        check("giving the last one merges into their stack", item("pot") is None and theirs == [3], str(theirs))
        # A whole unique stack is re-homed and keeps its id.
        page.evaluate("() => Forms.givePlayerItem('ring')")
        page.wait_for_timeout(250)
        page.select_option("#giveTo", other)
        page.click(".modal .form-actions button:has-text('Give')")
        page.wait_for_timeout(350)
        check("a whole unique stack keeps its id", (item("ring") or {}).get("owner") == other, str(item("ring")))
        # Partial into an existing identical stack.
        page.evaluate("() => Forms.givePlayerItem('gp5')")
        page.wait_for_timeout(250)
        page.select_option("#giveTo", other)
        page.fill("#giveQty", "3")
        page.click(".modal .form-actions button:has-text('Give')")
        page.wait_for_timeout(350)
        check("part of a stack merges into their matching one", item("gp5")["qty"] == 2 and item("otw")["qty"] == 4,
              f"{item('gp5')['qty']} / {item('otw')['qty']}")

        # ------------------------------------------------------------------
        print("\nSave & add another")
        seed()
        page.evaluate("() => Forms.playerItem()")
        page.wait_for_timeout(250)
        btns = page.evaluate("() => [...document.querySelectorAll('.modal .form-actions button')].map(b => b.textContent)")
        check("Add Player Item has Save Item and Save & add another", btns == ["Save Item", "Save & add another"], str(btns))
        fa = page.evaluate("""() => { const b = [...document.querySelectorAll('.modal .form-actions .button')].map(x => x.getBoundingClientRect());
          return { oneRow: Math.abs(b[0].top - b[1].top) < 2, noOverlap: b[0].right <= b[1].left + 1, fits: b[1].right <= document.getElementById('modal').getBoundingClientRect().right }; }""")
        check("  side by side on a phone, no overlap", fa["noOverlap"] and fa["fits"], str(fa))
        page.fill("#pitemName", "Scroll of Shield")
        page.select_option("#pitemOwner", other)
        page.select_option("#pitemType", "Scroll")
        page.click(".modal .form-actions button:has-text('Save & add another')")
        page.wait_for_timeout(400)
        saved = page.evaluate("(o) => state.playerItems.find(x => x.name === 'Scroll of Shield' && x.owner === o)", other)
        check("the first item is saved", saved is not None, str(saved))
        again = page.evaluate("""() => ({ title: document.getElementById('modalTitle')?.textContent, name: document.getElementById('pitemName')?.value,
          owner: document.getElementById('pitemOwner')?.value, type: document.getElementById('pitemType')?.value,
          cons: document.getElementById('pitemConsumable')?.checked, focus: document.activeElement?.id })""")
        check("form reopens blank with owner and type kept",
              again["title"] == "Add Player Item" and again["name"] == "" and again["owner"] == other and again["type"] == "Scroll" and again["cons"] is True, str(again))
        check("  cursor in the name field", again["focus"] == "pitemName", str(again["focus"]))
        check("  toast confirms the add", "Added Scroll of Shield." in toast(), toast())
        page.fill("#pitemName", "Scroll of Bless")
        page.press("#pitemName", "Enter")
        page.wait_for_timeout(400)
        check("Enter still means plain Save (form closes)",
              not modal_open() and page.evaluate("(o) => !!state.playerItems.find(x => x.name === 'Scroll of Bless' && x.owner === o && x.type === 'Scroll')", other))
        page.evaluate("() => Forms.playerItem('ring')")
        page.wait_for_timeout(250)
        btns = page.evaluate("() => [...document.querySelectorAll('.modal .form-actions button')].map(b => b.textContent)")
        check("editing has no Save & add another", btns == ["Save Item"], str(btns))

        page.evaluate("() => { Modal.close(); App.switchTreasurePane('loot'); Forms.loot(); }")
        page.wait_for_timeout(250)
        page.fill("#lootName", "Arrow +1")
        page.select_option("#lootType", "Weapon")
        page.click(".modal .form-actions button:has-text('Save & add another')")
        page.wait_for_timeout(400)
        lagain = page.evaluate("() => ({ title: document.getElementById('modalTitle')?.textContent, name: document.getElementById('lootName')?.value, type: document.getElementById('lootType')?.value, saved: !!state.loot.find(l => l.name === 'Arrow +1'), focus: document.activeElement?.id })")
        check("Add Loot: Save & add another keeps type, clears name",
              lagain["saved"] and lagain["title"] == "Add Loot" and lagain["name"] == "" and lagain["type"] == "Weapon" and lagain["focus"] == "lootName", str(lagain))

        # ------------------------------------------------------------------
        print("\nBlank saves are caught")
        n_before = page.evaluate("() => state.loot.length")
        page.click(".modal .form-actions button:has-text('Save Item')")
        page.wait_for_timeout(250)
        e = page.evaluate("""() => { const el = document.getElementById('lootName'), er = document.getElementById('lootNameErr');
          return { msg: er?.textContent, inv: el.getAttribute('aria-invalid'), desc: el.getAttribute('aria-describedby'), focus: document.activeElement?.id,
                   colour: er && getComputedStyle(er).color, border: getComputedStyle(el).borderTopColor, open: !!document.getElementById('lootName') }; }""")
        check("blank loot name: not saved, form stays open", page.evaluate("() => state.loot.length") == n_before and e["open"])
        check("  message under the field, focused, marked invalid",
              e["msg"] == "Give it a name." and e["inv"] == "true" and e["desc"] == "lootNameErr" and e["focus"] == "lootName", str(e))
        check("  in the error colours", e["colour"] == "rgb(155, 39, 23)" and e["border"] == "rgb(179, 48, 31)", str(e))
        page.type("#lootName", "C")
        page.wait_for_timeout(100)
        cleared = page.evaluate("() => ({ err: !!document.getElementById('lootNameErr'), inv: document.getElementById('lootName').hasAttribute('aria-invalid') })")
        check("  typing clears it", cleared == {"err": False, "inv": False}, str(cleared))
        page.fill("#lootName", "Caltrops")
        page.fill("#lootQty", "0")
        page.click(".modal .form-actions button:has-text('Save Item')")
        page.wait_for_timeout(250)
        check("new loot with quantity 0 is stopped", page.evaluate("() => document.getElementById('lootQtyErr')?.textContent") == "At least 1."
              and not page.evaluate("() => !!state.loot.find(l => l.name === 'Caltrops')"))
        page.evaluate("() => { Modal.close(); App.switchTreasurePane('players'); Forms.playerItem('ring'); }")
        page.wait_for_timeout(250)
        page.fill("#pitemQty", "0")
        page.press("#pitemQty", "Enter")
        page.wait_for_timeout(250)
        msg = page.evaluate("() => document.getElementById('pitemQtyErr')?.textContent")
        check("editing to 0 (via Enter) is stopped and points at Delete",
              msg == "At least 1. If it\u2019s all gone, use Delete instead." and item("ring")["qty"] == 1, str(msg))
        page.fill("#pitemName", "   ")
        page.fill("#pitemQty", "1")
        page.click(".modal .form-actions button:has-text('Save Item')")
        page.wait_for_timeout(250)
        check("a name of only spaces is blank", page.evaluate("() => document.getElementById('pitemNameErr')?.textContent") == "Give it a name."
              and item("ring")["name"] == "Ring of Protection")

        # ------------------------------------------------------------------
        print("\nTidier form")
        forms = page.evaluate("""() => { const out = {};
          Modal.close(); Forms.playerItem(); out.p = { cap: document.getElementById('pitemName').getAttribute('autocapitalize'), help: document.querySelector('.modal .row-sub').textContent };
          Modal.close(); Forms.loot(); out.l = { cap: document.getElementById('lootName').getAttribute('autocapitalize'), help: document.querySelector('.modal .row-sub').textContent };
          Modal.close(); return out; }""")
        check("item names capitalise on phone keyboards", forms["p"]["cap"] == "words" and forms["l"]["cap"] == "words", str(forms))
        check("player help is one short line", forms["p"]["help"] == "Mundane = not magical. Potions and scrolls start ticked as consumable.", forms["p"]["help"])
        check("loot help is one short line", forms["l"]["help"] == "Mundane = not magical. Both boxes go with the item when someone Takes it.", forms["l"]["help"])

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
