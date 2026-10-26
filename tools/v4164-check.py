#!/usr/bin/env python3
"""
tools/v4164-check.py — v41.64 Council seating geometry and Head of Council.

Boots the real app and measures the rendered chamber, because the two things
most likely to be wrong here cannot be read out of the source:

  1. Whether seats actually overlap. Council.layout() places axis-aligned boxes
     along a curve, and "far enough apart along the curve" is not the same as
     "not overlapping" — a diagonal neighbour can clear the spacing and still
     collide. The layout has its own measuring pass, but a pass that grades its
     own homework is worth nothing until a browser agrees.

  2. Whether allegiance really reads left to right. That promise is printed on
     the screen ("Against the party on the left. With the party on the right.")
     and it is a property of the rendered x coordinates, not of the source.

Also covers the single-head rule end to end: appoint, replace, change the head's
allegiance, step down, remove them from the Council, delete the NPC.

v46.6: the council is drawn by allegiance (122-council.js, design/council);
the chamber (37's Render.council) is no longer shown and App.go('council')
opens the new page. This check now shows #screen-council itself to measure
37's seating, and still drives the head rule through the member sheet.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4164-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
ORDER = ["hostile", "opposed", "undecided", "supportive", "allied"]

failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


# Disposable fixture. Council membership is metadata on canonical NPC records,
# so the fixture is just NPCs — no second store to keep in step.
FIXTURE = """
([names, counts]) => {
  state.npcs = [];
  let i = 0;
  for (const [level, n] of Object.entries(counts)) {
    for (let k = 0; k < n; k++) {
      state.npcs.push({
        id: 'cc' + i, name: names[i] || ('Lord ' + (i + 1)),
        attitude: 'Indifferent', status: 'Alive', location: 'Port Peril',
        job: 'Pirate Lord', race: 'Human', notes: '', imageUrl: '',
        secret: false, visible: true,
        council: true, councilAllegiance: level, pirateLord: true
      });
      i++;
    }
  }
  state.councilHeadNpcId = '';
  Store.normaliseCouncil(state);
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-council').classList.add('active');
  activeScreen = 'council';
  Render.council();
  return state.npcs.length;
}
"""

MEASURE = """
() => {
  const chamber = document.querySelector('.council-chamber');
  const wrap = document.querySelector('.council-chamber-wrap');
  if (!chamber) return { chamber: null, seats: [], legend: [], summary: [], guides: 0, wrap: null };
  const c = chamber.getBoundingClientRect();
  const seats = [...document.querySelectorAll('.council-seat')].map(el => {
    const r = el.getBoundingClientRect();
    return {
      name: el.querySelector('.council-seat-name').textContent,
      clipped: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
      label: el.getAttribute('aria-label'),
      head: el.classList.contains('is-head'),
      allegiance: [...el.classList].find(n => n.startsWith('allegiance-')),
      x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height / 2,
      w: r.width, h: r.height, left: r.left - c.left, top: r.top - c.top
    };
  });
  return {
    chamber: { w: c.width, h: c.height },
    wrap: wrap ? { w: wrap.getBoundingClientRect().width, scrollW: wrap.scrollWidth } : null,
    seats,
    legend: [...document.querySelectorAll('.council-legend-item')].map(e => e.textContent.trim()),
    summary: [...document.querySelectorAll('.council-summary > span')].map(e => e.textContent.trim()),
    guides: document.querySelectorAll('.council-guides path').length
  };
}
"""


# 43-motion.js routes App.go through a View Transition, so the screen swap lands
# a frame or two after the call returns. Reading the DOM synchronously after
# App.go measures the screen you just left.
def seed(page, payload):
    page.evaluate(FIXTURE, payload)
    page.wait_for_timeout(500)


def overlaps(a, b):
    return not (a["left"] + a["w"] <= b["left"] + 0.5 or b["left"] + b["w"] <= a["left"] + 0.5
                or a["top"] + a["h"] <= b["top"] + 0.5 or b["top"] + b["h"] <= a["top"] + 0.5)


def audit(title, data, counts, expect_head=None, max_height=640):
    print(f"\n{title}")
    seats, ch = data["seats"], data["chamber"]
    total = sum(counts.values())
    print(f"       chamber {ch['w']:.0f} x {ch['h']:.0f}, {len(seats)} seats, {data['guides']} guide rows")

    check("every member seated exactly once", len(seats) == total, f"{len(seats)} of {total}")
    check("chamber height stays bounded", ch["h"] <= max_height, f"{ch['h']:.0f}px")

    clashes = [(a["name"], b["name"]) for i, a in enumerate(seats) for b in seats[i + 1:] if overlaps(a, b)]
    check("no overlapping seat footprints", not clashes, str(clashes[:3]))

    check("no seat clips its own portrait or name",
          not [s["name"] for s in seats if s["clipped"]],
          str([s["name"] for s in seats if s["clipped"]][:3]))
    check("no seat clipped by the chamber",
          all(s["left"] >= -0.5 and s["left"] + s["w"] <= ch["w"] + 0.5
              and s["top"] >= -0.5 and s["top"] + s["h"] <= ch["h"] + 0.5 for s in seats))

    body = [s for s in seats if not s["head"]]
    if body:
        keyed = [(ORDER.index(s["allegiance"].replace("allegiance-", "")), s["x"]) for s in body]
        by_x = [k for k, _ in sorted(keyed, key=lambda t: t[1])]
        check("allegiance reads left to right", by_x == sorted(k for k, _ in keyed), str(by_x))

    heads = [s for s in seats if s["head"]]
    if expect_head is None:
        check("no head seat while the post is vacant", not heads)
    else:
        check("exactly one head seat", len(heads) == 1)
        if heads:
            h = heads[0]
            check("the head is the appointed lord", expect_head in h["name"], h["name"])
            check("the head seat is centred", abs(h["x"] - ch["w"] / 2) < 1.5)
            check("the head sits above everyone", all(h["y"] <= s["y"] + 0.5 for s in seats))
            others = [abs(s["x"] - ch["w"] / 2) for s in seats if not s["head"]]
            check("no lord sits more central than the head", not others or min(others) > 2)
            check("the head is named for screen readers", "Head of Council" in (h["label"] or ""))
            check("the head is not also in the rows",
                  sum(1 for s in seats if expect_head in s["name"]) == 1)

    for level, n in counts.items():
        entry = next((l for l in data["legend"] if l.lower().startswith(level)), "")
        check(f"legend keeps the {level} count ({n})", entry.rstrip().endswith(str(n)), entry)


def main():
    names = ["Scrimsaw", "Arronax Endymion", "Dobourne Rorie", "Hardluck Massey", "Jolis Raffles",
             "Kerdak Bonefist", "Lady Cerise Bloodmourn", "Mase Darimar", "The Master of Gales",
             "Tsadok Goldtooth", "Avimar Sorrinash", "Tessa Fairwind"] + [f"Lord {i}" for i in range(40)]
    reported = {"hostile": 1, "opposed": 0, "undecided": 9, "supportive": 1, "allied": 1}

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        errors = []
        # The Supabase SDK is a CDN script; a sandbox with no egress fails it and
        # that is not this release's problem.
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
        # Never write this fixture to the cloud or to local storage.
        page.evaluate("() => { Store.saveCloud = async () => {}; Store.saveLocal = () => Store.normaliseCouncil(state); }")

        seed(page, [names, reported])
        audit("Alex's distribution — 1 hostile / 0 opposed / 9 undecided / 1 supportive / 1 allied",
              page.evaluate(MEASURE), reported)

        # Appoint through the member sheet, which is the only route a user has.
        page.evaluate("""() => {
          Council.openMember('cc1');
          document.getElementById('councilMemberHead').checked = true;
          return Actions.saveCouncilMember('cc1');
        }""")
        page.wait_for_timeout(350)
        d = page.evaluate(MEASURE)
        audit("Head appointed from the member sheet", d, reported, expect_head="Arronax")
        check("summary names the current head", any("Arronax" in s for s in d["summary"]), str(d["summary"]))
        check("every member counts as a Pirate Lord",
              any(s.startswith("12") and "Pirate Lord" in s for s in d["summary"]), str(d["summary"]))

        # Leadership and allegiance are independent.
        page.evaluate("""() => {
          Council.openMember('cc1');
          document.querySelector('input[name="councilMemberAllegiance"][value="hostile"]').checked = true;
          return Actions.saveCouncilMember('cc1');
        }""")
        page.wait_for_timeout(350)
        d = page.evaluate(MEASURE)
        head = next((s for s in d["seats"] if s["head"]), None)
        print("\nHead changes allegiance")
        check("the head keeps the central seat", bool(head) and abs(head["x"] - d["chamber"]["w"] / 2) < 1.5)
        check("the head takes the new colour", bool(head) and head["allegiance"] == "allegiance-hostile")
        check("the head is counted in the new faction",
              any(l.lower().startswith("hostile") and l.rstrip().endswith("2") for l in d["legend"]), str(d["legend"]))

        # One head, always.
        page.evaluate("() => { Council.setHead('cc1'); Council.setHead('cc2'); Render.council(); }")
        d = page.evaluate(MEASURE)
        print("\nA second appointment replaces the first")
        check("only one head seat exists", sum(1 for s in d["seats"] if s["head"]) == 1)
        check("the later appointment wins", next(s for s in d["seats"] if s["head"])["name"] == names[2])

        # Stepping down.
        page.evaluate("""() => {
          Council.openMember('cc2');
          document.getElementById('councilMemberHead').checked = false;
          return Actions.saveCouncilMember('cc2');
        }""")
        page.wait_for_timeout(350)
        d = page.evaluate(MEASURE)
        print("\nHead steps down")
        check("the head seat is released", not any(s["head"] for s in d["seats"]))
        check("the former head is still seated once",
              sum(1 for s in d["seats"] if s["name"] == names[2]) == 1)

        # Removal and deletion must not leave a dangling reference.
        page.evaluate("() => { Council.setHead('cc1'); Render.council(); }")
        page.evaluate("() => { Council.openMember('cc1'); return Actions.removeCouncilNpc('cc1'); }")
        page.wait_for_timeout(350)
        d = page.evaluate(MEASURE)
        print("\nHead removed from the Council")
        check("the reference is cleared", not any(s["head"] for s in d["seats"]))
        check("the removed lord is no longer seated", not any("Arronax" in s["name"] for s in d["seats"]))
        check("the remaining lords are untouched", len(d["seats"]) == 11)

        seed(page, [names, reported])
        page.evaluate("() => { Council.setHead('cc2'); Render.council(); }")
        page.evaluate("() => { state.npcs = state.npcs.filter(n => n.id !== 'cc2'); Store.normaliseCouncil(state); Render.council(); }")
        d = page.evaluate(MEASURE)
        print("\nHead NPC deleted outright")
        check("no orphaned head seat", not any(s["head"] for s in d["seats"]))
        check("the stored id is cleared", page.evaluate("() => state.councilHeadNpcId") == "")

        # Shapes the seating has to survive.
        for title, counts in [
            ("All twelve undecided", {"undecided": 12}),
            ("A single member", {"allied": 1}),
            ("A large council of 24", {"hostile": 5, "opposed": 4, "undecided": 8, "supportive": 4, "allied": 3}),
            ("A 36-lord council", {"hostile": 8, "opposed": 7, "undecided": 7, "supportive": 7, "allied": 7}),
            ("A 45-lord council", {"hostile": 9, "opposed": 9, "undecided": 9, "supportive": 9, "allied": 9}),
            ("Every faction populated", {"hostile": 2, "opposed": 2, "undecided": 2, "supportive": 2, "allied": 2}),
        ]:
            seed(page, [names, counts])
            audit(title, page.evaluate(MEASURE), counts)

        # Narrow screen: scroll sideways, never grow downward, never shrink the
        # portraits and names past readability.
        page.set_viewport_size({"width": 390, "height": 844})
        seed(page, [names, reported])
        page.evaluate("() => { Council.setHead('cc1'); Render.council(); }")
        d = page.evaluate(MEASURE)
        print("\nAt 390px")
        print(f"       wrapper {d['wrap']['w']:.0f} visible of {d['wrap']['scrollW']:.0f}")
        check("the chamber scrolls sideways, not down",
              d["wrap"]["scrollW"] > d["wrap"]["w"] and d["chamber"]["h"] <= 640)
        check("seats keep their full size on a phone",
              all(s["w"] >= 78 for s in d["seats"] if not s["head"]))
        check("every seat is still reachable", len(d["seats"]) == 12)
        check("every seat is a focusable, named button", page.evaluate("""() => {
          const seats = [...document.querySelectorAll('.council-seat')];
          return seats.length > 0 && seats.every(s => s.tagName === 'BUTTON' && s.tabIndex >= 0
            && (s.getAttribute('aria-label') || '').length > 3);
        }"""))

        # An empty council shows its empty state, not an empty chamber.
        page.set_viewport_size({"width": 1440, "height": 1000})
        page.evaluate("() => { state.npcs = []; state.councilHeadNpcId = ''; Render.council(); }")
        print("\nEmpty council")
        check("the empty state replaces the chamber", page.evaluate(
            "() => !!document.querySelector('.council-empty') && !document.querySelector('.council-chamber')"))

        print("\nJS errors during the run:", errors or "none")
        if errors:
            failures.append("console errors")
        browser.close()

    print(f"\n{'PASS — council seating and leadership behave' if not failures else f'FAIL — {len(failures)}: {failures}'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
