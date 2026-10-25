#!/usr/bin/env python3
"""
tools/v4264-check.py — v42.64.  One editor, one button vocabulary
(design/codex-entries/Edit-buttons.html)

For every Codex editor (NPC, quest, place, ship, organisation, god, ship item,
item, handout, event, chart, past character (v45.4: "Edit character"), character):
  · the six-section skeleton, with Cancel · title · Save in the header
  · a sentence-case title ("Edit quest", "Edit chart")
  · the footer holds only Save (and Save & add another where it applies)
  · no filled buttons inside the form: in-form actions are quiet (no fill)
  · Delete never appears — except events and charts, which have no sheet and
    keep exactly one, as the form's last row
  · one Save colour: header and footer match
Plus: Save & add another reopens a blank form for a god (it saved and stopped
before), and Undo/Redo are labelled icon buttons.

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4264-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


EDITORS = [
    ("NPC", "Forms.npc('n1')", "Edit NPC", True),
    ("quest", "Forms.quest('q1')", "Edit quest", True),
    ("place", "Forms.location('l1')", "Edit place", True),
    ("ship", "Forms.ship('s1')", "Edit ship", True),
    ("organisation", "Forms.org('o1')", "Edit organisation", True),
    ("god", "Forms.god('g1')", "Edit god", True),
    ("ship item", "Forms.loot('lt1')", "Edit ship item", True),
    ("item", "Forms.playerItem('pi1')", "Edit item", True),
    ("handout", "Forms.handout('h1')", "Edit handout", True),
    ("event", "Forms.timeEvent('e1')", "Edit event", False),
    ("chart", "Forms.map('m1')", "Edit chart", False),
    ("past character", "Forms.pc('pc1')", "Edit character", False),  # v45.4: Fallen PCs became Characters
    ("character", "Forms.rosterMember(App.rosterEntries().find(r => r.role !== 'dm').id)", None, False),
]

MEASURE = """() => { const m = document.getElementById('modal'); const vis = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length) && !e.closest('details:not([open]) > :not(summary)');
  const body = m.querySelector('.editor-body') || m.querySelector('[data-modal-body]');
  const inForm = [...body.querySelectorAll('button')].filter(vis).filter(b => !b.closest('.form-actions') && !b.closest('.ed-section-head') && !b.closest('.ed-photo-strip') && !b.closest('.codex-create[open]') && !b.closest('.secret-access-panel') && !b.closest('[role=tablist], .seg, .segmented, .date-mode-toggle'));
  const filled = inForm.filter(b => { const c = getComputedStyle(b).backgroundColor; const a = c.match(/rgba?\\(([^)]+)\\)/)[1].split(',').map(Number); return (a[3] ?? 1) > 0.2 && !b.classList.contains('ed-section-head') && !/date|day/i.test(b.textContent) && !/levels/i.test(b.textContent); }).map(b => b.textContent.trim());
  const save = s => { const e = m.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; };
  return { editor: m.classList.contains('codex-editor'), title: document.getElementById('modalTitle').textContent.trim(),
    sections: m.querySelectorAll('.ed-section').length,
    head: [...m.querySelectorAll('.modal-head button')].filter(vis).map(b => b.textContent.trim()),
    footer: [...m.querySelectorAll('.form-actions.ed-footer button')].filter(vis).map(b => b.textContent.trim()),
    deletes: [...m.querySelectorAll('button')].filter(vis).filter(b => /^delete/i.test(b.textContent.trim())).map(b => [b.textContent.trim(), !!b.closest('.ed-delete-row'), !!b.closest('.form-actions')]),
    filled, headSave: save('.modal-head .editor-save'), footSave: save('.ed-footer .primary'),
    undo: [...m.querySelectorAll('.rich-tool-icon')].map(b => b.getAttribute('aria-label')) }; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.npcs = [{ id:'n1', name:'Mama Dung', status:'Alive' }]; state.quests = [{ id:'q1', title:'Some Good Head', status:'Active' }];
          state.locations = [{ id:'l1', name:'Port Peril' }]; state.ships = [{ id:'s1', name:'Wormwood', status:'Active' }];
          state.orgs = [{ id:'o1', name:'Crown' }]; state.gods = [{ id:'g1', name:'Besmara', domains:['Luck'] }];
          state.loot = [{ id:'lt1', name:'Idol', qty:1 }]; state.playerItems = [{ id:'pi1', name:'Cutlass', qty:1, owner: App.playerNames()[0] }];
          state.handouts = [{ id:'h1', name:'Map scrap' }]; state.timeEvents = [{ id:'e1', name:'Festival', day:30 }];
          state.maps = [{ id:'m1', name:'Shackles', chartType:'world', imageUrl: png, pins: [] }]; state.pcs = [{ id:'pc1', name:'Old Tom', outcome:'Died' }];
          Utils.invalidateDerivedCaches?.(); App.go('codex'); }""")
        ver = pg.evaluate("APP_VERSION")
        check("version is v42.64 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 64), ver)

        for label, form, title, another in EDITORS:
            print(f"\n{label}")
            pg.evaluate("() => Modal.close()"); pg.wait_for_timeout(150)
            pg.evaluate(f"() => {form}"); pg.wait_for_timeout(500)
            r = pg.evaluate(MEASURE)
            check("skeleton editor with sections", r["editor"] and r["sections"] >= 3, f"{r['sections']} sections")
            check("header: Cancel · Save", r["head"] == ["Cancel", "Save"], str(r["head"]))
            if title:
                check(f"title reads “{title}”", r["title"] == title, r["title"])
            want = ["Save", "Save & add another"] if another else ["Save"]
            check(f"footer: {' · '.join(want)}", r["footer"] == want, str(r["footer"]))
            if label in ("event", "chart"):
                check(f"one Delete, as the last row of the form", r["deletes"] == [[f"Delete {label}", True, False]], str(r["deletes"]))
            else:
                check("no Delete in the editor", not r["deletes"], str(r["deletes"]))
            check("no filled buttons inside the form", not r["filled"], str(r["filled"]))
            check("header and footer Save are one colour", r["headSave"] == r["footSave"], f"{r['headSave']} / {r['footSave']}")
            if label == "quest":
                check("Undo and Redo are labelled icon buttons", r["undo"][:2] == ["Undo", "Redo"], str(r["undo"]))

        print("\nSave & add another, for a type registered late (god)")
        pg.evaluate("() => { Modal.close(); Forms.god(); }"); pg.wait_for_timeout(400)
        pg.fill("#godName", "Gozreh")
        pg.locator("#modal .ed-footer [data-ed-another]").click(); pg.wait_for_timeout(1500)
        after = pg.evaluate("() => ({ saved: state.gods.some(g => g.name === 'Gozreh'), title: document.querySelector('#modal.open #modalTitle, #modal:not([hidden]) #modalTitle')?.textContent || '', name: document.getElementById('godName')?.value ?? null })")
        check("it saves and opens a blank Add god", after["saved"] and after["title"] == "Add god" and after["name"] == "", str(after))

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
