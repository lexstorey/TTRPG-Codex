#!/usr/bin/env python3
"""
tools/v4412-check.py — v44.12 (Alex: "click on the who rolled them people to
see what sesh they got what … we can delete bad entries through it").

  1  each person on Admin's Who rolled them is a button
  2  it opens their sessions, newest first, with their 1s and 20s in each,
     and their earlier totals; someone with none says so
  3  a session row opens that session's form, and deleting it there takes
     its counts off the person's total

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4412-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
OUT = os.environ.get("SHOT_DIR", "")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  const [a, b] = App.nonDmRoster(), dm = App.dmRosterEntry();
  window.__ids = { a: String(a.id), b: String(b.id), dm: String(dm.id), aName: App.displayName(a.name) || a.name, bName: App.displayName(b.name) || b.name };
  state.sessions = [
    { id: 's41', number: 41, date: '2026-09-25', ones: 6, twenties: 13 },
    { id: 's41x', number: 41, date: '2026-10-16', ones: 3, twenties: 1, byPlayer: { [a.id]: { ones: 2, twenties: 0 }, [dm.id]: { ones: 1, twenties: 1 } } },
    { id: 's42', number: 42, date: '2026-10-02', ones: 6, twenties: 11 },
    { id: 's43', number: 43, date: '2026-10-16', ones: 6, twenties: 5, byPlayer: { [a.id]: { ones: 3, twenties: 1 }, [dm.id]: { ones: 2, twenties: 1 } } }
  ];
  state.diceBacklog = { [a.id]: { ones: 4, twenties: 2 } };
  await Actions.commit('Test seed'); AppNav.openChannel('table', 'dice'); }"""

# v46.4 (table/Dice): the row is the button, and 20s come before 1s.
ROW = """id => { const row = document.querySelector(`.tb-who .dice-person-open[onclick*="'${id}'"]`);
  return row ? [...row.querySelectorAll('.tb-n')].map(x => +x.textContent.replace(/\\D+/g, '')) : null; }"""
LIST = """() => [...document.querySelectorAll('#modal .dice-sess-row')].map(r => ({
  what: r.querySelector('.dice-person-name')?.textContent.trim(),
  n: [...r.querySelectorAll('.dice-person-n')].map(x => +x.textContent) }))"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof DiceRolls !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED)
        pg.wait_for_timeout(500)
        ids = pg.evaluate("() => window.__ids")

        btn = pg.locator(f".tb-who .dice-person-open[onclick*=\"'{ids['a']}'\"]")
        check("1 a person on Who rolled them is a button", btn.count() == 1 and btn.evaluate("e => e.tagName") == "BUTTON")
        box = btn.bounding_box()
        check("1 it is a full-height tap target", bool(box) and box["height"] >= 44, str(box))
        check("1 their total adds every session and earlier totals", pg.evaluate(ROW, ids["a"]) == [3, 9], str(pg.evaluate(ROW, ids["a"])))

        btn.scroll_into_view_if_needed()
        btn.click()
        pg.wait_for_timeout(400)
        title = pg.evaluate("() => (document.querySelector('#modalTitle')?.textContent || '').trim()")
        rows = pg.evaluate(LIST)
        check("2 it opens their sessions under their name", title == ids["aName"], title)
        before = pg.evaluate("() => document.querySelector('#modal .tb-before')?.innerText.replace(/\\s+/g, ' ') || ''")
        check("2 newest first, with their counts in each (20s, 1s)", [(r["what"].split(" · ")[0], r["n"]) for r in rows] == [("Session 43", [1, 3]), ("Session 41", [0, 2])], str(rows))
        check("2 their earlier totals as Before the ledger", "Before the ledger" in before and "2 twenties · 4 ones" in before, before)
        check("2 each session shows its date", rows[0]["what"].startswith("Session 43 · 16 October"), str(rows[0]["what"]))
        check("2 sessions with nothing split to them are left out", not any(r["n"] == [0, 0] for r in rows))
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4412-person.png"))

        pg.locator("#modal .dice-sess-row", has_text="Session 41").click()
        pg.wait_for_timeout(400)
        form = pg.evaluate("() => ({ title: (document.querySelector('#modalTitle')?.textContent || '').trim(), date: document.getElementById('sessDate')?.value })")
        check("3 a session row opens that session's form", form == {"title": "Edit Session", "date": "2026-10-16"}, str(form))
        pg.evaluate("async () => { await Actions.deleteSession('s41x'); }")
        pg.wait_for_timeout(400)
        check("3 deleting it takes its counts off their total", pg.evaluate(ROW, ids["a"]) == [3, 7], str(pg.evaluate(ROW, ids["a"])))
        check("3 and off the DM's", pg.evaluate(ROW, ids["dm"]) == [1, 2], str(pg.evaluate(ROW, ids["dm"])))

        pg.locator(f".tb-who .dice-person-open[onclick*=\"'{ids['b']}'\"]").click()
        pg.wait_for_timeout(400)
        check("2 someone with no counts says so", "No nat 1s or nat 20s counted for them yet." in pg.evaluate("() => document.querySelector('#modal')?.innerText || ''"))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
