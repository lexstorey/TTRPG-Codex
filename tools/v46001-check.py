#!/usr/bin/env python3
"""
tools/v46001-check.py — v46.0.1 (the rest of design/settings: You, Backups,
ChangePassword, Delete, Deleted, Desktop, NewName, NewPassword, NewModules,
NewCalendar, FirstRun; IMPLEMENTATION step 8, B and C).

  1  Settings pages open inside the Settings screen with "‹ Settings";
     Back (and device Back) returns to the list
  2  You: the face, Who you are / Character / Portrait, Keep me signed in,
     Sign out; the switch is 30px tall (not the 44px button floor)
  3  Backups and sync: the sync card and the "Bring in other people's
     changes" switch, which sets state.settings.autoPull
  4  Party password: two fields, Save only when they match, the registry
     gets the new hash and keeps the old one, and a device with the old
     one is still let in
  5  Choose a campaign has "Start a new campaign"; the switch sheet offers
     New campaign to a player too
  6  New campaign: Name · Password · Modules · Calendar (no Calendar step
     with Calendar off); Next waits for a name and a 4-character password
  7  Creating one opens it blank: only the DM, no records, the modules and
     calendar chosen, day 1; the first-steps card and the empty Codex
     card; Hide this hides the card
  8  Delete: step bars, the text to copy, the alphabet's progress, Cancel
     at the top left
  9  Deleted: a card each with who, when, the days left and Restore <name>
 10  On a desktop the Settings sidebar lists the pages and marks the open one
 11  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v46001-check.py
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
READY = "() => typeof state !== 'undefined' && !!state && typeof NewCampaign !== 'undefined' && typeof SettingsPages !== 'undefined'"


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(OFF)
        pg.evaluate("() => { Store.saveCloud = async () => true; App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry()); }")

        # 1
        pg.evaluate("() => SettingsPages.open('you')"); pg.wait_for_timeout(400)
        h = pg.evaluate("() => ({ title: document.querySelector('#screen-more .st-pagetitle')?.textContent, back: document.querySelector('#screen-more .st-back')?.textContent.trim(), modal: document.getElementById('modalBackdrop').classList.contains('active') })")
        check("1 a page opens inside Settings with ‹ Settings", h["title"] == "Your profile" and "Settings" in (h["back"] or "") and not h["modal"], json.dumps(h))
        pg.click("#screen-more .st-back"); pg.wait_for_timeout(250)
        check("1 ‹ Settings returns to the list", pg.locator("#screen-more .st-pagehead").count() == 0 and "Backups and sync" in pg.inner_text("#screen-more"))
        pg.evaluate("() => SettingsPages.open('about')"); pg.wait_for_timeout(250)
        pg.evaluate("() => window.dispatchEvent(new PopStateEvent('popstate'))"); pg.wait_for_timeout(250)
        closed = pg.evaluate("() => SettingsPages.back() === false || document.querySelector('#screen-more .st-pagehead') === null")
        check("1 Back peels the page", closed)

        # 2
        pg.evaluate("() => SettingsPages.open('you')"); pg.wait_for_timeout(300)
        t = pg.inner_text("#screen-more")
        check("2 You: who you are, character, portrait, signed in, sign out",
              all(x in t for x in ("Who you are", "Character", "Portrait", "Keep me signed in", "Sign out of")) and pg.locator("#screen-more .st-you .st-face").count() == 1, t[:300])
        hgt = pg.evaluate("() => { const s = [...document.querySelectorAll('#screen-more .st-switch')].pop(); return s ? s.getBoundingClientRect().height : 0; }")
        check("2 a switch is 30px tall", abs(hgt - 30) < 1, str(hgt))

        # 3
        pg.evaluate("() => SettingsPages.open('backups')"); pg.wait_for_timeout(300)
        sync = pg.evaluate("() => document.querySelector('#screen-more .st-sync')?.dataset.state || ''")
        check("3 the sync card", sync in ("live", "saving", "remote", "offline", "error", "local"), sync)
        before = pg.evaluate("() => state.settings.autoPull !== false")
        pg.locator("#screen-more .st-row", has_text="Bring in other people").locator(".st-switch").click(); pg.wait_for_timeout(300)
        after = pg.evaluate("() => state.settings.autoPull !== false")
        check("3 the switch sets autoPull", before != after, f"{before} → {after}")
        pg.evaluate("() => SettingsPages.setAutoPull(true)")

        # 4
        pg.evaluate("() => Forms.changePartyPassword()"); pg.wait_for_timeout(300)
        check("4 the password sheet", pg.locator("#cbSheet #stPw1").count() == 1 and pg.locator("#cbSheet #stPw2").count() == 1)
        pg.fill("#stPw1", "kraken1"); pg.fill("#stPw2", "kraken2")
        off = pg.evaluate("() => document.getElementById('stPwSave').disabled")
        pg.fill("#stPw2", "kraken1")
        on = pg.evaluate("() => !document.getElementById('stPwSave').disabled")
        check("4 Save only when they match", off and on, f"{off} {on}")
        old = pg.evaluate("() => Campaign.accessHash()")
        pg.click("#stPwSave"); pg.wait_for_timeout(800)
        reg = pg.evaluate("async () => { const e = Campaign.entry(Campaign.slug) || {}; return { hash: e.accessHash, prev: e.previousAccessHash, want: await App.sha256('kraken1') }; }")
        check("4 the registry gets the new hash and keeps the old", reg["hash"] == reg["want"] and reg["prev"] == old, json.dumps(reg)[:200])
        let_in = pg.evaluate("async () => { App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.entry(Campaign.slug).previousAccessHash, 1); return await App.checkAccess(); }")
        check("4 a device with the old password is still let in", let_in is True)

        # 5
        pg.evaluate("() => { CampaignBar.close && CampaignBar.close(); App.openCampaignPicker(); }"); pg.wait_for_timeout(300)
        check("5 Choose a campaign: Start a new campaign", pg.locator("#campaignGate .gate-new-campaign").count() == 1)
        pg.evaluate(OFF)
        pg.evaluate("() => { App.selectPlayer(App.nonDmRoster()[0].name); }"); pg.wait_for_timeout(200)
        pg.click("#cbName"); pg.wait_for_timeout(300)
        check("5 a player is offered New campaign", "New campaign" in pg.inner_text("#cbSheet"))
        pg.evaluate("() => CampaignBar.close()")
        pg.evaluate("() => { App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry()); }")

        # 6
        pg.evaluate("() => NewCampaign.open()"); pg.wait_for_timeout(250)
        steps = pg.evaluate("() => [...document.querySelectorAll('#newCampaignFlow .nc-step')].map(e => e.textContent)")
        check("6 four steps", steps == ["Name", "Password", "Modules", "Calendar"], json.dumps(steps))
        check("6 Next waits for a name", pg.evaluate("() => document.getElementById('ncNext').disabled") is True)
        pg.fill("#ncName", "Rise of the Runelords")
        check("6 the preview follows the name", pg.inner_text("#newCampaignFlow .nc-preview .gate-camp-name") == "Rise of the Runelords" and pg.evaluate("() => !document.getElementById('ncNext').disabled"))
        pg.click("#ncNext"); pg.fill("#ncPw", "abc")
        short = pg.evaluate("() => document.getElementById('ncNext').disabled")
        pg.fill("#ncPw", "sandpoint")
        check("6 the password needs 4 characters", short and pg.evaluate("() => !document.getElementById('ncNext').disabled"))
        pg.click("#ncNext")
        sw = lambda k: pg.get_attribute(f"#newCampaignFlow .st-switch[aria-label='{k}']", "aria-checked")
        if sw("Ship") == "true": pg.click("#newCampaignFlow .st-switch[aria-label='Ship']")
        if sw("Holdings") == "false": pg.click("#newCampaignFlow .st-switch[aria-label='Holdings']")
        pg.click("#newCampaignFlow .st-switch[aria-label='Calendar']") if sw("Calendar") == "true" else None
        n_off = pg.evaluate("() => document.querySelectorAll('#newCampaignFlow .nc-step').length")
        pg.click("#newCampaignFlow .st-switch[aria-label='Calendar']")
        n_on = pg.evaluate("() => document.querySelectorAll('#newCampaignFlow .nc-step').length")
        check("6 no Calendar step with Calendar off", n_off == 3 and n_on == 4, f"{n_off} {n_on}")
        pg.click("#ncNext"); pg.wait_for_timeout(150)
        pg.click("#newCampaignFlow .nc-opt:has-text('Forgotten Realms')"); pg.wait_for_timeout(150)
        check("6 the button names the campaign", pg.inner_text("#ncNext") == "Create Rise of the Runelords")

        # 7
        pg.click("#ncNext"); pg.wait_for_timeout(3000)
        pg.wait_for_function(READY, timeout=20000); pg.wait_for_timeout(1500)
        pg.evaluate(OFF)
        s = pg.evaluate("""() => ({ slug: Campaign.slug, roster: state.roster.map(r => r.role), npcs: state.npcs.length, quests: state.quests.length, maps: state.maps.length,
          ship: App.featureEnabled('ship'), holdings: App.featureEnabled('bastions'), calendar: state.campaign.calendar, day: state.campaign.currentDay, name: Campaign.displayName() })""")
        check("7 it opens blank with only the DM", s["slug"] == "rise-of-the-runelords" and s["roster"] == ["dm"] and s["npcs"] == 0 and s["quests"] == 0 and s["maps"] == 0, json.dumps(s))
        check("7 the modules, calendar and day chosen", s["ship"] is False and s["holdings"] is True and s["calendar"] == "harptos" and s["day"] == 1 and s["name"] == "Rise of the Runelords", json.dumps(s))
        pg.evaluate("() => App.go('codex')"); pg.wait_for_timeout(800)
        card = pg.inner_text("#codexOverviewBody .nc-card") if pg.locator("#codexOverviewBody .nc-card").count() else ""
        check("7 the first-steps card", "Set up your campaign" in card and "1 of 3" in card and "Ship is off" in card, card[:200])
        check("7 the empty Codex card", "The Codex is empty" in pg.inner_text("#codexOverviewBody"))
        pg.click("#codexOverviewBody .nc-card .cb-link"); pg.wait_for_timeout(600)
        check("7 Hide this hides the card", pg.locator("#codexOverviewBody .nc-card").count() == 0 and pg.evaluate("() => state.campaign.setupHidden") is True)

        # 8
        pg.evaluate("() => Forms.deleteCampaign()"); pg.wait_for_timeout(250)
        d1 = pg.evaluate("() => ({ steps: [...document.querySelectorAll('#modal .vault-steps li')].map(e => e.textContent), cancel: !!document.querySelector('#modal .modal-head .vault-cancel'), title: document.getElementById('modalTitle').textContent })")
        check("8 step bars and Cancel at the top", d1["steps"] == ["Its name", "The alphabet", "Are you sure"] and d1["cancel"] and d1["title"] == "Delete Rise of the Runelords", json.dumps(d1))
        pg.fill("#vaultName", "Rise of the Runelords"); pg.click("#vaultNext"); pg.wait_for_timeout(200)
        pg.locator("#vaultAlphabet").press_sequentially("abcdefghijklmnop")
        d2 = pg.evaluate("() => ({ count: document.getElementById('vaultCount')?.textContent, w: document.getElementById('vaultProgress')?.style.width, copy: document.querySelector('#modal .vault-copy')?.textContent, back: !!document.querySelector('#modal .modal-back'), cancel: !!document.querySelector('#modal .modal-head .vault-cancel') })")
        check("8 the alphabet's progress, no Back on step 2", d2["count"] == "16 of 26" and d2["w"] == "62%" and d2["copy"] == "abcdefghijklmnopqrstuvwxyz" and not d2["back"] and d2["cancel"], json.dumps(d2))
        pg.click("#modal .vault-cancel"); pg.wait_for_timeout(200)
        check("8 Cancel closes it", pg.evaluate("() => !document.getElementById('modalBackdrop').classList.contains('active')") and pg.evaluate("() => Campaign.slug") == "rise-of-the-runelords")

        # 9
        pg.evaluate("""() => { devMode = true; const now = Date.now();
          CampaignVault.listDeleted = async () => [{ slug: 'ptolus', entry: { name: 'Ptolus' }, deletedAt: new Date(now - 2 * 864e5).toISOString(), deletedBy: 'Dave' },
            { slug: 'test', entry: { name: 'Test campaign' }, deletedAt: new Date(now - 26 * 864e5).toISOString(), deletedBy: 'Alex' }];
          CampaignVault.daysLeft = t => t.slug === 'ptolus' ? 28 : 4; Forms.deletedCampaigns(); }""")
        pg.wait_for_timeout(400)
        cards = pg.evaluate("() => [...document.querySelectorAll('#modal .vault-card')].map(c => ({ name: c.querySelector('.vault-card-name').textContent, sub: c.querySelector('.vault-card-sub').textContent, left: c.querySelector('.vault-left-text').textContent, low: c.classList.contains('is-low'), btn: c.querySelector('button').textContent }))")
        ok9 = len(cards) == 2 and cards[0]["sub"].startswith("Deleted by Dave on ") and cards[0]["left"] == "28 days left" and not cards[0]["low"] and cards[1]["low"] and cards[1]["btn"] == "Restore Test campaign"
        check("9 a card each: who, when, days left, Restore <name>", ok9, json.dumps(cards))
        check("9 no Back after Looking…", pg.locator("#modal .modal-back").count() == 0)
        pg.evaluate("() => { Modal.close(); devMode = false; }")

        # 10
        pg.set_viewport_size({"width": 1280, "height": 860}); pg.wait_for_timeout(300)
        pg.evaluate("() => SettingsPages.open('backups')"); pg.wait_for_timeout(500)
        side = pg.evaluate("() => ({ rows: [...document.querySelectorAll('.dk-channel')].map(e => e.textContent.trim()), on: document.querySelector('.dk-channel.is-on')?.textContent.trim() || '', head: getComputedStyle(document.querySelector('#screen-more .st-pagehead')).display })")
        check("10 the desktop sidebar lists the pages and marks the open one",
              any("Your profile" in r for r in side["rows"]) and "Backups and sync" in side["on"] and side["head"] == "none", json.dumps(side)[:300])

        # 11
        check("11 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
