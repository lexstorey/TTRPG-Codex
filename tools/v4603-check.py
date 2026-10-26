#!/usr/bin/env python3
"""
tools/v4603-check.py — v46.3 Holdings (design/holdings Main, Bastion, Facility,
Turn, Review, Desktop; IMPLEMENTATION step 14, room icons from pass I 3).

  1  Holdings: the turn banner (due · Take it), a card per bastion with its
     kind, three figures and notes; Facility reference and Events table
  2  a bastion's page: ‹ Holdings · Bastion · Edit, the figures, special
     facilities with room icons and what each does this turn, basic
     facilities as chips, the old boards folded below, Take this bastion's turn
  3  a facility's sheet: hirelings, this turn, last order, what it can do,
     Maintain, the full rules link; a basic facility has a sheet of its own
  4  the turn: Cancel · Bastion turn · day N, three step bars, a facility's
     order | Maintain chips and its "what" picker, the order cap
  5  review: the orders with their ready day, a maintained bastion's event
     picker; Finish records the order, the calendar entry and the event,
     and a bastion with no orders maintains
  6  desktop: the sidebar lists the bastions, the page is drawn in place,
     the header has the turn
  7  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4603-check.py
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
  Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
  App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  const C = App.bastionCore; const t = state.fleet.find(f => C.isBastion(f));
  t.defenders = 4; t.crew = 6; t.notes = 'Island base.';
  t.specialFacilities = [C.normaliseSpecial({ catalogueId: 'smithy', hirelings: 2 }), C.normaliseSpecial({ catalogueId: 'garden', hirelings: 1 })];
  t.basicFacilities = [{ id: 'bf1', name: 'Bedroom', space: 'Cramped', status: 'Active', notes: '' }, { id: 'bf2', name: 'Courtyard', space: 'Roomy', status: 'Active', notes: '' }];
  t.orders = []; state.bastionTurns = []; state.bastionNextTurnDay = state.campaign.currentDay;
  await Actions.commit('Seeded holdings'); }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof HoldingsScreens !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED); pg.wait_for_timeout(400)
        bid = pg.evaluate("() => App.bastionCore.bastions()[0].id")

        # 1
        pg.evaluate("() => AppNav.openGroup('holdings')"); pg.wait_for_timeout(600)
        m = pg.evaluate("""() => ({ banner: document.querySelector('.hd-banner')?.innerText || '', due: !!document.querySelector('.hd-banner.is-due .hd-take'),
          cards: [...document.querySelectorAll('.hd-card .hd-card-head b')].map(e => e.textContent), tag: document.querySelector('.hd-pic-tag')?.textContent,
          figs: [...document.querySelectorAll('.hd-card .hd-figs small')].map(e => e.textContent), vals: [...document.querySelectorAll('.hd-card .hd-figs b')].map(e => e.textContent),
          links: [...document.querySelectorAll('.hd-links button')].map(e => e.textContent) })""")
        check("1 the turn banner says it is due, with Take it", "The bastion turn is due" in m["banner"] and m["due"], json.dumps(m))
        check("1 a card per bastion: its kind, three figures", m["cards"] == ["Tidewater Rock"] and m["tag"] and m["figs"] == ["Special", "Defenders", "Crew here"] and m["vals"] == ["2 / 2", "4", "6"], json.dumps(m))
        check("1 Facility reference and Events table", m["links"] == ["Facility reference", "Events table"], json.dumps(m["links"]))

        # 2
        pg.click(".hd-card-open"); pg.wait_for_timeout(400)
        p2 = pg.evaluate("""() => ({ head: [...document.querySelectorAll('#modal .hd-page-head > *')].map(e => e.textContent.trim()), figs: [...document.querySelectorAll('#modal .hd-figs small')].map(e => e.textContent),
          facs: [...document.querySelectorAll('#modal .hd-fac')].map(f => [f.querySelector('b').textContent, f.querySelector('.hd-tag').textContent, !!f.querySelector('.hd-room svg')]),
          chips: [...document.querySelectorAll('#modal .hd-chip')].map(c => [c.textContent.trim(), !!c.querySelector('svg')]), boards: document.querySelectorAll('#modal .hd-more details').length,
          take: document.querySelector('#modal .hd-take.is-wide')?.textContent })""")
        check("2 ‹ Holdings · Bastion · Edit, the figures", p2["head"] == ["‹ Holdings", "Bastion", "Edit"] and p2["figs"] == ["Defenders", "Crew here", "Hirelings"], json.dumps(p2))
        check("2 special facilities with room icons and No order yet", p2["facs"] == [["Smithy", "No order yet", True], ["Garden", "No order yet", True]], json.dumps(p2["facs"]))
        check("2 basic facilities as chips with icons", p2["chips"] == [["Bedroom", True], ["Courtyard", True]], json.dumps(p2["chips"]))
        check("2 the old boards fold below, and the turn button", p2["boards"] >= 3 and p2["take"] == "Take this bastion's turn", json.dumps(p2))

        # 3
        pg.click("#modal .hd-fac:has-text('Smithy')"); pg.wait_for_timeout(300)
        f = pg.evaluate("""() => ({ title: document.querySelector('#modal .hd-fac-title h3')?.textContent, facts: [...document.querySelectorAll('#modal .hd-fact')].map(x => x.innerText.replace(/\\n/g, ': ')),
          opts: [...document.querySelectorAll('#modal .hd-opt b')].map(e => e.textContent), rules: document.querySelector('#modal .hd-rules')?.textContent || '' })""")
        check("3 the facility sheet", f["title"] == "Smithy" and f["facts"][0] == "Hirelings: 2" and f["facts"][1] == "This turn: No order yet" and f["opts"][-1] == "Maintain" and len(f["opts"]) >= 2 and "smithy" in f["rules"], json.dumps(f))
        pg.evaluate(f"() => HoldingsScreens.open('{bid}')"); pg.wait_for_timeout(300)
        pg.click("#modal .hd-chip:has-text('Bedroom')"); pg.wait_for_timeout(300)
        check("3 a basic facility opens its own sheet", pg.inner_text("#modal .hd-fac-title h3") == "Bedroom" and "takes no orders" in pg.inner_text("#modal"))
        pg.evaluate("() => Modal.close()")

        # 4
        pg.click(".hd-banner .hd-take"); pg.wait_for_timeout(400)
        t1 = pg.evaluate("() => ({ title: document.querySelector('#modal .bt-title')?.textContent, steps: [...document.querySelectorAll('#modal .bt-steps li')].map(e => e.textContent), day: state.campaign.currentDay })")
        check("4 Cancel · Bastion turn · day N, three steps", t1["title"] == f"Bastion turn · day {t1['day']}" and t1["steps"] == ["Who takes it", "Orders", "Review"], json.dumps(t1))
        pg.click("#modal .bt-next"); pg.wait_for_timeout(300)
        chips = pg.evaluate("() => [...document.querySelectorAll('#modal .bt-fac')].map(f => [...f.querySelectorAll('.bt-chips button')].map(b => b.textContent))")
        check("4 each facility: its order | Maintain", chips == [["Craft", "Maintain"], ["Harvest", "Maintain"]], json.dumps(chips))
        pg.click("#modal .bt-fac:has-text('Smithy') .bt-chips button:has-text('Craft')"); pg.wait_for_timeout(300)
        t2 = pg.evaluate("() => ({ select: !!document.querySelector('#modal .bt-fac.is-chosen select'), garden: document.querySelector('#modal .bt-fac:nth-of-type(2) .bt-chips button')?.disabled, locked: document.querySelector('#modal .bt-locked')?.textContent || '' })")
        check("4 the what picker, and the cap locks the next", t2["select"] and t2["garden"] is True and "No orders left" in t2["locked"], json.dumps(t2))

        # 5
        pg.click("#modal .bt-next"); pg.wait_for_timeout(300)
        r = pg.evaluate("() => ({ lines: [...document.querySelectorAll('#modal .bt-rline')].map(x => x.innerText.replace(/\\n/g, ' | ')), event: !!document.querySelector('#modal .bt-event') })")
        check("5 review: the order and its ready day; no event picker when orders were given", len(r["lines"]) == 1 and r["lines"][0].startswith("Smithy") and "Ready on day" in r["lines"][0] and not r["event"], json.dumps(r))
        before = pg.evaluate("() => state.timeEvents.length")
        pg.click("#modal .bt-next"); pg.wait_for_timeout(600)
        s = pg.evaluate("() => { const b = App.bastionCore.bastions()[0]; const t = state.bastionTurns[state.bastionTurns.length - 1]; return { orders: b.orders.length, status: b.orders[0]?.status, entries: t?.entries.length, events: state.timeEvents.length, next: state.bastionNextTurnDay, day: state.campaign.currentDay }; }")
        check("5 Finish records the order and its calendar entry", s["orders"] == 1 and s["status"] == "In Progress" and s["events"] == before + 1 and s["next"] > s["day"], json.dumps(s))
        tag = pg.evaluate(f"() => {{ HoldingsScreens.open('{bid}'); return document.querySelector('#modal .hd-fac .hd-tag')?.textContent; }}")
        check("5 the facility now shows its order", tag == "Craft", str(tag))
        pg.evaluate("async () => { Modal.close(); state.bastionNextTurnDay = state.campaign.currentDay; await Actions.commit('due again'); Forms.bastionTurn(); Forms.bastionTurnStep(3); }"); pg.wait_for_timeout(400)
        ev = pg.evaluate("() => !!document.querySelector('#modal .bt-event select')")
        pg.select_option("#modal .bt-event select", "Friendly Visitors")
        pg.click("#modal .bt-next"); pg.wait_for_timeout(600)
        last = pg.evaluate("() => state.bastionTurns[state.bastionTurns.length - 1].entries[0]")
        due = pg.evaluate("() => App.bastionTurnTiming().eventsDue.length")
        check("5 no orders means Maintain, with the event that came up", ev and last.get("maintain") is True and last.get("event") == "Friendly Visitors" and due == 0, json.dumps([last, due]))

        # 6
        pg.set_viewport_size({"width": 1280, "height": 800}); pg.wait_for_timeout(300)
        pg.evaluate("async () => { state.bastionNextTurnDay = state.campaign.currentDay; await Actions.commit('due'); AppNav.openGroup('holdings'); }"); pg.wait_for_timeout(700)
        d = pg.evaluate("""() => ({ side: [...document.querySelectorAll('.dk-channel')].map(e => e.textContent.trim()), on: document.querySelector('.dk-channel.is-on')?.textContent.trim(),
          inline: !!document.querySelector('#screen-holdings .hd-page.is-inline'), title: document.querySelector('#deskHead .dk-title')?.textContent, btn: document.querySelector('#deskHead .hd-take')?.textContent })""")
        check("6 desktop: the sidebar lists the bastions", d["side"][:3] == ["Tidewater Rock", "Facility reference", "Events table"] and d["on"] == "Tidewater Rock", json.dumps(d))
        check("6 desktop: the page in place, the turn in the header", d["inline"] and d["title"] == "Tidewater Rock" and d["btn"] == "Take the turn", json.dumps(d))

        # 7
        check("7 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
