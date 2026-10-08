#!/usr/bin/env python3
"""
tools/v4178-check.py — pinning on the standalone screens too.

v41.77 only covered the Codex panels and search. The NPCs, Quests and Ships
screens (the ones that can sit on the bottom nav) are rendered by different code
with their own sort controls, so pinned entries were not first there and the pin
could not be set from them.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4178-check.py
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
        check("version is v41.78 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 78), ver)

        page.evaluate("""() => {
          state.npcs = [
            { id:'n_a', name:'Aaron Ashblade', status:'Living', attitude:'Friendly', notes:'' },
            { id:'n_m', name:'Mott', status:'Living', attitude:'Neutral', notes:'' },
            { id:'n_z', name:'Zarina', status:'Living', attitude:'Hostile', notes:'', pinned:true }
          ];
          state.quests = [
            { id:'q_a', title:'A quiet errand', status:'Active', createdDay:1, notes:'' },
            { id:'q_m', title:'Middle matters', status:'Active', createdDay:2, notes:'' },
            { id:'q_z', title:'Zenith of the storm', status:'Active', createdDay:3, notes:'', pinned:true }
          ];
          state.ships = [
            { id:'s_a', name:'Albatross', status:'Active', relation:'Allied' },
            { id:'s_z', name:'Zephyr', status:'Active', relation:'Allied', pinned:true }
          ];
          npcSortMode = 'name-asc'; questSortMode = 'default';
          npcSegment = 'all'; npcSearchFilter = ''; questStatusFilter = 'All';
          Utils.invalidateDerivedCaches?.();
        }""")

        def names(screen, sel):
            page.evaluate(f"() => {{ App.go('{screen}'); }}")
            page.wait_for_timeout(350)
            return page.evaluate(f"() => [...document.querySelectorAll('#screen-{screen} {sel}')].map(e => e.textContent.trim())")

        print("\nPinned first, whatever the sort")
        npcs = names("npcs", ".npc-row .lrow-title")
        check("NPCs screen puts the pinned one first", npcs and npcs[0].startswith("Zarina"), str(npcs))
        for mode, label in (("name-desc", "Name Z–A"), ("attitude", "attitude"), ("location", "location")):
            got = page.evaluate("""(m) => { npcSortMode = m; Render.npcs();
              return [...document.querySelectorAll('#screen-npcs .npc-row .lrow-title')].map(e => e.textContent.trim()); }""", mode)
            check(f"  still first when sorted by {label}", got and got[0].startswith("Zarina"), str(got))
        page.evaluate("() => { npcSortMode = 'name-asc'; Render.npcs(); }")
        rest = page.evaluate("() => [...document.querySelectorAll('#screen-npcs .npc-row .lrow-title')].map(e => e.textContent.trim())")
        check("  and the rest keep their chosen order", rest[1:] == ["Aaron Ashblade", "Mott"], str(rest))

        quests = names("quests", ".quest-row .lrow-title")
        check("Quests screen puts the pinned one first", quests and quests[0].startswith("Zenith"), str(quests))
        for mode in ("name-asc", "newest", "location"):
            got = page.evaluate("""(m) => { questSortMode = m; Render.quests();
              return [...document.querySelectorAll('#screen-quests .quest-row .lrow-title')].map(e => e.textContent.trim()); }""", mode)
            check(f"  still first when sorted by {mode}", got and got[0].startswith("Zenith"), str(got))
        page.evaluate("() => { questSortMode = 'default'; Render.quests(); }")

        ships = names("ships", ".codex-ship-name")
        check("Ships screen puts the pinned one first", ships and ships[0] == "Zephyr", str(ships))

        print("\nThe pin is there to set")
        controls = page.evaluate("""() => {
          const count = sel => document.querySelectorAll(sel).length;
          App.go('npcs'); const npc = count('#screen-npcs .npc-row .codex-row-pin');
          App.go('quests'); const quest = count('#screen-quests .codex-row-pin');
          App.go('ships'); const ship = count('#screen-ships .codex-row-pin');
          return { npc, quest, ship };
        }""")
        check("every standalone row carries one for the DM",
              controls == {"npc": 3, "quest": 3, "ship": 2}, str(controls))
        toggled = page.evaluate("""async () => { App.go('npcs');
          const row = [...document.querySelectorAll('#screen-npcs .npc-row')].find(r => r.textContent.includes('Mott'));
          row.querySelector('.codex-row-pin').click();
          await new Promise(r => setTimeout(r, 300));
          return { pinned: !!state.npcs.find(n => n.id === 'n_m').pinned,
                   first: [...document.querySelectorAll('#screen-npcs .npc-row .lrow-title')].map(e => e.textContent.trim()) };
        }""")
        check("tapping it pins from that screen", toggled["pinned"] is True, str(toggled))
        check("  and the list reorders on the spot", toggled["first"][:2] == ["Mott", "Zarina"] or toggled["first"][:2] == ["Zarina", "Mott"], str(toggled["first"]))
        page.evaluate("() => { state.npcs.find(n => n.id === 'n_m').pinned = false; }")

        print("\nPlayers pin too (v41.81: shared, open to everyone)")
        page.evaluate("""() => {
          devMode = false;
          App.selectPlayer(App.nonDmRoster()[0].name);
          document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          document.body.style.overflow = '';
          Render.all();
        }""")
        page.wait_for_timeout(500)
        as_player = page.evaluate("""() => { App.go('npcs'); Render.npcs();
          return { isDm: App.isDM(), pins: document.querySelectorAll('#screen-npcs .codex-row-pin').length,
                   first: [...document.querySelectorAll('#screen-npcs .npc-row .lrow-title')].map(e => e.textContent.trim())[0] };
        }""")
        check("signed in as a player", as_player["isDm"] is False, str(as_player))
        check("a player gets the pin controls too", as_player["pins"] == 3, str(as_player))
        check("  and pinned is still first", as_player["first"].startswith("Zarina"), str(as_player))

        page.evaluate("() => { devMode = true; App.selectPlayer(App.dmRosterEntry().name); }")
        for scr in ("overview", "codex", "npcs", "quests", "ships", "maps", "fleet", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(160)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
