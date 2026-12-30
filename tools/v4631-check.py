#!/usr/bin/env python3
"""
tools/v4631-check.py — v46.31 Codex › All, board A (Alex chose it on 2026-11-27), and the
story-thread page redrawn (129-codex-home.js, assets/css/73-codex-home.css).

  1  All, in order: the next game, Story threads, Coming up, Recently changed, Codex health
  2  the next game: "2 days", "Next game · <weekday> <time>", today's day and date, and where
     the party is (the place nearest the newest party marker on a chart); it opens Table
  3  a thread row: a pin tile, the place, "N quests · names", faces
  4  Coming up: events and festivals soonest first, at most three, tags; Calendar › opens Events
  5  Recently changed: "<who> edited <name>", newest first; All changes opens What changed
  6  Codex health (DM) names its kinds of issue
  7  phone: one column, no Open quests; 1280px: two columns, Open quests on the left
  8  a player: no Codex health, no DM-only event, no secret record in Recently changed,
     and no game date reads "No game date yet"
  9  the thread page: ‹ Codex, a pin tile, the name on up to two lines (never cut to one),
     a count line, Quests (+ Add a quest), In these quests, Also at <place> (four, then See
     all N), Ships based here, Open <place>; no chips
 10  sizes: tags and the date box get past the Codex type scale; nothing overflows at 360px
 11  no script errors

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4631-check.py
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


GATE = """(who) => { const r = who === 'dm' ? App.dmRosterEntry() : App.nonDmRoster()[0];
  App.setCookie(Campaign.localKey(ACCESS_COOKIE), Campaign.accessHash(), ACCESS_TTL_HOURS);
  App.setCookie(Campaign.localKey(PLAYER_COOKIE), r.name, PLAYER_TTL_HOURS);
  state.settings.playerName = r.name;
  const g = document.getElementById('accessGate'); if (g && g.classList.contains('active')) { g.classList.remove('active'); App.startApp(); }
  document.querySelectorAll('.player-gate').forEach(x => x.classList.remove('active')); }"""

SEED = """(opts) => {
  const now = Date.now(), iso = h => new Date(now - h * 3600e3).toISOString();
  const dm = App.dmRosterEntry(), pl = App.nonDmRoster()[0];
  const day = Utils.int(state.campaign.currentDay, 1);
  state.gameDates = opts.noGame ? [] : [{ id: 'g1', iso: (d => { d.setDate(d.getDate() + 2); d.setHours(19, 0, 0, 0); return d.toISOString(); })(new Date(now)) }];
  const P = 'Harbour Vale', LONG = 'The Very Long Named Island of Empty Eyes and Whispering Gales';
  state.npcs = [
    { id: 'n-t', name: 'Wren Tallow', job: 'Harbourmaster', location: P, status: 'Alive', updatedAt: iso(2), updatedBy: pl.name },
    { id: 'n-m', name: 'Moss Pell', job: 'Moneylender', location: P, status: 'Alive', updatedAt: iso(30), updatedBy: dm.name },
    { id: 'n-s', name: 'Hidden Hand', job: 'Spy', location: P, status: 'Alive', secret: true, updatedAt: iso(1), updatedBy: dm.name },
    ...['Ada', 'Bram', 'Cole', 'Dina', 'Esk'].map((n, i) => ({ id: 'n-r' + i, name: n + ' Rook', job: 'Sailor', location: P, status: 'Alive' })),
    { id: 'n-l', name: 'Lone Watcher', job: 'Hermit', location: LONG, status: 'Alive' }];
  state.quests = [
    { id: 'q-1', title: 'Clear the harbour', location: P, status: 'Active', giverRef: 'npc:n-t', giver: 'Wren Tallow', updatedAt: iso(5), updatedBy: dm.name },
    { id: 'q-2', title: 'Pay Moss back', location: P, status: 'Active', giver: 'Moss Pell' },
    { id: 'q-3', title: 'Find the watcher', location: LONG, status: 'Active' },
    { id: 'q-4', title: 'Old business', location: P, status: 'Completed' }];
  state.locations = [{ id: 'l-1', name: P }, { id: 'l-2', name: LONG }];
  state.ships = [{ id: 's-1', name: 'Grey Heron', homePort: P, status: 'Afloat' }];
  state.timeEvents = [
    { id: 'e-1', name: 'Harbour fair', day: day + 9 },
    { id: 'e-2', name: 'Secret meeting', day: day + 3, secret: true },
    { id: 'e-3', name: 'Long gone', day: day - 4 },
    { id: 'e-4', name: 'Far off', day: day + 90 }];
  state.maps = (state.maps || []).concat([{ id: 'm-x', name: 'Test sea', chartType: 'world', pins: [
    { id: 'p-1', label: P, x: 0.40, y: 0.50, kind: 'settlement' }, { id: 'p-2', label: 'Elsewhere', x: 0.80, y: 0.20, kind: 'settlement' }],
    party: { x: 0.42, y: 0.51, levelId: '', at: iso(1), by: dm.name } }]);
  Utils._codexHealthCache = null; Utils.invalidateDerivedCaches();
  App.go('codex'); App.setCodexOverviewType('all'); Render.all();
}"""

ALL = """() => {
  const body = document.getElementById('codexOverviewBody');
  const vis = el => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
  const next = document.querySelector('.ch-next');
  const secs = [...body.querySelectorAll('.ch-section')].filter(vis).map(s => s.querySelector('.ch-head h2').textContent.trim());
  const order = [...body.querySelectorAll('.ch-next, .ch-section, .ch-health')].filter(vis).map(e => e.classList.contains('ch-next') ? 'next' : e.classList.contains('ch-health') ? 'health' : e.querySelector('h2').textContent.trim());
  const rowsOf = sel => [...body.querySelectorAll(sel + ' .ch-row')].map(r => ({ t: r.querySelector('.ch-text b')?.textContent.trim(), s: r.querySelector('.ch-text small')?.textContent.trim(), tag: r.querySelector('.ch-tag')?.textContent.trim() || '' }));
  const cols = [...body.querySelectorAll('.ch-col')].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; });
  return { order, secs,
    next: next && { box: [...next.querySelector('.ch-next-box').children].map(x => x.textContent.trim()).join(' '), title: next.querySelector('.ch-text b').textContent, sub: next.querySelector('.ch-text small').textContent },
    threads: [...body.querySelectorAll('.codex-thread-card')].map(c => ({ name: c.querySelector('.ctc-name').textContent, sub: c.querySelector('.ch-text small').textContent, tile: !!c.querySelector('.ch-tile .cx-icon-map-pin'), faces: c.querySelectorAll('.ctc-face').length })),
    coming: rowsOf('.ch-coming'), changed: rowsOf('.ch-changed'),
    health: document.querySelector('.ch-health .ch-text') ? document.querySelector('.ch-health .ch-text').textContent.trim() : null,
    quests: vis(body.querySelector('.ch-quests')), cols,
    sizes: { tag: getComputedStyle(body.querySelector('.ch-tag') || body).fontSize, box: getComputedStyle(body.querySelector('.ch-next-box b') || body).fontSize },
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
}"""


def boot(b, width, who="dm", **opts):
    pg = b.new_page(viewport={"width": width, "height": 844 if width < 900 else 800})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined' && !!Components.codexHome", timeout=20000)
    pg.wait_for_timeout(400)
    pg.evaluate(GATE, who)
    pg.wait_for_timeout(800)
    pg.evaluate(SEED, opts)
    pg.wait_for_timeout(600)
    return pg, errs


def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()

        # 1–7 the DM on a phone
        pg, errs = boot(b, 390)
        a = pg.evaluate(ALL)
        check("1 All in order: next game, threads, coming up, changes, health",
              a["order"] == ["next", "Story threads", "Coming up", "Recently changed", "health"], str(a["order"]))
        n = a["next"] or {}
        check("2 next game: 2 days, the weekday and time", n.get("box") == "2 days" and n.get("title", "").startswith("Next game · ") and n["title"].split(" · ")[1].split(" ")[0] in ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"), json.dumps(n))
        check("2 today's day and date, and where the party is", n.get("sub", "").startswith("Day ") and n["sub"].endswith("the party is at Harbour Vale"), n.get("sub", ""))
        t = {x["name"]: x for x in a["threads"]}
        hv = t.get("Harbour Vale", {})
        check("3 a thread row: pin tile, place, its live quests in words, faces", hv.get("tile") and hv.get("sub") == "2 quests · Clear the harbour, Pay Moss back" and hv.get("faces") == 2, json.dumps(hv))
        c = a["coming"]
        check("4 Coming up: soonest first, at most three, past and far events left out",
              len(c) <= 3 and c[0]["t"] == "Secret meeting" and c[0]["tag"] == "DM only" and "Harbour fair" in [x["t"] for x in c] and not any(x["t"] in ("Long gone", "Far off") for x in c), json.dumps(c))
        check("4 a festival is tagged Festival (when one falls in the next three)", all(x["tag"] in ("", "DM only", "Festival") for x in c), json.dumps(c))
        ch = a["changed"]
        check("5 Recently changed: who edited what, newest first", ch and ch[0]["t"] == "Dr Gideon edited Hidden Hand" or (ch and ch[0]["t"].endswith("edited Hidden Hand")), json.dumps(ch))
        check("5 and the player's edit after it", len(ch) >= 2 and ch[1]["t"].endswith("edited Wren Tallow") and ch[1]["s"].startswith("NPC · "), json.dumps(ch))
        check("6 Codex health names its kinds of issue", bool(a["health"]) and a["health"].startswith("Codex health ·"), str(a["health"]))
        check("7 phone: one column, no Open quests", len({x[0] for x in a["cols"]}) == 1 and not a["quests"], json.dumps(a["cols"]))
        check("10 the tags and the date box get past the type scale", a["sizes"] == {"tag": "12px", "box": "22px"}, json.dumps(a["sizes"]))
        pg.click(".ch-coming .ch-link")
        pg.wait_for_function("() => activeScreen === 'calendar'", timeout=4000)
        check("4 Calendar › opens Events", pg.evaluate("() => activeScreen === 'calendar' && App.calendarView() === 'events'"))
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('all'); }"); pg.wait_for_timeout(500)
        pg.click(".ch-changed .ch-link"); pg.wait_for_timeout(400)
        check("5 All changes opens What changed", pg.evaluate("() => document.getElementById('modalTitle')?.textContent === 'What changed'"))
        pg.evaluate("() => Modal.close()"); pg.wait_for_timeout(300)
        pg.click(".ch-next"); pg.wait_for_timeout(600)
        check("2 the next game opens Table › Next game", pg.evaluate("() => activeScreen === 'admin' && TableScreens.view() === 'nextgame'"))

        # 9 the thread page
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('all'); }"); pg.wait_for_timeout(500)
        pg.evaluate("() => App.openCodexStoryThread(encodeURIComponent('Harbour Vale'))"); pg.wait_for_timeout(600)
        th = pg.evaluate("""() => { const sec = l => [...document.querySelectorAll('.ctp-section')].find(s => s.querySelector('.ctp-label')?.textContent === l);
          const titles = s => s ? [...s.querySelectorAll('.lrow-title')].map(x => x.textContent) : null;
          return { back: document.querySelector('.ctp-back')?.textContent.trim(), tile: !!document.querySelector('.ctp-title .cx-icon-map-pin'),
            title: document.querySelector('.ctp-title h2')?.textContent, counts: document.querySelector('.ctp-title-text small')?.textContent,
            labels: [...document.querySelectorAll('.ctp-label')].map(l => l.textContent), add: sec('Quests')?.querySelector('.ch-link')?.textContent.trim(),
            quests: titles(sec('Quests')), people: titles(sec('In these quests')), here: titles(sec('Also at Harbour Vale')),
            more: sec('Also at Harbour Vale')?.querySelector('.ctp-more')?.textContent.trim(), ships: titles(sec('Ships based here')),
            actions: [...document.querySelectorAll('.ctp-actions .button')].map(x => x.textContent.trim()), chips: !!document.querySelector('.codex-thread-page .ctp-chips') }; }""")
        check("9 ‹ Codex, a pin tile, the name, a count line, no chips", th["back"] == "‹ Codex" and th["tile"] and th["title"] == "Harbour Vale" and th["counts"] == "2 quests · 2 people · 6 more here · 1 ship" and not th["chips"], json.dumps(th))
        check("9 sections: Quests (+ Add a quest), In these quests, Also at, Ships based here",
              th["labels"] == ["Quests", "In these quests", "Also at Harbour Vale", "Ships based here"] and th["add"] == "Add a quest", json.dumps(th["labels"]))
        check("9 only live quests; the people in them", sorted(th["quests"]) == ["Clear the harbour", "Pay Moss back"] and sorted(th["people"]) == ["Moss Pell", "Wren Tallow"], json.dumps(th))
        check("9 Also at: four, then See all 6; the ship", len(th["here"]) == 4 and th["more"] == "See all 6" and th["ships"] == ["Grey Heron"], json.dumps(th))
        check("9 one action: Open Harbour Vale", th["actions"] == ["Open Harbour Vale"], json.dumps(th["actions"]))
        pg.click(".ctp-more"); pg.wait_for_timeout(500)
        check("9 See all lists everyone else there", pg.evaluate("() => document.getElementById('modalTitle').textContent === 'Also at Harbour Vale' && document.querySelectorAll('#modal .lrow').length === 6"))
        pg.evaluate("() => Modal.close()"); pg.wait_for_timeout(200)
        errors += errs
        pg.close()

        # 9 a long name wraps to two lines rather than being cut to one; 10 nothing overflows at 360px
        pg, errs = boot(b, 360)
        pg.evaluate("() => App.openCodexStoryThread(encodeURIComponent('The Very Long Named Island of Empty Eyes and Whispering Gales'))"); pg.wait_for_timeout(600)
        h = pg.evaluate("() => { const h = document.querySelector('.ctp-title h2'); const lh = parseFloat(getComputedStyle(h).lineHeight); return { lines: Math.round(h.getBoundingClientRect().height / lh), ws: getComputedStyle(h).whiteSpace, over: document.documentElement.scrollWidth > document.documentElement.clientWidth }; }")
        check("9 a long place name takes two lines, not one cut line", h["lines"] == 2 and h["ws"] == "normal" and not h["over"], json.dumps(h))
        pg.evaluate("() => App.closeCodexStoryThread()"); pg.wait_for_timeout(400)
        check("10 All at 360px: nothing wider than the screen", not pg.evaluate(ALL)["overflow"])
        errors += errs
        pg.close()

        # 7 the DM at 1280px
        pg, errs = boot(b, 1280)
        a = pg.evaluate(ALL)
        cols = a["cols"]
        check("7 desktop: two columns side by side, the left wider", len(cols) == 2 and cols[0][1] == cols[1][1] and cols[0][2] > cols[1][2] and cols[1][0] > cols[0][0], json.dumps(cols))
        check("7 desktop: Open quests on the left", a["quests"] and pg.evaluate("() => !!document.querySelector('.ch-col:first-child .ch-quests')"))
        errors += errs
        pg.close()

        # 8 a player, with no game date
        pg, errs = boot(b, 390, who="player", noGame=True)
        a = pg.evaluate(ALL)
        check("8 a player: no Codex health", a["health"] is None and "health" not in a["order"], str(a["order"]))
        check("8 no DM-only event in Coming up", not any(x["t"] == "Secret meeting" for x in a["coming"]), json.dumps(a["coming"]))
        check("8 no secret record in Recently changed", not any("Hidden Hand" in x["t"] for x in a["changed"]), json.dumps(a["changed"]))
        check("8 no game date reads so", (a["next"] or {}).get("title") == "No game date yet", json.dumps(a["next"]))
        errors += errs
        pg.close()

        check("11 no script errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'All passed.'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
