#!/usr/bin/env python3
"""
tools/v4501-check.py — v45.1 (design/structure step 2: identity and wording).

  1  the app is Codex+: page title, home-screen name (Codex+), the
     campaign picker and the manifest
  2  the header names the campaign (the registry's name), not the ship, and
     the subtitle is who is signed in
  3  the DM renames the campaign in Campaign app settings; the header, the
     password and profile gates and the settings show the new name
  4  "party", not "crew", for profiles and passwords; nothing in the shell
     still says Shackles, Eternal, crew or aboard (Ship switched off, so
     ship-rule wording like "the crew's cut" is out of view)
  5  a player can't rename the campaign
  6  (v45.1.2) the Codex+ icon: every size the page and manifest name is
     served at its size, the manifest lists maskable icons, favicon.svg is
     the real SVG (Pages answers a missing file with index.html)

Synthetic state only (local-only mode). Run:  python3 -m http.server 8899
                                              python3 tools/v4501-check.py
"""
import json
import os
import re
import sys
import urllib.request

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []
BAD = re.compile(r"shackles|eternal|\bcrew\b|aboard", re.I)


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def leftovers(text):
    return sorted(set(m.group(0) for m in BAD.finditer(text or "")))


def main():
    manifest = json.loads(urllib.request.urlopen(BASE.rsplit("/", 1)[0] + "/site.webmanifest").read())
    root = BASE.rsplit("/", 1)[0]
    import io
    from PIL import Image
    for name, size in [("android-chrome-512x512.png", 512), ("android-chrome-192x192.png", 192), ("apple-touch-icon.png", 180), ("favicon-32x32.png", 32), ("favicon-16x16.png", 16)]:
        im = Image.open(io.BytesIO(urllib.request.urlopen(f"{root}/{name}").read()))
        check(f"6 {name} is {size}px", im.size == (size, size), str(im.size))
    svg = urllib.request.urlopen(f"{root}/favicon.svg").read().decode()
    check("6 favicon.svg is the Codex+ SVG", svg.lstrip().startswith("<svg") and "<title>Codex+</title>" in svg)
    check("6 manifest lists maskable 192 and 512", sorted(i["sizes"] for i in manifest["icons"] if "maskable" in i.get("purpose", "")) == ["192x192", "512x512"], json.dumps(manifest["icons"]))
    check("1 manifest is Codex+ / Codex+", manifest["name"] == "Codex+" and manifest["short_name"] == "Codex+", json.dumps([manifest["name"], manifest["short_name"]]))
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.add_init_script("try { localStorage.removeItem('shacklesCampaignRegistryV1'); } catch (e) {}")
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.renameCampaign === 'function'", timeout=20000)
        pg.wait_for_timeout(500)
        meta = pg.evaluate("() => [document.title, document.querySelector('meta[name=application-name]').content, document.querySelector('meta[name=apple-mobile-web-app-title]').content]")
        check("6 the page links the SVG favicon", pg.evaluate("() => !!document.querySelector('link[rel=icon][type=\\'image/svg+xml\\'][href^=\\'favicon.svg\\']')"))
        check("1 page title and home-screen name", meta == ["Codex+", "Codex+", "Codex+"], json.dumps(meta))

        pg.evaluate("""async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true; state.ship.name = 'Wormwood'; await Actions.commit('seed'); }""")
        pg.wait_for_timeout(300)
        head = pg.evaluate("() => [document.getElementById('shipTitle').textContent, document.getElementById('campaignSub').textContent]")
        dm = pg.evaluate("() => App.displayName(App.dmRosterEntry().name)")
        check("2 header names the campaign, not the ship", head[0] == pg.evaluate("() => Campaign.displayName()") and head[0] != "Wormwood", json.dumps(head))
        check("2 subtitle is who is signed in", head[1] == dm, json.dumps([head[1], dm]))

        pg.evaluate("() => Forms.campaignAdmin()"); pg.wait_for_timeout(300)
        # v46.0: Campaign setup (115) calls the row "Name", as the Setup board does.
        # v46.0.1: Settings pages are drawn in the Settings screen, not the dialog.
        check("3 Campaign setup has the campaign's Name", pg.locator("#screen-more .st-row .st-row-title", has_text=re.compile(r"^Name$")).count() == 1)
        pg.evaluate("() => Forms.renameCampaign()"); pg.wait_for_timeout(200)
        pg.fill("#campaignNewName", "Ptolus"); pg.click("#modal button.primary"); pg.wait_for_timeout(400)
        check("3 header shows the new name", pg.text_content("#shipTitle") == "Ptolus", pg.text_content("#shipTitle"))
        check("3 the slug is unchanged", pg.evaluate("() => Campaign.slug") == "the-eternal")

        pg.evaluate("async () => { state.campaign.features.ship = false; await Actions.commit('ship off'); }"); pg.wait_for_timeout(300)
        texts = {}
        texts["header"] = pg.inner_text(".topbar")
        pg.evaluate("() => App.go('more')"); pg.wait_for_timeout(400)
        texts["more"] = pg.inner_text("#screen-more")
        pg.evaluate("() => Forms.campaignAdmin()"); pg.wait_for_timeout(300)
        texts["settings"] = pg.inner_text("#screen-more")
        pg.evaluate("() => Forms.crewManager()"); pg.wait_for_timeout(300)
        texts["profiles"] = pg.inner_text("#modal")
        pg.evaluate("() => Modal.close()")
        pg.evaluate("() => App.openAccessGate()"); pg.wait_for_timeout(200)
        texts["password gate"] = pg.inner_text("#accessGate")
        pg.evaluate("() => { document.getElementById('accessGate').classList.remove('active'); App.openPlayerGate(); }"); pg.wait_for_timeout(200)
        texts["profile gate"] = pg.inner_text("#playerGate")
        pg.evaluate("() => { document.getElementById('playerGate').classList.remove('active'); App.openCampaignPicker(); }"); pg.wait_for_timeout(300)
        texts["campaign picker"] = pg.inner_text("#campaignGate")
        check("3 password and profile gates show the new name", "ptolus" in texts["password gate"].lower() and "ptolus" in texts["profile gate"].lower(), json.dumps([texts["password gate"][:60], texts["profile gate"][:60]]))
        check("3 the campaign list shows the new name", "Ptolus" in texts["campaign picker"], texts["campaign picker"][:120])
        check("1 the campaign picker says Codex+", "codex+" in texts["campaign picker"].lower())
        check("4 party profiles and party password", "party profiles" in texts["settings"].lower() and "party password" in texts["password gate"].lower(), "")
        for k, t in texts.items():
            left = leftovers(t)
            check(f"4 no Shackles/Eternal/crew/aboard in {k}", not left, json.dumps(left))

        pg.evaluate("() => { document.getElementById('campaignGate').classList.remove('active'); document.body.style.overflow = ''; App.selectPlayer(App.nonDmRoster()[0].name); }")
        pg.evaluate("() => { const i = document.createElement('input'); i.id = 'campaignNewName'; i.value = 'Hijacked'; document.body.append(i); return App.renameCampaign(); }")
        pg.wait_for_timeout(300)
        check("5 a player can't rename the campaign", pg.evaluate("() => Campaign.displayName()") == "Ptolus")
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
