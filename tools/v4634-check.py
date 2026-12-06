#!/usr/bin/env python3
"""
tools/v4634-check.py — v46.34 the DM Screen (131-dm-screen.js, 75-dm-screen.css; the canvas's
row 2).

  1  three tabs: Players · Every secret N · Plot hooks N
  2  Players: a row per player, "Knows N secrets · N plot hooks", purple and outlined counts
  3  a player's page: what they know (with who else), their hooks, Share a secret, Add a plot hook
  4  Share a secret with them: only what they don't know is offered; picking adds them; the log
     names no secret
  5  Every secret: Shared with players and DM only; a face filters to that player; finding
     narrows the list and keeps the cursor in the box
  6  a DM-only row's Share opens the share sheet
  7  Revealed lately lists a reveal
  8  Plot hooks lists the hooks; Add a plot hook is brass, not purple
  9  Make something secret: find a public entry, its editor opens on DM only
 10  desktop: three columns, and a player opens in the middle column, not a dialog
 11  a player never gets this screen
 12  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4634-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


GATE = """(who) => { const r = who === 'dm' ? App.dmRosterEntry() : App.nonDmRoster()[0];
  App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS);
  App.setCookie(Campaign.localKey(PLAYER_COOKIE), r.name, PLAYER_TTL_HOURS);
  state.settings.playerName = r.name;
  const g = document.getElementById('accessGate'); if (g && g.classList.contains('active')) { g.classList.remove('active'); App.startApp(); }
  document.querySelectorAll('.player-gate').forEach(x => x.classList.remove('active')); }"""
SEED = """async () => { const p = App.nonDmRoster();
  state.npcs.push({ id: 'n-s', name: 'Shared Sam', status: 'Alive', secret: true, visible: false, secretKnownBy: [p[0].id, p[1].id] },
                  { id: 'n-h', name: 'Hidden Hal', status: 'Alive', secret: true, visible: false, secretKnownBy: [] },
                  { id: 'n-o', name: 'Open Olive', status: 'Alive' });
  state.quests.push({ id: 'q-s', title: 'Bilge letter', status: 'Active', secret: true, visible: false, secretKnownBy: [p[0].id] });
  state.orgs = (state.orgs || []).concat([{ id: 'o-s', name: 'Gray Ring', secret: true, visible: false, secretKnownBy: [] }]);
  state.timeEvents = [];
  state.plotHooks = [{ id: 'h1', title: 'Letters to Cheliax', ownerId: p[0].id, status: 'Open', sharedWith: [] }];
  await Actions.commit('seed', {}); }"""
OPEN_DM = "() => { AppNav.pick('dm', 'dmscreen'); }"


def boot(b, who="dm", width=390):
    pg = b.new_page(viewport={"width": width, "height": 844 if width < 900 else 800}, reduced_motion="reduce")
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined' && typeof DmScreen !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(400)
    pg.evaluate(GATE, "dm")
    pg.wait_for_timeout(700)
    pg.evaluate(SEED)
    pg.wait_for_timeout(300)
    if who != "dm":
        pg.evaluate(GATE, who)
    pg.evaluate("() => { Modal.close(); }")
    return pg, errs


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg, errs = boot(b)
        pg.evaluate(OPEN_DM)
        pg.wait_for_timeout(700)

        # 1, 2
        r = pg.evaluate("""() => ({ tabs: [...document.querySelectorAll('.dm-tab')].map(t => t.textContent.trim()),
          rows: [...document.querySelectorAll('.dm-player')].map(x => ({ b: x.querySelector('b').textContent, s: x.querySelector('small').textContent, pills: [...x.querySelectorAll('.dm-pill')].map(p => p.className.replace('dm-pill ', '') + ':' + p.textContent) })) })""")
        check("1 three tabs with counts", r["tabs"] == ["Players", "Every secret 4", "Plot hooks 1"], json.dumps(r["tabs"]))
        first = r["rows"][0] if r["rows"] else {}
        check("2 a row per player, with what they know", len(r["rows"]) == pg.evaluate("() => App.activeNonDmRoster().length") and first.get("s") == "Knows 2 secrets · 1 plot hook", json.dumps(first))
        check("2 purple for secrets, outlined for hooks", first.get("pills") == ["is-secret:2", "is-hook:1"], json.dumps(first))

        # 3
        pg.click(".dm-player >> nth=0")
        pg.wait_for_timeout(500)
        r = pg.evaluate("""() => ({ modal: document.getElementById('modalTitle')?.textContent, heads: [...document.querySelectorAll('#modal .ch-head h2')].map(h => h.textContent),
          subs: [...document.querySelectorAll('#modal .dm-secret small')].map(s => s.textContent), btns: [...document.querySelectorAll('#modal .dm-actions button')].map(b => b.textContent) })""")
        name = pg.evaluate("() => App.nonDmRoster()[0].name")
        check("3 their page: what they know, and their hooks", r["heads"] == [f"What {name} knows", "Plot hooks"], json.dumps(r))
        check("3 with who else knows each", any(s.startswith("NPC · also ") for s in r["subs"]) and any(s == f"Quest · only {name}" for s in r["subs"]), json.dumps(r["subs"]))
        check("3 Share a secret · Add a plot hook", r["btns"] == ["Share a secret", "Add a plot hook"], json.dumps(r["btns"]))

        # 4
        pg.click("#modal .dm-actions .sx-btn")
        pg.wait_for_timeout(400)
        offered = pg.evaluate("() => [...document.querySelectorAll('#modal .sx-picks b')].map(b => b.textContent)")
        check("4 only what they don't know is offered", sorted(offered) == ["Gray Ring", "Hidden Hal"], json.dumps(offered))
        pg.click("#modal .sx-picks label >> nth=0")
        pg.click("#dmGiveGo")
        pg.wait_for_timeout(700)
        r = pg.evaluate("() => ({ known: Utils.secretRecords().filter(i => Secrets.known(i.record).includes(String(App.nonDmRoster()[0].id))).length, log: state.log[0]?.action })")
        check("4 picking adds them; the log names no secret", r["known"] == 3 and r["log"] == "Shared secrets", json.dumps(r))
        pg.evaluate("() => Modal.close()")

        # 5
        pg.evaluate("() => DmScreen.tab('secrets')")
        pg.wait_for_timeout(300)
        heads = pg.evaluate("() => [...document.querySelectorAll('#dmSecretsList .ch-head h2')].map(h => h.textContent)")
        check("5 Shared with players and DM only", heads[:2] == ["Shared with players · 3", "DM only · 1"], json.dumps(heads))
        pg.evaluate("() => DmScreen.filter(App.nonDmRoster()[1].id)")
        pg.wait_for_timeout(300)
        heads = pg.evaluate("() => [...document.querySelectorAll('#dmSecretsList .ch-head h2')].map(h => h.textContent)")
        n2 = pg.evaluate("() => App.nonDmRoster()[1].name")
        check("5 a face filters to that player", heads == [f"Shared with {n2} · 1"], json.dumps(heads))
        pg.evaluate("() => DmScreen.filter('')")
        pg.wait_for_timeout(200)
        pg.click("#dmFind")
        pg.keyboard.type("bilge")
        pg.wait_for_timeout(300)
        r = pg.evaluate("() => ({ names: [...document.querySelectorAll('#dmSecretsList .dm-secret b')].map(b => b.textContent), focus: document.activeElement?.id })")
        check("5 finding narrows the list and keeps the cursor", r["names"] == ["Bilge letter"] and r["focus"] == "dmFind", json.dumps(r))
        pg.fill("#dmFind", "")
        pg.evaluate("() => DmScreen.find('')")

        # 6
        pg.click("#dmSecretsList .dm-share >> nth=0")
        pg.wait_for_timeout(400)
        check("6 a DM-only row's Share opens the share sheet", pg.evaluate("() => (document.getElementById('modalTitle')?.textContent || '').startsWith('Share ')"))
        pg.evaluate("() => Modal.close()")

        # 7
        pg.evaluate("async () => { await Secrets.reveal('npc', 'n-h'); Modal.close(); DmScreen.tab('secrets'); }")
        pg.wait_for_timeout(500)
        r = pg.evaluate("() => [...document.querySelectorAll('.dm-revealed')].map(x => x.textContent)")
        check("7 Revealed lately lists a reveal", any(x.startswith("Hidden Hal · revealed by ") for x in r), json.dumps(r))

        # 8
        pg.evaluate("() => DmScreen.tab('hooks')")
        pg.wait_for_timeout(300)
        r = pg.evaluate("() => ({ hooks: [...document.querySelectorAll('.dm-hooks .lrow-title')].map(x => x.textContent), bg: getComputedStyle(document.querySelector('.dm-body .dm-btn.is-primary')).backgroundColor })")
        check("8 the hooks, and a brass Add a plot hook", r["hooks"] == ["Letters to Cheliax"] and r["bg"] == "rgb(192, 138, 46)", json.dumps(r))

        # 9
        pg.evaluate("() => DmScreen.makeSecret()")
        pg.wait_for_timeout(300)
        pg.fill("#dmMakeFind", "olive")
        pg.evaluate("() => DmScreen.makeList()")
        found = pg.evaluate("() => [...document.querySelectorAll('#dmMakeList b')].map(b => b.textContent)")
        pg.click("#dmMakeList .dm-make >> nth=0")
        pg.wait_for_timeout(700)
        r = pg.evaluate("() => { const p = document.querySelector('#modal .sx-panel'); return { mode: p?.dataset.mode, flag: document.getElementById((p?.dataset.secretPanel || '') + 'Secret')?.checked }; }")
        check("9 find a public entry; its editor opens on DM only", found == ["Open Olive"] and r == {"mode": "dm", "flag": True}, json.dumps({"found": found, **r}))
        errors += errs
        pg.close()

        # 10
        pg, errs = boot(b, width=1280)
        pg.evaluate(OPEN_DM)
        pg.wait_for_timeout(700)
        r = pg.evaluate("() => ({ cols: document.querySelectorAll('.dm-desk > .dm-col').length, page: document.querySelector('.dm-desk .dm-page.is-inline h2')?.textContent })")
        pg.click(".dm-desk .dm-player >> nth=1")
        pg.wait_for_timeout(500)
        r2 = pg.evaluate("() => ({ page: document.querySelector('.dm-desk .dm-page.is-inline h2')?.textContent, modal: document.getElementById('modalBackdrop').classList.contains('active') })")
        check("10 desktop: three columns", r["cols"] == 3 and r["page"] == pg.evaluate("() => App.nonDmRoster()[0].name"), json.dumps(r))
        check("10 a player opens in the middle column, not a dialog", r2["page"] == pg.evaluate("() => App.nonDmRoster()[1].name") and not r2["modal"], json.dumps(r2))
        errors += errs
        pg.close()

        # 11
        pg, errs = boot(b, who="p1")
        pg.evaluate("() => Render.dmScreen()")
        pg.wait_for_timeout(300)
        check("11 a player never gets this screen", not pg.evaluate("() => !!document.querySelector('.dm-screen')"))
        errors += errs
        pg.close()

        check("12 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
