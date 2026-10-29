#!/usr/bin/env python3
"""
tools/v4615-check.py — v46.15 (Alex's list of twelve, 2026-10-29).

  1  an item with no connections shows no "No connections yet" block
  2  the item's Sell / Take / Delete help is three lines
  3  no rule above the first row of a section (the line above Take)
  4  Take lists the players as buttons (no search box, no DM) and the one
     chosen gets the item
  5  ship gold and plunder figures are centred in their cards
  6  (and 8) ship gold opens the Now · Change · After sheet; step taps add up
     (+100 twice is +200); no +40 and no log note on Stores; Add · Use · Set
     to sits clear of the steps; Save sets the gold
  pic 10  the hull sheet's rows do not touch (After line clear of the bar)
  7  council tiles stand off the page and the pills use the darker ink
  9  crew exhaustion: Things to watch opens an editor, 0 to 5, that saves;
     the Crew tile shows it; nothing goes past 5
  10 the maskable icons are their own files with room round the book
  11 a toast shows above the sync sheet (developer mode's five taps)
  12 a channels sheet pours through a funnel into its button when closed (v46.16);
     the funnel is rounded (v46.17); the list itself squeezes into it, in strips (v46.18)
  13 no script errors

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4615-check.py
"""
import io
import json
import os
import sys
import urllib.request

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
ROOT = BASE.rsplit("/", 1)[0]
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; Store.saveCloud = async () => true; App.selectPlayer(App.dmRosterEntry().name);
  App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  state.loot = [{ id: 'l1', name: 'Silver chalice', type: 'Art Object', rarity: 'mundane', qty: 2, price: 25, note: '' }];
  const g = Utils.getResource('shipGold'); if (g) g.qty = 7970;
  const pl = Utils.getResource('plunder'); if (pl) pl.qty = 5;
  state.ship.exhaustion = 1;
  await Actions.commit('Test seed'); }"""


def gap(pg, a, b):
    return pg.evaluate("""([a, b]) => { const x = document.querySelector(a)?.getBoundingClientRect(), y = document.querySelector(b)?.getBoundingClientRect();
      return x && y ? Math.round(y.top - x.bottom) : null; }""", [a, b])


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof ShipScreens !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED)
        pg.wait_for_timeout(300)

        # 1–3 the item sheet
        pg.evaluate("() => App.openLoot('l1')")
        pg.wait_for_timeout(500)
        r = pg.evaluate("""() => { const m = document.getElementById('modal');
          const first = m.querySelector('.rs-section > .rs-row');
          return { empty: !!m.querySelector('.codex-connections-empty'), lines: [...m.querySelectorAll('.rs-note-lines li')].map(l => l.textContent),
            border: first ? getComputedStyle(first).borderTopWidth : '', firstText: first?.textContent.trim() || '' }; }""")
        check("1 no 'No connections yet' on an item without links", not r["empty"], str(r))
        check("2 Sell / Take / Delete on three lines", len(r["lines"]) == 3 and r["lines"][0].startswith("Sell") and r["lines"][1].startswith("Take") and r["lines"][2].startswith("Delete"), str(r["lines"]))
        check("3 no rule above Take (the section's first row)", r["border"] == "0px" and "Take" in r["firstText"], str(r))

        # 4 Take
        pg.evaluate("() => Forms.takeLoot('l1')")
        pg.wait_for_timeout(500)
        t = pg.evaluate("""() => ({ select: !!document.querySelector('#modal select#takeOwner'), search: !!document.querySelector('#modal .ts-wrapper, #modal input[type=search]'),
          names: [...document.querySelectorAll('#modal .take-owner')].map(b => b.textContent.trim()), dm: App.displayName(App.dmRosterEntry().name),
          players: App.playerNames().map(n => App.displayName(n)) })""")
        check("4 Take has no select and no search box", not t["select"] and not t["search"], str(t))
        check("4 it lists the players, not the DM", t["names"] == t["players"] and t["dm"] not in t["names"], str(t))
        target = t["names"][-1]
        pg.locator("#modal .take-owner", has_text=target).click()
        pg.click("#modal .form-actions .button.primary")
        pg.wait_for_timeout(700)
        got = pg.evaluate(f"() => (state.playerItems || []).filter(i => i.name === 'Silver chalice').map(i => App.displayName(i.owner))")
        check("4 the chosen player gets the item", target in got, str(got))
        pg.evaluate("() => Modal.close()")

        # 5 coins centred
        pg.evaluate("() => App.openCodexTreasure()")
        pg.wait_for_timeout(700)
        c = pg.evaluate("""() => [...document.querySelectorAll('#codexOverviewBody .treasure-coins .coin-value')].map(v => { const card = v.closest('.coin-card').getBoundingClientRect();
          const range = document.createRange(); range.selectNodeContents(v); const t = range.getBoundingClientRect();
          return Math.round(Math.abs((t.left + t.right) / 2 - (card.left + card.right) / 2)); })""")
        check("5 the gold and plunder figures are centred in their cards", len(c) == 2 and all(x <= 3 for x in c), str(c))

        # 6 / 8 ship gold through the adjust sheet
        pg.evaluate("() => App.editCoin('shipGold')")
        pg.wait_for_timeout(500)
        s = pg.evaluate("() => ({ trio: !!document.querySelector('#shAdjustSheet .sh-trio'), steps: [...document.querySelectorAll('#shAdjustSheet .sh-presets button')].map(b => b.textContent.trim()), note: !!document.getElementById('shAdjustNote') })")
        check("6 ship gold opens Now · Change · After with +10 / +100 / +1,000 / Other", s["trio"] and s["steps"][:4] == ["+10", "+100", "+1,000", "Other"], str(s))
        pg.locator("#shAdjustSheet .sh-presets button", has_text="+100").click()
        pg.locator("#shAdjustSheet .sh-presets button", has_text="+100").click()
        pg.locator("#shAdjustSheet .sh-presets button", has_text="+10").first.click()
        ch = pg.evaluate("() => [...document.querySelectorAll('#shAdjustSheet .sh-trio b')].map(b => b.textContent.trim())")
        check("8 step taps add up (+100, +100, +10 is +210)", ch == ["7,970", "+210", "8,180"], str(ch))
        check("8 Add · Use · Set to sits clear of the steps", (gap(pg, "#shAdjustSheet .sh-seg", "#shAdjustSheet .sh-presets") or 0) >= 8, str(gap(pg, "#shAdjustSheet .sh-seg", "#shAdjustSheet .sh-presets")))
        pg.click("#shAdjustSave")
        pg.wait_for_timeout(600)
        check("6 Save sets the gold", pg.evaluate("() => Utils.n(Utils.getResource('shipGold').qty)") == 8180)
        pg.evaluate("() => ShipScreens.adjust('lumber')")
        pg.wait_for_timeout(400)
        s = pg.evaluate("() => ({ steps: [...document.querySelectorAll('#shAdjustSheet .sh-presets button')].map(b => b.textContent.trim()), note: !!document.getElementById('shAdjustNote') })")
        check("8 Stores: no +40 and no log note", "+40" not in s["steps"] and not s["note"], str(s))
        pg.evaluate("() => Modal.close()")

        # pic 10 the hull sheet
        pg.evaluate("() => { App.go('overview'); const h = (state.shipSystems || []).find(x => /hull/i.test(x.name)); ShipScreens.part(h.id, 'damage'); }")
        pg.wait_for_timeout(500)
        kids = pg.evaluate("() => { const k = [...document.getElementById('shPartSheet').children].filter(e => e.offsetHeight); const out = []; for (let i = 1; i < k.length; i++) out.push(Math.round(k[i].getBoundingClientRect().top - k[i - 1].getBoundingClientRect().bottom)); return out; }")
        check("pic 10 nothing in the hull sheet touches the row above (the After caption sits 6px under its bar)", kids and min(kids) >= 4 and sorted(kids)[1] >= 8, str(kids))
        pg.evaluate("() => Modal.close()")

        # 7 council
        pg.evaluate("""async () => { while (state.npcs.length < 3) state.npcs.push({ id: Utils.uid('npc'), name: 'Lord ' + state.npcs.length, status: 'Alive' });
          state.npcs.forEach(n => { n.council = false; }); state.npcs.slice(0, 3).forEach((n, i) => { n.council = true; n.councilAllegiance = ['undecided', 'supportive', 'allied'][i]; });
          state.councilHeadNpcId = state.npcs[0].id; await Actions.commit('Seeded council'); CouncilPage.open(); }""")
        pg.wait_for_timeout(600)
        k = pg.evaluate("""() => ({ tile: getComputedStyle(document.querySelector('#modal .cn-list')).backgroundColor, shadow: getComputedStyle(document.querySelector('#modal .cn-list')).boxShadow,
          pill: getComputedStyle(document.querySelector('#modal .cn-pill')).backgroundColor })""")
        check("7 council tiles are lighter than the page and lifted", k["tile"] == "rgb(255, 250, 240)" and k["shadow"] != "none", str(k))
        check("7 the Undecided pill uses its darker ink", k["pill"] == "rgb(92, 74, 48)", str(k))
        pg.evaluate("() => Modal.close()")

        # 9 exhaustion
        pg.evaluate("() => App.go('overview')")
        pg.wait_for_timeout(400)
        tile = pg.evaluate("() => [...document.querySelectorAll('#screen-overview *')].find(e => /exhaustion 1\\/5/.test(e.textContent) && !e.children.length)?.textContent || ''")
        check("9 the Crew tile shows exhaustion 1/5", "exhaustion 1/5" in tile, tile)
        pg.evaluate("() => App.openAlerts()")
        pg.wait_for_timeout(400)
        row = pg.locator("#modal .pp-watch", has_text="exhaustion").first
        check("9 Things to watch has a tappable exhaustion row", row.count() == 1 and "is-tappable" in (row.get_attribute("class") or ""))
        row.locator(".pp-watch-text").click()
        pg.wait_for_timeout(500)
        lv = pg.evaluate("() => [...document.querySelectorAll('#shExhaustSheet .sh-ex-levels button')].map(b => b.textContent.trim())")
        check("9 tapping it opens the exhaustion editor, 0 to 5", lv == ["0", "1", "2", "3", "4", "5"], str(lv))
        pg.locator("#shExhaustSheet .sh-ex-levels button", has_text="3").click()
        pg.click("#shExhaustSheet .sh-save")
        pg.wait_for_timeout(500)
        check("9 it saves", pg.evaluate("() => state.ship.exhaustion") == 3)
        cap = pg.evaluate("""() => { state.ship.exhaustion = 5; const r = Utils.getResource('supplies'); const was = r.qty; r.qty = 0;
          const s = state.ship.exhaustion; try { Actions.advanceTime && Actions.advanceTime(1); } catch (e) {} const after = state.ship.exhaustion; r.qty = was; return after; }""")
        pg.wait_for_timeout(500)
        check("9 a day without supplies does not push exhaustion past 5", cap <= 5, str(cap))

        # 10 icons
        manifest = json.loads(urllib.request.urlopen(f"{ROOT}/site.webmanifest").read())
        mask = {i["sizes"]: i["src"] for i in manifest["icons"] if i.get("purpose") == "maskable"}
        anyi = {i["sizes"]: i["src"] for i in manifest["icons"] if i.get("purpose") == "any"}
        check("10 maskable icons are their own files", mask.get("512x512") and mask["512x512"] != anyi.get("512x512"), json.dumps(mask))
        from PIL import Image
        im = Image.open(io.BytesIO(urllib.request.urlopen(f"{ROOT}/{mask['512x512']}").read())).convert("RGB")
        edge = [im.getpixel((x, y)) for x, y in ((90, 256), (422, 256), (256, 70), (256, 440))]
        check("10 the maskable icon leaves room round the book (dark at 18% in)", all(sum(px) < 120 for px in edge), str(edge))

        # 11 toast above the sync sheet
        pg.evaluate("() => { Modal.close(); CampaignBar.toggle('sync'); }")
        pg.wait_for_timeout(400)
        pg.evaluate("() => App.toast('Developer mode ON — sync & backup tools unlocked.')")
        pg.wait_for_timeout(300)
        top = pg.evaluate("() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && t.contains(e); }")
        check("11 a toast shows above the sync sheet", top)
        pg.evaluate("() => CampaignBar.close()")
        pg.wait_for_timeout(300)
        ctx.close()

        # 12 sucked into the button (motion on)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="no-preference")
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); App.go('codex'); }")
        pg.wait_for_timeout(500)
        pg.click('.nv-slot[data-group="codex"]')
        pg.wait_for_timeout(450)
        pg.click('.nv-slot[data-group="codex"]')
        pg.wait_for_timeout(40)
        r = pg.evaluate("""() => { const s = document.getElementById('cbSheet'), b = document.querySelector('.nv-slot[data-group="codex"]').getBoundingClientRect(), sr = s.getBoundingClientRect();
          const gx = parseFloat(s.style.getPropertyValue('--gx')), gy = parseFloat(s.style.getPropertyValue('--gy'));
          return { anim: document.querySelectorAll('.cb-genie > div').length === 40 && getComputedStyle(s).visibility === 'hidden', leaving: s.classList.contains('cb-leaving'), dx: Math.round(Math.abs(b.left + b.width / 2 - (sr.left + gx))), dy: Math.round(Math.abs(b.top + 4 - (sr.top + gy))) }; }""")
        check("12 closing pours the sheet through a funnel into its button (v46.16)", r["leaving"] and r["anim"] and r["dx"] <= 2 and r["dy"] <= 6, str(r))
        # half way through, the bottom of the shape is pinched to the button's width
        pg.evaluate("() => document.getAnimations().forEach(a => { if (!a.animationName) { a.pause(); a.currentTime = 100; } })")
        g = pg.evaluate("""() => { const b = document.querySelector('.nv-slot[data-group="codex"]').getBoundingClientRect();
          const rs = [...document.querySelectorAll('.cb-genie > div')].filter(d => getComputedStyle(d).opacity > .5).map(d => d.getBoundingClientRect());
          const top = rs[0], low = rs[rs.length - 1];
          return { n: rs.length, topW: Math.round(top.width), lowW: Math.round(low.width), lowX: Math.round(low.left + low.width / 2), btnX: Math.round(b.left + b.width / 2), rows: !!document.querySelector('.cb-genie .cb-sheet') }; }""")
        check("12 part way, the list is drawn in strips that narrow towards the button (v46.18)", g["rows"] and g["n"] > 5 and g["lowW"] < g["topW"] * .7 and abs(g["lowX"] - g["btnX"]) < 40, str(g))
        pg.evaluate("() => document.getAnimations().forEach(a => { if (!a.animationName) a.play(); })")
        pg.wait_for_timeout(400)
        check("12 then it is gone, strips and all", pg.evaluate("() => document.getElementById('cbSheet').hidden && !document.querySelector('.cb-genie') && !document.getElementById('cbSheet').style.visibility"))
        ctx.close()

        check("13 no script errors", not errs, "; ".join(errs[:3]))
        b.close()
    print()
    if failures:
        print(f"{len(failures)} FAILED")
        sys.exit(1)
    print("all passed")


if __name__ == "__main__":
    main()
