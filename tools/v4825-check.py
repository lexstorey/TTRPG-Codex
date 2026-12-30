#!/usr/bin/env python3
"""
tools/v4825-check.py — v48.25: the Calendar's month heading says which month
of the year it is, "10/12", small and quiet beside it.

  1  every month of a year in every calendar: 1 to N in order, back to 1 when
     the year turns, and never a number for a festival day
  2  Lamashan is 10/12, and read out as "month 10 of 12"
  3  at 320, 360, 390 and 1280 the heading fits between the arrows, for the
     longest month name there is; on a desktop a day's label stays in its square

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4825-check.py [folder for pictures]
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
OUT = sys.argv[1] if len(sys.argv) > 1 else ""
FAILS = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)) if detail and not ok else ''}")
    if not ok:
        FAILS.append(name)


SEED = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
  App.selectPlayer(App.dmRosterEntry().name); state.campaign.calendar = 'golarion'; state.campaign.currentDay = 143; App.go('calendar'); }"""
WALK = """() => { const bad = [], seen = [];
  const at = () => { const t = document.querySelector('.cl-month-name').textContent; const x = t.match(/(\\d+) (\\d+)\\/(\\d+)$/); return x ? { t, y: +x[1], n: +x[2], of: +x[3] } : { t }; };
  const ids = Calendar.PRESETS ? Object.keys(Calendar.PRESETS) : [...new Set(['golarion', 'harptos', 'simple', ...(window.SimpleCalendarData ? Object.keys(SimpleCalendarData) : [])])];
  for (const id of ids) {
    state.campaign.calendar = id; delete state.campaign.calendarStart; CalendarScreens.goToday();
    if (!document.querySelector('.cl-month-name')) { seen.push(id + ':none'); continue; }
    let was = at(); seen.push(id + ':' + was.of);
    for (let i = 0; i < 40; i++) {
      CalendarScreens.step(1); const now = at();
      const right = now.n && (now.y === was.y ? now.n === was.n + 1 : (now.n === 1 && was.n === was.of));
      if (!right) { bad.push(id + ': ' + was.t + ' > ' + now.t); break; }
      was = now;
    }
  }
  return { bad, seen }; }"""
FIT = """name => { const m = Calendar.MONTHS; if (name) m[9].name = name; CalendarScreens.goToday();
  const b = document.querySelector('.cl-month-name'), s = b.querySelector('.cl-month-at'), h = b.parentElement;
  const r = e => e.getBoundingClientRect(), kids = [...h.children].map(r);
  return { text: b.textContent, label: b.getAttribute('aria-label'), lines: Math.round(r(b).height / 22),
    apart: kids.every((k, i) => !i || k.left >= kids[i - 1].right - 1), inside: h.scrollWidth <= h.clientWidth + 1, one: r(s).height < 24, h: r(b).height, inline: r(s).left >= r(b.firstElementChild).right }; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errs = []
        for w in (320, 360, 390, 1280):
            pg = b.new_page(viewport={"width": w, "height": 844}, device_scale_factor=2)
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE)
            pg.wait_for_timeout(1200)
            pg.evaluate(SEED)
            pg.wait_for_timeout(700)
            now = pg.evaluate(FIT, None)
            check(f"{w}: Lamashan 4712 10/12", now["text"] == "Lamashan 4712 10/12" and "month 10 of 12" in now["label"], now)
            check(f"{w}: one height, clear of the arrows, beside the name from 360", now["apart"] and now["inside"] and now["h"] <= 44.5 and (now["inline"] or w < 360), now)
            if OUT:
                pg.screenshot(path=f"{OUT}/cal-{w}.png")
            long = pg.evaluate(FIT, "Hammer of the Deepwinter")
            check(f"{w}: a long name still fits, number whole", long["apart"] and long["inside"] and long["one"], long)
            if w == 1280:
                spill = pg.evaluate("() => [...document.querySelectorAll('.cl-label')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > e.parentElement.getBoundingClientRect().right).map(e => e.textContent)")
                split = pg.evaluate("() => [...document.querySelectorAll('.cl-label')].filter(e => { const t = e.firstChild, r = document.createRange(); return [...t.data.matchAll(/\\S+/g)].some(m => { r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); return r.getClientRects().length > 1; }); }).map(e => e.textContent)")
                check("1280: a day's label stays inside its square, no word split", not spill and not split, [spill, split])
            if w == 390:
                pg.reload()
                pg.wait_for_timeout(1200)
                pg.evaluate(SEED)
                pg.wait_for_timeout(500)
                walk = pg.evaluate(WALK)
                print("       ", walk["seen"])
                hs = pg.evaluate("""() => { state.campaign.calendar = 'golarion'; CalendarScreens.goToday(); const s = new Set(); for (let i = 0; i < 12; i++) { CalendarScreens.step(1); s.add(document.querySelector('.cl-month-head').getBoundingClientRect().height); } return [...s]; }""")
                check("stepping through the year never changes the heading's height", len(hs) == 1, hs)
                check("every calendar counts 1 to N and starts again", not walk["bad"] and len(walk["seen"]) >= 13, walk["bad"] or walk["seen"])
            pg.close()
        check("no script errors", not errs, errs[:3])
        b.close()
    print("ALL GOOD" if not FAILS else f"{len(FAILS)} FAILED")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
