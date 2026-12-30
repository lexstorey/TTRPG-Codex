#!/usr/bin/env python3
"""
tools/v4826-check.py — v48.26: a game is offered the right number.

Alex: "surely there's a way". The app offered one more than the highest
number, so a game nobody logged put every later one out by one.

  1  a night nobody logged is counted, from the game dates
  2  that night, logged late, gets its own number, and the next one is right
  3  the game itself is offered the same number after midnight as before it
  4  the number follows the date until someone types their own
  5  an existing game keeps its number whatever its date is changed to
  6  no dates, no games, or a date before the first game: as it was before
  7  a count of two or three digits is seen whole (12 used to read as 1)

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4826-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
OUT = os.environ.get("SHOT_DIR", "")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)) if detail != '' and not ok else ''}")
    if not ok:
        failures.append(name)


# Game 5 on 4 December is the last one logged. 11 December was played and never
# logged; 8 and 22 January are planned (7pm in Sydney).
SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  state.sessions = [
    { id: 's5', number: 5, date: '2026-12-04', ones: 5, twenties: 5 },
    { id: 's3', number: 3, date: '2026-10-30', ones: 1, twenties: 2 },
    { id: 's4', number: 4, date: '2026-11-20', ones: 3, twenties: 1 }
  ];
  state.gameDates = ['2026-11-20', '2026-12-04', '2026-12-11', '2027-01-08', '2027-01-22'].map((d, i) => ({ id: 'g' + i, iso: d + 'T08:00:00.000Z' }));
  await Actions.commit('Test seed'); AppNav.openChannel('table', 'dice'); }"""

# v49.1 retargeted: the number and date are the counting page's own sheet (144).
FORM = "() => ({ n: document.getElementById('dcNumber')?.value, d: document.getElementById('dcDate')?.value })"


def at(browser, when, width=390):
    ctx = browser.new_context(viewport={"width": width, "height": 844}, timezone_id="Australia/Sydney")
    pg = ctx.new_page()
    pg.clock.set_fixed_time(when)
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof DiceRolls !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(600)
    pg.evaluate(SEED)
    pg.wait_for_timeout(500)
    return ctx, pg, errors


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()

        # the evening of 8 January, through the real button
        ctx, pg, errors = at(b, "2027-01-08T11:30:00Z")
        pg.click(".dc-offer")
        pg.click(".dc-date")
        pg.wait_for_timeout(300)
        f = pg.evaluate(FORM)
        check("1 the 8 January game is offered 7: 11 December was game 6", f == {"n": "7", "d": "2027-01-08"}, f)
        if OUT:
            pg.screenshot(path=os.path.join(OUT, "v4826-form.png"))

        pg.keyboard.press("Escape")
        pg.click('#diceCount .dc-who')
        cut = pg.evaluate("""() => { const el = document.querySelector('#dc-twenties'), was = el.value, out = {};
          for (const v of ['7', '12', '104']) { el.value = v; const s = getComputedStyle(el), c = document.createElement('canvas').getContext('2d');
            c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
            out[v] = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) >= c.measureText(v).width && el.scrollWidth <= el.clientWidth; }
          el.value = was; return out; }""")
        check("7 one, two and three digits are seen whole", cut == {"7": True, "12": True, "104": True}, cut)

        pg.keyboard.press("Escape")
        pg.click(".dc-date")
        pg.fill("#dcDate", "2026-12-11")
        f = pg.evaluate(FORM)
        check("4 the number follows the date: 11 December is game 6", f == {"n": "6", "d": "2026-12-11"}, f)
        pg.fill("#dcDate", "2027-01-22")
        f = pg.evaluate(FORM)
        check("4 and forward again: 22 January is game 8", f == {"n": "8", "d": "2027-01-22"}, f)
        pg.fill("#dcNumber", "40")
        pg.fill("#dcDate", "2026-12-11")
        f = pg.evaluate(FORM)
        check("4 a number someone typed stays", f == {"n": "40", "d": "2026-12-11"}, f)

        pg.fill("#dcNumber", "6")
        pg.click(".dc-sheet .dc-btn")
        pg.locator("#diceCount .dc-tile").first.click()
        pg.click(".dc-back")
        pg.wait_for_timeout(500)
        check("2 the missed night is saved as game 6", pg.evaluate("() => state.sessions.find(s => s.date === '2026-12-11')?.number") == 6)
        n = pg.evaluate("() => ['2027-01-08', '2027-01-22'].map(d => DiceRolls.nextNumber(d))")
        check("2 the games after it are still 7 and 8", n == [7, 8], n)

        pg.evaluate("() => DiceCount.openGame('s4')")
        pg.click(".dc-date")
        pg.fill("#dcDate", "2027-01-22")
        f = pg.evaluate(FORM)
        check("5 an existing game keeps its number when its date changes", f["n"] == "4", f)
        pg.evaluate("() => DiceCount.close()")

        n = pg.evaluate("""() => { const keep = [state.sessions, state.gameDates], out = {};
          out.before = DiceRolls.nextNumber('2025-01-01');
          out.noDate = DiceRolls.nextNumber('');
          state.gameDates = []; out.noPlans = DiceRolls.nextNumber('2027-01-08');
          state.gameDates = undefined; out.never = DiceRolls.nextNumber('2027-01-08');
          state.gameDates = [{ id: 'x', iso: 'nonsense' }, { id: 'y' }]; out.nonsense = DiceRolls.nextNumber('2027-01-08');
          state.sessions = []; out.none = DiceRolls.nextNumber('2027-01-08');
          [state.sessions, state.gameDates] = keep; return out; }""")
        check("6 nothing to go by: one more than the highest", n == {"before": 7, "noDate": 7, "noPlans": 7, "never": 7, "nonsense": 7, "none": 1}, n)
        check("no JS errors", not errors, errors[:3])
        ctx.close()

        # half past midnight, still the same game
        ctx, pg, errors = at(b, "2027-01-08T13:30:00Z", 1280)
        pg.click(".dc-tonight")
        pg.click(".dc-date")
        pg.wait_for_timeout(300)
        f = pg.evaluate(FORM)
        check("3 logged after midnight, it is still the 8 January game, number 7", f == {"n": "7", "d": "2027-01-08"}, f)
        check("no JS errors on a desktop", not errors, errors[:3])
        ctx.close()
        b.close()
    print("\nAll passed." if not failures else f"\n{len(failures)} failed: " + "; ".join(failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
