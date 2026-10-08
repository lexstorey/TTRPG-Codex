#!/usr/bin/env python3
"""
tools/v4188-check.py — v41.88: a dropdown for quest handouts, the organisation
member search actually filtering, and ships belonging to organisations.

The member search was running all along: rows were given the `hidden` attribute,
but `.org-pick { display: flex }` overrode it, so nothing ever disappeared.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4188-check.py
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
        page.wait_for_timeout(1100)
        page.evaluate("() => { Store.saveCloud = async () => true; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.88 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 88), ver)

        page.evaluate("""() => {
          state.handouts = Array.from({ length: 30 }, (_, i) => ({ id:'h' + i, name:'Handout ' + (i + 1), notes:'' }));
          state.quests = [{ id:'q1', title:'Recover the Golden Wasp', status:'Active', notes:'', handoutIds:['h2'] }];
          state.npcs = Array.from({ length: 40 }, (_, i) => ({ id:'n' + i, name: (i === 7 ? 'Badger Medlar' : 'NPC ' + i), status:'Living' }));
          state.ships = [
            { id:'s1', name:'The Eternal', status:'Active', relation:'Allied' },
            { id:'s2', name:'Sea Wyvern', status:'Active', relation:'Allied' },
            { id:'s3', name:'Dowager Queen', status:'Active', relation:'Rival' }
          ];
          state.orgs = [{ id:'o1', name:'The Temple of the Hidden Name', leaderNpcId:'', location:'', notes:'', memberNpcIds:['n7'], memberShipIds:[] }];
          Utils.invalidateDerivedCaches?.();
        }""")

        # ------------------------------------------------------------------
        print("\nQuest handouts: chips and a dropdown")
        page.evaluate("() => Forms.quest('q1')")
        page.wait_for_timeout(400)
        picker = page.evaluate("""() => ({
          chips: [...document.querySelectorAll('#handoutChosen .handout-chip')].map(c => c.textContent.replace('×', '').trim()),
          options: document.querySelectorAll('#questHandoutAdd option').length - 1,
          checkboxesOnShow: [...document.querySelectorAll('.handout-pick')].filter(r => r.offsetParent !== null).length,
          total: state.handouts.length
        })""")
        check("the linked handout shows as a chip", picker["chips"] == ["Handout 3"], str(picker["chips"]))
        check("  the other 29 sit in the dropdown", picker["options"] == picker["total"] - 1, str(picker))
        check("  and no long checklist is on screen", picker["checkboxesOnShow"] == 0, str(picker))
        added = page.evaluate("""() => { const sel = document.getElementById('questHandoutAdd');
          sel.value = 'h5'; App.addQuestHandout(sel);
          return { chips: [...document.querySelectorAll('#handoutChosen .handout-chip')].length,
                   offered: [...document.querySelectorAll('#questHandoutAdd option')].some(o => o.value === 'h5') }; }""")
        check("picking one links it and takes it out of the dropdown",
              added == {"chips": 2, "offered": False}, str(added))
        page.evaluate("() => Actions.saveQuest('q1')")
        page.wait_for_timeout(400)
        check("  and it saves", sorted(page.evaluate("() => state.quests[0].handoutIds")) == ["h2", "h5"],
              str(page.evaluate("() => state.quests[0].handoutIds")))
        page.evaluate("() => Forms.quest('q1')")
        page.wait_for_timeout(300)
        page.evaluate("() => App.removeQuestHandout('h5')")
        page.evaluate("() => Actions.saveQuest('q1')")
        page.wait_for_timeout(400)
        check("the x unlinks one", page.evaluate("() => state.quests[0].handoutIds") == ["h2"],
              str(page.evaluate("() => state.quests[0].handoutIds")))

        # ------------------------------------------------------------------
        print("\nThe organisation member search")
        page.evaluate("() => { Modal.close(); Forms.orgMembers('o1'); }")
        page.wait_for_timeout(400)
        search = page.evaluate("""() => {
          const input = document.getElementById('orgPickSearch');
          const visible = () => [...document.querySelectorAll('.org-pick')].filter(r => r.offsetParent !== null).length;
          const before = visible();
          input.value = 'badger'; App.filterOrgPicker(input);
          const after = visible();
          const names = [...document.querySelectorAll('.org-pick')].filter(r => r.offsetParent !== null).map(r => r.textContent.trim());
          input.value = ''; App.filterOrgPicker(input);
          return { before, after, names, restored: visible() };
        }""")
        check("searching actually hides the rows now", search["after"] < search["before"], str({k: search[k] for k in ("before", "after")}))
        check("  and shows the match", any("Badger" in n for n in search["names"]), str(search["names"][:3]))
        check("  clearing it brings them all back", search["restored"] == search["before"], str(search))
        ticked = page.evaluate("""() => {
          const input = document.getElementById('orgPickSearch');
          input.value = 'zzzznothing'; App.filterOrgPicker(input);
          const rows = [...document.querySelectorAll('.org-pick')];
          const tickedShown = rows.filter(r => r.querySelector('input:checked')).every(r => r.offsetParent !== null);
          input.value = ''; App.filterOrgPicker(input);
          return tickedShown;
        }""")
        check("  a ticked member is never hidden by a search", ticked is True)

        # ------------------------------------------------------------------
        print("\nShips in an organisation")
        page.evaluate("() => { Modal.close(); Forms.orgShips('o1'); }")
        page.wait_for_timeout(400)
        shipform = page.evaluate("""() => ({ title: document.getElementById('modalTitle')?.textContent || '',
          rows: [...document.querySelectorAll('.org-pick')].map(r => r.textContent.trim()) })""")
        check("the ships picker lists the Codex ships",
              "Ships" in shipform["title"] and len(shipform["rows"]) == 3, str(shipform))
        page.evaluate("""() => { document.querySelectorAll('.org-pick input').forEach(b => { if (['s1','s3'].includes(b.value)) b.checked = true; });
          Actions.saveOrgShips('o1'); }""")
        page.wait_for_timeout(400)
        check("ships save on the organisation",
              sorted(page.evaluate("() => state.orgs[0].memberShipIds")) == ["s1", "s3"],
              str(page.evaluate("() => state.orgs[0].memberShipIds")))
        page.evaluate("() => { Modal.close(); App.openOrg('o1'); }")
        page.wait_for_timeout(400)
        # v42.12: the card lists people and ships through the shared Connections
        # hub now, not the old .org-person-link chips, so read what feeds it.
        card = page.evaluate("""() => {
          const data = Utils.codexConnectionData({ type: 'org', id: 'o1' });
          return { hub: !!document.querySelector('#modal .codex-connections-wrap'),
                   items: data.categories.flatMap(c => c.items.map(i => [i.type, i.name || i.id])) };
        }""")
        check("the card has a Connections hub", card["hub"] is True)
        check("  listing both ships", sum(1 for i in card["items"] if i[0] == "ship") == 2, str(card["items"]))
        check("  by name", any(i[1] == "The Eternal" for i in card["items"]) and any(i[1] == "Dowager Queen" for i in card["items"]), str(card["items"]))
        ship_side = page.evaluate("""() => {
          const data = Utils.codexConnectionData({ type: 'ship', id: 's1' });
          return data.categories.flatMap(c => c.items.map(i => [i.type, i.name || i.id]));
        }""")
        check("and the ship's own entry names its organisation",
              any(i[0] == "org" and "Temple of the Hidden Name" in i[1] for i in ship_side), str(ship_side))
        none_side = page.evaluate("""() => {
          const data = Utils.codexConnectionData({ type: 'ship', id: 's2' });
          return data.categories.flatMap(c => c.items.filter(i => i.type === 'org')).length;
        }""")
        check("  a ship in no organisation has no organisation link", none_side == 0, str(none_side))

        page.evaluate("() => Modal.close()")
        for scr in ("overview", "codex", "quests", "ships", "more"):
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
