#!/usr/bin/env python3
"""
tools/v4405-check.py — v44.5 (Alex's small fixes, 2026-10-15).

  1  Treasure is its own Codex category, between Organisations and Handouts,
     with its icon, ship gold and plunder and Who holds what; Other keeps
     Gods and Events only; old routes into Other › Treasure land on it
  2  the dice ledger counts nat 1s and nat 20s by who rolled them: the
     session form has a counter per person, the totals are their sum, a
     session from before keeps its totals as "Not split by player", Admin
     lists everyone's totals with the leader marked, and earlier totals add on
  3  Codex portraits are 56px, dense lists too
  4  the category rail keeps its icons when the header condenses

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4405-check.py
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


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  const img = 'assets/img/shackles-map-seed.webp';
  state.npcs = Array.from({ length: 14 }, (_, i) => ({ id: 'n' + i, name: 'Sailor ' + i, job: 'Deckhand', attitude: 'Friendly', imageUrl: img }));
  state.loot = [{ id: 'i1', name: 'Gold idol', rarity: 'rare', type: 'Treasure', qty: 1, price: 50 }];
  state.playerItems = [{ id: 'i2', name: 'Cutlass', owner: App.nonDmRoster()[0].name, type: 'Weapon' }];
  state.gods = [{ id: 'g1', name: 'Besmara', favour: 'Patron' }];
  state.timeEvents = [{ id: 'e1', name: 'Wedding', day: 300 }];
  state.sessions = [{ id: 's1', number: 1, date: '2026-01-01', ones: 3, twenties: 2 }];
  state.diceBacklog = {};
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); App.go('codex'); }"""

RAIL = """() => [...document.querySelectorAll('#screen-codex .codex-type-chips .fchip')].map(c => ({
  label: c.textContent.trim().replace(/\\s+/g, ' '), active: c.classList.contains('active'), icon: !!c.querySelector('.codex-tab-icon svg') }))"""
TITLES = "() => [...document.querySelectorAll('#screen-codex .lrow-list .lrow .lrow-title')].map(x => x.textContent.trim())"


def boot(pg):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(700)
    pg.evaluate(SEED)
    pg.wait_for_timeout(400)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.accept())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:160]))
        boot(pg)

        # 1 — Treasure, its own category.
        rail = pg.evaluate(RAIL)
        labels = [r["label"].rsplit(" ", 1)[0] for r in rail]
        check("Treasure sits between Organisations and Handouts", labels[labels.index("Organisations") + 1:labels.index("Organisations") + 3] == ["Treasure", "Handouts"], json.dumps(labels))
        t = next(r for r in rail if r["label"].startswith("Treasure"))
        o = next(r for r in rail if r["label"].startswith("Other"))
        check("Treasure has an icon and counts only items", t["icon"] and t["label"] == "Treasure 2", json.dumps(t))
        check("Other counts gods and events only", o["label"] == "Other 2", json.dumps(o))
        pg.locator("#screen-codex .codex-type-chips .fchip", has_text="Treasure").click()
        pg.wait_for_timeout(400)
        tre = pg.evaluate("() => ({ coins: !!document.querySelector('#screen-codex .treasure-coins'), who: !!document.querySelector('#screen-codex .codex-inventory-table'), rail: !!document.querySelector('#screen-codex .codex-entry-kind-rail') })")
        check("Treasure shows ship gold and plunder and Who holds what", tre["coins"] and tre["who"] and not tre["rail"], json.dumps(tre))
        check("Treasure lists the items", sorted(pg.evaluate(TITLES)) == ["Cutlass", "Gold idol"], json.dumps(pg.evaluate(TITLES)))
        pg.locator("#codexFilterToggle").click()
        pg.wait_for_timeout(400)
        sheet = pg.evaluate("() => ({ title: document.getElementById('modalTitle')?.textContent || '', show: document.querySelector('.cf-show')?.textContent || '' })")
        check("Treasure's filter sheet is about items", sheet["title"] == "Filter items" and "2 items" in sheet["show"], json.dumps(sheet))
        pg.evaluate("() => Modal.close()")
        pg.wait_for_timeout(200)
        pg.locator("#screen-codex .codex-type-chips .fchip", has_text="Other").click()
        pg.wait_for_timeout(400)
        kinds = pg.evaluate("() => [...document.querySelectorAll('#screen-codex .codex-entry-kind-rail .fchip')].map(c => c.textContent.trim().replace(/\\s+/g, ' '))")
        check("Other's rail is All · Gods · Events", kinds == ["All 2", "Gods 1", "Events 1"], json.dumps(kinds))
        titles = pg.evaluate(TITLES)
        check("Other no longer lists items", "Cutlass" not in titles and "Besmara" in titles, json.dumps(titles))
        routes = pg.evaluate("""async () => { const out = {}; const active = () => document.querySelector('#screen-codex .codex-type-chips .fchip.active')?.textContent.trim().replace(/\\s+/g, ' ');
          App.openCodexTreasure(); await new Promise(r => setTimeout(r, 300)); out.opener = active();
          App.setCodexOverviewType('other'); App.setCodexSubcategory('items'); await new Promise(r => setTimeout(r, 300)); out.subcategory = active();
          App.setCodexOverviewType('playerItem'); await new Promise(r => setTimeout(r, 300)); out.playerItem = active();
          App.go('treasure'); await new Promise(r => setTimeout(r, 300)); out.spoils = active(); return out; }""")
        check("old routes into Other › Treasure land on Treasure", all(v == "Treasure 2" for v in routes.values()), json.dumps(routes))
        pg.evaluate("() => sessionStorage.setItem('shacklesCodexOverviewV1', JSON.stringify({ codexType: 'other', otherMode: 'items' }))")
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(700)
        pg.evaluate(SEED)
        pg.wait_for_timeout(500)
        restored = pg.evaluate("() => document.querySelector('#screen-codex .codex-type-chips .fchip.active')?.textContent.trim().replace(/\\s+/g, ' ')")
        check("a session saved on Other › Treasure reopens on Treasure", restored == "Treasure 2", str(restored))

        # 3 — portraits.
        pg.evaluate("() => App.setCodexOverviewType('npc')")
        pg.wait_for_timeout(500)
        av = pg.evaluate("""() => { const list = document.querySelector('#screen-codex .lrow-list'); const a = list.querySelector('.lrow .avatar').getBoundingClientRect();
          return { dense: list.classList.contains('is-dense'), w: Math.round(a.width), h: Math.round(a.height), row: Math.round(list.querySelector('.lrow').getBoundingClientRect().height) }; }""")
        check("portraits are 56px in a dense list", av == {"dense": True, "w": 56, "h": 56, "row": 72}, json.dumps(av))

        # 4 — icons when condensed.
        pg.mouse.wheel(0, 1200)
        pg.wait_for_timeout(700)
        cond = pg.evaluate("""() => ({ condensed: document.getElementById('screen-codex').classList.contains('codex-condensed'),
          shown: [...document.querySelectorAll('#screen-codex .codex-type-chips .codex-tab-icon')].filter(e => e.getBoundingClientRect().width > 0).length,
          chips: document.querySelectorAll('#screen-codex .codex-type-chips .fchip').length })""")
        check("the condensed rail keeps every icon", cond["condensed"] and cond["shown"] == cond["chips"], json.dumps(cond))
        pg.mouse.wheel(0, -3000)
        pg.wait_for_timeout(400)

        # 2 — dice by player.
        pg.evaluate("() => AppNav.openChannel('table', 'dice')")
        pg.wait_for_timeout(400)
        pg.locator(".tb-col").first.click()
        pg.wait_for_timeout(500)
        form = pg.evaluate("""() => ({ people: [...document.querySelectorAll('.dice-grid-row[data-person]')].map(r => r.dataset.person),
          rest: [document.getElementById('dr1-none')?.value, document.getElementById('dr20-none')?.value],
          totals: [sessOnes.value, sessTwenties.value], readonly: sessOnes.readOnly })""")
        people = [x for x in form["people"] if x]
        check("the session form has a counter per person and a not-split row", len(people) >= 2 and form["people"][-1] == "" and form["rest"] == ["3", "2"], json.dumps(form))
        a, c = people[0], people[1]
        for _ in range(2):
            pg.locator(f"button[onclick=\"DiceRolls.step('dr1-{a}',1)\"]").click()
        pg.locator(f"button[onclick=\"DiceRolls.step('dr20-{c}',1)\"]").click()
        pg.locator("button[onclick=\"DiceRolls.step('dr1-none',-1)\"]").click()
        totals = pg.evaluate("() => [sessOnes.value, sessTwenties.value]")
        check("the totals follow the counters", totals == ["4", "3"] and form["readonly"], json.dumps(totals))
        pg.locator("#modal button", has_text="Save").first.click()
        pg.wait_for_timeout(600)
        sess = pg.evaluate("() => state.sessions.find(s => s.id === 's1')")
        check("the session saves who rolled what", sess["ones"] == 4 and sess["twenties"] == 3 and sess.get("byPlayer") == {a: {"ones": 2, "twenties": 0}, c: {"ones": 0, "twenties": 1}}, json.dumps(sess))
        # v46.4 (table/Dice): Who · 20s · 1s, keyed by person.
        board = pg.evaluate("""() => Object.fromEntries([...document.querySelectorAll('.tb-who .tb-who-row:not(.is-head)')].map(r => [
          (r.getAttribute('onclick') || '').match(/'([^']+)'/)?.[1] || r.querySelector('.tb-who-name').textContent, [...r.querySelectorAll('.tb-n')].map(x => x.textContent)]))""")
        check("the ledger lists each person's 20s and 1s", board.get(a) == ["0", "2"] and board.get(c) == ["1", "0"], json.dumps(board))
        check("the old counts show as not split by player", board.get("Not split by player") == ["2", "2"], json.dumps(board))
        pg.locator(".dice-backlog-btn").click()
        pg.wait_for_timeout(400)
        for _ in range(3):
            pg.locator(f"button[onclick=\"DiceRolls.step('dr1-{c}',1)\"]").click()
        pg.locator("#modal button", has_text="Save").first.click()
        pg.wait_for_timeout(600)
        back = pg.evaluate("() => state.diceBacklog")
        board = pg.evaluate("""() => Object.fromEntries([...document.querySelectorAll('.tb-who .tb-who-row:not(.is-head)')].map(r => [
          (r.getAttribute('onclick') || '').match(/'([^']+)'/)?.[1] || r.querySelector('.tb-who-name').textContent, [...r.querySelectorAll('.tb-n')].map(x => x.textContent)]))""")
        check("earlier totals add to a person's count", back == {c: {"ones": 3, "twenties": 0}} and board.get(c) == ["1", "3"], json.dumps({"back": back, "board": board}))
        undo = pg.evaluate("async () => { await Actions.undoLast(); await new Promise(r => setTimeout(r, 400)); Modal.close?.(); return state.diceBacklog; }")
        check("Undo takes earlier totals back", undo == {}, json.dumps(undo))
        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
