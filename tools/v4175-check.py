#!/usr/bin/env python3
"""
tools/v4175-check.py — phase 3: the Fleet screen.

  * A linked NPC or player character opens their own record over the Fleet
    screen. Components.npcDetailCard never existed, so the NPC chip used to fall
    back to the whole Codex NPC list; player characters were not linked at all.
  * Squadrons and Significant characters lay out in columns on a wide screen and
    stay single-column on a phone. Drag-to-reorder still works.
  * "Our vessels" is now "Player Vessels".

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4175-check.py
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
        page = browser.new_page(viewport={"width": 1280, "height": 900})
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
        page.evaluate("() => { Store.saveCloud = async () => true; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.75 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 75), ver)

        crew = page.evaluate("""() => {
          const r = App.nonDmRoster()[0];
          r.character = r.character || 'Nimbus Tideborn';
          state.npcs = (state.npcs || []).filter(n => n.id !== 'npc_tessa');
          state.npcs.push({ id:'npc_tessa', name:'Tessa Fairwind', status:'Living', notes:'Pirate lord.' });
          state.ships = (state.ships || []).filter(s => s.id !== 'sh_bess');
          state.ships.push({ id:'sh_bess', name:"Queen Bess", status:'Active', relation:'Allied' });
          const fs = state.fleetSheet;
          fs.characters = [
            { id:'fc1', link:'npc:npc_tessa', name:'Tessa Fairwind', notes:'She will add her strength to ours when the fighting starts.' },
            { id:'fc2', link:`crew:${r.name}`, name:r.character, notes:'' },
            { id:'fc3', link:'', name:'Old Mott', notes:'Weather-witch.' }
          ];
          fs.squadrons = ['A','B','C','D'].map((n, i) => ({
            id:'sq' + n, name:`Squadron ${n}`, shipType:'heavy', shipCount:3, armament:'heavy', hp:60,
            commodoreLink: i === 0 ? 'npc:npc_tessa' : (i === 1 ? `crew:${r.name}` : ''), commodoreName:'',
            movement:'', dv:'15', av:'+7', notes:'', specialShipIds: i === 0 ? ['sh_bess'] : []
          }));
          state.fleet = (state.fleet || []).filter(f => f.id !== 'fv1');
          state.fleet.push({ id:'fv1', kind:'Ship', name:'The Eternal', notes:'' });
          App.go('fleet');
          return { name: r.name, character: r.character };
        }""")
        page.wait_for_timeout(600)

        # ------------------------------------------------------------------
        # v46.22: 125's Fleet screen. Significant characters are no longer drawn
        # (Alex), so the links live in the squadron editor: the commodore's Open
        # and the notable ships as chips. On a desktop the editor is the panel.
        print("\nLinks open the record, in place")
        page.evaluate("() => FleetScreen.open('sqA')")
        page.wait_for_timeout(300)
        page.click("#flEditor button.fl-open")
        page.wait_for_timeout(400)
        st = page.evaluate("""() => ({ title: document.getElementById('modalTitle')?.textContent || '',
          body: document.getElementById('modal')?.textContent || '', screen: document.querySelector('.screen.active')?.id || '' })""")
        check("a commodore linked to an NPC opens that NPC", st["title"] == "Tessa Fairwind" and "Pirate lord" in st["body"], str(st)[:160])
        check("  without leaving the Fleet screen", st["screen"].endswith("fleet"), st["screen"])
        page.evaluate("() => Modal.close()")
        page.wait_for_timeout(200)
        page.evaluate("() => FleetScreen.open('sqB')")
        page.wait_for_timeout(300)
        page.click("#flEditor button.fl-open")
        page.wait_for_timeout(400)
        st = page.evaluate("""() => ({ title: document.getElementById('modalTitle')?.textContent || '',
          screen: document.querySelector('.screen.active')?.id || '' })""")
        check("a player character commodore opens their profile", st["title"] and st["screen"].endswith("fleet"), str(st))
        page.evaluate("() => Modal.close()")
        page.wait_for_timeout(200)
        page.evaluate("() => FleetScreen.open('sqA')")
        page.wait_for_timeout(300)
        page.click("#flEditor .fl-chip:has-text('Queen Bess')")
        page.wait_for_timeout(400)
        st = page.evaluate("() => ({ title: document.getElementById('modalTitle')?.textContent || '', screen: document.querySelector('.screen.active')?.id || '' })")
        check("a notable ship opens that ship", "Queen Bess" in st["title"] and st["screen"].endswith("fleet"), str(st))
        page.evaluate("() => Modal.close()")
        page.evaluate("() => FleetScreen.open('sqC')")
        page.wait_for_timeout(300)
        check("a squadron with no commodore has nothing to open", page.locator("#flEditor button.fl-open").count() == 0)

        # ------------------------------------------------------------------
        print("\nLayout")
        wide = page.evaluate("""() => ({ rows: document.querySelectorAll('#screen-fleet .fl-squad').length, cols: getComputedStyle(document.querySelector('#screen-fleet .fl-cols')).display,
          panel: getComputedStyle(document.querySelector('#screen-fleet .fl-panel')).display, face: !!document.querySelector('#screen-fleet .fl-squad[data-squad="sqA"] .fl-face') })""")
        check("four squadrons as a table with a face each, the editor beside", wide["rows"] == 4 and wide["cols"] != "none" and wide["panel"] != "none" and wide["face"], str(wide))
        page.set_viewport_size({"width": 412, "height": 915})
        page.wait_for_timeout(400)
        narrow = page.evaluate("""() => {
          const sq = [...document.querySelectorAll('#screen-fleet .fl-squad')].map(e => Math.round(e.getBoundingClientRect().top));
          const host = document.getElementById('screen-fleet');
          return { rows: new Set(sq).size, count: sq.length, sideways: host.scrollWidth - host.clientWidth, panel: getComputedStyle(document.querySelector('#screen-fleet .fl-panel')).display };
        }""")
        check("on a phone they stack one per row, no panel", narrow["rows"] == narrow["count"] == 4 and narrow["panel"] == "none", str(narrow))
        check("  with no sideways scroll", narrow["sideways"] <= 0, str(narrow["sideways"]))
        page.set_viewport_size({"width": 1280, "height": 900})
        page.wait_for_timeout(400)
        moved = page.evaluate("""async () => {
          await Actions.moveFleetSquadron(0, 2);
          return state.fleetSheet.squadrons.map(s => s.name);
        }""")
        check("reordering still lands right",
              moved == ["Squadron B", "Squadron C", "Squadron A", "Squadron D"], str(moved))

        # ------------------------------------------------------------------
        print("\nParty vessels")
        text = page.evaluate("() => document.getElementById('screen-fleet').textContent")
        # v46.1: the Fleet board calls them Party vessels.
        check("the section is called Party vessels", "Party vessels" in text)
        check("  and nothing still says Our vessels", "Our vessels" not in text)

        for scr in ("overview", "treasure", "holdings", "codex", "maps", "fleet", "calendar", "more"):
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
