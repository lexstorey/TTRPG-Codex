#!/usr/bin/env python3
"""
tools/v4425-check.py — v44.25 (Alex: connections, refined).

  1  a person's own location is not listed again under their connections
     (it is a fact at the top of the sheet)
  2  a record already tied by hand or by the data is not listed a second time
     under description references / mentioned in notes
  3  "Referenced by" rows have the small round picture
  4  "Show N more" on the sheet reveals the rest there, in one tap; the full
     view shows eight a section before folding

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4425-check.py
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


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  const img = 'assets/img/shackles-map-seed.webp';
  state.locations = [{ id: 'l1', name: 'Port Peril', kind: 'Settlement' }];
  const fans = ['Barefoot Samms', 'Bertha Chicken', 'Bikendi', 'Peppery Longfarthing', 'Pickles', 'Sully Scupper'].map((n, i) => ({ id: 'f' + i, name: n, notes: 'Likes Nimbus a great deal.', imageUrl: img, location: 'Quent' }));
  state.npcs = [
    { id: 'n1', name: 'Kerdak Bonefist', location: 'Port Peril', notes: 'Hurricane king.' },
    { id: 'n2', name: 'Nimbus', location: 'Quent', notes: '' },
    ...fans];
  state.orgs = [{ id: 'o1', name: 'Free Captains', memberNpcIds: ['n1'], notes: 'Led in name by Kerdak Bonefist.' }];
  state.maps = [];
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); }"""

DATA = """id => { const d = Utils.codexConnectionData({ type: 'npc', id });
  return d.categories.map(c => ({ group: c.group, key: c.key, title: c.title, items: c.items.map(i => i.type + ':' + (i.name || i.id)) })); }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof Utils.codexConnectionData === 'function'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(SEED)
        pg.wait_for_timeout(400)

        k = pg.evaluate(DATA, "n1")
        flat = [(c["group"], i) for c in k for i in c["items"]]
        check("1 Kerdak's own location is not a connection", not any("Port Peril" in i for _, i in flat), str(k))
        direct = [i for g, i in flat if g == "direct"]
        check("2 the organisation is a recorded tie", any("Free Captains" in i for i in direct), str(direct))
        refs = [i for g, i in flat if g == "reference"]
        check("2 and not listed again as a description reference", not any("Free Captains" in i for i in refs), str(refs))
        total = pg.evaluate("() => Utils.codexConnectionData({ type: 'npc', id: 'n1' }).totalRecords")
        check("2 the count matches what is listed", total == 1, str(total))

        pg.evaluate("() => App.openNpc('n2')")
        pg.wait_for_timeout(600)
        pg.evaluate("() => document.querySelectorAll('#modal details').forEach(d => d.open = true)")
        pg.wait_for_timeout(200)
        rows = pg.evaluate("""() => [...document.querySelectorAll('#modal .codex-connection-item')].filter(b => b.textContent.includes('View highlighted passages'))
          .map(b => ({ name: b.querySelector('b')?.textContent, avatar: !!b.querySelector('.codex-connection-avatar img'), hidden: !!b.closest('.cxn-row-hidden') }))""")
        check("3 Referenced by rows have a picture", len(rows) == 6 and all(r["avatar"] for r in rows), str(rows))
        shown = [r for r in rows if not r["hidden"]]
        check("4 the sheet shows the first three", len(shown) == 3, str(len(shown)))
        more = pg.locator("#modal .cxn-more").first
        check("4 with Show 3 more", more.count() and more.inner_text().strip() == "Show 3 more", more.inner_text() if more.count() else "")
        title = pg.evaluate("() => (document.querySelector('#modalTitle')?.textContent || '').trim()")
        more.click(); pg.wait_for_timeout(300)
        after = pg.evaluate("() => [...document.querySelectorAll('#modal .codex-connection-item')].filter(b => b.textContent.includes('View highlighted passages') && b.offsetParent).length")
        check("4 one tap shows all six, on the same sheet", after == 6 and pg.evaluate("() => (document.querySelector('#modalTitle')?.textContent || '').trim()") == title and pg.locator("#modal .cxn-more").count() == 0, f"{after} visible")

        pg.evaluate("() => App.openCodexConnections('npc', 'n2')")
        pg.wait_for_timeout(600)
        vis = pg.evaluate("() => [...document.querySelectorAll('.codex-connection-explorer .cx-row')].filter(r => !r.hidden).length")
        check("4 the full view shows all six without folding", vis >= 6 and pg.evaluate("() => [...document.querySelectorAll('.codex-connection-explorer .cx-more')].every(b => b.hidden)"), str(vis))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
