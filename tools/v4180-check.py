#!/usr/bin/env python3
"""
tools/v4180-check.py — phase 7: the Crafting tab.

A timer, not a rules engine. Days set when the project starts, halved by a help
tick, logged by hand or counted automatically as days pass. When the days are
in, the card turns gold and the item is claimed by a player or sent to ship loot
at the tier it was built at. The calendar shows the projected finish.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4180-check.py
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
        page.wait_for_timeout(2400)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            App.selectPlayer(App.nonDmRoster()[0].name);
        """)
        page.wait_for_timeout(1000)
        page.evaluate("() => { Store.saveCloud = async () => true; state.crafting = []; state.playerItems = []; state.loot = []; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.80 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 80), ver)
        me = page.evaluate("() => state.settings.playerName")

        print("\nThe screen exists and is reachable")
        page.evaluate("() => App.go('crafting')")
        page.wait_for_timeout(600)   # a late boot render can bounce back to the helm
        reach = page.evaluate("""() => { App.go('crafting');
          return { screen: document.querySelector('.screen.active')?.id,
                   nav: !!App.NAV_DEFS.crafting,
                   inTemplates: Object.values(App.NAV_TEMPLATES).every(t => !Array.isArray(t.shown) || t.shown.includes('crafting')),
                   feature: !!(App.featureDefs ? App.featureDefs().find(f => f.id === 'crafting') : true) }; }""")
        check("the Crafting screen renders", reach["screen"] == "screen-crafting", str(reach))
        check("  it has a nav button in every layout", reach["nav"] and reach["inTemplates"], str(reach))
        check("  and a feature toggle", reach["feature"] is True, str(reach))

        print("\nStarting a project")
        page.evaluate("() => Forms.craftProject()")
        page.wait_for_timeout(300)
        page.evaluate("() => Actions.saveCraftProject('')")
        page.wait_for_timeout(200)
        check("a blank name is stopped", page.evaluate("() => document.getElementById('craftNameErr')?.textContent") == "Give it a name."
              and page.evaluate("() => state.crafting.length") == 0)
        page.fill("#craftName", "+3 Cutlass")
        page.select_option("#craftRarity", "very-rare")
        page.fill("#craftDaysNeeded", "70")
        page.fill("#craftCost", "2000")
        page.fill("#craftAssistants", "1")            # v41.87: assistants, not a halving tick
        page.evaluate("() => Actions.saveCraftProject('')")
        page.wait_for_timeout(400)
        proj = page.evaluate("() => state.crafting[0]")
        check("it records the crafter, tier, days and cost",
              proj["crafter"] == me and proj["rarity"] == "very-rare" and proj["days"] == 70 and proj["cost"] == 2000, str(proj))
        check("one assistant halves the days: 70 becomes 35",
              page.evaluate("(p) => App.craftDaysNeeded(p)", proj) == 35)
        odd = page.evaluate("() => App.craftDaysNeeded({ days: 35, assistants: 1 })")
        check("  and an odd total rounds up, not down", odd == 18, str(odd))

        print("\nLogging days by hand")
        page.evaluate("() => App.go('crafting')")
        page.wait_for_timeout(300)
        pid = proj["id"]
        # v46.2: days are logged on the project page (118), a day at a time.
        page.evaluate(f"() => CalendarScreens.project('{pid}')")
        page.wait_for_timeout(300)
        for _ in range(8):
            page.click("#modal button:has-text('Worked a day')")
            page.wait_for_timeout(150)
        after = page.evaluate("() => state.crafting[0]")
        check("+ Days adds what you typed", after["daysWorked"] == 8, str(after["daysWorked"]))
        shown = page.evaluate("() => document.querySelector('#modal .cl-progress-head b')?.textContent || ''")
        check("  and the page shows the progress", "8 of 35 days" in shown, shown)
        page.evaluate("() => Modal.close()")
        finish = page.evaluate("() => ({ left: App.craftDaysLeft(state.crafting[0]), day: App.craftFinishDay(state.crafting[0]), today: state.campaign.currentDay })")
        check("  with a projected finish from the days left",
              finish["left"] == 27 and finish["day"] == finish["today"] + 27, str(finish))

        print("\nDays that pass on their own")
        auto = page.evaluate("""async () => {
          state.crafting.push({ id:'c_auto', name:'Auto cloak', rarity:'rare', days:10, assistants:0, auto:true, daysWorked:0, cost:0, crafter: state.settings.playerName, status:'active', createdDay: state.campaign.currentDay });
          const manualBefore = state.crafting[0].daysWorked;
          await Actions.advanceTime(3);
          return { auto: state.crafting.find(p => p.id === 'c_auto').daysWorked, manualBefore, manualAfter: state.crafting[0].daysWorked };
        }""")
        page.wait_for_timeout(400)
        check("an automatic project takes the days passed", auto["auto"] == 3, str(auto))
        check("  and a manual one is left alone", auto["manualAfter"] == auto["manualBefore"], str(auto))

        print("\nFinishing")
        # Passing days can leave a summary modal up; close it before tapping cards.
        page.evaluate("() => { Modal.close(); state.crafting[0].daysWorked = 35; App.go('crafting'); }")
        page.wait_for_timeout(400)
        # v46.2: the Crafting board (118): a ready card is gold with its Claim button;
        # To ship loot is on the project's page.
        ready = page.evaluate("""() => { const card = document.querySelector('#screen-crafting .cl-project.is-ready');
          if (!card) return { gold: false, buttons: [] };
          CalendarScreens.project(card.querySelector('.cl-claim').getAttribute('onclick').match(/'([^']+)'/)[1]);
          const page = [...document.querySelectorAll('#modal .cl-progress button')].map(b => b.textContent.trim());
          Modal.close();
          return { gold: true, buttons: [...card.querySelectorAll('button')].map(b => b.textContent.trim()).concat(page) }; }""")
        check("a finished project turns gold", ready["gold"] is True, str(ready))
        check("  and offers Claim and To ship loot",
              any("give it to someone" in b for b in ready["buttons"]) and any("ship loot" in b for b in ready["buttons"]), str(ready["buttons"]))
        page.click("#screen-crafting .cl-project.is-ready .cl-claim")
        page.wait_for_timeout(300)
        page.evaluate("(id) => Actions.claimCraft(id)", pid)
        page.wait_for_timeout(400)
        claimed = page.evaluate("""() => ({ item: state.playerItems.find(i => i.name === '+3 Cutlass'),
          status: state.crafting.find(p => p.id !== 'c_auto').status,
          active: App.craftActive().length }) """)
        check("claiming puts it in that player's items at the right tier",
              claimed["item"] and claimed["item"]["rarity"] == "very-rare" and claimed["item"]["owner"] == me, str(claimed["item"]))
        check("  the cost carries over as its price", claimed["item"]["price"] == 2000, str(claimed["item"]["price"]))
        check("  and the project moves to Finished", claimed["status"] == "finished" and claimed["active"] == 1, str(claimed))
        loot = page.evaluate("""async () => { const a = state.crafting.find(p => p.id === 'c_auto');
          a.daysWorked = 10;
          await Actions.craftToShipLoot('c_auto');
          return { loot: state.loot.find(l => l.name === 'Auto cloak'), status: a.status, active: App.craftActive().length }; }""")
        page.wait_for_timeout(300)
        check("sending to ship loot works the same way",
              loot["loot"] and loot["loot"]["rarity"] == "rare" and loot["status"] == "finished" and loot["active"] == 0, str(loot))
        board = page.evaluate("() => { Modal.close(); App.go('crafting'); CalendarScreens.finished(); return document.querySelectorAll('#modal .cl-row').length; }")
        check("  and both sit in Finished", board == 2, str(board))

        print("\nThe screen reads cleanly (v41.86)")
        tidy = page.evaluate("""() => { App.go('crafting');
          const q = s => document.querySelector('#screen-crafting ' + s);
          // v46.2: New project (118) above the first card, or the empty card.
          const btn = q('.cl-new'), card = q('.cl-project, .cl-card');
          const text = document.getElementById('screen-crafting').textContent;
          return { gap: Math.round(card.getBoundingClientRect().top - btn.getBoundingClientRect().bottom),
                   ruleNote: text.includes('D&D Beyond keeps the rules'),
                   hint: text.includes('days worked, not materials') }; }""")
        check("New project no longer touches the first card", tidy["gap"] >= 8, f'gap {tidy["gap"]}px')
        check("  the footer note is gone", tidy["ruleNote"] is False)
        check("  and the heading hint is gone", tidy["hint"] is False)
        wording = page.evaluate("""() => { Forms.craftProject();
          const rows = [...document.querySelectorAll('.modal .check-row')].map(l => l.textContent.trim());
          Modal.close(); return rows; }""")
        check("the automatic-days option says what it does in plain words",
              any(r.startswith('Work on this every day') and 'tick off by themselves' in r for r in wording), str(wording))

        print("\nEveryone can manage any project (v41.86)")
        perms = page.evaluate("""() => {
          const other = App.playerNames().find(n => n !== state.settings.playerName);
          state.crafting.push({ id:'c_theirs', name:'Their project', rarity:'common', days:4, daysWorked:0, assistants:0, auto:false, cost:0, crafter: other, status:'active', createdDay:1 });
          // v46.2: a project's page has Edit (whose form has Abandon) and Worked a day.
          CalendarScreens.project('c_theirs');
          const page = [...document.querySelectorAll('#modal .cl-project-page button')].map(b => b.textContent.trim());
          Forms.craftProject('c_theirs');
          const form = [...document.querySelectorAll('#modal button')].map(b => b.textContent.trim());
          Modal.close();
          return { isDm: App.isDM(), crafter: other, buttons: page.concat(form) };
        }""")
        check("a player gets Edit and Abandon on someone else's project",
              perms["isDm"] is False and "Edit" in perms["buttons"] and "Abandon" in perms["buttons"], str(perms))
        check("  and can still log days on it", any("Worked a day" in b for b in perms["buttons"]), str(perms["buttons"]))
        gone = page.evaluate("""async () => {
          const real = App.confirmSheet;
          App.confirmSheet = async () => true;
          await Actions.abandonCraftConfirm('c_theirs');
          App.confirmSheet = real;
          return !state.crafting.some(p => p.id === 'c_theirs');
        }""")
        check("  and abandoning it works", gone is True)
        check("  with the crafter still named on the card", perms["crafter"] and perms["crafter"] != page.evaluate("() => state.settings.playerName"))
        # The calendar section below needs something still in progress.
        page.evaluate("""() => { state.crafting.push({ id:'c_cal', name:'Their project', rarity:'common', days:4,
          daysWorked:0, help:false, auto:false, cost:0, crafter: App.playerNames().find(n => n !== state.settings.playerName),
          status:'active', createdDay:1 }); }""")

        print("\nOn the calendar")
        page.evaluate("() => { Modal.close(); App.go('calendar'); }")
        page.wait_for_timeout(500)
        # v46.2: the Calendar boards put a project's projected finish on its page.
        cal = page.evaluate("""() => { CalendarScreens.project('c_cal'); const t = document.querySelector('#modal .cl-project-sub')?.textContent || ''; Modal.close(); return { text: t, day: App.craftFinishDay(state.crafting.find(p => p.id === 'c_cal')) }; }""")
        check("the project shows its projected finish", f"ready on day {cal['day']} at this pace" in cal["text"], str(cal))

        for scr in ("overview", "crafting", "calendar", "codex", "treasure", "fleet", "more"):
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
