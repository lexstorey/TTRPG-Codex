#!/usr/bin/env python3
"""
tools/v4302-check.py — v43.2.

Renaming an entry renames its references (92-codex-rename.js), through the
real editors:
  · a place: NPC, quest, holding locations, ship home port, organisation
    seat, map pins and the chart named after it follow, so every link holds;
    whole-word mentions in descriptions change ("Tidewater Rocks" does not)
  · the editor's save shows "Renamed everywhere: N …", and one Undo reverts
    the rename and every reference together
  · an NPC: quest givers typed as the name follow
  · a ship: crew (NPCs whose location is the ship) stay aboard
  · if another entry still has the old name, nothing else changes and the
    toast says why
Gods get an album like an NPC's:
  · up to three pictures; a fourth is refused with the form still open
  · tap a tile to make it the portrait; two or more show as the carousel on
    the sheet, one shows beside the facts

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4302-check.py
"""
import os
import sys
import tempfile

from PIL import Image
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  state.locations = [{ id: 'l1', name: 'Tidewater Rock', kind: 'Island', summary: 'A rock.' }, { id: 'l2', name: 'Quent' }];
  state.npcs = [{ id: 'n1', name: 'Mama Dung', status: 'Alive', location: 'Tidewater Rock', notes: 'Lives on Tidewater Rock. Not Tidewater Rocks.' },
                { id: 'n2', name: 'Badger', status: 'Alive', location: 'Wormwood' }];
  state.quests = [{ id: 'q1', title: 'Rock job', status: 'Active', location: 'tidewater rock', giver: 'Mama Dung', notes: 'Sail to Tidewater Rock and see Mama Dung. [[codex:npc:n1]]' }];
  state.ships = [{ id: 's1', name: 'Wormwood', status: 'Active', homePort: 'Tidewater Rock' }];
  state.orgs = [{ id: 'o1', name: 'Rock Guild', location: 'Tidewater Rock', memberNpcIds: ['n1'] }];
  state.maps = [{ id: 'm1', name: 'Tidewater Rock', chartType: 'place', pins: [] }, { id: 'm2', name: 'Shackles', chartType: 'world', pins: [{ id: 'p1', label: 'Tidewater Rock', x: 1, y: 1 }] }];
  state.fleet = [{ id: 'f1', name: 'Fort', location: 'Tidewater Rock' }];
  state.gods = [{ id: 'g1', name: 'Besmara', favour: 'Favoured' }];
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""

READ = """() => ({ place: state.locations[0].name, npc: state.npcs[0].location, npcNotes: state.npcs[0].notes, quest: state.quests[0].location,
  qNotes: state.quests[0].notes, ship: state.ships[0].homePort, org: state.orgs[0].location, chart: state.maps[0].name,
  pin: state.maps[1].pins[0].label, holding: state.fleet[0].location })"""


def save(pg):
    pg.locator("#modal .ed-footer .button.primary").click()
    pg.wait_for_timeout(1500)


def toast(pg):
    return pg.evaluate("() => [...document.querySelectorAll('.toast, #toast')].map(t => t.textContent.replace(/\\s+/g, ' ').trim()).filter(Boolean).pop() || ''")


def main():
    tmp = tempfile.mkdtemp()
    pics = []
    for i, colour in enumerate([(160, 40, 40), (40, 160, 40), (40, 40, 160), (160, 160, 40)]):
        path = os.path.join(tmp, f"god{i}.png"); Image.new("RGB", (200, 200), colour).save(path); pics.append(path)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED); pg.wait_for_timeout(600)
        ver = pg.evaluate("APP_VERSION")
        check("version is v43.2 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (43, 2), ver)

        print("\nRename a place")
        pg.evaluate("() => Forms.location('l1')"); pg.wait_for_timeout(500)
        pg.fill("#locName", "Gallowspire"); save(pg)
        r = pg.evaluate(READ)
        check("every place-name reference follows", all(r[k] == "Gallowspire" for k in ("place", "npc", "quest", "ship", "org", "chart", "pin", "holding")), str(r))
        links = pg.evaluate("() => Object.fromEntries(Object.entries(Utils.locationLinks('Gallowspire')).map(([k, v]) => [k, v.length]))")
        check("  so the place keeps every link", links == {"npcs": 1, "quests": 1, "holdings": 1, "ships": 1, "charts": 1, "pins": 1}, str(links))
        check("  whole-word mentions change, a longer word does not", r["npcNotes"] == "Lives on Gallowspire. Not Tidewater Rocks." and r["qNotes"] == "Sail to Gallowspire and see Mama Dung. [[codex:npc:n1]]", str([r["npcNotes"], r["qNotes"]]))
        t = toast(pg)
        # v46.5: the parchment toast's bold line drops a sentence's closing full stop.
        check("  the toast says so", t.startswith("Renamed everywhere: 7 other entries now say “Gallowspire”"), t)
        pg.evaluate("() => App.quickUndo()"); pg.wait_for_timeout(800)
        r = pg.evaluate(READ)
        check("one Undo reverts the rename and every reference", r["place"] == "Tidewater Rock" and r["npc"] == "Tidewater Rock" and r["pin"] == "Tidewater Rock" and r["npcNotes"].startswith("Lives on Tidewater Rock."), str(r))

        print("\nRename an NPC and a ship")
        pg.evaluate("() => { Modal.close(); Forms.npc('n1'); }"); pg.wait_for_timeout(500)
        pg.fill("#nName", "Mother Dung"); save(pg)
        q = pg.evaluate("() => [state.quests[0].giver, state.quests[0].notes]")
        check("a typed quest giver and the mention follow", q == ["Mother Dung", "Sail to Tidewater Rock and see Mother Dung. [[codex:npc:n1]]"], str(q))
        pg.evaluate("() => { Modal.close(); Forms.ship('s1'); }"); pg.wait_for_timeout(500)
        pg.fill("#codexShipName", "Wormwood II"); save(pg)
        check("a renamed ship keeps its crew aboard", pg.evaluate("() => [state.ships[0].name, state.npcs[1].location]") == ["Wormwood II", "Wormwood II"])

        print("\nAn ambiguous name is left alone")
        pg.evaluate("() => { Modal.close(); state.npcs.push({ id: 'n3', name: 'Quent', status: 'Alive', location: 'Quent' }); state.quests.push({ id: 'q2', title: 'Quent job', status: 'Active', location: 'Quent' }); Utils.invalidateDerivedCaches?.(); Forms.location('l2'); }")
        pg.wait_for_timeout(500)
        pg.fill("#locName", "Quent Harbour"); save(pg)
        amb = pg.evaluate("() => [state.locations[1].name, state.quests[1].location]")
        t = toast(pg)
        check("another entry called “Quent” means nothing else changes", amb == ["Quent Harbour", "Quent"] and "still called “Quent”" in t, str([amb, t]))

        print("\nGods: an album of up to three")
        pg.evaluate("() => { Modal.close(); Forms.god('g1'); }"); pg.wait_for_timeout(500)
        pg.evaluate("() => document.querySelectorAll('#modal .ed-section[data-open=false] .ed-section-head').forEach(h => h.click())")
        pg.set_input_files("#godImage", pics[:3]); pg.wait_for_timeout(500)
        tiles = pg.evaluate("() => document.querySelectorAll('#modal .ed-photo-strip .profile-photo-slide:not(.is-deleted)').length")
        check("three pictures show as tiles in the editor", tiles == 3, str(tiles))
        pg.evaluate("() => document.querySelectorAll('#modal .ed-photo-strip .profile-photo-slide')[1].click()"); pg.wait_for_timeout(200)
        save(pg)
        g = pg.evaluate("() => { const g = state.gods[0]; return { photos: (g.photos || []).length, primary: g.primaryPhotoId === (g.photos || [])[1]?.id }; }")
        check("Save stores three, with the tapped one as the portrait", g == {"photos": 3, "primary": True}, str(g))
        pg.evaluate("() => { Modal.close(); App.openGod('g1'); }"); pg.wait_for_timeout(600)
        sheet = pg.evaluate("() => ({ carousel: document.querySelectorAll('#modal .profile-photo-widget .profile-photo-slide img').length, media: !!document.querySelector('#modal .rs-media, #modal .rs-picture') })")
        check("the sheet shows the album carousel, not a second picture", sheet["carousel"] == 3 and not sheet["media"], str(sheet))
        pg.evaluate("() => { Modal.close(); Forms.god('g1'); }"); pg.wait_for_timeout(500)
        pg.evaluate("() => document.querySelectorAll('#modal .ed-section[data-open=false] .ed-section-head').forEach(h => h.click())")
        pg.set_input_files("#godImage", pics[3:]); pg.wait_for_timeout(400)
        t = toast(pg)
        check("a fourth picture is refused", "3 picture limit" in t and pg.evaluate("() => document.querySelectorAll('#modal .ed-photo-strip .profile-photo-slide:not(.is-deleted)').length") == 3, t)
        pg.evaluate("() => { document.querySelectorAll('#modal .ed-photo-strip .profile-photo-delete')[0].click(); document.querySelectorAll('#modal .ed-photo-strip .profile-photo-delete')[1].click(); }")
        save(pg)
        pg.evaluate("() => { Modal.close(); App.openGod('g1'); }"); pg.wait_for_timeout(600)
        one = pg.evaluate("() => ({ photos: state.gods[0].photos.length, carousel: !!document.querySelector('#modal .profile-photo-widget'), media: !!document.querySelector('#modal .rs-media img, #modal .rs-picture img') })")
        check("with one left, it shows beside the facts and the carousel goes", one == {"photos": 1, "carousel": False, "media": True}, str(one))

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
