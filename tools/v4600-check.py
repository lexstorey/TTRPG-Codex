#!/usr/bin/env python3
"""
tools/v4600-check.py — v46.0 (the way in, Settings and Campaign setup:
design/settings Main, Password, Who, DMLock, Settings, Setup; step 8).

  1  each gate is a full-screen page above the campaign bar
  2  Choose a campaign: a badge per campaign, "Last opened …" (stamped when
     a campaign opens) and the DM of the loaded one; the version at the foot
  3  Party password: the campaign's badge and name, a Password label, an eye
     that shows and hides it, and the field marked while it's wrong
  4  Who's playing?: a tile per player, the DM as a "Take the DM seat" card
     (13's inline form hidden); with a DM password the card opens the DM
     password page naming the seat
  5  Settings: This campaign · You · Keeping it safe · Help; Campaign setup
     for the DM only; each page holds the settings it took over
  6  Campaign setup: the campaign, the three modules as switches with their
     parts, Codex and calendar rows, the party; a switch changes the module
     and the page stays (no old features dialog); Forms.campaignAdmin opens it
  7  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4600-check.py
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


OFF = "() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; }"


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof SettingsPages !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate("""() => { Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
          Campaign.cacheRegistry(Campaign.registry().filter(r => r.slug !== 'ptolus').concat([{ slug: 'ptolus', name: 'Ptolus', accessHash: '', createdAt: '' }]));
          const last = {}; last[Campaign.slug] = new Date().toISOString(); localStorage.setItem('shackles-last-opened', JSON.stringify(last)); }""")

        # 1 + 2
        pg.evaluate(OFF); pg.evaluate("() => App.openCampaignPicker()"); pg.wait_for_timeout(300)
        top = pg.evaluate("() => { const e = document.elementFromPoint(200, 20); return !!e && !!e.closest('#campaignGate'); }")
        bg = pg.evaluate("() => getComputedStyle(document.getElementById('campaignGate')).backgroundColor")
        check("1 the gate is a full-screen dark page above the campaign bar", top and bg == "rgb(31, 23, 18)", bg)
        rows = pg.evaluate("() => [...document.querySelectorAll('#campaignChoiceGrid .campaign-choice')].map(b => ({ badge: b.querySelector('.gate-badge')?.textContent, name: b.querySelector('.gate-camp-name')?.textContent, sub: b.querySelector('.gate-camp-sub')?.textContent }))")
        mine = next((r for r in rows if r["name"] == "The Shackles"), {})
        other = next((r for r in rows if r["name"] == "Ptolus"), {})
        check("2 a badge per campaign", mine.get("badge") == "S" and other.get("badge") == "P", json.dumps(rows))
        check("2 last opened, and the DM of the loaded one", "Last opened today" in (mine.get("sub") or "") and "DM: " in (mine.get("sub") or "") and other.get("sub") == "Not opened on this device yet", json.dumps(rows))
        check("2 the version at the foot", pg.evaluate("() => document.querySelector('#campaignGate .gate-version')?.textContent") == pg.evaluate("() => APP_VERSION"))

        # 3
        pg.evaluate(OFF); pg.evaluate("() => App.openAccessGate()"); pg.wait_for_timeout(250)
        a = pg.evaluate("() => ({ badge: document.querySelector('#accessGate .gate-badge')?.textContent, name: document.getElementById('accessGateTitle')?.textContent, label: !!document.querySelector('#accessGate label[for=accessPassword]') })")
        check("3 the campaign's badge and name, a Password label", a == {"badge": "S", "name": "The Shackles", "label": True}, json.dumps(a))
        pg.fill("#accessPassword", "secret")
        pg.click("#accessGate .gate-eye"); t1 = pg.get_attribute("#accessPassword", "type")
        pg.click("#accessGate .gate-eye"); t2 = pg.get_attribute("#accessPassword", "type")
        check("3 the eye shows and hides the password", t1 == "text" and t2 == "password", f"{t1} {t2}")
        pg.evaluate("() => { document.getElementById('accessError').hidden = false; }"); pg.wait_for_timeout(100)
        check("3 the field is marked while it's wrong", pg.get_attribute("#accessPassword", "aria-invalid") == "true")
        pg.evaluate("() => { document.getElementById('accessError').hidden = true; }")

        # 4
        pg.evaluate(OFF); pg.evaluate("() => { state.settings.playerName = ''; App.openPlayerGate(); }"); pg.wait_for_timeout(250)
        w = pg.evaluate("""() => { const dm = App.dmRosterEntry(); return { tiles: [...document.querySelectorAll('#playerChoiceGrid .gate-player .gate-player-name')].map(e => e.textContent),
          players: App.crewProfiles().filter(n => n !== dm.name).length, card: document.getElementById('gateDmCard')?.innerText || '', form: document.getElementById('playerGateDmForm')?.hidden }; }""")
        check("4 a tile per player", len(w["tiles"]) == w["players"] and w["players"] > 0, json.dumps(w))
        check("4 the DM as a Take the DM seat card; the inline form hidden", "· DM" in w["card"] and "Take the DM seat" in w["card"] and w["form"] is True, json.dumps(w))
        pg.evaluate("async () => { const dm = App.dmRosterEntry(); dm.dmPassword = 'kraken'; App._dmUnlocked && App._dmUnlocked.clear && App._dmUnlocked.clear(); }")
        pg.click("#gateDmCard"); pg.wait_for_timeout(300)
        d = pg.evaluate("() => ({ open: document.getElementById('dmLockGate').classList.contains('active'), seat: document.querySelector('#dmLockGate .gate-seat')?.textContent || '', lock: !!document.querySelector('#dmLockGate .gate-lock svg') })")
        check("4 the card opens the DM password page naming the seat", d["open"] and d["seat"].endswith("· DM") and d["lock"], json.dumps(d))
        pg.fill("#dmLockPassword", "kraken"); pg.click("#dmLockForm .access-submit"); pg.wait_for_timeout(300)
        check("4 the DM password takes the seat", pg.evaluate("() => App.isDM()") is True)

        # 5
        pg.evaluate(OFF); pg.evaluate("() => App.go('more')"); pg.wait_for_timeout(400)
        s = pg.evaluate("() => ({ labels: [...document.querySelectorAll('#screen-more .st-label')].map(e => e.textContent), rows: [...document.querySelectorAll('#screen-more .st-row-title')].map(e => e.textContent) })")
        check("5 Settings in four parts", s["labels"] == ["This campaign", "You", "Keeping it safe", "Help"], json.dumps(s))
        check("5 the board's rows, Campaign setup for the DM",
              all(r in s["rows"] for r in ("Switch campaign", "Campaign setup", "Your profile", "This device", "Backups and sync", "Suggestion box", "What changed", "About Codex+")), json.dumps(s))
        pages = {}
        for fn in ("you", "device", "backups", "changes", "about"):
            pg.evaluate(f"() => SettingsPages.{fn}()"); pg.wait_for_timeout(200)
            # v46.0.1: pages are drawn in the Settings screen, with the You/Backups boards' words.
            pages[fn] = pg.inner_text("#screen-more")
            pg.evaluate("() => Modal.close()")
        check("5 Your profile: name, the party, the DM seat, marker importance",
              all(x in pages["you"] for x in ("Who you are", "The party", "DM password", "Map marker importance")), pages["you"][:300])
        check("5 This device: vibration and special mode", "Vibrate on taps" in pages["device"] and "Special mode" in pages["device"], pages["device"][:200])
        check("5 Backups and sync: export and the cloud", "Download a backup" in pages["backups"] and "Bring in other people" in pages["backups"], pages["backups"][:200])
        # v46.5 (shared/Log): the log row is "What changed", for everyone.
        check("5 What changed: Undo and the log", "Undo" in pages["changes"] and "What changed" in pages["changes"], pages["changes"][:200])
        # v46.5: the keyboard row shows only in Skuttles mode, as its screen does (05-overlays hides it otherwise).
        check("5 About: the version, and no keyboard row outside Skuttles mode", pg.evaluate("() => APP_VERSION") in pages["about"] and "Skuttles keyboard" not in pages["about"], pages["about"][:200])
        pg.evaluate("() => { App.selectPlayer(App.nonDmRoster()[0].name); App.go('more'); }"); pg.wait_for_timeout(300)
        check("5 a player has no Campaign setup", "Campaign setup" not in pg.inner_text("#screen-more"))
        pg.evaluate("() => { App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry()); }")

        # 6 (v46.0.1: Campaign setup is a page of the Settings screen)
        pg.evaluate("() => Forms.campaignAdmin()"); pg.wait_for_timeout(300)
        t = pg.inner_text("#screen-more")
        sw = pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('#screen-more .st-module')].map(m => [m.querySelector('.st-row-title').textContent, [m.querySelector('.st-switch').getAttribute('aria-checked'), [...m.querySelectorAll('.st-part')].map(c => c.textContent.replace('✓', ''))]]))")
        check("6 Forms.campaignAdmin opens Campaign setup", pg.inner_text("#screen-more .st-pagetitle") == "Campaign setup" and "Name" in t and "The Shackles" in t)
        check("6 the three modules with their parts", sw == {"Ship": ["true", ["Fleet", "Captain’s Favour"]], "Holdings": ["true", []], "Calendar": ["true", ["Crafting"]]}, json.dumps(sw))
        check("6 Codex categories, calendar, the party", all(x in t for x in ("Codex categories", "Calendar", "Party profiles", "Captain’s Favour owner")), t[:400])
        pg.click('#screen-more .st-module:nth-child(2) .st-switch'); pg.wait_for_timeout(500)
        r = pg.evaluate("() => [App.featureEnabled('bastions'), document.querySelector('#screen-more .st-pagetitle')?.textContent, document.querySelector('#screen-more .st-module:nth-child(2) .st-switch')?.getAttribute('aria-checked')]")
        check("6 switching Holdings off changes it and the page stays", r == [False, "Campaign setup", "false"], json.dumps(r))
        pg.locator("#screen-more .st-part", has_text="Fleet").click(); pg.wait_for_timeout(500)
        check("6 a part turns off from its chip", pg.evaluate("() => App.featureEnabled('fleet')") is False and pg.inner_text("#screen-more .st-pagetitle") == "Campaign setup")
        pg.evaluate("async () => { await App.setFeatureEnabled('bastions', true); await App.setFeatureEnabled('fleet', true); Modal.close(); }")

        # 2 (last: starting the app opens its own gates)
        stamp = pg.evaluate("() => { localStorage.removeItem('shackles-last-opened'); const keep = App.startApp; let got = ''; try { App.startApp(); } catch (e) {} got = JSON.parse(localStorage.getItem('shackles-last-opened') || '{}')[Campaign.slug] || ''; return got; }")
        check("2 opening a campaign stamps it", bool(stamp), stamp)

        # 7
        check("7 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
