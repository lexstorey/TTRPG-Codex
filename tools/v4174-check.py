#!/usr/bin/env python3
"""
tools/v4174-check.py — phase 2: the DM stays signed in, and a departed player
stops being a current character.

  * The DM unlock is remembered per campaign for 48 hours instead of living only
    in memory, so a refresh no longer asks for the password. Lock DM drops it.
  * Someone marked as gone no longer appears as a current character, always
    leaves a Fallen PC record behind (even with no character name set), and is
    not offered for new assignments.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4174-check.py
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


def boot(page, select_dm=False):
    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(2300)
    page.evaluate("""(asDm) => {
        document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
        document.body.style.overflow = '';
        const dm = App.dmRosterEntry();
        App.selectPlayer(asDm && dm ? dm.name : App.nonDmRoster()[0].name);
    }""", select_dm)
    page.wait_for_timeout(900)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 412, "height": 915})
        page = ctx.new_page()
        errors = []
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403"))
        page.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not ignore(m.text) else None)
        page.on("dialog", lambda d: d.dismiss())

        boot(page)
        ver = page.evaluate("APP_VERSION")
        check("version is v41.74 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 74), ver)

        # ------------------------------------------------------------------
        print("\nDM sign-in survives a refresh")
        page.evaluate("""() => {
          devMode = false;
          const dm = App.dmRosterEntry();
          dm.dmPassword = 'kraken';
          App.relockDm();
          App.selectPlayer(dm.name);
        }""")
        page.wait_for_timeout(400)
        check("locked to start with", page.evaluate("() => App.isDmUnlocked()") is False)
        check("  and DM powers are off", page.evaluate("() => App.isDM()") is False)
        page.evaluate("() => App.markDmUnlocked()")
        page.wait_for_timeout(200)
        check("entering the password unlocks", page.evaluate("() => App.isDmUnlocked()") is True)
        cookie = page.evaluate("() => document.cookie")
        check("  and it is written down for next time", "dm_unlocked" in cookie, cookie[:120])

        boot(page, select_dm=True)
        check("still unlocked after a refresh", page.evaluate("() => { devMode = false; return App.isDmUnlocked(); }") is True)
        check("  so DM powers come straight back", page.evaluate("() => App.isDM()") is True)
        page.evaluate("() => App.lockDmNow()")
        page.wait_for_timeout(200)
        check("Lock DM drops it", page.evaluate("() => App.isDmUnlocked()") is False)
        boot(page, select_dm=True)
        check("  and it stays dropped after a refresh", page.evaluate("() => { devMode = false; return App.isDmUnlocked(); }") is False)
        page.evaluate("() => { const dm = App.dmRosterEntry(); dm.dmPassword = ''; devMode = true; }")

        # ------------------------------------------------------------------
        print("\nA player who left")
        seeded = page.evaluate("""() => {
          const withChar = { id: 'r_gone1', name: 'Nicholas', character: 'Sharkbait', role: 'player', active: false, aliases: [] };
          const noChar   = { id: 'r_gone2', name: 'Bailey', character: '', role: 'player', active: false, aliases: [] };
          state.roster = App.rosterEntries().filter(r => !String(r.id).startsWith('r_gone')).concat([withChar, noChar]);
          state.pcs = (state.pcs || []).filter(pc => !String(pc.fromRosterId || '').startsWith('r_gone'));
          Utils.invalidateDerivedCaches?.();
          const before = Utils.codexOverviewRecords().filter(x => x.type === 'player').map(x => x.name);
          Store.upgradeState(state);
          Utils.invalidateDerivedCaches?.();
          const after = Utils.codexOverviewRecords().filter(x => x.type === 'player').map(x => x.name);
          return {
            before, after,
            fallen: (state.pcs || []).filter(pc => String(pc.fromRosterId || '').startsWith('r_gone')).map(pc => [pc.name, pc.outcome]),
            marked: state.roster.filter(r => String(r.id).startsWith('r_gone')).every(r => r.retiredPcMade === true)
          };
        }""")
        check("a departed player is not a current character",
              "Sharkbait" not in seeded["after"] and "Bailey" not in seeded["after"], str(seeded["after"]))
        check("  and neither is their player name", "Nicholas" not in seeded["after"], str(seeded["after"]))
        check("both land in Fallen PCs, named after their character or the player",
              sorted(seeded["fallen"]) == [["Bailey", "Retired"], ["Sharkbait", "Retired"]], str(seeded["fallen"]))
        check("  marked so a deleted record is not recreated", seeded["marked"] is True)
        again = page.evaluate("""() => {
          state.pcs = (state.pcs || []).filter(pc => pc.name !== 'Sharkbait');   // the DM deletes it on purpose
          Store.upgradeState(state);
          return (state.pcs || []).some(pc => pc.name === 'Sharkbait');
        }""")
        check("a deliberately deleted record stays deleted", again is False)

        live = page.evaluate("""() => {
          const r = App.rosterEntries().find(x => x.id === 'r_gone1');
          r.active = true; r.retiredPcMade = false;
          Utils.invalidateDerivedCaches?.();
          return Utils.codexOverviewRecords().filter(x => x.type === 'player').map(x => x.name).includes('Sharkbait');
        }""")
        check("bringing them back makes them a character again", live is True)

        page.evaluate("() => { const r = App.rosterEntries().find(x => x.id === 'r_gone1'); r.active = false; Utils.invalidateDerivedCaches?.(); }")
        opts = page.evaluate("() => More.personOptions ? '' : (Components.personSelectOptions ? '' : '')")
        picker = page.evaluate("""() => {
          const html = (typeof Forms.fleetSquadron === 'function') ? (() => { Forms.fleetSquadron(); const h = document.getElementById('sqCommodore')?.innerHTML || ''; Modal.close(); return h; })() : '';
          return { hasGone: html.includes('Sharkbait') || html.includes('Nicholas'), any: html.length > 0 };
        }""")
        check("departed profiles are not offered for new assignments",
              picker["any"] and not picker["hasGone"], str(picker))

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
