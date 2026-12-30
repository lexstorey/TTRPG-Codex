#!/usr/bin/env python3
"""
tools/v4412-check.py — v44.12 (Alex: "click on the who rolled them people to
see what sesh they got what … we can delete bad entries through it").

  1  each person on Admin's Who rolled them is a button
  2  it opens their sessions, newest first, with their 1s and 20s in each,
     and their earlier totals; someone with none says so
  3  a session row opens that game, and deleting it there takes its counts off
     the person's total
Retargeted in v49.1 to the counting page (144); "session" reads "game" since.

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

ROW = """id => { const row = document.querySelector(`.dc-crew [data-row="${id}"]`);
  return row ? ['twenties', 'ones'].map(k => +row.querySelector(`[data-n=${k}]`).textContent) : null; }"""
LIST = """() => [...document.querySelectorAll('#diceCount .dc-person [data-key]:not([data-key=before])')].map(r => ({
  what: r.querySelector('b').textContent, date: r.querySelector('small').textContent, n: [...r.querySelectorAll('.dc-n')].map(x => +x.textContent) }))"""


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

        btn = pg.locator(f".dc-crew [data-key='{ids['a']}']")
        check("1 a person on Who rolled them is a button", btn.count() == 1 and btn.evaluate("e => e.tagName") == "BUTTON")
        box = btn.bounding_box()
        check("1 it is a full-height tap target", bool(box) and box["height"] >= 44, str(box))
        check("1 their total adds every game and earlier totals", pg.evaluate(ROW, ids["a"]) == [3, 9], str(pg.evaluate(ROW, ids["a"])))

        btn.scroll_into_view_if_needed()
        btn.click()
        pg.wait_for_timeout(400)
        rows = pg.evaluate(LIST)
        check("2 it opens their games under their name", pg.inner_text("#dcTitle") == pg.evaluate("id => App.rosterEntries().find(r => String(r.id) === id).name", ids["a"]), pg.inner_text("#dcTitle"))
        before = pg.inner_text(".dc-person [data-key=before]").split()
        check("2 newest first, with their counts in each (20s, 1s)", [(r["what"], r["n"]) for r in rows] == [("Game 43", [1, 3]), ("Game 41", [0, 2])], str(rows))
        check("2 their earlier totals as Before the ledger", before[:3] == ["Before", "the", "ledger"] and before[-2:] == ["2", "4"], str(before))
        check("2 each game shows its date", rows[0]["date"].startswith("16 Oct"), str(rows[0]))
        check("2 games with nothing split to them are left out", not any(r["n"] == [0, 0] for r in rows))
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4412-person.png"))

        pg.locator("#diceCount .dc-line", has_text="Game 41").click()
        pg.wait_for_timeout(400)
        check("3 a row opens that game", pg.inner_text("#dcTitle") == "Game 41" and pg.inner_text(".dc-date").startswith("16 Oct"), pg.inner_text(".dc-head"))
        pg.click(".dc-date")
        pg.click(".dc-link.is-danger")
        pg.locator("#modal").get_by_role("button", name="Delete").click()
        pg.wait_for_timeout(500)
        check("3 deleting it there goes back to their page, without it", pg.is_visible(".dc-person") and [r["what"] for r in pg.evaluate(LIST)] == ["Game 43"], str(pg.evaluate(LIST)))
        pg.click(".dc-back")
        pg.wait_for_timeout(300)
        check("3 deleting it takes its counts off their total", pg.evaluate(ROW, ids["a"]) == [3, 7], str(pg.evaluate(ROW, ids["a"])))
        check("3 and off the DM's", pg.evaluate(ROW, ids["dm"]) == [1, 2], str(pg.evaluate(ROW, ids["dm"])))

        pg.click(f".dc-crew [data-key='{ids['b']}']")
        pg.wait_for_timeout(400)
        check("2 someone with no counts says so", "No games counted for them yet." in pg.inner_text(".dc-person"))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
