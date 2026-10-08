#!/usr/bin/env python3
"""
tools/v4185-check.py — a full localStorage no longer swallows a save.

The real cause of "I press save but it doesn't save" on his iPhone: the offline
mirror is written to localStorage, which is a few MB and smallest on iOS. When
that write failed, Actions.commit returned before ever calling the cloud, so the
change went nowhere. Now the cloud save carries on regardless, and the mirror
falls back to IndexedDB, which has room.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4185-check.py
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
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403", "localstorage full"))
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
        check("version is v41.85 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 85), ver)

        # ------------------------------------------------------------------
        print("\nA full localStorage still saves to the cloud")
        saved = page.evaluate("""async () => {
          // Stand in for the quota: every write is refused, as on a full phone.
          const realSet = Storage.prototype.setItem;
          Storage.prototype.setItem = function() { throw new DOMException('QuotaExceededError', 'QuotaExceededError'); };
          let cloudCalled = false, summary = '';
          const realCloud = Store.saveCloud;
          Store.saveCloud = async (opts) => { cloudCalled = true; summary = opts?.changeSummary || ''; return true; };
          // Spy rather than scrape: the toast element can still hold an older
          // message when this reads it.
          const said = [];
          const realToast = App.toast;
          App.toast = (msg, ...rest) => { said.push(String(msg)); return realToast.call(App, msg, ...rest); };

          state.npcs = [{ id:'n_q', name:'Quota Test', notes:'typed on a full phone' }];
          const result = await Actions.commit('Edited NPC', { name: 'Quota Test' });

          Storage.prototype.setItem = realSet;
          Store.saveCloud = realCloud;
          App.toast = realToast;
          return { result, cloudCalled, summary, toast: said.join(' ~ ') };
        }""")
        check("the cloud save still happens", saved["cloudCalled"] is True and saved["summary"] == "Edited NPC", str(saved))
        check("  and commit reports success", saved["result"] is True, str(saved["result"]))
        check("  the warning says the offline copy is stale, not that nothing saved",
              "offline copy" in saved["toast"] and "still being saved to the cloud" in saved["toast"], saved["toast"])

        print("\nThe offline copy moves to IndexedDB")
        mirrored = page.evaluate("""async () => {
          await Store.clearMirrorDb();
          const realSet = Storage.prototype.setItem;
          Storage.prototype.setItem = function() { throw new DOMException('QuotaExceededError', 'QuotaExceededError'); };
          state.npcs = [{ id:'n_m', name:'Mirror Test', notes:'kept in IndexedDB' }];
          Store.saveLocal();
          Storage.prototype.setItem = realSet;
          await new Promise(r => setTimeout(r, 400));
          const raw = await Store.readMirrorDb();
          return { has: !!raw, holdsEdit: (raw || '').includes('kept in IndexedDB') };
        }""")
        check("a refused write lands in IndexedDB instead", mirrored["has"] is True, str(mirrored))
        check("  with the edit in it", mirrored["holdsEdit"] is True, str(mirrored))
        restored = page.evaluate("""async () => {
          state.npcs = [];                       // as if nothing had loaded
          Store._loadedFromLocal = false;        // and localStorage had no copy
          const ok = await Store.restoreLocalMirror();
          return { ok, npc: (state.npcs || []).map(n => n.name) };
        }""")
        check("boot restores from it when localStorage has nothing",
              restored["ok"] is True and "Mirror Test" in restored["npc"], str(restored))
        skipped = page.evaluate("""async () => {
          Store._loadedFromLocal = true;         // localStorage did have a copy
          state.npcs = [{ id:'n_live', name:'From localStorage' }];
          await Store.restoreLocalMirror();
          return (state.npcs || []).map(n => n.name);
        }""")
        check("  and leaves the newer localStorage copy alone", skipped == ["From localStorage"], str(skipped))
        cleaned = page.evaluate("""async () => {
          Store.saveLocal();                     // localStorage works again
          await new Promise(r => setTimeout(r, 400));
          const raw = await Store.readMirrorDb();
          return !raw;
        }""")
        check("a working localStorage clears the spare copy", cleaned is True, str(cleaned))

        for scr in ("overview", "codex", "npcs", "maps", "more"):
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
