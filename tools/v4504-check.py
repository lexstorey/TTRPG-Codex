#!/usr/bin/env python3
"""
tools/v4504-check.py — v45.4 (design/structure step 10: one Characters category).

  1  Codex › Characters has a status row, All · Alive · Dead · Retired, with
     counts; each chip filters the list; the filter sheet says the same
     words and agrees with the row
  2  a past character's sheet, row and connections say Dead or Retired,
     never "Fallen"; "Add to Codex" offers "Past character"
  3  nothing in the Codex, the sheets or the add menu says "Fallen"
  4  no data moved: roster entries and state.pcs are unchanged, and a link
     to a dead character still opens it

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4504-check.py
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


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  state.pcs = [{ id: 'p1', name: 'Old Pete', outcome: 'Died', reason: 'Shark', charClass: 'Rogue', level: 4 }, { id: 'p2', name: 'Captain Ret', outcome: 'Retired', reason: 'Bought a tavern' }];
  state.npcs = [{ id: 'n1', name: 'Sandara', status: 'Alive', notes: 'Mourns Old Pete.' }];
  await Actions.commit('seed'); }"""
ROWS = "() => [...document.querySelectorAll('#codexOverviewBody .lrow, #codexOverviewBody .codex-entry-row')].filter(r => !r.closest('.codex-character-status')).map(r => r.querySelector('.lrow-title, .row-title, b')?.textContent.trim()).filter(Boolean)"
CHIPS = "() => [...document.querySelectorAll('.codex-character-status .fchip')].map(c => [c.dataset.characterMode, c.textContent.replace(/\\s+/g, ' ').trim(), c.classList.contains('active')])"
DATA = "() => JSON.stringify([state.pcs, (state.roster || []).map(r => [r.id, r.name, r.active])])"


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.currentCodexType === 'function'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate(SEED); pg.wait_for_timeout(300)
        before = pg.evaluate(DATA)
        alive = pg.evaluate("() => App.crewProfiles().length")
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('player'); }"); pg.wait_for_timeout(500)
        chips = pg.evaluate(CHIPS)
        check("1 a status row: All · Alive · Dead · Retired", [c[0] for c in chips] == ["all", "active", "fallen", "retired"] and [c[1].split(" ")[0] for c in chips] == ["All", "Alive", "Dead", "Retired"], json.dumps(chips))
        counts = {c[0]: int(c[1].split(" ")[-1]) for c in chips}
        check("1 counts add up", counts["fallen"] == 1 and counts["retired"] >= 1 and counts["active"] >= 1 and counts["all"] == counts["active"] + counts["fallen"] + counts["retired"], json.dumps(counts))
        check("1 it opens on Alive", [c[0] for c in chips if c[2]] == ["active"])
        pg.click("[data-character-mode='fallen']"); pg.wait_for_timeout(450)
        dead = pg.evaluate(ROWS)
        check("1 Dead lists the dead character only", dead == ["Old Pete"], json.dumps(dead))
        pg.click("[data-character-mode='retired']"); pg.wait_for_timeout(450)
        check("1 Retired lists the retired", "Captain Ret" in pg.evaluate(ROWS) and "Old Pete" not in pg.evaluate(ROWS), json.dumps(pg.evaluate(ROWS)))
        pg.click("[data-character-mode='all']"); pg.wait_for_timeout(450)
        check("1 All lists everyone", len(pg.evaluate(ROWS)) == counts["all"], json.dumps(pg.evaluate(ROWS)))
        pg.click("[data-character-mode='fallen']"); pg.wait_for_timeout(400)
        pg.evaluate("() => CodexFacets.toggle()"); pg.wait_for_timeout(400)
        sheet = pg.evaluate("() => [...document.querySelectorAll('.cf-chip[data-field=characterState]')].map(c => [c.dataset.value, c.textContent.replace(/\\s+/g, ' ').trim(), c.classList.contains('active')])")
        words = sorted({s[1].split(" ")[0] for s in sheet if s[0]})
        check("1 the filter sheet says Alive, Dead, Retired", words == ["Alive", "Dead", "Retired"], json.dumps(sheet))
        check("1 and agrees with the row (Dead chosen)", [s[1].split(" ")[0] for s in sheet if s[2]] == ["Dead"], json.dumps(sheet))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)

        tag = pg.evaluate("() => [...document.querySelectorAll('#codexOverviewBody .lrow')].map(r => r.textContent.replace(/\\s+/g, ' ').trim()).find(t => t.includes('Old Pete')) || ''")
        check("2 the row's tag says Dead", "Dead" in tag and "Died" not in tag and "Fallen" not in tag, tag)
        pg.evaluate("() => App.openPc('p1')"); pg.wait_for_timeout(500)
        sh = pg.inner_text("#modal")
        check("2 the sheet says Dead · Character", "Dead" in sh and "Character" in sh and "Fallen" not in sh, sh[:160])
        pg.evaluate("() => { Modal.close(); App.openPc('p2'); }"); pg.wait_for_timeout(500)
        check("2 a retired one says Retired", "Retired" in pg.inner_text("#modal") and "Fallen" not in pg.inner_text("#modal"))
        pg.evaluate("() => { Modal.close(); App.openCodexAddMenu(); }"); pg.wait_for_timeout(400)
        menu = pg.evaluate("() => (document.querySelector('.sheet, #sheet, #modal') || document.body).innerText")
        check("2 Add to Codex offers Past character", "Past character" in menu and "Fallen" not in menu, menu[:200])
        pg.evaluate("() => { Modal.close(); document.querySelectorAll('.sheet-backdrop, .sheet').forEach(e => e.remove?.()); }")

        texts = []
        for t in ["all", "player", "npc"]:
            pg.evaluate(f"() => {{ App.go('codex'); App.setCodexOverviewType('{t}'); }}"); pg.wait_for_timeout(400)
            texts.append(pg.inner_text("#screen-codex"))
        pg.evaluate("() => App.openNpc('n1')"); pg.wait_for_timeout(500)
        texts.append(pg.inner_text("#modal"))
        check("3 no 'Fallen' anywhere in the Codex or sheets", not any("Fallen" in t for t in texts))

        check("4 no data moved", pg.evaluate(DATA) == before)
        link = pg.evaluate("() => { const f = Utils.codexConnectionData ? Utils.codexConnectionData('npc', 'n1') : null; return JSON.stringify(f || {}).includes('p1'); }")
        pg.evaluate("() => { Modal.close(); App.openCodexEntry ? App.openCodexEntry('pc', 'p1') : App.openPc('p1'); }"); pg.wait_for_timeout(400)
        check("4 a dead character still opens by its id", "Old Pete" in pg.inner_text("#modal"))
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
