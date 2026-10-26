#!/usr/bin/env python3
"""
tools/v4502-check.py — v45.2 (design/structure step 7: calendar presets).

  1  Golarion is unchanged: for campaign days -800 … 3000 every date, short
     date, weekday, moon phase, days to full moon and AR round trip equals
     the original v45.1.2 arithmetic (re-implemented here), and the next
     festivals match too
  2  Harptos: day 1 is 1 Hammer 1492 DR; Midwinter and the other festival
     days stand alone between months; Shieldmeet only in years divisible by
     4; tendays; Selûne; DR in the event form and on the Calendar screen
  3  Simple days: "Day N" everywhere, no moon, no festivals, no date toggle
  4  the DM picks the calendar and the date of day 1 in Campaign app
     settings; an impossible start date is refused; a player can't change
     it; junk values are normalised; the day count never moves
  5  a custom festival belongs to the calendar it was made in
  6  (v45.2.1) eleven more calendars from Simple Calendar's presets (MIT):
     listed in their own group in the form; Gregorian gets real dates right
     (25 October 2026 is a Sunday; 2024 has 29 February, 2100 doesn't);
     Golarion PF2e leaps every 4 years where PF1e leaps every 8; Eberron has
     its holidays; a Greyhawk festival week keeps its day numbers; an
     unknown calendar id is kept (never overwritten) and shows as Golarion

Synthetic state only (local-only). Run:  python3 -m http.server 8899
                                         python3 tools/v4502-check.py
"""
import json
import re
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


# The v45.1.2 Golarion arithmetic, verbatim in behaviour (03 + 08b).
REFERENCE = r"""() => {
  const MONTHS = [['Abadius',31],['Calistril',28],['Pharast',31],['Gozran',30],['Desnus',31],['Sarenith',30],['Erastus',31],['Arodus',31],['Rova',30],['Lamashan',31],['Neth',30],['Kuthona',31]];
  const WD = ['Moonday','Toilday','Wealday','Oathday','Fireday','Starday','Sunday'];
  const PH = ['Full Moon','Waning Gibbous','Last Quarter','Waning Crescent','New Moon','Waxing Crescent','First Quarter','Waxing Gibbous'];
  const leap = y => y % 8 === 0, md = (i, y) => MONTHS[i][1] + (i === 1 && leap(y) ? 1 : 0), diy = y => leap(y) ? 366 : 365;
  const toAbs = (d, m, y) => { let t = 0; for (let k = 0; k < y; k++) t += diy(k); for (let i = 0; i < m; i++) t += md(i, y); return t + d; };
  const fromAbs = a => { let r = a, y = 0; while (r > diy(y)) { r -= diy(y); y++; } let m = 0; while (r > md(m, y)) { r -= md(m, y); m++; } return { day: r, monthIndex: m, monthName: MONTHS[m][0], year: y }; };
  const epoch = toAbs(23, 4, 4712), toAR = c => fromAbs(epoch + (c - 1)), toDay = (d, m, y) => toAbs(d, m, y) - epoch + 1;
  const wdi = c => ((epoch + (c - 1) - toAbs(1, 0, 4712)) % 7 + 7) % 7;
  const age = c => { const a = epoch + (c - 1) - toAbs(1, 0, 1); return ((a % 29.5) + 29.5) % 29.5; };
  const out = [];
  for (let c = -800; c <= 3000; c++) {
    const d = toAR(c);
    out.push([c, `${d.day} ${d.monthName}, ${d.year} AR`, `${d.day} ${d.monthName}`, WD[wdi(c)], PH[Math.round(age(c) / (29.5 / 8)) % 8], Math.round((29.5 - age(c)) % 29.5), toDay(d.day, d.monthIndex, d.year)]);
  }
  return out; }"""

ACTUAL = r"""() => { const out = [];
  for (let c = -800; c <= 3000; c++) { const d = Calendar.campaignDayToAR(c);
    out.push([c, Calendar.formatAR(c), Calendar.formatARShort(c), Calendar.weekday(c).name, Calendar.moonPhase(c).name, Calendar.daysToFullMoon(c), Calendar.arToCampaignDay(d.day, d.monthIndex, d.year)]); }
  return out; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && !!Calendar.preset", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("""async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true; state.campaign.currentDay = 23; await Actions.commit('seed'); }""")
        check("4 an existing campaign is on Golarion", pg.evaluate("() => state.campaign.calendar") == "golarion")

        ref, act = pg.evaluate(REFERENCE), pg.evaluate(ACTUAL)
        diff = [(r, a) for r, a in zip(ref, act) if r != a]
        check(f"1 Golarion: {len(ref)} days match the v45.1.2 arithmetic", len(ref) == len(act) and not diff, str(diff[:3]))
        check("1 day 23 is 14 Sarenith, 4712 AR (the table's anchor)", pg.evaluate("() => Calendar.formatAR(23)") == "14 Sarenith, 4712 AR")
        fest = pg.evaluate("() => [1, 100, 400, 1000].map(d => App.upcomingHolidays(d, 4).map(e => e.h.id + '@' + e.day))")
        ref_fest = pg.evaluate("""() => { const H = App.builtInFestivals(); const out = [];
          for (const from of [1, 100, 400, 1000]) { const y = Calendar.campaignDayToAR(from).year;
            const list = H.map(h => { let d = Calendar.arToCampaignDay(h.d, h.m, y); if (d < from) d = Calendar.arToCampaignDay(h.d, h.m, y + 1); return { id: h.id, d }; }).sort((a, b) => a.d - b.d).slice(0, 4);
            out.push(list.map(x => x.id + '@' + x.d)); } return out; }""")
        check("1 Golarion festivals land on the same days", fest == ref_fest, json.dumps([fest[0], ref_fest[0]]))
        pg.evaluate("() => App.go('calendar')"); pg.wait_for_timeout(400)
        cal = pg.inner_text("#screen-calendar")
        # v46.2: the Calendar board's month (118); the festivals are on Events.
        check("1 the Calendar screen shows Sarenith 4712", "Sarenith 4712" in cal and pg.locator(".cl-day").count() == 30 and pg.inner_text(".cl-day.is-today .cl-num") == "14", cal[:160])
        pg.evaluate("() => AppNav.pick('calendar', 'events')"); pg.wait_for_timeout(400)
        check("1 Events lists the Golarion festivals", "Festivals · Golarion" in pg.inner_text("#screen-calendar"))
        pg.evaluate("() => AppNav.pick('calendar', 'calendar')"); pg.wait_for_timeout(300)

        # 4 — switching through the form
        pg.evaluate("() => Forms.campaignAdmin()"); pg.wait_for_timeout(200)
        # v46.0: Campaign setup (115); module switches are not .st-row, so this is the Calendar row.
        check("4 Campaign setup has Calendar", pg.locator("#screen-more .st-row .st-row-title", has_text=re.compile(r"^Calendar$")).count() == 1)
        pg.evaluate("() => Forms.campaignCalendar()"); pg.wait_for_timeout(200)
        pg.select_option("#calPreset", "harptos"); pg.wait_for_timeout(100)
        check("4 the start fields follow the chosen calendar", pg.evaluate("() => [...document.querySelectorAll('#calStartMonth option')].sort((a, b) => a.value - b.value).map(o => o.textContent).slice(0, 3)") == ["Hammer", "Midwinter", "Alturiak"])
        pg.fill("#calStartDay", "31"); pg.click("#modal button.primary"); pg.wait_for_timeout(300)
        check("4 an impossible start date is refused", pg.evaluate("() => state.campaign.calendar") == "golarion")
        pg.fill("#calStartDay", "1"); pg.click("#modal button.primary"); pg.wait_for_timeout(400)
        check("4 the DM switches to Harptos", pg.evaluate("() => [state.campaign.calendar, state.campaign.calendarStart || null, state.campaign.currentDay]") == ["harptos", None, 23])

        # 2 — Harptos
        h = pg.evaluate("""() => ({ d1: Calendar.formatAR(1), d30: Calendar.formatAR(30), d31: Calendar.formatAR(31), d32: Calendar.formatAR(32),
          y1491: Calendar.daysInYear(1491), y1492: Calendar.daysInYear(1492),
          shield: [...Array(800).keys()].map(i => Calendar.formatAR(i + 1)).filter(s => /Shieldmeet|Midsummer/.test(s)),
          wd: [Calendar.weekday(1).name, Calendar.weekday(10).name, Calendar.weekday(11).name, Calendar.weekday(31).abbr], moon: Calendar.moonPhase(1) && Calendar.moonPhase(1).name,
          rt: [1, 31, 213, 214, 365, 366, 500].every(c => { const d = Calendar.campaignDayToAR(c); return Calendar.arToCampaignDay(d.day, d.monthIndex, d.year) === c; }),
          fest: App.upcomingHolidays(1, 10).map(e => e.h.id), next: Calendar.formatAR(App.holidayOccurrence(App.festivalById('shieldmeet'), 400)) })""")
        check("2 day 1 is 1 Hammer, 1492 DR", h["d1"] == "1 Hammer, 1492 DR" and h["d30"] == "30 Hammer, 1492 DR", json.dumps([h["d1"], h["d30"]]))
        check("2 Midwinter stands alone between Hammer and Alturiak", h["d31"] == "Midwinter, 1492 DR" and h["d32"] == "1 Alturiak, 1492 DR", json.dumps([h["d31"], h["d32"]]))
        check("2 Shieldmeet only in a leap year (1492 has 366 days, 1491 has 365)", h["y1492"] == 366 and h["y1491"] == 365 and h["shield"] == ["Midsummer, 1492 DR", "Shieldmeet, 1492 DR", "Midsummer, 1493 DR"], json.dumps(h["shield"]))
        check("2 dates round-trip", h["rt"])
        hm = pg.evaluate("""() => [Calendar.MONTHS.filter(m => !m.festival).map(m => m.name), Calendar.MONTHS.filter(m => m.festival).map(m => m.name),
          ['spring-equinox','summer-solstice','autumn-equinox','winter-solstice'].map(id => { const f = App.festivalById(id); return Calendar.formatMonthDay(f.d, f.m); })]""")
        check("2 the twelve months of Harptos, in order", hm[0] == ["Hammer", "Alturiak", "Ches", "Tarsakh", "Mirtul", "Kythorn", "Flamerule", "Eleasis", "Eleint", "Marpenoth", "Uktar", "Nightal"], json.dumps(hm[0]))
        check("2 the festival days, in order", hm[1] == ["Midwinter", "Greengrass", "Midsummer", "Shieldmeet", "Highharvestide", "Feast of the Moon"], json.dumps(hm[1]))
        check("2 equinoxes and solstices on 19 Ches, 20 Kythorn, 21 Eleint, 20 Nightal", hm[2] == ["19 Ches", "20 Kythorn", "21 Eleint", "20 Nightal"], json.dumps(hm[2]))
        check("2 tendays, and a festival day stands outside them", h["wd"] == ["First day", "Tenth day", "First day", "✦"], json.dumps(h["wd"]))
        check("2 Selûne has phases", bool(h["moon"]))
        check("2 Harptos festivals; after 1492 the next Shieldmeet is 1496", h["fest"][:3] == ["midwinter", "spring-equinox", "greengrass"] and "shieldmeet" in h["fest"] and h["next"] == "Shieldmeet, 1496 DR", json.dumps([h["fest"], h["next"]]))
        pg.evaluate("() => App.go('calendar')"); pg.wait_for_timeout(400)
        cal = pg.inner_text("#screen-calendar")
        # v46.2: the month in tendays (118).
        check("2 the Calendar screen shows a Harptos month in tendays", " 1492" in cal and pg.locator(".cl-row-label").count() == 3 and pg.locator(".cl-wd").count() == 0, cal[:200])
        pg.evaluate("() => Forms.timeEvent()"); pg.wait_for_timeout(200)
        form = pg.inner_text("#modal")
        check("2 the event form says Harptos date and Year (DR)", "Harptos date" in form and "Pathfinder" not in form and pg.evaluate("() => [...document.querySelectorAll('#modal label')].some(l => l.textContent === 'Year (DR)')"), form[:160])
        pg.evaluate("() => Modal.close()")

        # 5 — custom festivals per calendar
        pg.evaluate("""async () => { Forms.customFestival(); await new Promise(r => setTimeout(r, 200)); document.getElementById('festName').value = 'Ale Day'; document.getElementById('festMonth').value = '3'; document.getElementById('festDay').value = '5'; await Actions.saveCustomFestival(''); Modal.close(); }""")
        pg.wait_for_timeout(300)
        c5 = pg.evaluate("() => [state.customFestivals.find(f => f.name === 'Ale Day')?.calendar, App.allFestivals().some(f => f.name === 'Ale Day')]")
        check("5 a festival made in Harptos is tagged and listed", c5 == ["harptos", True], json.dumps(c5))

        # 3 — Simple
        pg.evaluate("async () => { state.campaign.calendar = 'simple'; delete state.campaign.calendarStart; await Actions.commit('simple'); App.go('calendar'); }"); pg.wait_for_timeout(400)
        cal = pg.inner_text("#screen-calendar")
        s = pg.evaluate("() => [Calendar.formatAR(23), Calendar.formatARShort(5), Calendar.moonPhase(23), App.upcomingHolidays(23, 3).length, App.allFestivals().some(f => f.name === 'Ale Day')]")
        check("3 Day N everywhere, no moon, no festivals", s == ["Day 23", "Day 5", None, 0, False], json.dumps(s))
        check("3 the Calendar screen has no month, moon or festivals", "Day 23" in cal and "Festivals" not in cal and "moon" not in cal.lower() and "AR" not in cal.split(), cal[:200])
        pg.evaluate("() => Forms.timeEvent()"); pg.wait_for_timeout(200)
        check("3 the event form has no calendar-date toggle", pg.evaluate("() => document.querySelector('#modal [aria-label=\"Date entry mode\"]').hidden && document.getElementById('eCampaignAR').hidden"))
        pg.evaluate("() => Modal.close()")

        # back to Golarion: Ale Day hidden, the old festival list returns
        pg.evaluate("async () => { state.campaign.calendar = 'golarion'; await Actions.commit('back'); }")
        c5b = pg.evaluate("() => [App.allFestivals().some(f => f.name === 'Ale Day'), Calendar.formatAR(23)]")
        check("5 a Harptos festival doesn't show on Golarion", c5b == [False, "14 Sarenith, 4712 AR"], json.dumps(c5b))

        # 4 — custom start, player refused, junk normalised
        pg.evaluate("() => { Forms.campaignCalendar(); }"); pg.wait_for_timeout(200)
        pg.fill("#calStartDay", "1"); pg.select_option("#calStartMonth", "0"); pg.fill("#calStartYear", "4720"); pg.click("#modal button.primary"); pg.wait_for_timeout(300)
        check("4 a custom day 1 moves the dates, not the day count", pg.evaluate("() => [Calendar.formatAR(1), state.campaign.currentDay, JSON.stringify(state.campaign.calendarStart)]") == ["1 Abadius, 4720 AR", 23, '{"y":4720,"m":0,"d":1}'])
        j = pg.evaluate("() => { const t = Utils.clone(state); t.campaign.calendar = 42; t.campaign.calendarStart = 'soon'; Store.upgradeState(t); const u = Utils.clone(state); u.campaign.calendar = 'sc-mars'; Store.upgradeState(u); return [t.campaign.calendar, t.campaign.calendarStart === undefined, u.campaign.calendar]; }")
        check("4 junk values are normalised; an unknown id is kept", j == ["golarion", True, "sc-mars"], json.dumps(j))
        k = pg.evaluate("async () => { const keep = state.campaign.calendar; state.campaign.calendar = 'golarion'; const g = Calendar.formatAR(23); state.campaign.calendar = 'sc-mars'; const out = [Calendar.preset().id, Calendar.formatAR(23), g]; state.campaign.calendar = keep; return out; }")
        check("6 an unknown calendar shows as Golarion", k[0] == "golarion" and k[1] == k[2], json.dumps(k))

        # 6 — Simple Calendar presets
        ids = pg.evaluate("() => Calendar.presetIds().filter(id => id.startsWith('sc-'))")
        check("6 eleven Simple Calendar presets", len(ids) == 11 and "sc-gregorian" in ids and "sc-eberron" in ids, json.dumps(ids))
        pg.evaluate("() => { App.selectPlayer(App.dmRosterEntry().name); Forms.campaignCalendar(); }"); pg.wait_for_timeout(200)
        check("6 the form lists them in their own group", pg.evaluate("() => document.querySelectorAll('#calPreset optgroup option').length") == 11)
        pg.evaluate("() => Modal.close()")
        g = pg.evaluate("""() => { state.campaign.calendar = 'sc-gregorian'; state.campaign.calendarStart = { y: 2026, m: 9, d: 25 };
          const day = (d, m, y) => Calendar.arToCampaignDay(d, m, y);
          return [Calendar.formatAR(1), Calendar.weekday(1).name, Calendar.weekday(day(1, 0, 1970)).name, Calendar.weekday(day(4, 6, 1776)).name,
            Calendar.monthDays(1, 2024), Calendar.monthDays(1, 2100), Calendar.monthDays(1, 2000), Calendar.moonPhase(1) && Calendar.moonPhase(1).name]; }""")
        check("6 Gregorian: 25 October 2026 is a Sunday", g[0] == "25 October, 2026" and g[1] == "Sunday", json.dumps(g))
        check("6 Gregorian: 1 Jan 1970 a Thursday, 4 July 1776 a Thursday", g[2] == "Thursday" and g[3] == "Thursday", json.dumps(g[2:4]))
        check("6 Gregorian leap years: 2024 and 2000 yes, 2100 no", g[4:7] == [29, 28, 29], json.dumps(g[4:7]))
        check("6 Gregorian has a moon", bool(g[7]))
        pf = pg.evaluate("""() => { delete state.campaign.calendarStart; const out = [];
          for (const id of ['golarion', 'sc-golarianpf2e']) { state.campaign.calendar = id; out.push([Calendar.monthDays(1, 4712), Calendar.monthDays(1, 4716), Calendar.MONTHS[1].name, Calendar.formatAR(Calendar.arToCampaignDay(1, 0, 4720))]); }
          return out; }""")
        check("6 PF1e leaps every 8 years, PF2e every 4", pf[0][:2] == [29, 28] and pf[1][:2] == [29, 29] and pf[1][2] == "Calistril", json.dumps(pf))
        check("6 PF2e dates read as AR", pf[1][3] == "1 Abadius, 4720 AR", pf[1][3])
        e = pg.evaluate("() => { state.campaign.calendar = 'sc-eberron'; return [App.allFestivals().length, App.upcomingHolidays(1, 3).length, Calendar.formatAR(1), Calendar.dateLabel()]; }")
        check("6 Eberron: holidays and its own era", e[0] > 20 and e[1] == 3 and e[2].endswith("YK") and e[3] == "Eberron date", json.dumps(e))
        gh = pg.evaluate("""() => { state.campaign.calendar = 'sc-greyhawk'; const i = Calendar.MONTHS.findIndex(m => m.festival && m.days > 1);
          if (i < 0) return null; const day = Calendar.arToCampaignDay(3, i, 591); return [Calendar.formatAR(day), Calendar.weekday(day).abbr, Calendar.MONTHS[i].name]; }""")
        check("6 a Greyhawk festival week keeps its day numbers and stands outside the week", bool(gh) and gh[0].startswith("3 " + gh[2]) and gh[1] == "\u2726", json.dumps(gh))
        pg.evaluate("async () => { state.campaign.calendar = 'sc-exandrian'; await Actions.commit('exandria'); App.go('calendar'); }"); pg.wait_for_timeout(400)
        cal = pg.inner_text("#screen-calendar")
        # v46.2: the month with Exandria's own week (118).
        check("6 the Calendar screen draws an Exandrian week", pg.locator(".cl-wd").count() == pg.evaluate("() => Calendar.weekLength()") and pg.locator(".cl-day").count() > 0, cal[:160])
        pg.evaluate("async () => { state.campaign.calendar = 'golarion'; await Actions.commit('back'); }")
        pg.evaluate("() => { App.selectPlayer(App.nonDmRoster()[0].name); const s = document.createElement('select'); s.id = 'calPreset'; s.innerHTML = '<option value=\"simple\" selected>x</option>'; document.body.append(s); return App.setCampaignCalendar(); }")
        pg.wait_for_timeout(200)
        check("4 a player can't change the calendar", pg.evaluate("() => state.campaign.calendar") == "golarion")
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
