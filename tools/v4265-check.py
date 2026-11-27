#!/usr/bin/env python3
"""
tools/v4265-check.py — v42.65.  The Codex All page and story threads
(design/codex-tabs/All.html, Thread.html)

  · All opens on story threads, as cards: place, counts as icons, the first
    two quests with status, faces of the people in them; every thread (v43.0
    removed the five-then-See-all cut)
  · Failed and Completed quests are not part of a thread
  · a thread's people are its givers and the characters its quests link —
    not every living NPC at the place; everyone else is "Also at …"
  · threads rank by their quests, not by the size of the town
  · Recently viewed is one strip of chips ("Jump back in")
  · Recently edited says when and by whom; the health check is one row
  · the thread page: name once with Back, chips, quest rows that have the
    row redesign, two face piles, Open <place> and Add quest here (which
    opens a quest already set to the place)
  (v46.31 retargeted to board A and the redrawn thread page: thread rows read
  "N quests · names", Recently changed reads "<who> edited <name>", the thread
  page lists people and ships as rows, four then See all N.)

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4265-check.py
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


SEED = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  const now = new Date().toISOString();
  // Port Peril: a big town (12 residents) with ONE live quest. Quent: three live quests, few people.
  state.locations = ['Port Peril', 'Quent', 'Bloodcove', 'Drenchport', 'Ollo', 'Tidewater Rock', 'Rickety'].map((n, i) => ({ id: 'l' + i, name: n }));
  state.npcs = [...Array(12)].map((_, i) => ({ id: 'r' + i, name: 'Resident ' + i, status: 'Alive', location: 'Port Peril' }))
    .concat([{ id: 'g1', name: 'Mama Dung', status: 'Alive', location: 'Quent', updatedAt: now, updatedDay: 20, updatedBy: 'Dave' },
             { id: 'g2', name: 'Tessa Fairwind', status: 'Alive', location: 'Elsewhere' },
             { id: 'g3', name: 'Kerdak Bonefist', status: 'Alive', location: 'Quent' }]);
  state.ships = [{ id: 's1', name: 'Wormwood', status: 'Active', homePort: 'Port Peril' }];
  state.quests = [
    { id: 'q1', title: 'Port job', status: 'Active', location: 'Port Peril' },
    { id: 'q2', title: 'Failed at Port', status: 'Failed', location: 'Port Peril' },
    { id: 'q3', title: 'Done at Port', status: 'Completed', location: 'Port Peril' },
    { id: 'q4', title: 'Quent one', status: 'Active', location: 'Quent', giver: 'Mama Dung' },
    { id: 'q5', title: 'Quent two', status: 'Rumour', location: 'Quent', giverRef: { type: 'npc', id: 'g2' } },
    { id: 'q6', title: 'Quent three', status: 'Lead', location: 'Quent', notes: 'Ask [[codex:npc:g3]] first.' },
    ...['Bloodcove', 'Drenchport', 'Ollo', 'Tidewater Rock', 'Rickety'].map((n, i) => ({ id: 'x' + i, title: 'Job at ' + n, status: 'Active', location: n }))
  ];
  Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('all'); window.scrollTo(0, 0); }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED); pg.wait_for_timeout(500)
        pg.evaluate("() => { App.openNpc('g1'); Modal.close(); App.refreshCodexOverviewBody(); }"); pg.wait_for_timeout(400)
        ver = pg.evaluate("APP_VERSION")
        check("version is v42.65 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 65), ver)

        print("\nThe All page")
        # v46.31: All is board A of "Codex › All" (129): headings are .ch-head h2, thread rows
        # are .ch-row with "N quests · names", Recently changed reads "<who> edited <name>".
        home = pg.evaluate("""() => ({ sections: [...document.querySelectorAll('#codexOverviewBody .ch-section > .ch-head h2')].map(h => h.textContent.trim()),
          cards: [...document.querySelectorAll('.codex-thread-card')].map(c => ({ name: c.querySelector('.ctc-name').textContent, label: c.getAttribute('aria-label'),
            sub: c.querySelector('.ch-text small')?.textContent.trim(), faces: c.querySelectorAll('.ctc-face').length })),
          seeAll: document.querySelector('.codex-see-all')?.textContent.trim(),
          jump: [...document.querySelectorAll('.codex-jump-chip')].map(c => c.textContent.trim()),
          edited: [...document.querySelectorAll('.ch-changed .ch-row')].map(r => [r.querySelector('.ch-text b').textContent, r.querySelector('.ch-text small').textContent].join(' / ')),
          health: document.querySelector('.ch-health .ch-text b')?.textContent.trim(), oldHealth: !!document.querySelector('.codex-health-summary') })""")
        check("threads, Open quests (desktop only), Coming up, Recently changed", home["sections"] == ["Story threads", "Open quests", "Coming up", "Recently changed"], str(home["sections"]))
        names = [c["name"] for c in home["cards"]]
        check("every thread shows, no See all (v43.0)", len(names) == 7 and home["seeAll"] is None, str([names, home["seeAll"]]))
        check("Quent (3 quests) outranks Port Peril (1 quest, 12 residents)", names[:1] == ["Quent"] and "Port Peril" in names and names.index("Port Peril") > 0, str(names))
        quent = home["cards"][0]
        check("a thread row: its quests in words and the faces of the people in it",
              quent["sub"] == "3 quests · Quent one, Quent two, Quent three" and quent["faces"] == 3, str(quent))
        check("  its label says it in words, quests included", quent["label"] == "Quent: 3 quests · Quent one, Quent two, Quent three", str(quent["label"]))
        port = next(c for c in home["cards"] if c["name"] == "Port Peril")
        check("Failed and Completed quests are not in the thread", port["label"] == "Port Peril: 1 quest · Port job", str(port))
        check("Recently viewed is a strip of chips: Jump back in", home["jump"] == ["NPCMama Dung"], str(home["jump"]))
        check("Recently changed says who edited what", any(e.startswith("Dave edited ") and " / NPC · " in e for e in home["edited"]), str(home["edited"]))
        check("the health check is one row", home["health"] and home["health"].startswith("Codex health ·") and not home["oldHealth"], str(home["health"]))

        print("\nA thread")
        pg.evaluate("() => [...document.querySelectorAll('.codex-thread-card')].find(c => c.querySelector('.ctc-name').textContent === 'Port Peril').click()"); pg.wait_for_timeout(700)
        # v46.31: the thread page is redrawn (129): ‹ Codex, the title block, sections of rows.
        t = pg.evaluate("""() => ({ title: document.querySelector('.ctp-title h2')?.textContent, back: document.querySelector('.ctp-back')?.textContent.trim(),
          oldBar: !!document.querySelector('.codex-subview-back, .codex-thread-detail-hero'),
          labels: [...document.querySelectorAll('.ctp-label')].map(l => l.textContent), quests: [...document.querySelectorAll('.ctp-section:first-of-type .lrow-title')].map(x => x.textContent),
          revised: document.querySelectorAll('.codex-thread-page .lrow[data-row-revised]').length, rows: document.querySelectorAll('.codex-thread-page .lrow').length,
          here: [...document.querySelectorAll('.ctp-section')].find(s => /^Also at/.test(s.querySelector('.ctp-label')?.textContent || ''))?.querySelectorAll('.lrow').length,
          more: document.querySelector('.ctp-more')?.textContent.trim(),
          ships: [...document.querySelectorAll('.ctp-section')].find(s => s.querySelector('.ctp-label')?.textContent === 'Ships based here')?.querySelector('.lrow-title')?.textContent,
          actions: [...document.querySelectorAll('.ctp-actions .button')].map(x => x.textContent.trim()), add: document.querySelector('.ctp-section .ch-link')?.textContent.trim(),
          titleColour: getComputedStyle(document.querySelector('.ctp-title h2')).color })""")
        check("name once, with ‹ Codex; no teal bar or dark hero", t["title"] == "Port Peril" and t["back"] == "‹ Codex" and not t["oldBar"], str(t))
        check("  quests: only the live one", t["quests"] == ["Port job"], str(t["quests"]))
        check("  its rows have the row redesign", t["rows"] and t["revised"] == t["rows"], f"{t['revised']} of {t['rows']}")
        check("  residents are 'Also at Port Peril' (four, then See all 12), ships listed", t["labels"] == ["Quests", "Also at Port Peril", "Ships based here"] and t["here"] == 4 and t["more"] == "See all 12" and t["ships"] == "Wormwood", str(t))
        check("  heading is readable gold on the dark ground", t["titleColour"] == "rgb(232, 192, 105)", t["titleColour"])
        check("  actions: Open Port Peril, and Add a quest by Quests", t["actions"] == ["Open Port Peril"] and t["add"] == "Add a quest", str(t))
        pg.click(".ctp-more"); pg.wait_for_timeout(500)
        check("See all opens the people as rows", pg.evaluate("() => document.getElementById('modalTitle').textContent === 'Also at Port Peril' && document.querySelectorAll('#modal .lrow').length === 12"))
        pg.evaluate("() => Modal.close()"); pg.wait_for_timeout(200)
        pg.click(".ctp-section .ch-link"); pg.wait_for_timeout(700)
        loc = pg.evaluate("() => ({ title: document.getElementById('modalTitle').textContent, loc: document.getElementById('qLocation')?.value })")
        check("Add a quest opens Add quest set to Port Peril", loc["title"].lower() == "add quest" and loc["loc"] == "Port Peril", str(loc))
        pg.evaluate("() => Modal.close()"); pg.wait_for_timeout(200)

        print("\nPeople in a thread")
        pg.evaluate("() => App.openCodexStoryThread(encodeURIComponent('Quent'))"); pg.wait_for_timeout(600)
        people = pg.evaluate("() => [...[...document.querySelectorAll('.ctp-section')].find(s => s.querySelector('.ctp-label')?.textContent === 'In these quests')?.querySelectorAll('.lrow-title') || []].map(x => x.textContent)")
        check("givers (by name and by link) and a character the notes link", people and all(n in people for n in ["Mama Dung", "Tessa Fairwind"]) and len(people) == 3, str(people))
        pg.click(".ctp-back"); pg.wait_for_timeout(500)
        check("‹ Codex returns to All", pg.evaluate("() => !!document.querySelector('.codex-thread-card') && !document.querySelector('.codex-thread-page')"))

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
