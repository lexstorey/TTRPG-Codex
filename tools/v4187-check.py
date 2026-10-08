#!/usr/bin/env python3
"""
tools/v4187-check.py — crafting by the book: assistants divide the time, and the
tier fills in the table's days and cost.

  * Characters combine their efforts, so the days are divided by the number of
    characters working on it — the crafter plus assistants — rounded up. The old
    "halves the days" tick is gone; a saved `help: true` reads as one assistant,
    so existing projects keep the same number of days.
  * Picking a tier fills in Days and Cost from the crafting table, and leaves
    alone anything typed by hand.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4187-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []

TABLE = [("common", 5, 50), ("uncommon", 10, 200), ("rare", 50, 2000),
         ("very-rare", 125, 20000), ("legendary", 250, 100000)]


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
        page.wait_for_timeout(2400)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            App.selectPlayer(App.nonDmRoster()[0].name);
        """)
        page.wait_for_timeout(1100)
        page.evaluate("() => { Store.saveCloud = async () => true; state.crafting = []; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.87 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 87), ver)

        # ------------------------------------------------------------------
        print("\nAssistants divide the time")
        maths = page.evaluate("""() => [
          App.craftDaysNeeded({ days: 50, assistants: 0 }),
          App.craftDaysNeeded({ days: 50, assistants: 1 }),
          App.craftDaysNeeded({ days: 50, assistants: 2 }),
          App.craftDaysNeeded({ days: 50, assistants: 4 }),
          App.craftDaysNeeded({ days: 5,  assistants: 9 }),
          App.craftCrafters({ assistants: 2 })
        ]""")
        check("50 days alone is 50", maths[0] == 50, str(maths))
        check("  with one assistant, 25", maths[1] == 25, str(maths))
        check("  with two, 17 — rounded up, not 16.66", maths[2] == 17, str(maths))
        check("  with four, 10", maths[3] == 10, str(maths))
        check("  and it never drops below a day", maths[4] == 1, str(maths))
        check("  the crafter counts as one of the crafters", maths[5] == 3, str(maths))
        legacy = page.evaluate("""() => ({
          days: App.craftDaysNeeded({ days: 70, help: true }),
          crafters: App.craftCrafters({ help: true }),
          none: App.craftDaysNeeded({ days: 70, help: false })
        })""")
        check("an old halving tick reads as one assistant",
              legacy["days"] == 35 and legacy["crafters"] == 2 and legacy["none"] == 70, str(legacy))
        converted = page.evaluate("""() => {
          const target = Utils.clone(state);
          target.crafting = [
            { id:'old1', name:'Halved', days:70, help:true, daysWorked:3, status:'active' },
            { id:'old2', name:'Solo', days:20, help:false, daysWorked:0, status:'active' },
            { id:'new1', name:'Already new', days:30, assistants:2, daysWorked:0, status:'active' }
          ];
          Store.upgradeState(target);
          return target.crafting.map(p => [p.name, p.assistants, 'help' in p, p.daysWorked]);
        }""")
        check("saved projects convert once, keeping their logged days",
              converted == [["Halved", 1, False, 3], ["Solo", 0, False, 0], ["Already new", 2, False, 0]], str(converted))

        # ------------------------------------------------------------------
        print("\nThe tier fills in the table")
        page.evaluate("() => { Modal.close(); Forms.craftProject(); }")
        page.wait_for_timeout(300)
        order = page.evaluate("""() => [...document.querySelectorAll('.modal .modal-form-grid > div')].map(d => d.querySelector('label')?.textContent?.trim()).filter(Boolean)""")
        check("the tier is asked for before the numbers it fills in",
              order.index("Magic tier") < order.index("Days to complete") < order.index("Cost (gp)"), str(order[:5]))
        for tier, days, cost in TABLE:
            got = page.evaluate("""(t) => { const d = document.getElementById('craftDaysNeeded'), c = document.getElementById('craftCost');
              delete d.dataset.touched; delete c.dataset.touched;
              const sel = document.getElementById('craftRarity'); sel.value = t; Forms.craftRarityChanged(sel);
              return { days: Number(d.value), cost: Number(c.value) }; }""", tier)
            check(f"{tier}: {days} days, {cost} gp", got == {"days": days, "cost": cost}, str(got))
        untouched = page.evaluate("""() => {
          const d = document.getElementById('craftDaysNeeded'), c = document.getElementById('craftCost');
          d.value = '12'; d.dataset.touched = '1';          // typed by hand
          c.value = '99'; c.dataset.touched = '1';
          const sel = document.getElementById('craftRarity'); sel.value = 'legendary'; Forms.craftRarityChanged(sel);
          return { days: d.value, cost: c.value };
        }""")
        check("numbers typed by hand are left alone", untouched == {"days": "12", "cost": "99"}, str(untouched))
        note = page.evaluate("""() => { const d = document.getElementById('craftDaysNeeded'); d.value = '50';
          document.getElementById('craftAssistants').value = '2'; Forms.craftSplitNote();
          return document.getElementById('craftSplitNote').textContent; }""")
        check("the form says what the assistants buy", "50 days split between 3 crafters is 17 days each." == note, note)

        print("\nSaving")
        saved = page.evaluate("""async () => {
          // Name first: the blank-name check runs before the tier check.
          document.getElementById('craftName').value = 'Ring of the Iron Skull';
          document.getElementById('craftRarity').value = '';
          await Actions.saveCraftProject('');
          const blocked = document.getElementById('craftRarityErr')?.textContent || '';
          // Clear the hand-typed marks from the step above so the tier fills in.
          const d = document.getElementById('craftDaysNeeded'), c = document.getElementById('craftCost');
          delete d.dataset.touched; delete c.dataset.touched;
          const sel = document.getElementById('craftRarity'); sel.value = 'rare'; Forms.craftRarityChanged(sel);
          document.getElementById('craftAssistants').value = '1';
          await Actions.saveCraftProject('');
          const p = state.crafting[state.crafting.length - 1];
          return { blocked, p: { name: p.name, rarity: p.rarity, days: p.days, cost: p.cost, assistants: p.assistants, hasHelp: 'help' in p },
                   needed: App.craftDaysNeeded(p) };
        }""")
        page.wait_for_timeout(300)
        check("a project with no tier is stopped on the field", "Pick a tier" in saved["blocked"], saved["blocked"])
        check("  and a saved one keeps the table's numbers",
              saved["p"]["days"] == 50 and saved["p"]["cost"] == 2000 and saved["p"]["assistants"] == 1, str(saved["p"]))
        check("  with the old flag gone", saved["p"]["hasHelp"] is False, str(saved["p"]))
        check("  and 25 days each between the two of them", saved["needed"] == 25, str(saved["needed"]))
        page.evaluate("() => { Modal.close(); App.go('crafting'); Render.crafting(); }")
        page.wait_for_timeout(400)
        card = page.evaluate("""() => {
          const c = [...document.querySelectorAll('#screen-crafting .craft-card')].find(x => x.textContent.includes('Iron Skull'));
          if (!c) return { chips: [], sub: '', missing: true };
          return { chips: [...c.querySelectorAll('.chip')].map(x => x.textContent.trim()), sub: c.querySelector('.craft-sub')?.textContent || '' }; }""")
        check("the card shows how many are on it", "2 crafters" in card["chips"], str(card["chips"]))
        check("  and how the days were split", "50 days split between 2" in card["sub"], card["sub"])

        for scr in ("overview", "crafting", "calendar", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(170)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
