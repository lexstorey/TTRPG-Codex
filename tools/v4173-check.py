#!/usr/bin/env python3
"""
tools/v4173-check.py — no more lost work when two people save at once.

The campaign is one cloud row with optimistic concurrency, so the slower saver
used to be refused, keep working locally, and then have the lot replaced by the
next incoming row. v41.73 keeps a base snapshot of the state as it last matched
the cloud and merges per record and per field instead of replacing.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4173-check.py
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
        ver = page.evaluate("APP_VERSION")
        check("version is v41.73 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 73), ver)

        # ------------------------------------------------------------------
        print("\nThe merge itself")
        def merge(base, local, remote):
            return page.evaluate("([b, l, r]) => Store.mergeStates(b, l, r)", [base, local, remote])

        b = {"npcs": [{"id": "n1", "name": "Mott", "notes": "old", "img": "a.png"},
                      {"id": "n2", "name": "Kerrin", "notes": "keep"}]}
        l = {"npcs": [{"id": "n1", "name": "Mott", "notes": "PLAYER TYPED THIS", "img": "a.png"},
                      {"id": "n2", "name": "Kerrin", "notes": "keep"},
                      {"id": "n3", "name": "New one", "notes": "added here"}]}
        r = {"npcs": [{"id": "n1", "name": "Mott", "notes": "old", "img": "b.png"},
                      {"id": "n2", "name": "Kerrin", "notes": "keep"},
                      {"id": "n4", "name": "Theirs", "notes": "added there"}]}
        got = merge(b, l, r)
        ids = sorted(x["id"] for x in got["npcs"])
        n1 = next(x for x in got["npcs"] if x["id"] == "n1")
        check("both sides' new records survive", ids == ["n1", "n2", "n3", "n4"], str(ids))
        check("different fields of one record both survive",
              n1["notes"] == "PLAYER TYPED THIS" and n1["img"] == "b.png", str(n1))

        clash = merge({"npcs": [{"id": "n1", "notes": "old"}]},
                      {"npcs": [{"id": "n1", "notes": "mine"}]},
                      {"npcs": [{"id": "n1", "notes": "theirs"}]})
        check("same field on both sides: the person typing wins", clash["npcs"][0]["notes"] == "mine", str(clash))

        cases = [
            ("deleted there, untouched here: stays deleted",
             {"npcs": [{"id": "n1", "notes": "x"}]}, {"npcs": [{"id": "n1", "notes": "x"}]}, {"npcs": []}, []),
            ("deleted there, edited here: kept",
             {"npcs": [{"id": "n1", "notes": "x"}]}, {"npcs": [{"id": "n1", "notes": "edited"}]}, {"npcs": []}, ["n1"]),
            ("deleted here, untouched there: stays deleted",
             {"npcs": [{"id": "n1", "notes": "x"}]}, {"npcs": []}, {"npcs": [{"id": "n1", "notes": "x"}]}, []),
            ("deleted here, edited there: comes back",
             {"npcs": [{"id": "n1", "notes": "x"}]}, {"npcs": []}, {"npcs": [{"id": "n1", "notes": "theirs"}]}, ["n1"]),
        ]
        for name, cb, cl, cr, want in cases:
            out = merge(cb, cl, cr)
            check(name, sorted(x["id"] for x in out["npcs"]) == want, str(out["npcs"]))

        nested = merge({"campaign": {"currentDay": 100, "weather": "calm"}},
                       {"campaign": {"currentDay": 100, "weather": "storm"}},
                       {"campaign": {"currentDay": 103, "weather": "calm"}})
        check("nested objects merge field by field",
              nested["campaign"] == {"currentDay": 103, "weather": "storm"}, str(nested["campaign"]))
        skipped = merge({"meta": {"a": 1}, "settings": {"b": 1}},
                        {"meta": {"a": 2}, "settings": {"b": 2}},
                        {"meta": {"a": 3}, "settings": {"b": 3}})
        check("meta and settings are left to the existing per-device handling",
              skipped["meta"]["a"] == 3 and skipped["settings"]["b"] == 3, str(skipped))
        untouched = merge({"npcs": [{"id": "n1", "notes": "x"}]}, {"npcs": [{"id": "n1", "notes": "x"}]},
                          {"npcs": [{"id": "n1", "notes": "theirs"}]})
        check("a record this device never touched takes theirs", untouched["npcs"][0]["notes"] == "theirs", str(untouched))

        # ------------------------------------------------------------------
        print("\nKnowing when this device is ahead")
        page.evaluate("""() => {
          state.npcs = [{ id:'n1', name:'Mott', notes:'base' }];
          state.quests = [];
          Store.markSynced();
        }""")
        check("right after a save, nothing is ahead", page.evaluate("() => Store.hasLocalChanges()") is False)
        page.evaluate("() => { state.npcs[0].notes = 'typed while offline'; }")
        check("after an edit, this device is ahead", page.evaluate("() => Store.hasLocalChanges()") is True)
        check("the flag is never uploaded",
              page.evaluate("() => { state.meta.localAhead = true; return 'localAhead' in Store.cloudPayload().meta; }") is False)

        # ------------------------------------------------------------------
        print("\nThe reported bug: notes typed while someone else saves")
        result = page.evaluate("""() => {
          // Where the player started: in sync with the cloud.
          state.npcs = [
            { id:'n1', name:'Mott', notes:'' }, { id:'n2', name:'Kerrin', notes:'' },
            { id:'n3', name:'Sandara', notes:'' }, { id:'n4', name:'Rosie', notes:'' },
            { id:'n5', name:'Conchobhar', notes:'' }
          ];
          state.quests = [{ id:'q1', title:'Free the Man\\u2019s Promise', notes:'' }];
          Store.markSynced();
          const base = Utils.clone(Store.cloudPayload());

          // The player writes up five NPCs. None of it reaches the cloud.
          state.npcs.forEach((n, i) => { n.notes = `Long write-up ${i + 1}`; });
          Store.saveLocal();

          // Meanwhile the DM saves: a new NPC, and a quest note.
          const theirs = Utils.clone(base);
          theirs.npcs.push({ id:'n6', name:'Sharkbait', notes:'DM added' });
          theirs.quests[0].notes = 'DM quest note';

          Store.applyCloudRow({ data: theirs, updated_at: '2026-09-28T01:00:00.000Z' }, { silent: true, source: 'realtime' });
          return {
            notes: state.npcs.filter(n => n.id !== 'n6').map(n => n.notes),
            all: state.npcs.length,
            theirNpc: !!state.npcs.find(n => n.id === 'n6'),
            theirQuest: state.quests[0].notes,
            ahead: !!state.meta.localAhead
          };
        }""")
        check("all five write-ups survive an incoming save",
              result["notes"] == [f"Long write-up {i}" for i in range(1, 6)], str(result["notes"]))
        check("nothing else went missing", result["all"] == 6, str(result["all"]))
        check("the DM's new NPC and quest note arrive too",
              result["theirNpc"] and result["theirQuest"] == "DM quest note", str(result))
        check("the device knows it still owes the cloud a push", result["ahead"] is True)
        check("and the player is told, rather than silently losing work",
              "Both sets of changes were kept" in page.evaluate("() => document.getElementById('toast')?.textContent || ''"),
              page.evaluate("() => document.getElementById('toast')?.textContent || ''"))

        clean = page.evaluate("""() => {
          state.npcs = [{ id:'n1', name:'Mott', notes:'synced' }];
          Store.markSynced();
          const theirs = Utils.clone(Store.cloudPayload());
          theirs.npcs[0].notes = 'DM rewrote it';
          Store.applyCloudRow({ data: theirs, updated_at: '2026-09-28T02:00:00.000Z' }, { silent: true, source: 'realtime' });
          return { notes: state.npcs[0].notes, ahead: !!state.meta.localAhead };
        }""")
        check("with nothing local, an incoming row still applies straight through",
              clean == {"notes": "DM rewrote it", "ahead": False}, str(clean))

        # ------------------------------------------------------------------
        print("\nStill boots and renders")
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
