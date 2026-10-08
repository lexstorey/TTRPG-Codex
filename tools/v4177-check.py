#!/usr/bin/env python3
"""
tools/v4177-check.py — phase 5: pinning across the Codex.

Charts and Places already had a `pinned` flag; this extends the same one to
NPCs, quests, ships, locations, charts, events, handouts and fallen PCs. The DM
(or dev mode) sets it from a pin beside the row; players never see the control,
only the resulting order.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4177-check.py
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
            App.selectPlayer(App.dmRosterEntry().name);
            devMode = true;
        """)
        page.wait_for_timeout(1000)
        page.evaluate("() => { Store.saveCloud = async () => true; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.77 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 77), ver)
        check("signed in with DM clearance", page.evaluate("() => App.isDM()") is True)

        page.evaluate("""() => {
          state.npcs = [
            { id:'n_a', name:'Aaron Ashblade', status:'Living', notes:'' },
            { id:'n_m', name:'Mott', status:'Living', notes:'' },
            { id:'n_z', name:'Zarina', status:'Living', notes:'' }
          ];
          state.quests = [
            { id:'q_a', title:'A quiet errand', status:'Active', notes:'' },
            { id:'q_z', title:'Zenith of the storm', status:'Active', notes:'' }
          ];
          state.ships = [
            { id:'s_a', name:'Albatross', status:'Active', relation:'Allied' },
            { id:'s_z', name:'Zephyr', status:'Active', relation:'Allied' }
          ];
          Utils.invalidateDerivedCaches?.();
          App.go('codex');
        }""")
        page.wait_for_timeout(500)

        order = lambda t: page.evaluate("""(t) => { App.switchCodexType ? App.switchCodexType(t) : null;
          return null; }""", t)

        print("\nThe rule")
        sorted_npcs = page.evaluate("""() => {
          state.npcs.find(n => n.id === 'n_z').pinned = true;
          Utils.invalidateDerivedCaches?.();
          const panel = Components.codexTypePanel ? Components.codexTypePanel('npc') : null;
          return panel ? [...panel.body.matchAll(/lrow-title\\">([^<]+)/g)].map(m => m[1]) : null;
        }""")
        check("a pinned NPC sorts to the top", sorted_npcs and sorted_npcs[0].startswith("Zarina"), str(sorted_npcs))
        sorted_quests = page.evaluate("""() => {
          state.quests.find(q => q.id === 'q_z').pinned = true;
          Utils.invalidateDerivedCaches?.();
          const panel = Components.codexTypePanel ? Components.codexTypePanel('quest') : null;
          return panel ? [...panel.body.matchAll(/lrow-title\\">([^<]+)/g)].map(m => m[1]) : null;
        }""")
        check("a pinned quest sorts to the top", sorted_quests and "Zenith" in sorted_quests[0], str(sorted_quests))
        sorted_ships = page.evaluate("""() => {
          state.ships.find(s => s.id === 's_z').pinned = true;
          Utils.invalidateDerivedCaches?.();
          const panel = Components.codexTypePanel ? Components.codexTypePanel('ship') : null;
          // Ships render as cards, not rows.
          return panel ? [...panel.body.matchAll(/codex-ship-name\\">([^<]+)/g)].map(m => m[1]) : null;
        }""")
        check("a pinned ship sorts to the top", sorted_ships and "Zephyr" in sorted_ships[0], str(sorted_ships))

        print("\nThe control")
        pin_html = page.evaluate("""() => {
          const rec = Utils.codexOverviewRecords().find(r => r.id === 'n_m');
          return Components.codexOverviewRow(rec);
        }""")
        check("the DM's row carries a pin", "codex-row-pin" in pin_html and "codex-row-wrap" in pin_html, pin_html[:90])
        check("  and the row stays a sibling, not a nested button",
              pin_html.count("<button") == 2 and "<button" not in pin_html.split("</button>")[0].split("<button", 1)[1], "nesting")
        toggled = page.evaluate("""async () => {
          await Actions.togglePinned('npc', 'n_m');
          const on = !!state.npcs.find(n => n.id === 'n_m').pinned;
          await Actions.togglePinned('npc', 'n_m');
          return { on, off: !!state.npcs.find(n => n.id === 'n_m').pinned };
        }""")
        check("the toggle pins and unpins", toggled == {"on": True, "off": False}, str(toggled))
        missing = page.evaluate("""async () => { await Actions.togglePinned('npc', 'nope');
          return document.getElementById('toast')?.textContent || ''; }""")
        check("a missing record says so", "no longer in the Codex" in missing, missing)
        ship_row = page.evaluate("() => Components.codexOverviewRow(Utils.codexOverviewRecords().find(r => r.id === 's_a'))")
        check("every type can be pinned from the browse list", "codex-row-pin" in ship_row and "togglePinned('ship'" in ship_row, ship_row[:80])

        print("\nPlayers pin too (v41.81: shared, open to everyone)")
        as_player = page.evaluate("""() => {
          devMode = false;
          App.selectPlayer(App.nonDmRoster()[0].name);
          Utils.invalidateDerivedCaches?.();
          const rec = Utils.codexOverviewRecords().find(r => r.id === 'n_z');
          const html = Components.codexOverviewRow(rec);
          const panel = Components.codexTypePanel ? Components.codexTypePanel('npc') : null;
          const names = panel ? [...panel.body.matchAll(/lrow-title\\">([^<]+)/g)].map(m => m[1]) : [];
          return { isDm: App.isDM(), hasPin: html.includes('codex-row-pin'), first: names[0] };
        }""")
        check("a player has no DM clearance here", as_player["isDm"] is False)
        check("  but still gets a pin control", as_player["hasPin"] is True)
        check("  and sees the pinned entry first", as_player["first"].startswith("Zarina"), str(as_player))
        allowed = page.evaluate("""async () => { await Actions.togglePinned('npc', 'n_a');
          const on = !!state.npcs.find(n => n.id === 'n_a').pinned;
          await Actions.togglePinned('npc', 'n_a');
          return { on, off: !!state.npcs.find(n => n.id === 'n_a').pinned }; }""")
        check("  and can pin and unpin", allowed == {"on": True, "off": False}, str(allowed))

        page.evaluate("() => { devMode = true; App.selectPlayer(App.dmRosterEntry().name); }")
        page.wait_for_timeout(300)
        for scr in ("overview", "codex", "maps", "fleet", "treasure", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(180)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
