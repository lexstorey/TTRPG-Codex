#!/usr/bin/env python3
"""
tools/v4211-check.py — the sync pill flashing amber on your own saves.

This device writes its own updated_at, and Supabase broadcasts the change as
soon as it lands — often before the save's own response has been processed. At
that moment state.meta.cloudUpdatedAt still holds the previous value, so the
row looked like somebody else's update; with a save or an open editor in
progress it was queued, turning the pill amber with "Cloud update waiting
(editing in progress)".

The stamps this device writes are now remembered for two minutes, so its own
echo is recognised. Other devices' updates still queue exactly as before.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4211-check.py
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
        page.wait_for_timeout(1100)
        ver = page.evaluate("APP_VERSION")
        check("version is v42.11 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 11), ver)

        print("\nOur own echo is recognised")
        own = page.evaluate("""() => {
          state.meta.cloudUpdatedAt = '2026-10-01T00:00:00.000Z';
          const mine = '2026-10-01T00:05:00.000Z';
          Store.noteOwnWrite(mine);
          return {
            mine: Store.isNewRemote({ updated_at: mine }),
            theirs: Store.isNewRemote({ updated_at: '2026-10-01T00:06:00.000Z' }),
            known: Store.isNewRemote({ updated_at: state.meta.cloudUpdatedAt })
          };
        }""")
        check("a row we wrote is not a new remote update", own["mine"] is False, str(own))
        check("  another device's row still is", own["theirs"] is True, str(own))
        check("  and the row we already have is not", own["known"] is False, str(own))

        print("\nThe pill stays put while we save")
        pill = page.evaluate("""async () => {
          // The echo arriving mid-save, before the response set cloudUpdatedAt.
          state.meta.cloudUpdatedAt = '2026-10-01T00:00:00.000Z';
          syncState.saving = true;
          syncState.remoteUpdateWaiting = false;
          syncState.queuedRemote = null;
          const stamp = '2026-10-01T00:07:00.000Z';
          Store.noteOwnWrite(stamp);
          Cloud.handleRemoteChange({ new: { id: 'x', updated_at: stamp, data: Utils.clone(Store.cloudPayload()) } });
          const afterOwn = { waiting: syncState.remoteUpdateWaiting, pill: document.getElementById('syncPill')?.textContent?.trim() || '' };

          // Now a genuine update from somewhere else, same conditions.
          const theirs = '2026-10-01T00:08:00.000Z';
          Cloud.handleRemoteChange({ new: { id: 'x', updated_at: theirs, data: Utils.clone(Store.cloudPayload()) } });
          const afterTheirs = { waiting: syncState.remoteUpdateWaiting, pill: document.getElementById('syncPill')?.textContent?.trim() || '' };
          syncState.saving = false; syncState.remoteUpdateWaiting = false; syncState.queuedRemote = null;
          return { afterOwn, afterTheirs };
        }""")
        check("our own echo does not queue an update", pill["afterOwn"]["waiting"] is False, str(pill["afterOwn"]))
        check("  so the pill does not go amber", "Update waiting" not in pill["afterOwn"]["pill"], str(pill["afterOwn"]))
        check("someone else's update still queues", pill["afterTheirs"]["waiting"] is True, str(pill["afterTheirs"]))
        check("  and still shows the amber notice", "Update waiting" in pill["afterTheirs"]["pill"], str(pill["afterTheirs"]))

        print("\nThe memory of our writes is bounded")
        ttl = page.evaluate("""() => {
          syncState.ownWrites.clear();
          const old = '2026-09-01T00:00:00.000Z';
          syncState.ownWrites.set(old, Date.now() - (Store.OWN_WRITE_TTL_MS + 5000));
          const fresh = '2026-10-01T00:09:00.000Z';
          Store.noteOwnWrite(fresh);
          const staleIgnored = Store.isNewRemote({ updated_at: old });
          return { staleIgnored, size: syncState.ownWrites.size, keeps: Store.isOwnWrite(fresh) };
        }""")
        check("an old stamp is forgotten, so a real later change is not missed",
              ttl["staleIgnored"] is True and ttl["size"] == 1, str(ttl))
        check("  while a recent one is kept", ttl["keeps"] is True, str(ttl))

        print("\nPlaces stop at two columns")
        cols = []
        for w in (412, 719, 720, 1920):
            page.set_viewport_size({"width": w, "height": 900})
            page.wait_for_timeout(250)
            cols.append((w, page.evaluate("""() => {
              state.locations = [{ id:'l1', name:'A', kind:'Place' }, { id:'l2', name:'B', kind:'Place' }];
              Utils.invalidateDerivedCaches?.();
              App.go('maps'); mapsSegment = 'places'; Render.maps();
              const g = document.querySelector('.place-list');
              return g ? getComputedStyle(g).gridTemplateColumns : 'none';
            }""")))
        page.set_viewport_size({"width": 412, "height": 915})
        # A laid-out grid reports used pixel values, so count the tracks.
        # A laid-out grid reports used pixel values ("263px 263px"); an
        # unrendered one reports the declaration ("minmax(0px, 1fr)").
        def tracks(v):
            if v.startswith("repeat(2"):
                return 2
            if "px " in v or (v.endswith("px") and " " in v):
                return len(v.split())
            return 1
        counted = [(w, tracks(c)) for w, c in cols]
        check("one column on a phone", all(n == 1 for w, n in counted if w < 720), str(counted[:2]))
        check("  two from 720px up", all(n == 2 for w, n in counted if w >= 720), str(counted[2:]))
        check("  and never more, however wide the screen", max(n for _, n in counted) == 2, str(counted))

        for scr in ("overview", "codex", "maps", "more"):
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
