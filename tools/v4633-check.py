#!/usr/bin/env python3
"""
tools/v4633-check.py — v46.33 one secret system for every Codex entry, and the easter eggs
switched off (130-secrets.js, 74-secrets.css, 08c, 88, 00c, 05).

  1  modes are off: no mode turns on (by call, five taps, low morale), no body class
  2  every Codex editor has "Who can see this" (Everyone · Some people · DM only); the old
     single tick boxes on organisations, gods and handouts are gone
  3  saving: Some people keeps who was ticked, DM only keeps nobody, Everyone is not secret
     (an organisation and a ship item, the new types, and a person)
  4  rows: a lock, purple, and who knows on the second line; the DM sees names or "DM only"
  5  a player sees a secret shared with them ("shared with you") and never one that isn't
  6  the sheet: "Known by …", Share with…, and Reveal for the DM only (or the player who made it)
  7  Share adds the people picked; the log line names no secret
  8  a player cannot take someone off in the editor (the box is locked); "Only me" is theirs
  9  Reveal makes it public; Utils.secretRecords lists every type; openSecretRecord opens one
 10  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4633-check.py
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


GATE = """(who) => { const r = who === 'dm' ? App.dmRosterEntry() : App.nonDmRoster()[who === 'p2' ? 1 : 0];
  App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS);
  App.setCookie(Campaign.localKey(PLAYER_COOKIE), r.name, PLAYER_TTL_HOURS);
  state.settings.playerName = r.name;
  const g = document.getElementById('accessGate'); if (g && g.classList.contains('active')) { g.classList.remove('active'); App.startApp(); }
  document.querySelectorAll('.player-gate').forEach(x => x.classList.remove('active')); }"""
SEED = """async () => { const p = App.nonDmRoster();
  state.npcs.push({ id: 'n-s', name: 'Shared Sam', job: 'Captain', location: 'Wormwood', status: 'Alive', secret: true, visible: false, secretKnownBy: [p[0].id] },
                  { id: 'n-h', name: 'Hidden Hal', job: 'Spy', location: 'Port Peril', status: 'Alive', secret: true, visible: false, secretKnownBy: [] },
                  { id: 'n-m', name: 'Made Mo', job: 'Cook', status: 'Alive', secret: true, visible: false, secretKnownBy: [p[0].id], secretCreatedBy: String(p[0].id) });
  state.orgs = (state.orgs || []).concat([{ id: 'o-s', name: 'Gray Ring', secret: true, visible: false, secretKnownBy: [] }]);
  await Actions.commit('seed', {}); }"""


def boot(b, who="dm", width=390):
    pg = b.new_page(viewport={"width": width, "height": 844}, reduced_motion="reduce")
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined' && typeof Secrets !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(400)
    pg.evaluate(GATE, "dm")
    pg.wait_for_timeout(700)
    pg.evaluate(SEED)
    pg.wait_for_timeout(400)
    if who != "dm":
        pg.evaluate(GATE, who)
        pg.evaluate("() => { Utils.invalidateDerivedCaches(); Render.all(); }")
        pg.wait_for_timeout(500)
    return pg, errs


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg, errs = boot(b)

        # 1
        r = pg.evaluate("""() => { App.setUiEasterEgg('gay'); for (let i = 0; i < 5; i++) App.registerGayTap(); App.activateSkuttlesMode(); state.ship.morale = 0; App.applyUiOverlayView && App.applyUiOverlayView();
          return { mode: App.effectiveUiOverlay(), cls: [...document.body.classList].filter(c => /-mode$/.test(c)), toast: document.getElementById('toast')?.textContent || '' }; }""")
        check("1 modes are off (call, taps, low morale)", r["mode"] == "" and not r["cls"] and "MODE" not in r["toast"], json.dumps(r))
        pg.evaluate("() => { state.ship.morale = 20; }")

        # 2
        forms = [("npc", "n"), ("quest", "q"), ("ship", "shipSecret"), ("location", "locSecret"), ("pc", "pcSecret"), ("timeEvent", "eventSecret"),
                 ("org", "orgVis"), ("god", "godVis"), ("handout", "hoVis"), ("loot", "lootVis"), ("playerItem", "pitemVis")]
        missing = []
        for form, prefix in forms:
            got = pg.evaluate(f"""() => {{ Modal.close(); Forms.{form}(); const p = document.querySelector('[data-secret-panel="{prefix}"]');
              return {{ panel: !!p, modes: p ? [...p.querySelectorAll('.sx-mode')].map(b => b.textContent) : [], old: !!document.querySelector(':is(#orgSecret, #godSecret, #hoSecret, #qSecret, #eSecret):not(.sx-flag)') }}; }}""")
            if not (got["panel"] and got["modes"] == ["Everyone", "Some people", "DM only"] and not got["old"]):
                missing.append(f"{form}: {got}")
        check("2 every Codex editor has Who can see this, and no old tick box", not missing, "; ".join(missing))
        pg.evaluate("() => Modal.close()")

        # 3
        def save(form, prefix, fill, save_js, coll, mode, tick=0):
            pg.evaluate(f"() => {{ Modal.close(); Forms.{form}(); {fill} App.setSecretMode('{prefix}', '{mode}'); }}")
            if tick:
                pg.evaluate(f"() => [...document.querySelectorAll('[data-secret-known-prefix=\"{prefix}\"]')].slice(0, {tick}).forEach(i => {{ i.checked = true; }})")
            pg.evaluate(f"async () => {{ await {save_js}; }}")
            pg.wait_for_timeout(500)
            return pg.evaluate(f"() => {{ const r = state.{coll}[state.{coll}.length - 1]; return {{ name: r.name, secret: r.secret === true, known: (r.secretKnownBy || []).length }}; }}")
        a = save("org", "orgVis", "document.getElementById('orgName').value = 'Ring A';", "Actions.saveOrg('')", "orgs", "some", 1)
        b2 = save("org", "orgVis", "document.getElementById('orgName').value = 'Ring B';", "Actions.saveOrg('')", "orgs", "dm")
        c = save("loot", "lootVis", "document.getElementById('lootName').value = 'Odd Idol';", "Actions.saveLoot('')", "loot", "everyone")
        d = save("loot", "lootVis", "document.getElementById('lootName').value = 'Hush Gem';", "Actions.saveLoot('')", "loot", "some", 2)
        check("3 Some people keeps who was ticked (organisation, ship item)", a["secret"] and a["known"] == 1 and d["secret"] and d["known"] == 2, json.dumps([a, d]))
        check("3 DM only keeps nobody; Everyone is not secret", b2["secret"] and b2["known"] == 0 and not c["secret"], json.dumps([b2, c]))

        # 4
        pg.evaluate("() => { Modal.close(); App.setCodexOverviewType('npc'); }")
        pg.wait_for_timeout(500)
        rows = pg.evaluate("""() => [...document.querySelectorAll('#codexOverviewBody .codex-entry-row.secret-record-row')].map(r => ({ title: r.querySelector('.lrow-title').textContent.trim(), lock: !!r.querySelector('.lrow-title .sx-lock svg'), sub: r.querySelector('.lrow-sub')?.textContent || '', edge: getComputedStyle(r).boxShadow }))""")
        sam = next((x for x in rows if x["title"] == "Shared Sam"), {})
        hal = next((x for x in rows if x["title"] == "Hidden Hal"), {})
        check("4 the DM's rows: a lock and a purple edge", sam.get("lock") and "91, 58, 107" in sam.get("edge", ""), json.dumps(sam))
        check("4 who knows on the second line (a name, or DM only)", sam.get("sub", "").endswith("· " + pg.evaluate("() => App.nonDmRoster()[0].name")) and hal.get("sub", "").endswith("· DM only"), json.dumps([sam, hal]))

        # 6 (DM)
        pg.evaluate("() => App.openNpc('n-s')")
        pg.wait_for_timeout(500)
        s = pg.evaluate("() => ({ who: document.querySelector('#modal .sx-strip b')?.textContent, btns: [...document.querySelectorAll('#modal .sx-strip .sx-btn')].map(b => b.textContent) })")
        check("6 the DM's sheet: Known by …, Share with…, Reveal to everyone", (s["who"] or "").startswith("Known by ") and s["btns"] == ["Share with…", "Reveal to everyone"], json.dumps(s))

        # 7
        pg.click("#modal .sx-strip .sx-btn.is-primary")
        pg.wait_for_timeout(400)
        pg.click("#modal .sx-picks label >> nth=0")
        label = pg.evaluate("() => document.getElementById('sxShareGo').textContent")
        pg.click("#sxShareGo")
        pg.wait_for_timeout(700)
        r = pg.evaluate("() => ({ known: state.npcs.find(n => n.id === 'n-s').secretKnownBy.length, log: state.log[0]?.action, strip: document.querySelector('#modal .sx-strip b')?.textContent })")
        check("7 Share adds the person picked, and the sheet says so", label.startswith("Share with ") and r["known"] == 2 and " and " in (r["strip"] or ""), json.dumps({"label": label, **r}))
        check("7 the log line names no secret", r["log"] == "Shared a secret NPC", str(r["log"]))

        # 9
        r = pg.evaluate("() => ({ types: [...new Set(Utils.secretRecords().map(x => x.type))].sort() })")
        check("9 every type is listed among the secrets", all(t in r["types"] for t in ("npc", "org", "loot")), json.dumps(r))
        pg.evaluate("() => { Modal.close(); App.openSecretRecord('org', 'o-s'); }")
        pg.wait_for_timeout(500)
        check("9 openSecretRecord opens an organisation", pg.evaluate("() => (document.getElementById('modalTitle')?.textContent || '') === 'Gray Ring'"))
        pg.evaluate("() => { Modal.close(); App.openNpc('n-h'); }")
        pg.wait_for_timeout(400)
        pg.click("#modal .sx-strip .sx-btn:has-text('Reveal')")
        pg.wait_for_timeout(700)
        r = pg.evaluate("() => { const n = state.npcs.find(x => x.id === 'n-h'); return { secret: n.secret, strip: !!document.querySelector('#modal .sx-strip') }; }")
        check("9 Reveal makes it public, and the strip goes", r["secret"] is False and not r["strip"], json.dumps(r))
        errors += errs
        pg.close()

        # 5, 6, 8 as the first player
        pg, errs = boot(b, "p1")
        pg.evaluate("() => App.setCodexOverviewType('npc')")
        pg.wait_for_timeout(500)
        rows = pg.evaluate("() => [...document.querySelectorAll('#codexOverviewBody .codex-entry-row')].map(r => ({ title: r.querySelector('.lrow-title').textContent.trim(), sub: r.querySelector('.lrow-sub')?.textContent || '' }))")
        titles = [x["title"] for x in rows]
        sam = next((x for x in rows if x["title"] == "Shared Sam"), {})
        check("5 a player sees the secret shared with them, marked so", sam.get("sub", "").endswith("· shared with you"), json.dumps(sam))
        check("5 and never one that isn't", "Hidden Hal" not in titles, json.dumps(titles))
        pg.evaluate("() => App.openNpc('n-s')")
        pg.wait_for_timeout(400)
        btns = pg.evaluate("() => [...document.querySelectorAll('#modal .sx-strip .sx-btn')].map(b => b.textContent)")
        check("6 a player who knows can share, not reveal", btns == ["Share with…"], json.dumps(btns))
        pg.evaluate("() => { Modal.close(); App.openNpc('n-m'); }")
        pg.wait_for_timeout(400)
        btns = pg.evaluate("() => [...document.querySelectorAll('#modal .sx-strip .sx-btn')].map(b => b.textContent)")
        check("6 the player who made it can reveal it", "Reveal to everyone" in btns, json.dumps(btns))
        pg.evaluate("() => { Modal.close(); Forms.npc('n-s'); }")
        pg.wait_for_timeout(500)
        r = pg.evaluate("""() => { const p = document.querySelector('[data-secret-panel="n"]'); const boxes = [...p.querySelectorAll('input[data-secret-known-prefix]')];
          return { modes: [...p.querySelectorAll('.sx-mode')].map(b => b.textContent), lockedTicked: boxes.filter(i => i.checked).every(i => i.disabled), free: boxes.filter(i => !i.checked).every(i => !i.disabled) }; }""")
        check("8 a player can't take someone off; the rest stay open to add", r["lockedTicked"] and r["free"], json.dumps(r))
        check("8 the third choice reads Only me for a player", r["modes"] == ["Everyone", "Some people", "Only me"], json.dumps(r["modes"]))
        errors += errs
        pg.close()

        check("10 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
