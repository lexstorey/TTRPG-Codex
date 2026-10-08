#!/usr/bin/env python3
"""
tools/v4261-check.py — v42.61.

  · place rows count with icons: "13 [person] 4 [star]" instead of
    "13 NPCs · 4 quests", the words kept as the chip's title
  · tapping a category on the rail moves nothing: the tab icons are in before
    the first paint (they used to arrive a frame later and slide every chip
    ~23px right), and a condensed header stays condensed while scrolled
  · Who holds what keeps whole names: no clipped text at 360 or 390

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4261-check.py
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


SEED = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  state.locations = [{ id:'l1', name:'Port Peril', kind:'Settlement' }, { id:'l2', name:'Quent' }, { id:'l3', name:'Empty Isle' }];
  state.npcs = [...Array(30)].map((_, i) => ({ id:'n'+i, name:'Person '+i, status:'Alive', location: i < 13 ? 'Port Peril' : i === 13 ? 'Quent' : 'Elsewhere' }));
  state.quests = [...Array(20)].map((_, i) => ({ id:'q'+i, title:'Quest '+i, status:'Active', location: i < 4 ? 'Port Peril' : '' }));
  const names = ['Nimbus Tidebreaker', 'Kosilius Dawnrunner', 'Ash', 'Mira Saltwhistle'];
  state.roster = [App.dmRosterEntry(), ...names.map((n, i) => ({ id:'p'+i, name:n, role:'player' }))];
  state.playerItems = names.map((n, i) => ({ id:'pi'+i, name:'Item '+i, owner:n, rarity:['common','rare','uncommon','legendary'][i], qty:1 }));
  Utils.invalidateDerivedCaches?.(); App.go('codex'); }"""

# Records, every animation frame for ~40 frames, where the active chip is and
# whether the header is condensed.
RECORD = """() => { window.__f = []; const rec = () => { const r = document.querySelector('#screen-codex .codex-type-chips');
  const a = r?.querySelector('.fchip.active');
  window.__f.push([Math.round(a?.getBoundingClientRect().left), Math.round(r?.getBoundingClientRect().top),
    document.getElementById('screen-codex').classList.contains('codex-condensed')]);
  if (window.__f.length < 40) requestAnimationFrame(rec); }; requestAnimationFrame(rec); }"""


def tap_chip(pg, t):
    box = pg.evaluate(f"""() => {{ const c = [...document.querySelectorAll('#screen-codex .codex-type-chips .fchip')]
      .find(c => (c.getAttribute('onclick') || '').includes("'{t}'")); c.scrollIntoView({{ inline: 'nearest', block: 'nearest' }});
      const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }}""")
    pg.evaluate(RECORD)
    pg.touchscreen.tap(box[0], box[1])
    pg.wait_for_timeout(900)
    frames = pg.evaluate("() => window.__f")
    states = []
    for f in frames:
        if not states or states[-1] != f:
            states.append(f)
    return states


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        for width in (360, 390):
            ctx = b.new_context(viewport={"width": width, "height": 844}, has_touch=True, is_mobile=True)
            pg = ctx.new_page()
            pg.on("dialog", lambda d: d.dismiss())
            pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
            pg.goto(BASE, wait_until="load")
            pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
            pg.evaluate(SEED)
            pg.wait_for_timeout(500)
            if width == 360:
                ver = pg.evaluate("APP_VERSION")
                check("version is v42.61 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 61), ver)

                print("\nPlace rows count with icons")
                pg.evaluate("() => App.setCodexOverviewType('location')"); pg.wait_for_timeout(400)
                rows = pg.evaluate("""() => Object.fromEntries([...document.querySelectorAll('#screen-codex .place-row')].map(r => {
                  const c = r.querySelector('.chip.place-counts');
                  return [r.querySelector('.lrow-title').textContent.trim(), c ? { text: [...c.querySelectorAll('.place-count')].map(x => x.textContent.trim()).join(' '), title: c.title,
                    icons: c.querySelectorAll('svg').length, width: Math.round(c.getBoundingClientRect().width) } : null]; }))""")
                pp = rows.get("Port Peril") or {}
                check("Port Peril reads 13 and 4 beside two icons, no words", pp.get("text") == "13 4" and pp.get("icons") == 2, str(pp))
                check("  the words stay as its title", pp.get("title") == "13 NPCs · 4 quests", str(pp.get("title")))
                check("  it fits the 90px tag column", 0 < pp.get("width", 0) <= 90, str(pp.get("width")))
                q = rows.get("Quent") or {}
                check("a place with only NPCs shows one icon", q.get("text") == "1" and q.get("icons") == 1, str(q))
                check("a place with nothing linked has no count", rows.get("Empty Isle") is None, str(rows.get("Empty Isle")))

                print("\nThe category rail does not bounce")
                pg.evaluate("() => { App.setCodexOverviewType('all'); window.scrollTo(0, 0); }"); pg.wait_for_timeout(400)
                for t in ("quest", "npc", "all"):
                    states = tap_chip(pg, t)
                    check(f"tap {t}: the active chip moves once, straight to its place", len(states) <= 2, str(states))
                pg.evaluate("() => window.scrollTo(0, 600)"); pg.wait_for_timeout(400)
                for t in ("quest", "npc"):
                    states = tap_chip(pg, t)
                    check(f"scrolled, tap {t}: the header stays condensed and the rail stays put",
                          all(s[2] for s in states) and len({s[1] for s in states}) == 1 and len(states) <= 2, str(states))

            print(f"\nWho holds what at {width}px")
            pg.evaluate("() => { window.scrollTo(0, 0); App.setCodexOverviewType('other'); App.setCodexSubcategory('items'); }")
            pg.wait_for_timeout(400)
            cells = pg.evaluate("""() => [...document.querySelectorAll('.codex-inventory-table .pm-row:not(.pm-head-row) .pm-name')]
              .map(b => ({ name: b.textContent.trim(), clipped: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1, h: Math.round(b.getBoundingClientRect().height) }))""")
            check("every holder's name is whole (nothing clipped)", cells and not any(c["clipped"] for c in cells), str(cells))
            check("  rows keep a 44px target", all(c["h"] >= 44 for c in cells), str([c["h"] for c in cells]))
            check("  Nimbus Tidebreaker is in the table", any(c["name"] == "Nimbus Tidebreaker" for c in cells))
            ctx.close()

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
