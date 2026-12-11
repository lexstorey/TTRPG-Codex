#!/usr/bin/env python3
"""
tools/v4184-check.py — v41.84 fixes.

  * Saving no longer discards the edit in hand. If the merge base is missing —
    which happens when Utils.clone throws, as structuredClone can on iOS where
    the JSON route copes — the app used to take the cloud copy wholesale on a
    refused save. That is "I press save and nothing saves".
  * Utils.clone falls back on failure, not only on absence.
  * Departed players drop out of the party roster and the link pickers.
  * Tapping a nav button nudges the rail only when the button is out of view.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4184-check.py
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
        ver = page.evaluate("APP_VERSION")
        check("version is v41.84 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 84), ver)

        # ------------------------------------------------------------------
        print("\nCloning survives what structuredClone refuses")
        cloned = page.evaluate("""() => {
          const real = window.structuredClone;
          window.structuredClone = () => { throw new DOMException('nope', 'DataCloneError'); };
          let out = null, threw = false;
          try { out = Utils.clone({ a: 1, deep: { b: [1, 2] } }); } catch (e) { threw = true; }
          window.structuredClone = real;
          return { threw, out };
        }""")
        check("a throwing structuredClone falls back instead of failing",
              cloned["threw"] is False and cloned["out"] == {"a": 1, "deep": {"b": [1, 2]}}, str(cloned))

        # ------------------------------------------------------------------
        print("\nA refused save keeps the work in hand")
        result = page.evaluate("""async () => {
          state.npcs = [{ id:'n1', name:'Mott', notes:'' }];
          state.quests = [{ id:'q1', title:'A quest', notes:'' }];
          Store.markSynced();
          const theirs = Utils.clone(Store.cloudPayload());
          theirs.quests[0].notes = 'DM note from another device';

          // The device has lost its base — the iPhone case.
          Store._syncBase = null;
          state.npcs[0].notes = 'TYPED ON THE PHONE';

          // Stand in for the cloud: the conditional update refuses once.
          const row = { data: theirs, updated_at: '2026-09-30T00:00:00.000Z' };
          const ahead = Store.hasLocalChanges();
          state = Store.mergeStates(Store._syncBase, Store.cloudPayload(), Store.mergeDefaults(row.data));
          return { ahead, mine: state.npcs[0].notes, theirs: state.quests[0].notes };
        }""")
        check("with no base, the device counts itself ahead", result["ahead"] is True, str(result))
        check("  the typed note survives the merge", result["mine"] == "TYPED ON THE PHONE", str(result))
        check("  and the other device's note arrives too",
              result["theirs"] == "DM note from another device", str(result))
        applied = page.evaluate("""() => {
          // v46.35: saving stamps the record (14's stampSave), and with no base
          // the newer stamp wins; an unstamped clash goes to the cloud.
          state.npcs = [{ id:'n1', name:'Mott', notes:'LOCAL EDIT', updatedAt:'2026-09-30T00:30:00.000Z' }];
          Store._syncBase = null;                         // base lost again
          const theirs = Utils.clone(Store.cloudPayload());
          theirs.npcs[0].notes = 'cloud copy'; theirs.npcs[0].updatedAt = '2026-09-29T00:00:00.000Z';
          Store.applyCloudRow({ data: theirs, updated_at: '2026-09-30T01:00:00.000Z' }, { silent: true, source: 'realtime' });
          return state.npcs[0].notes;
        }""")
        check("an incoming row does not overwrite it either", applied == "LOCAL EDIT", str(applied))

        # ------------------------------------------------------------------
        print("\nDeparted players")
        gone = page.evaluate("""() => {
          const keep = App.rosterEntries().filter(r => !String(r.id).startsWith('r_gone'));
          state.roster = keep.concat([{ id:'r_gone', name:'Nicholas', character:'Sharkbait', role:'player', active:false, aliases:[] }]);
          Utils.invalidateDerivedCaches?.();
          const family = Utils.allFamilyTargets().filter(t => t.type === 'player').map(t => t.name);
          const romance = (Utils.romanceTargets ? Utils.romanceTargets() : Utils.allRomanceTargets()).filter(t => t.type === 'player').map(t => t.name);
          App.openPartyRoster();
          const roster = document.getElementById('modal')?.textContent || '';
          Modal.close();
          // The crew manager is DM-only, so check it with DM clearance.
          const wasDev = devMode; devMode = true;
          Forms.crewManager();
          const crew = document.getElementById('modal')?.textContent || '';
          Modal.close(); devMode = wasDev;
          return { family, romance, inRoster: roster.includes('Sharkbait') || roster.includes('Nicholas'), inCrew: crew.includes('Nicholas') };
        }""")
        check("not offered as a family link", "Sharkbait" not in gone["family"], str(gone["family"]))
        check("not offered as a romance link", "Sharkbait" not in gone["romance"], str(gone["romance"]))
        check("not in the party roster sheet", gone["inRoster"] is False, str(gone))
        check("  but still in the DM's crew manager, so they can be brought back",
              gone["inCrew"] is True, str(gone))

        # ------------------------------------------------------------------
        # v45.8: the bar is five fixed slots (111). It never scrolls, so a tap
        # can't move it; that is what this section now proves.
        print("\nThe bar stays put when you tap")
        nav = page.evaluate("""async () => { const el = document.querySelector('.bottom-nav-inner');
          const before = el.getBoundingClientRect().left;
          document.querySelectorAll('.nv-slot').forEach(b => { if (b.dataset.group !== 'menu') b.click(); });
          await new Promise(r => setTimeout(r, 400));
          return { slots: el.querySelectorAll('.nv-slot').length, max: el.scrollWidth - el.clientWidth, scroll: el.scrollLeft, moved: Math.abs(el.getBoundingClientRect().left - before) }; }""")
        check("the bar's slots never scroll or move when tapped", nav["slots"] >= 4 and nav["max"] <= 1 and nav["scroll"] == 0 and nav["moved"] < 1, str(nav))
        page.evaluate("() => CampaignBar.close()")

        for scr in ("overview", "codex", "crafting", "npcs", "maps", "more"):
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
