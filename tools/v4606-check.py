#!/usr/bin/env python3
"""
tools/v4606-check.py — v46.6 the council (design/council: board 1, by
allegiance, with Member, Add, Entry and Desktop; Alex's pick, 2026-10-26).

  1  Codex › Organisations leads with the council card: lords, the head, the
     balance (against · undecided · with us)
  2  App.go('council') opens the council page over Organisations (no old
     screen): ‹ Organisations · Council · Add, the balance, the Head of
     Council card, the lords from Allied to Hostile; three or more fold
     into faces with Show, which opens them
  3  a lord's sheet: five allegiances and Head of Council; Save moves them
     and takes the seat from the old head (one head only); Leave the council
     takes them off
  4  Add to the council: find, pick, where they start; Add puts them on the
     council at that allegiance
  5  desktop: five columns Hostile → Allied beside the chosen lord; a drop
     on another column changes their allegiance
  6  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4606-check.py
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
  Store.saveCloud = async () => true; App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  while (state.npcs.length < 9) state.npcs.push({ id: Utils.uid('npc'), name: 'Lord ' + state.npcs.length, status: 'Alive' });
  const names = ['Tessa', 'Arronax', 'Barnabas', 'Merrow', 'Avimar', 'Kerdak', 'Garrow', 'Nobody', 'Sandara'];
  const L = ['allied', 'allied', 'supportive', 'supportive', 'supportive', 'opposed', 'hostile'];
  state.npcs.forEach(n => { n.council = false; n.secret = false; });
  state.npcs.slice(0, 9).forEach((n, i) => { n.name = names[i]; if (i < 7) { n.council = true; n.pirateLord = true; n.councilAllegiance = L[i]; } });
  state.councilHeadNpcId = state.npcs[5].id;
  await Actions.commit('Seeded council');
  return state.npcs.slice(0, 9).map(n => n.id); }"""

PAGE = """() => ({ head: [...document.querySelectorAll('#modal .cn-page-head > *')].map(e => e.textContent.trim()),
  balance: document.querySelector('#modal .cn-balance .cn-balance-line')?.innerText.replace(/\\s+/g, ' ').trim() || '',
  headCard: document.querySelector('#modal .cn-headcard b')?.textContent || '',
  groups: [...document.querySelectorAll('#modal .cn-group')].map(g => [g.dataset.level, g.querySelectorAll('.cn-row').length, !!g.querySelector('.cn-fold')]) })"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof CouncilPage !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        ids = pg.evaluate(SEED); pg.wait_for_timeout(300)

        # 1
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('org'); }"); pg.wait_for_timeout(800)
        c = pg.evaluate("() => { const c = document.querySelector('#screen-codex .cn-card'); return c ? { text: c.querySelector('.cn-card-text').innerText.replace(/\\s+/g, ' '), line: c.querySelector('.cn-balance-line').innerText.replace(/\\s+/g, ' '), bar: c.querySelectorAll('.cn-bar span').length, old: document.querySelectorAll('#screen-codex .codex-council-row:not(.cn-card)').length } : null; }")
        check("1 the council card leads Organisations", bool(c) and "7 Pirate Lords" in c["text"] and "head: Kerdak" in c["text"] and c["old"] == 0, json.dumps(c))
        check("1 the balance: 2 against · 0 undecided · 5 with us", bool(c) and c["line"] == "2 against 0 undecided 5 with us" and c["bar"] == 4, json.dumps(c))

        # 2
        pg.click("#screen-codex .cn-card"); pg.wait_for_timeout(500)
        pp = pg.evaluate(PAGE)
        check("2 the page: ‹ Organisations · Council · Add", pp["head"] == ["‹ Organisations", "Council", "Add"], json.dumps(pp["head"]))
        check("2 the Head of Council card", pp["headCard"] == "Kerdak", pp["headCard"])
        check("2 Allied to Hostile; three or more fold", pp["groups"] == [["allied", 2, False], ["supportive", 0, True], ["opposed", 1, False], ["hostile", 1, False]], json.dumps(pp["groups"]))
        pg.click("#modal .cn-group[data-level='supportive'] .cn-fold"); pg.wait_for_timeout(300)
        check("2 Show opens the folded lords", pg.evaluate("() => document.querySelectorAll('#modal .cn-group[data-level=\"supportive\"] .cn-row').length") == 3)
        pg.evaluate("() => { Modal.close(); App.go('council'); }"); pg.wait_for_timeout(600)
        check("2 App.go('council') opens it over Organisations", pg.evaluate("() => [activeScreen, App.currentCodexType(), !!document.querySelector('#modal .cn-page')]") == ["codex", "org", True])

        # 3
        pg.click(f"#modal .cn-row[onclick*=\"'{ids[0]}'\"]"); pg.wait_for_timeout(400)
        m = pg.evaluate("() => ({ segs: [...document.querySelectorAll('#modal .cn-seg')].map(s => s.textContent.trim()), on: document.querySelector('#modal .cn-seg.is-on')?.textContent.trim(), head: document.getElementById('councilMemberHead')?.checked })")
        check("3 a lord's sheet: five allegiances, theirs chosen, not head", m == {"segs": ["Hostile", "Opposed", "Undecided", "Supportive", "Allied"], "on": "Allied", "head": False}, json.dumps(m))
        pg.click("#modal .cn-seg:has-text('Undecided')"); pg.click("#modal .cn-switch-row"); pg.wait_for_timeout(100)
        pg.click("#modal .cn-btn:has-text('Save')"); pg.wait_for_timeout(600)
        s = pg.evaluate(f"() => {{ const n = state.npcs.find(x => x.id === '{ids[0]}'); return [n.councilAllegiance, state.councilHeadNpcId === n.id, !!document.querySelector('#modal .cn-page')]; }}")
        check("3 Save moves them and gives them the seat; the page comes back", s == ["undecided", True, True], json.dumps(s))
        check("3 one head only", pg.evaluate("() => document.querySelectorAll('#modal .cn-headcard').length") == 1 and pg.evaluate("() => document.querySelector('#modal .cn-headcard b').textContent") == "Tessa")
        pg.click(f"#modal .cn-row[onclick*=\"'{ids[6]}'\"]"); pg.wait_for_timeout(400)
        pg.click("#modal .cn-btn:has-text('Leave the council')"); pg.wait_for_timeout(600)
        check("3 Leave the council takes them off", pg.evaluate(f"() => state.npcs.find(x => x.id === '{ids[6]}').council") is False)

        # 4
        pg.evaluate("() => CouncilPage.add()"); pg.wait_for_timeout(400)
        pg.fill("#modal .cn-find input", "sandara"); pg.wait_for_timeout(150)
        vis = pg.evaluate("() => [...document.querySelectorAll('#modal .cn-pick')].filter(b => !b.hidden).map(b => b.querySelector('b').textContent.trim())")
        check("4 find narrows the people", vis == ["Sandara"], json.dumps(vis))
        pg.click("#modal .cn-pick:not([hidden])"); pg.click("#modal .cn-add .cn-seg:has-text('Supportive')"); pg.wait_for_timeout(100)
        btn = pg.evaluate("() => document.getElementById('cnAddBtn').textContent")
        pg.click("#cnAddBtn"); pg.wait_for_timeout(600)
        a = pg.evaluate(f"() => {{ const n = state.npcs.find(x => x.id === '{ids[8]}'); return [n.council, n.councilAllegiance, n.pirateLord]; }}")
        check("4 Add Sandara puts her on at Supportive", btn == "Add Sandara" and a == [True, "supportive", True], json.dumps([btn, a]))

        # 5
        pg.evaluate("() => Modal.close()")
        pg.set_viewport_size({"width": 1280, "height": 800}); pg.wait_for_timeout(300)
        pg.evaluate("() => App.go('council')"); pg.wait_for_timeout(600)
        d = pg.evaluate("() => ({ cols: [...document.querySelectorAll('#modal .cn-col-head')].map(e => e.textContent.split(' ·')[0]), side: document.querySelector('#modal .cn-side .cn-member-name')?.textContent })")
        check("5 five columns Hostile → Allied beside the chosen lord (the head)", d == {"cols": ["Hostile", "Opposed", "Undecided", "Supportive", "Allied"], "side": "Tessa"}, json.dumps(d))
        pg.evaluate(f"() => CouncilPage.drop({{ preventDefault() {{}}, dataTransfer: {{ getData: () => '{ids[1]}' }} }}, 'hostile')"); pg.wait_for_timeout(600)
        dr = pg.evaluate(f"() => [state.npcs.find(x => x.id === '{ids[1]}').councilAllegiance, [...document.querySelectorAll('#modal .cn-col[data-level=\"hostile\"] .cn-chip')].map(c => c.textContent.trim())]")
        check("5 a drop on another column moves the lord", dr == ["hostile", ["Arronax"]], json.dumps(dr))

        check("6 no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
