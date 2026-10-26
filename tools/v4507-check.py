#!/usr/bin/env python3
"""
tools/v4507-check.py — v45.7 (the campaign bar: design/shell/Main, Day,
Switch; design/shared/Sync; design/structure step 3 items 1 and 4).

  1  the bar: one 56px row, edge to edge, the campaign's name, Day N, the
     Anchored button (Ship on only) and the cloud; the old helm rail (Pass 1
     Day, Custom, days left, the anchor tick box) is gone
  2  Day opens Pass time: the date and weekday, Pass 1 day · Several days…,
     the Anchored row, what a day costs; Pass 1 day advances one day and
     spends the day's supplies; the sheet closes and focus goes back to Day
  3  Anchored (bar button and the sheet's switch) stops supplies being spent
  4  Ship off: no Anchored, the sheet says crafting and holdings move on, and
     three days change the day and crafting but not supplies (PLAN D27);
     with Ship, Holdings and Crafting off it reads "Day N begins."
  5  the name opens the campaigns list: every registered campaign, this one
     "Open now" with who you are and its modules; Campaign setup for the DM
     only; Settings goes to Settings; Deleted campaigns only in dev mode
  6  the cloud: each sync report sets one of the five states and its icon;
     the sheet names the state and offers what to do; a save shows Saving;
     #syncPill still carries the raw status text (v4211, sync-check)
  7  a second tap keeps the sheet and the five-tap eggs still count (dev
     mode on the cloud); Escape and device Back close the sheet; Several
     days… and Set the day open their dialogs
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4507-check.py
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


def sheet(pg):
    return pg.evaluate("() => { const s = document.getElementById('cbSheet'); return s.hidden ? '' : s.innerText; }")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof CampaignBar !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
          state.settings.scavengeMode = false; state.campaign.currentDay = 136; state.ship.currentCrew = 72;
          Utils.getResource('supplies').qty = 140; state.dayPasses = [];
          state.crafting = [{ id: 'cr1', name: 'Rope ladder', status: 'active', days: 10, daysWorked: 0, auto: true }];
          Campaign.cacheRegistry(Campaign.registry().concat([{ slug: 'ptolus', name: 'Ptolus', accessHash: '', createdAt: '' }]));
          App.go('codex'); }""")
        pg.wait_for_timeout(400)

        # 1
        bar = pg.evaluate("""() => { const b = document.querySelector('.campaign-bar').getBoundingClientRect();
          return { h: Math.round(b.height), x: Math.round(b.x), w: Math.round(b.width), vw: document.body.clientWidth,
            name: document.getElementById('shipTitle').textContent, day: document.getElementById('cbDay').innerText.trim(),
            anchor: !document.getElementById('cbAnchor').hidden, cloud: !!document.querySelector('#syncPill .cb-cloud svg'),
            rail: !!document.querySelector('.time-actions, .helm-rail'), text: document.querySelector('.topbar').innerText }; }""")
        check("1 one 56px row, edge to edge", bar["h"] == 56 and bar["x"] == 0 and bar["w"] == bar["vw"], json.dumps(bar))
        check("1 the campaign's name, Day 136, Anchored and the cloud",
              bar["name"] == pg.evaluate("() => Campaign.displayName()") and bar["day"] == "Day 136" and bar["anchor"] and bar["cloud"], json.dumps(bar))
        check("1 the old helm rail is gone", not bar["rail"] and "Pass 1 Day" not in bar["text"] and "Days Left" not in bar["text"], bar["text"])

        # 2
        pg.click("#cbDay"); pg.wait_for_timeout(200)
        t = sheet(pg)
        fmt = pg.evaluate("() => [Calendar.formatAR(136), Calendar.weekday(136).name]")
        check("2 Day opens Pass time with the date and weekday", fmt[0] in t and f"Campaign day 136 · {fmt[1]}" in t, t[:120])
        check("2 Pass 1 day · Several days… · Anchored · the day's cost",
              "Pass 1 day" in t and "Several days…" in t and "Anchored" in t and "At sea, 72 crew eat 7 supplies a day (1 for every 10 crew)." in t
              and "Crafting and holdings move on either way." in t, t)
        check("2 Day reads as open", pg.get_attribute("#cbDay", "aria-expanded") == "true")
        pg.click("#cbPassOne"); pg.wait_for_timeout(400)
        pg.evaluate("() => Modal.close()")   # a due bastion turn opens "Time Advanced"
        r = pg.evaluate("() => ({ day: state.campaign.currentDay, sup: Utils.getResource('supplies').qty, open: CampaignBar.isOpen(), bar: document.getElementById('cbDay').innerText.trim() })")
        check("2 Pass 1 day advances a day, spends 7 supplies and closes the sheet", r["day"] == 137 and r["sup"] == 133 and r["bar"] == "Day 137" and not r["open"], json.dumps(r))
        pg.click("#cbDay"); pg.wait_for_timeout(150)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
        f = pg.evaluate("() => [CampaignBar.isOpen(), document.activeElement?.id]")
        check("2 Escape closes it and focus returns to Day", f == [False, "cbDay"], json.dumps(f))

        # 3
        pg.click("#cbAnchor"); pg.wait_for_timeout(300)
        a = pg.evaluate("() => [state.settings.scavengeMode, document.getElementById('cbAnchor').getAttribute('aria-pressed')]")
        check("3 the bar's Anchored button switches it on", a == [True, "true"], json.dumps(a))
        pg.click("#cbDay"); pg.wait_for_timeout(200)
        check("3 the sheet says so and its switch is on", "Anchored: no supplies are spent." in sheet(pg) and pg.is_checked("#cbAnchoredBox"))
        pg.click("#cbPassOne"); pg.wait_for_timeout(400)
        pg.evaluate("() => Modal.close()")
        r = pg.evaluate("() => [state.campaign.currentDay, Utils.getResource('supplies').qty]")
        check("3 anchored, a day spends nothing", r == [138, 133], json.dumps(r))
        pg.click("#cbDay"); pg.wait_for_timeout(200)
        pg.uncheck("#cbAnchoredBox"); pg.wait_for_timeout(300)
        check("3 the sheet's switch turns it off and the sheet updates",
              pg.evaluate("() => state.settings.scavengeMode") is False and "At sea" in sheet(pg)
              and pg.get_attribute("#cbAnchor", "aria-pressed") == "false")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(150)

        # 4
        pg.evaluate("async () => { state.campaign.features.ship = false; await Actions.commit('t'); }"); pg.wait_for_timeout(300)
        check("4 Ship off: no Anchored button", pg.evaluate("() => document.getElementById('cbAnchor').hidden") is True)
        pg.click("#cbDay"); pg.wait_for_timeout(200)
        t = sheet(pg)
        check("4 the sheet has no supplies line and no Anchored row", "Crafting and holdings move on." in t and "supplies" not in t and "Anchored" not in t, t)
        pg.keyboard.press("Escape")
        before = pg.evaluate("() => [state.campaign.currentDay, Utils.getResource('supplies').qty, state.crafting[0].daysWorked]")
        pg.evaluate("() => Actions.advanceTime(3)"); pg.wait_for_timeout(400)
        pg.evaluate("() => Modal.close()")
        after = pg.evaluate("() => [state.campaign.currentDay, Utils.getResource('supplies').qty, state.crafting[0].daysWorked]")
        check("4 three days: the day and crafting move, supplies don't", after == [before[0] + 3, before[1], before[2] + 3], f"{before} → {after}")
        pg.evaluate("async () => { state.campaign.features.bastions = false; state.campaign.features.crafting = false; await Actions.commit('t'); }")
        pg.click("#cbDay"); pg.wait_for_timeout(200)
        d = pg.evaluate("() => state.campaign.currentDay")
        check("4 with nothing that moves: \"Day N begins.\"", f"Day {d + 1} begins." in sheet(pg), sheet(pg))
        pg.keyboard.press("Escape")
        pg.evaluate("async () => { Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true); await Actions.commit('t'); }")

        # 5
        pg.click("#cbName"); pg.wait_for_timeout(200)
        t = sheet(pg)
        check("5 the name opens Your campaigns: this one open, with you and its modules",
              "YOUR CAMPAIGNS" in t.upper() and "Open now" in t and "DM" in t and "Ship, Holdings, Calendar" in t and "Ptolus" in t, t)
        check("5 the DM sees Campaign setup and New campaign; no Deleted campaigns outside dev mode",
              "Campaign setup" in t and "New campaign" in t and "Deleted campaigns" not in t, t)
        chosen = pg.evaluate("() => { let got = ''; const keep = App.chooseCampaign; App.chooseCampaign = s => { got = s; };"
                             " [...document.querySelectorAll('#cbSheet .cb-camp')].find(b => /Ptolus/.test(b.innerText)).click(); App.chooseCampaign = keep; return got; }")
        check("5 another campaign opens through App.chooseCampaign", chosen == "ptolus", chosen)
        pg.evaluate("() => CampaignBar.close()")
        pg.evaluate("() => App.selectPlayer(App.nonDmRoster()[0].name)"); pg.wait_for_timeout(200)
        pg.click("#cbName"); pg.wait_for_timeout(200)
        t = sheet(pg)
        # v46.0.1: anyone can start a campaign (D15), so a player sees New campaign too.
        check("5 a player sees no Campaign setup, but New campaign", "Campaign setup" not in t and "New campaign" in t and "Settings" in t, t)
        pg.locator("#cbSheet .cb-row", has_text="Settings").click(); pg.wait_for_timeout(300)
        check("5 Settings goes to Settings", pg.evaluate("() => activeScreen") == "more" and not pg.evaluate("() => CampaignBar.isOpen()"))
        pg.evaluate("() => { App.selectPlayer(App.dmRosterEntry().name); App.go('codex'); }"); pg.wait_for_timeout(200)

        # 6
        states = {}
        for kind, text, want in (("cloud", "Cloud live", "live"), ("waiting", "Update waiting", "remote"), ("waiting", "Offline", "offline"),
                                 ("error", "Sync error", "error"), ("", "Local", "local")):
            pg.evaluate(f"() => App.updateSyncPill('{kind}', '{text}')")
            states[want] = pg.evaluate("() => [document.getElementById('syncPill').dataset.state, document.querySelector('#syncPill .cx-icon')?.getAttribute('class') || '', document.getElementById('syncPill').textContent]")
        check("6 each report sets its state", all(states[k][0] == k for k in states), json.dumps(states))
        check("6 offline and errors draw the crossed-out cloud", "cloud-off" in states["offline"][1] and "cloud-off" in states["error"][1] and "cx-icon-cloud " in states["live"][1] + " ")
        check("6 #syncPill still carries the raw status text", "Update waiting" in states["remote"][2] and "Cloud live" in states["live"][2])
        check("6 the pill keeps its bar class after 05 rewrites it", pg.evaluate("() => document.getElementById('syncPill').classList.contains('cb-sync')"))
        pg.evaluate("() => App.updateSyncPill('error', 'Sync error')")
        pg.click("#syncPill"); pg.wait_for_timeout(200)
        t = sheet(pg)
        check("6 Couldn't save: says so and offers Try again now", "Couldn’t save" in t and "Try again now" in t and "What the dot means".upper() in t.upper(), t[:200])
        pg.evaluate("() => App.updateSyncPill('waiting', 'Update waiting')"); pg.wait_for_timeout(100)
        check("6 the open sheet follows the state (Someone else saved · Bring it in now)", "Bring it in now" in sheet(pg))
        pg.keyboard.press("Escape")
        # cloudReady is a lexical global: assign it bare. The save itself
        # then fails (no client) and reports an error, which is fine here.
        saving = pg.evaluate("""() => { cloudReady = true; Store._saveCloudNow({}).catch(() => {});
          const seen = document.getElementById('syncPill').dataset.state; cloudReady = false; return seen; }""")
        pg.wait_for_timeout(200)
        check("6 a save shows Saving while it runs", saving == "saving", saving)

        # 7
        pg.evaluate("() => App.updateSyncPill('cloud', 'Cloud live')")
        dev0 = pg.evaluate("() => devMode")
        for _ in range(5):
            pg.click("#syncPill")
        pg.wait_for_timeout(200)
        check("7 five taps on the cloud still switch dev mode, sheet stays open",
              pg.evaluate("() => devMode") != dev0 and pg.evaluate("() => CampaignBar.current()") == "sync")
        if pg.evaluate("() => devMode"):
            pg.evaluate("() => CampaignBar.close()")
            pg.click("#cbName"); pg.wait_for_timeout(200)
            check("7 dev mode lists Deleted campaigns", "Deleted campaigns" in sheet(pg))
            pg.evaluate("() => App.toggleDevMode()")
        pg.evaluate("() => CampaignBar.close()")
        pg.click("#cbDay"); pg.wait_for_timeout(150)
        pg.evaluate("() => window.dispatchEvent(new PopStateEvent('popstate'))"); pg.wait_for_timeout(150)
        check("7 device Back closes the sheet", pg.evaluate("() => CampaignBar.isOpen()") is False)
        pg.click("#cbDay"); pg.wait_for_timeout(150)
        pg.click("#cbSheet >> text=Several days…"); pg.wait_for_timeout(250)
        check("7 Several days… opens its dialog", pg.inner_text("#modalTitle") == "Custom" and not pg.evaluate("() => CampaignBar.isOpen()"))
        pg.evaluate("() => Modal.close()")
        pg.click("#cbDay"); pg.wait_for_timeout(150)
        pg.click("#cbSheet >> text=Set the day directly"); pg.wait_for_timeout(250)
        check("7 Set the day directly opens Set Campaign Day", "Set Campaign Day" in pg.inner_text("#modalTitle"))
        pg.evaluate("() => Modal.close()")

        # 8
        check("8 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
