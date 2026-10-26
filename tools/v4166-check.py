#!/usr/bin/env python3
"""
tools/v4166-check.py — v41.66 Bastion screen, order cap, calendar entries, delete.

Boots the real app and drives the turn wizard, because three of the four
changes are behavioural and none of them can be read out of source:

  * the Ships stat is gone from a screen whose Fleet pane is already dead
  * a Bastion issues orderCap(level) orders per turn, not one per facility
  * each timed order books exactly one calendar entry on its due day, carries
    the Bastion's secrecy, and is ticked rather than deleted when resolved
  * deleting a Bastion works for the DM and is not offered to anyone else

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4166-check.py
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


# Two Bastions, each with four special facilities that carry real order options,
# so the cap has something to actually bite on.
FIXTURE = """
(level) => {
  state.bastionLevel = level;
  state.timeEvents = [];
  state.campaign.currentDay = 100;
  state.bastionNextTurnDay = 100;
  const special = ids => ids.map((id, i) => ({
    id: 'fac' + id + i, catalogueId: id, name: App.specialFacilityCatalogue().find(f => f.id === id).name,
    order: App.specialFacilityCatalogue().find(f => f.id === id).order,
    level: 5, status: 'Active', space: 'Roomy', hirelings: 1, durationDays: 7
  }));
  const make = (id, name, secret) => ({
    id, kind: 'Bastion', name, status: 'Active', location: 'Port Peril',
    secret: !!secret, visible: !secret, crew: 0, defenders: 0,
    basicFacilities: [], specialFacilities: special(['arcane-study', 'barrack', 'library', 'greenhouse']),
    orders: [], projects: [], notes: ''
  });
  state.fleet = [make('bA', 'Tideborn Mannor', false), make('bB', 'Tidewater Rock', true)];
  Store.normaliseCouncil(state);
  Render.all();
  return { bastions: state.fleet.length, cap: App.bastionOrderCap(level), facilities: App.bastionFacilityCap(level) };
}
"""


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 412, "height": 915})
        errors = []
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403"))
        page.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not ignore(m.text) else None)
        page.on("dialog", lambda d: d.dismiss())

        page.goto(BASE, wait_until="load")
        page.wait_for_timeout(2500)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            const who = (App.crewProfiles && App.crewProfiles()[0]);
            if (who) App.selectPlayer(who);
        """)
        page.wait_for_timeout(1200)
        page.evaluate("() => { Store.saveCloud = async () => {}; Store.saveLocal = () => {}; }")

        # --- 1 and 2: the screen ------------------------------------------
        print("\nThe Bastions screen")
        page.evaluate(FIXTURE, 9)
        page.evaluate("() => App.go('holdings')")
        page.wait_for_timeout(700)
        hero = page.evaluate("""() => {
          const host = document.getElementById('screen-holdings');
          return {
            // v46.3 (holdings/Main): the strip is the title, with the level and
            // its order allowance; the cards carry the figures.
            title: document.querySelector('#groupStrip .gs-title')?.textContent || '',
            sub: document.querySelector('#groupStrip .gs-aside')?.textContent || '',
            stats: [document.querySelector('#groupStrip .gs-aside')?.textContent || '', ...[...host.querySelectorAll('.hd-figs small')].map(d => d.textContent.trim())],
            nav: [...document.querySelectorAll('.navbtn')].map(b => b.textContent.trim())
          };
        }""")
        check("no Ships stat on the Bastions screen",
              not any("ship" in s.lower() for s in hero["stats"]), str(hero["stats"]))
        check("the screen is titled Holdings (its channel is Bastions)", hero["title"].strip() == "Holdings", hero["title"])
        check("the subtitle no longer mentions the fleet", "fleet" not in hero["sub"].lower(), hero["sub"])
        # v45.8: the bar's group is Holdings (PLAN D5); its channel is Bastions.
        holds = page.evaluate("() => [App.group('holdings')?.label, (App.groupChannels('holdings')[0] || {}).label]")
        check("the Holdings group's channel reads Bastions", holds == ["Holdings", "Bastions"], str(holds))
        check("the orders-per-turn allowance is shown",
              any("order" in s.lower() for s in hero["stats"]), str(hero["stats"]))

        # --- 3: the order cap ---------------------------------------------
        for level, expect in [(5, 1), (9, 2), (13, 3), (17, 4)]:
            info = page.evaluate(FIXTURE, level)
            check(f"level {level} allows {expect} order(s) per Bastion", info["cap"] == expect, str(info))

        print("\nThe cap in the wizard, at level 9")
        page.evaluate(FIXTURE, 9)
        page.evaluate("() => App.go('holdings')")
        page.wait_for_timeout(500)
        page.evaluate("() => Forms.bastionTurn('', true)")
        page.wait_for_timeout(400)
        page.evaluate("""() => {
          const who = App.nonDmRoster()[0];
          Forms.setBastionTurnActor(who.id);
          Forms.bastionTurnStep(2);
        }""")
        page.wait_for_timeout(400)

        def facility_ids(bastion="bA"):
            return page.evaluate("""(b) => {
              const row = (state.fleet || []).find(f => f.id === b);
              return row.specialFacilities.map(f => f.id);
            }""", bastion)

        fids = facility_ids()
        check("the fixture Bastion has four special facilities", len(fids) == 4, str(len(fids)))

        def pick(fid, bastion="bA"):
            page.evaluate("""([b, f]) => {
              const row = (state.fleet || []).find(x => x.id === b);
              const fac = row.specialFacilities.find(x => x.id === f);
              const opt = App.bastionOrderOptions(fac)[0];
              Forms.chooseBastionOption(b, f, opt.id);
            }""", [bastion, fid])
            page.wait_for_timeout(120)

        def chosen(bastion="bA"):
            return page.evaluate("""(b) => {
              const sec = [...document.querySelectorAll('.btw-bastion')]
                .find(s => s.querySelector('h3').textContent.includes(b));
              return {
                chosen: sec.querySelectorAll('.btw-fac.is-chosen').length,
                locked: sec.querySelectorAll('.btw-fac.is-locked').length,
                cap: sec.querySelector('.btw-cap')?.textContent || ''
              };
            }""", "Tideborn Mannor" if bastion == "bA" else "Tidewater Rock")

        pick(fids[0])
        state1 = chosen()
        check("one order taken leaves the rest open", state1["chosen"] == 1 and state1["locked"] == 0, str(state1))
        check("the allowance chip counts up", state1["cap"].startswith("1/2"), state1["cap"])

        pick(fids[1])
        state2 = chosen()
        check("at the cap, the remaining facilities lock",
              state2["chosen"] == 2 and state2["locked"] == 2, str(state2))
        check("the allowance chip reads full", state2["cap"].startswith("2/2"), state2["cap"])

        pick(fids[2])
        state3 = chosen()
        check("a third pick is refused", state3["chosen"] == 2, str(state3))

        other = chosen("bB")
        check("the cap is per Bastion, not shared",
              other["chosen"] == 0 and other["locked"] == 0, str(other))

        # Clearing one frees a slot again.
        page.evaluate("""([b, f]) => Forms.chooseBastionOption(b, f, '')""", ["bA", fids[1]])
        page.wait_for_timeout(150)
        state4 = chosen()
        check("clearing an order frees the slot",
              state4["chosen"] == 1 and state4["locked"] == 0, str(state4))

        # --- 4: calendar entries -------------------------------------------
        print("\nCalendar entries")
        pick(fids[1])
        pick(facility_ids("bB")[0], "bB")
        page.wait_for_timeout(150)
        page.evaluate("() => Actions.saveBastionTurn()")
        page.wait_for_timeout(600)

        booked = page.evaluate("""() => {
          const orders = (state.fleet || []).flatMap(b => (b.orders || []).map(o => ({...o, bastion: b.name, secret: b.secret})));
          return {
            orders: orders.map(o => ({id: o.id, due: o.dueDay, days: o.durationDays, event: o.timeEventId || '', bastion: o.bastion, secret: o.secret})),
            events: (state.timeEvents || []).map(e => ({name: e.name, day: e.day, secret: !!e.secret, visible: e.visible !== false, done: !!e.completed, ref: e.bastionOrderId || ''})),
            day: state.campaign.currentDay
          };
        }""")
        timed = [o for o in booked["orders"] if o["days"] > 0]
        check("orders were recorded", len(booked["orders"]) == 3, str(len(booked["orders"])))
        check("one calendar entry per timed order",
              len(booked["events"]) == len(timed), f"{len(booked['events'])} entries for {len(timed)} timed orders")
        check("every entry is linked back to its order",
              all(e["ref"] for e in booked["events"]) and all(o["event"] for o in timed))
        by_ref = {e["ref"]: e for e in booked["events"]}
        check("entries land on the order's due day",
              all(by_ref[o["id"]]["day"] == o["due"] for o in timed if o["id"] in by_ref),
              str([(o["due"], by_ref[o["id"]]["day"]) for o in timed if o["id"] in by_ref]))
        check("entries are named for the Bastion and facility",
              all("·" in e["name"] for e in booked["events"]), str([e["name"] for e in booked["events"]]))
        secret_events = [e for e in booked["events"] if "Tidewater" in e["name"]]
        check("a secret Bastion's entry stays secret",
              secret_events and all(e["secret"] and not e["visible"] for e in secret_events),
              str(secret_events))
        open_events = [e for e in booked["events"] if "Tideborn" in e["name"]]
        check("an open Bastion's entry is visible",
              open_events and all(not e["secret"] and e["visible"] for e in open_events),
              str(open_events))
        check("entries start incomplete", not any(e["done"] for e in booked["events"]))

        # Resolving ticks the entry rather than removing it.
        target = timed[0]
        page.evaluate("""(o) => {
          const bastion = (state.fleet || []).find(b => (b.orders || []).some(x => x.id === o));
          Forms.resolveBastionOrder(bastion.id, o);
        }""", target["id"])
        page.wait_for_timeout(400)
        page.evaluate("""(o) => {
          const bastion = (state.fleet || []).find(b => (b.orders || []).some(x => x.id === o));
          const box = document.getElementById('bastionOrderResult');
          if (box) box.value = 'Done';
          return Actions.resolveBastionOrder(bastion.id, o);
        }""", target["id"])
        page.wait_for_timeout(600)
        after = page.evaluate("""(o) => {
          const events = (state.timeEvents || []);
          const hit = events.find(e => String(e.bastionOrderId || '') === String(o));
          return { total: events.length, done: hit ? !!hit.completed : null };
        }""", target["id"])
        print("\nResolving an order")
        check("the entry is ticked, not deleted",
              after["total"] == len(booked["events"]) and after["done"] is True, str(after))

        # Calendar screen renders with the new entries present.
        page.evaluate("() => App.go('calendar')")
        page.wait_for_timeout(700)
        check("the Calendar screen still renders",
              page.evaluate("() => (document.getElementById('screen-calendar').innerHTML || '').length > 200"))

        # --- deleting a Bastion --------------------------------------------
        print("\nDeleting a Bastion")
        page.evaluate(FIXTURE, 9)
        becomes = """(role) => {
          const row = (state.roster || []).find(r => role === 'dm'
            ? String(r.role).toLowerCase() === 'dm'
            : String(r.role).toLowerCase() !== 'dm');
          if (row) App.selectPlayer(row.name);
          return App.isDM();
        }"""

        page.evaluate(becomes, "player")
        page.wait_for_timeout(900)
        check("the fixture player has no DM clearance", page.evaluate("() => App.isDM()") is False)
        page.evaluate("() => { Store.saveCloud = async () => {}; Store.saveLocal = () => {}; }")
        page.evaluate("() => Forms.bastion('bA')")
        page.wait_for_timeout(400)
        check("a player is not offered Delete in the Edit form", page.evaluate("""() =>
          ![...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Delete')"""))
        page.evaluate("() => Actions.deleteBastion('bA')")
        page.wait_for_timeout(400)
        check("a player calling delete directly is refused, not ignored",
              page.evaluate("() => (document.getElementById('toast')||{}).textContent || ''").lower().find("dm") >= 0
              and page.evaluate("() => (state.fleet || []).length") == 2)
        page.evaluate("() => Actions.confirmDeleteBastion('bA')")
        page.wait_for_timeout(400)
        check("a player cannot skip the dialog and destroy the record",
              page.evaluate("() => (state.fleet || []).length") == 2)
        page.evaluate("() => Modal.close()")
        page.wait_for_timeout(300)

        check("the DM has clearance", page.evaluate(becomes, "dm") is True)
        page.wait_for_timeout(900)
        page.evaluate("() => { Store.saveCloud = async () => {}; Store.saveLocal = () => {}; }")
        page.evaluate("() => Forms.bastion('bA')")
        page.wait_for_timeout(400)
        check("the DM is offered Delete in the Edit form", page.evaluate("""() =>
          [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Delete')"""))
        page.evaluate("""() => {
          const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Delete');
          if (b) b.click();
        }""")
        page.wait_for_timeout(500)
        check("Delete opens the type-the-name confirmation",
              page.evaluate("() => !!document.getElementById('cdelInput')"))
        check("Delete stays disabled until the name matches",
              page.evaluate("() => !!(document.getElementById('cdelGo') || {}).disabled"))
        page.evaluate("""() => {
          const i = document.getElementById('cdelInput');
          i.value = '  tideborn mannor ';   // case and padding must not matter
          App.checkDeleteName();
        }""")
        page.wait_for_timeout(200)
        check("a case-insensitive, padded name still matches",
              page.evaluate("() => !(document.getElementById('cdelGo') || {}).disabled"))
        page.evaluate("() => App.runConfirmedDelete()")
        page.wait_for_timeout(800)
        gone = page.evaluate("""() => ({
          fleet: (state.fleet || []).map(f => f.id),
          turns: (state.bastionTurns || []).flatMap(t => (t.entries || []).map(e => e.bastionId))
        })""")
        check("the DM's delete removes the Bastion", gone["fleet"] == ["bB"], str(gone["fleet"]))
        check("its turn entries go with it", "bA" not in gone["turns"], str(gone["turns"]))

        print("\nJS errors during the run:", errors or "none")
        if errors:
            failures.append("console errors")
        browser.close()

    print(f"\n{'PASS — Bastion screen, order cap, calendar entries and delete behave' if not failures else f'FAIL — {len(failures)}: {failures}'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
