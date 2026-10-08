#!/usr/bin/env python3
"""
tools/v4260-check.py — v42.60.

  · the ship's Crew button (and its crew faces) open the crew list; it said
    "No visible crew records" on every ship since 76 re-keyed the categories
  · filter chips keep one order when one is selected (ItemsJS put the
    selected value first, so the tapped chip jumped to the top left)
  · the editor's photo album is a strip of tiles (Edit-NPC.html), not the
    reader's carousel: tap sets the portrait, × removes, uploads add tiles,
    Save stores it all; remove buttons keep a 44px target
  · adding a location view saves and shows (DM, real taps, phone viewport)

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4260-check.py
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


def main():
    img = os.path.join(tempfile.mkdtemp(), "view.png")
    Image.new("RGB", (600, 400), (120, 90, 50)).save(img)
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
        pg = ctx.new_page()
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          localStorage.removeItem('shackles-editor-sections'); }""")
        ver = pg.evaluate("APP_VERSION")
        check("version is v42.60 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 60), ver)

        print("\nShip crew")
        pg.evaluate("""() => { state.ships = [{ id:'s1', name:'Wormwood', status:'Active' }, { id:'s2', name:'Empty Boat', status:'Active' }];
          state.npcs = [{ id:'c1', name:'Badger', location:'Wormwood', status:'Alive' }, { id:'c2', name:'Rosie', location:'Wormwood', status:'Dead' }];
          Utils.invalidateDerivedCaches?.(); Modal.close(); App.openShip('s1'); }""")
        pg.wait_for_timeout(400)
        pg.locator('#modal .rs-action-row .button:has-text("Crew")').click(); pg.wait_for_timeout(400)
        crew = pg.evaluate("() => ({ title: document.getElementById('modalTitle').textContent, rows: [...document.querySelectorAll('#modal .lrow-title')].map(x => x.textContent.trim()), back: !!document.querySelector('#modal .modal-back') })")
        check("Crew opens the crew list, dead included, with Back", crew["title"] == "Crew · Wormwood" and crew["rows"] == ["Badger", "Rosie"] and crew["back"], str(crew))
        pg.evaluate("() => { Modal.close(); App.openShip('s1'); document.querySelector('#modal [onclick*=openShipCrew]:not(.rs-action)').click(); }"); pg.wait_for_timeout(400)
        check("  so do the crew faces", pg.evaluate("() => document.getElementById('modalTitle').textContent") == "Crew · Wormwood")

        print("\nFilter chips keep their order")
        pg.evaluate("""() => { Modal.close(); state.locations = [...Array(16)].map((_, i) => ({ id:'u'+i, name:'Place '+i, kind: i % 3 ? 'Settlement' : 'Island' }))
          .concat([{ id:'s', name:'Port Peril', kind:'Settlement', region:'The Shackles' }, { id:'w', name:'Reef', kind:'Other', region:'Underwater' }]);
          Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('location'); }""")
        pg.wait_for_timeout(400)
        pg.click("#codexFilterToggle"); pg.wait_for_timeout(300)
        order = lambda: pg.evaluate("() => [...document.querySelector('#modal .cf-group .cf-chips').querySelectorAll('.cf-chip')].map(c => c.dataset.value)")
        first = order()
        pg.click('#modal .cf-chip[data-value="The Shackles"]'); pg.wait_for_timeout(150); second = order()
        pg.click('#modal .cf-chip[data-value="Untagged"]'); pg.wait_for_timeout(150); third = order()
        check("selecting a chip never reorders the group", first == second == third, str([first, second, third]))
        check("  alphabetical, catch-alls (Untagged) last, All at the end", first == ["The Shackles", "Underwater", "Untagged", ""], str(first))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)

        print("\nThe photo album strip")
        pg.evaluate("""() => { Modal.close(); const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.npcs = [{ id:'n1', name:'Mama Dung', imageUrl:png, photos:[{id:'a',imageUrl:png},{id:'b',imageUrl:png}], primaryPhotoId:'a' }];
          Utils.invalidateDerivedCaches?.(); Forms.npc('n1'); document.querySelectorAll('#modal .ed-section[data-open=false] .ed-section-head').forEach(h => h.click()); }""")
        pg.wait_for_timeout(400)
        g = pg.evaluate("""() => { const s = document.querySelector('#modal [data-ed-section=picture]'), w = s.querySelector('.profile-photo-widget');
          const d = s.querySelector('.profile-photo-delete').getBoundingClientRect();
          return { strip: w.classList.contains('ed-photo-strip'), height: Math.round(s.getBoundingClientRect().height),
            tiles: [...s.querySelectorAll('.profile-photo-slide')].map(t => Math.round(t.getBoundingClientRect().width)),
            nav: !!s.querySelector('.profile-photo-nav:not([hidden])') && getComputedStyle(s.querySelector('.profile-photo-nav')).display !== 'none',
            del: [Math.round(d.width), Math.round(d.height)] }; }""")
        check("pictures are 76px tiles, no carousel controls", g["strip"] and g["tiles"] == [76, 76] and not g["nav"], str(g))
        check("  the Picture section is under 340px (was 631)", g["height"] < 340, str(g["height"]))
        check("  remove buttons keep a 44px target", g["del"] == [44, 44], str(g["del"]))
        pg.set_input_files("#nImage", img); pg.wait_for_timeout(700)
        check("  an upload appears as a new tile", pg.evaluate("() => document.querySelectorAll('#modal .ed-photo-strip .profile-photo-slide.is-new').length") == 1)
        pg.evaluate("() => { document.querySelectorAll('#modal .ed-photo-strip .profile-photo-slide')[1].click(); document.querySelectorAll('#modal .ed-photo-strip .profile-photo-delete')[0].click(); }")
        pg.wait_for_timeout(200)
        pg.evaluate("() => document.querySelector('#modal .modal-head .editor-save').click()"); pg.wait_for_timeout(2500)
        saved = pg.evaluate("() => ({ primary: state.npcs[0].primaryPhotoId, ids: (state.npcs[0].photos || []).map(x => x.id) })")
        check("  Save stores the tapped portrait, the removal and the upload",
              saved["primary"] == "b" and "a" not in saved["ids"] and len(saved["ids"]) == 2, str(saved))

        print("\nLocation views")
        pg.evaluate("() => { Modal.close(); state.locations = [{ id:'l1', name:'Port Peril', kind:'Settlement' }]; Utils.invalidateDerivedCaches?.(); App.openLocation('l1'); }")
        pg.wait_for_timeout(400)
        pg.locator('#modal .loc-gallery-panel > summary').tap()
        pg.locator('#modal button:has-text("Add view")').tap(); pg.wait_for_timeout(400)
        pg.fill("#placeGalleryName", "The docks"); pg.set_input_files("#placeGalleryImage", img)
        pg.locator("#modal .form-actions .primary").tap(); pg.wait_for_timeout(2500)
        lv = pg.evaluate("() => ({ title: document.getElementById('modalTitle').textContent, views: (state.locations[0].gallery || []).map(v => v.name) })")
        check("the DM adds a location view with real taps; it saves and the sheet returns", lv["title"] == "Port Peril" and lv["views"] == ["The docks"], str(lv))

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
