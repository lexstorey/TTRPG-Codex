#!/usr/bin/env python3
"""
tools/v4182-check.py — v41.82 fixes: organisations that open and show their
emblem, a place-linked location field, Crafting in everyone's bar between Spoils
and Codex, pinning on places, and lists that open where the table is looking.

Also guards the v41.81 regression where an unlayered `position: relative` beat
the layered `position: fixed` and un-stuck the bottom bar.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4182-check.py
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
        # example.invalid is this check's own stand-in emblem URL.
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403", "example.invalid", "err_name_not_resolved"))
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
        check("version is v41.82 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 82), ver)

        # ------------------------------------------------------------------
        print("\nOrganisations open, and show their emblem")
        page.evaluate("""() => {
          state.npcs = [{ id:'n_ellen', name:'Ellen', status:'Living' }];
          state.locations = [{ id:'loc_pp', name:'Port Peril', kind:'Settlement' }, { id:'loc_ollo', name:'Ollo', kind:'Settlement' }];
          state.orgs = [{ id:'org_asio', name:'ASIO', leaderNpcId:'n_ellen', location:'Port Peril', notes:'', memberNpcIds:[],
                          imageUrl:'https://example.invalid/emblem.png', imagePath:'orgs/org_asio.png' }];
          Utils.invalidateDerivedCaches?.();
        }""")
        opened = page.evaluate("""() => { App.openCodexReference('org', 'org_asio');
          return { title: document.getElementById('modalTitle')?.textContent || '',
                   toast: document.getElementById('toast')?.textContent || '' }; }""")
        page.wait_for_timeout(300)
        check("tapping an organisation opens it", opened["title"] == "ASIO", str(opened))
        check("  with no 'no longer available' toast", "no longer available" not in opened["toast"], opened["toast"])
        row = page.evaluate("""() => { Modal.close();
          const rec = Utils.codexOverviewRecords().find(r => r.id === 'org_asio');
          return { img: Components.codexRowImage(rec), html: Components.codexOverviewRow(rec) }; }""")
        check("the row resolves the emblem instead of the placeholder",
              "emblem.png" in (row["img"] or "") and "codex-type-photo" in row["html"], str(row["img"]))

        print("\nThe organisation's location links to places")
        loc_field = page.evaluate("""() => { Forms.org();
          const el = document.getElementById('orgLocation');
          const npc = (() => { Modal.close(); Forms.npc(); const e = document.getElementById('nLocation'); Modal.close(); return e?.dataset.freeSuggest; })();
          return { suggest: el?.dataset.freeSuggest, sameAsNpc: npc }; }""")
        check("it uses the same place suggester the NPC form uses",
              loc_field["suggest"] == "locations" and loc_field["sameAsNpc"] == "locations", str(loc_field))
        page.evaluate("() => Modal.close()")

        # ------------------------------------------------------------------
        print("\nCrafting sits between Spoils and Codex")
        slots = page.evaluate("""() => {
          const place = list => { const out = App.craftNavInsert(list); return { out, i: out.indexOf('crafting') }; };
          const a = place(['ship', 'holdings', 'treasure', 'codex', 'maps', 'more']);
          const b = place(['ship', 'codex', 'maps', 'more']);               // no Spoils
          const c = place(['ship', 'maps', 'more']);                        // neither
          return { a, b, c };
        }""")
        check("right of Spoils and left of Codex",
              slots["a"]["out"][slots["a"]["i"] - 1] == "treasure" and slots["a"]["out"][slots["a"]["i"] + 1] == "codex", str(slots["a"]["out"]))
        check("  left of Codex when Spoils is hidden",
              slots["b"]["out"][slots["b"]["i"] + 1] == "codex", str(slots["b"]["out"]))
        check("  and before More when neither is there",
              slots["c"]["out"][slots["c"]["i"] + 1] == "more", str(slots["c"]["out"]))
        migrated = page.evaluate("""() => {
          // upgradeState expects a whole state, so start from a real one.
          const target = Utils.clone(state);
          delete target.campaign.craftNavStamp;
          target.userPrefs = {
            Alana: { nav: { shown: ['ship', 'treasure', 'codex', 'more'], order: ['ship', 'treasure', 'codex', 'more'] } },
            Alex:  { nav: { shown: ['ship', 'maps', 'more'], order: ['ship', 'maps', 'more'] } },
            Nick:  { nav: { shown: ['ship', 'crafting', 'more'], order: ['ship', 'crafting', 'more'] } }
          };
          Store.upgradeState(target);
          const first = JSON.parse(JSON.stringify(target.userPrefs));   // deep: the next step mutates these
          // Someone hides it again; a second pass must leave that alone.
          target.userPrefs.Alana.nav.shown = ['ship', 'treasure', 'codex', 'more'];
          Store.upgradeState(target);
          return { alana: first.Alana.nav.shown, alex: first.Alex.nav.shown, nick: first.Nick.nav.shown,
                   stamp: target.campaign.craftNavStamp, afterHide: target.userPrefs.Alana.nav.shown };
        }""")
        check("saved bars get it in the right slot, once",
              migrated["alana"] == ["ship", "treasure", "crafting", "codex", "more"], str(migrated["alana"]))
        check("  a bar without Spoils still gets it", "crafting" in migrated["alex"], str(migrated["alex"]))
        check("  a bar that already had it is untouched",
              migrated["nick"] == ["ship", "crafting", "more"], str(migrated["nick"]))
        check("  and hiding it afterwards sticks",
              "crafting" not in migrated["afterHide"] and migrated["stamp"], str(migrated))

        # ------------------------------------------------------------------
        print("\nPinning places")
        places = page.evaluate("""() => {
          const loc = state.locations[1];
          const isDm = App.isDM();
          const html = Components.locationPinControl(loc);
          // v42.12: places use the shared pin control now, not the old
          // .place-pin-btn the first version of this check was written against.
          return { isDm, hasButton: html.includes('codex-row-pin') || html.includes('place-pin-btn'), html: html.slice(0, 60) };
        }""")
        check("a player is not the DM", places["isDm"] is False, str(places))
        check("  and still gets a pin control on an unpinned place", places["hasButton"] is True, str(places))

        # ------------------------------------------------------------------
        print("\nLists open where the table is looking")
        defaults = page.evaluate("() => ({ npc: npcSegment, quest: questStatusFilter, ship: shipStatusFilter })")
        check("NPCs start on Living", defaults["npc"] == "living", str(defaults))
        check("Quests start on Active", defaults["quest"] == "Active", str(defaults))
        check("Ships start on Active", defaults["ship"] == "Active", str(defaults))
        shown = page.evaluate("""() => {
          state.npcs = [{ id:'n1', name:'Alive One', status:'Living' }, { id:'n2', name:'Dead One', status:'Dead' }];
          state.quests = [{ id:'q1', title:'Active One', status:'Active' }, { id:'q2', title:'Done One', status:'Completed' }];
          state.ships = [{ id:'s1', name:'Afloat', status:'Active', relation:'Allied' }, { id:'s2', name:'Sunk One', status:'Sunk', relation:'Allied' }];
          Utils.invalidateDerivedCaches?.();
          App.go('npcs'); Render.npcs();
          const npcs = [...document.querySelectorAll('#screen-npcs .npc-row .lrow-title')].map(e => e.textContent.trim());
          App.go('quests'); Render.quests();
          const quests = [...document.querySelectorAll('#screen-quests .quest-row .lrow-title')].map(e => e.textContent.trim());
          return { npcs, quests };
        }""")
        check("the NPC screen hides the dead by default",
              "Alive One" in shown["npcs"] and "Dead One" not in shown["npcs"], str(shown["npcs"]))
        check("the Quest screen shows the active ones by default",
              "Active One" in shown["quests"] and "Done One" not in shown["quests"], str(shown["quests"]))

        # ------------------------------------------------------------------
        print("\nThe bottom bar is still stuck down (v41.81 regression)")
        stuck = page.evaluate("""async () => {
          Modal.close(); document.body.style.overflow = '';
          const nav = document.querySelector('.bottom-nav');
          // Body, not the active screen: a screen can be short or clipped, and
          // then nothing scrolls and the check passes without proving anything.
          const spacer = document.createElement('div');
          spacer.style.height = '3000px';
          document.body.appendChild(spacer);
          await new Promise(r => requestAnimationFrame(r));
          const scroller = document.scrollingElement || document.documentElement;
          const before = nav.getBoundingClientRect().bottom;
          scroller.scrollTop = 900;
          const scrolled = scroller.scrollTop;
          const after = nav.getBoundingClientRect().bottom;
          scroller.scrollTop = 0; spacer.remove();
          return { position: getComputedStyle(nav).position, before: Math.round(before), after: Math.round(after), scrolled, viewport: window.innerHeight };
        }""")
        check("it is fixed and the page really scrolled",
              stuck["position"] == "fixed" and stuck["scrolled"] > 100, str(stuck))
        check("  and it stayed at the bottom of the screen",
              abs(stuck["before"] - stuck["after"]) <= 1 and abs(stuck["after"] - stuck["viewport"]) <= 2, str(stuck))

        for scr in ("overview", "codex", "crafting", "npcs", "quests", "ships", "maps", "more"):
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
