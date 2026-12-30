#!/usr/bin/env python3
"""
tools/v4602-check.py — v46.2 Calendar and Crafting (design/calendar Main,
Harptos, Events, Event, Crafting, Project, Desktop; IMPLEMENTATION step 13).

  1  Calendar: a month card in the campaign's calendar, today outlined, the
     weekday header, event and festival marks, ‹ › stepping months; This
     month lists what is still to come
  2  Harptos: rows per tenday, a festival day outside the tenday as a card;
     simple days have no grid
  3  Events is a channel (bar sheet, strip, desktop sidebar): Coming up ·
     Done with counts, + adds, the festivals with All N
  4  an event opens its sheet: day and date, who can see it, Mark done ·
     Edit · Delete; Mark done moves it to Done
  5  Crafting: on the go · ready · finished, a ready card with its Claim
     button, day bars; a project opens its page
  6  the project page: Worked a day and Undo a day change the days worked,
     the every-day switch is the project's auto
  7  desktop: the date as the title, Add an event, the month with labels in
     its days, Coming up and Crafting beside it
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4602-check.py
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


SEED = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
  App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  state.campaign.calendar = 'golarion'; state.campaign.currentDay = 23;
  const r = App.nonDmRoster();
  state.timeEvents = [
    { id: 'e1', name: 'Alfie and Doc', day: 36, hour: 0, completed: false, secret: true, visible: false, notes: '' },
    { id: 'e2', name: 'The dwarfs finish the job', day: 37, hour: 0, completed: false, secret: false, visible: true, notes: 'They said a fortnight.' },
    { id: 'e3', name: 'The mermaid arrives', day: 45, hour: 0, completed: false, secret: false, visible: true, notes: '' },
    { id: 'e4', name: 'Paid the harbourmaster', day: 20, hour: 0, completed: true, secret: false, visible: true, notes: '' }];
  state.crafting = [
    { id: 'c1', name: 'Cloak of resistance +1', rarity: 'uncommon', days: 10, daysWorked: 10, crafter: r[1].name, cost: 500, createdDay: 13 },
    { id: 'c2', name: '+1 cutlass', rarity: 'uncommon', days: 24, assistants: 1, daysWorked: 7, crafter: r[0].name, cost: 2315, auto: true, createdDay: 16 },
    { id: 'c3', name: 'Wand of cure light wounds', rarity: 'uncommon', days: 15, daysWorked: 2, crafter: r[2].name, cost: 750, createdDay: 20 },
    { id: 'c4', name: 'Old charm', rarity: 'common', days: 5, daysWorked: 5, crafter: r[0].name, status: 'finished', claimedBy: r[0].name, finishedDay: 10 }];
}"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof CalendarScreens !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED)
        pg.evaluate("async () => { await Actions.commit('Seeded'); }"); pg.wait_for_timeout(300)
        go = lambda ch: (pg.evaluate(f"() => AppNav.pick('calendar', '{ch}')"), pg.wait_for_timeout(500))

        # 1
        go("calendar")
        m = pg.evaluate("""() => ({ name: document.querySelector('.cl-month-name span')?.textContent, today: document.querySelector('.cl-day.is-today .cl-num')?.textContent,
          ar: Calendar.campaignDayToAR(23), heads: [...document.querySelectorAll('.cl-wd')].map(e => e.textContent), marks: document.querySelectorAll('.cl-day .cl-marks i').length,
          rows: [...document.querySelectorAll('.cl-list .cl-row-text b')].map(e => e.textContent) })""")
        check("1 the month, today outlined", m["name"] == f"{m['ar']['monthName']} {m['ar']['year']}" and m["today"] == str(m["ar"]["day"]), json.dumps(m))
        check("1 the weekday header and marks", len(m["heads"]) == 7 and m["marks"] > 0, json.dumps(m))
        check("1 This month: what is still to come", "Paid the harbourmaster" not in m["rows"] and len(m["rows"]) > 0, json.dumps(m["rows"]))
        pg.click(".cl-arrow[aria-label='Next month']"); pg.wait_for_timeout(200)
        nxt = pg.evaluate("() => document.querySelector('.cl-month-name')?.textContent")
        check("1 › steps to the next month", nxt != m["name"] and nxt.startswith(pg.evaluate("() => Calendar.MONTHS[(Calendar.campaignDayToAR(23).monthIndex + 1) % 12].name")), nxt)

        # 2
        pg.evaluate("async () => { state.campaign.calendar = 'harptos'; state.campaign.currentDay = 200; await Actions.commit('Harptos'); }"); pg.wait_for_timeout(400)
        go("calendar")
        h = pg.evaluate("() => ({ rows: [...document.querySelectorAll('.cl-row-label')].map(e => e.textContent), heads: document.querySelectorAll('.cl-wd').length, fest: [...document.querySelectorAll('.cl-festival-day b')].map(e => e.textContent), name: document.querySelector('.cl-month-name span')?.textContent })")
        check("2 Harptos: rows per tenday, no weekday header", h["rows"][:3] == ["First tenday", "Second tenday", "Third tenday"] and h["heads"] == 0 and h["name"] == "Flamerule 1492", json.dumps(h))
        check("2 a festival day outside the tenday", "Midsummer" in h["fest"], json.dumps(h["fest"]))
        pg.evaluate("async () => { state.campaign.calendar = 'simple'; await Actions.commit('Simple'); }"); pg.wait_for_timeout(400)
        go("calendar")
        check("2 simple days: no grid, the day", pg.locator(".cl-grid").count() == 0 and pg.inner_text(".cl-simple-day") == "Day 200")
        pg.evaluate("async () => { state.campaign.calendar = 'golarion'; state.campaign.currentDay = 23; await Actions.commit('Back'); }"); pg.wait_for_timeout(400)

        # 3
        go("events")
        e = pg.evaluate("""() => ({ here: AppNav.here(), pills: [...document.querySelectorAll('.cl-pills button')].map(b => b.textContent), rows: [...document.querySelectorAll('.cl-list .cl-row-text b')].map(e => e.textContent),
          tags: [...document.querySelectorAll('.cl-list .cl-tag')].map(e => e.textContent), fest: document.querySelector('.cl-heading-row')?.innerText || '', strip: [...document.querySelectorAll('#groupStrip .gs-tab')].map(t => t.textContent) })""")
        check("3 Events is a channel", e["here"] == {"group": "calendar", "channel": "events"} and e["strip"] == ["Calendar", "Events", "Crafting"], json.dumps(e))
        check("3 Coming up · Done with counts", e["pills"] == ["Coming up 3", "Done 1"] and e["rows"][0] == "Alfie and Doc" and e["tags"] == ["DM only"], json.dumps(e))
        check("3 the festivals with All N", e["fest"].startswith("Festivals · Golarion") and "All " in e["fest"], e["fest"])
        pg.click(".cl-pills button:has-text('Done')"); pg.wait_for_timeout(200)
        check("3 Done lists the done one", pg.evaluate("() => [...document.querySelectorAll('.cl-list .cl-row-text b')].map(e => e.textContent)") == ["Paid the harbourmaster"])
        pg.click(".cl-add"); pg.wait_for_timeout(300)
        check("3 + opens the event form", pg.locator("#modal #eName").count() == 1)
        pg.evaluate("() => Modal.close()")

        # 4
        pg.click(".cl-pills button:has-text('Coming up')"); pg.wait_for_timeout(200)
        pg.click(".cl-row:has-text('The dwarfs finish the job')"); pg.wait_for_timeout(300)
        s = pg.evaluate("() => ({ when: document.querySelector('#modal .cl-event-when')?.textContent, chips: [...document.querySelectorAll('#modal .cl-chip')].map(c => c.textContent), btns: [...document.querySelectorAll('#modal .cl-event-actions button')].map(b => b.textContent), notes: document.querySelector('#modal .cl-event-notes')?.textContent || '' })")
        check("4 the event sheet", s["when"].startswith("Day 37 · ") and "in 14 days" in s["when"] and s["chips"] == ["Everyone can see it"] and s["btns"] == ["Mark done", "Edit", "Delete"] and "fortnight" in s["notes"], json.dumps(s))
        pg.click("#modal .cl-event-actions button:has-text('Mark done')"); pg.wait_for_timeout(500)
        check("4 Mark done moves it to Done", pg.evaluate("() => state.timeEvents.find(e => e.id === 'e2').completed") is True and pg.evaluate("() => document.querySelector('.cl-pills button:nth-child(2)')?.textContent") == "Done 2")

        # 5
        go("crafting")
        c = pg.evaluate("() => ({ sum: document.querySelector('.cl-craft-sum')?.innerText.replace(/\\s+/g, ' '), cards: [...document.querySelectorAll('.cl-project .cl-project-head b')].map(e => e.textContent), ready: document.querySelectorAll('.cl-project.is-ready .cl-claim').length, bars: document.querySelectorAll('.cl-project .cl-days').length })")
        check("5 on the go · ready · finished", c["sum"] == "2 on the go 1 ready 1 finished", json.dumps(c))
        check("5 ready first with its Claim button, day bars", c["cards"][0] == "Cloak of resistance +1" and c["ready"] == 1 and c["bars"] == 2, json.dumps(c))
        pg.click(".cl-project:has-text('+1 cutlass') .cl-project-open"); pg.wait_for_timeout(300)

        # 6
        pj = pg.evaluate("() => ({ head: document.querySelector('#modal .cl-progress-head b')?.textContent, facts: [...document.querySelectorAll('#modal .cl-fact')].map(f => f.innerText.replace(/\\n/g, ': ')), auto: document.querySelector('#modal .cl-auto input')?.checked })")
        check("6 the project page", pj["head"] == "7 of 12 days" and pj["auto"] is True and any(f.startswith("Helpers: 1") for f in pj["facts"]), json.dumps(pj))
        pg.click("#modal button:has-text('Worked a day')"); pg.wait_for_timeout(500)
        w1 = pg.evaluate("() => state.crafting.find(p => p.id === 'c2').daysWorked")
        pg.click("#modal button:has-text('Undo a day')"); pg.wait_for_timeout(500)
        w2 = pg.evaluate("() => state.crafting.find(p => p.id === 'c2').daysWorked")
        check("6 Worked a day · Undo a day", w1 == 8 and w2 == 7 and pg.inner_text("#modal .cl-progress-head b") == "7 of 12 days", f"{w1} {w2}")
        pg.uncheck("#modal .cl-auto input"); pg.wait_for_timeout(500)
        check("6 the every-day switch", pg.evaluate("() => state.crafting.find(p => p.id === 'c2').auto") is False)
        pg.evaluate("() => Modal.close()")

        # 7
        pg.set_viewport_size({"width": 1280, "height": 800}); pg.wait_for_timeout(300)
        go("calendar")
        d = pg.evaluate("""() => ({ title: document.querySelector('#deskHead .dk-title')?.textContent, sub: document.querySelector('#deskHead .dk-sub')?.textContent || '', btn: document.querySelector('#deskHead .cl-head-btn')?.textContent,
          labels: document.querySelectorAll('.cl-desk .cl-day .cl-label').length, side: [...document.querySelectorAll('.cl-side .cl-heading')].map(h => h.textContent), date: Calendar.formatAR(23) })""")
        check("7 desktop: the date as the title, Add an event", d["title"] == d["date"] and d["sub"].startswith("Fireday · day 23") and d["btn"] == "Add an event", json.dumps(d))
        check("7 desktop: labels in the days, Coming up and Crafting beside", d["labels"] > 0 and d["side"] == ["Coming up", "Crafting"], json.dumps(d))

        # 8
        check("8 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
