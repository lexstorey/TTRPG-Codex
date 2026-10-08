#!/usr/bin/env python3
"""
tools/v4176-check.py — phase 4: the Connections sheet.

  * Categories fold away. Long ones start closed.
  * A chart no longer lists its own markers: they are on the chart you are
    looking at.
  * The filter chips are styled for the parchment sheet instead of the dark
    screens, where they measured about 1.2:1, and the search clear button no
    longer renders as a stray empty box.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4176-check.py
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


def contrast(rgb_a, rgb_b):
    def lum(rgb):
        vals = [int(v) / 255 for v in rgb]
        f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
        r, g, b = [f(v) for v in vals]
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    a, b = lum(rgb_a), lum(rgb_b)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def parse(css_colour):
    return [x.strip() for x in css_colour.replace("rgba(", "").replace("rgb(", "").rstrip(")").split(",")[:3]]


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
        page.wait_for_timeout(2400)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            App.selectPlayer(App.nonDmRoster()[0].name);
        """)
        page.wait_for_timeout(1000)
        page.evaluate("() => { Store.saveCloud = async () => true; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.76 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 76), ver)

        made = page.evaluate("""() => {
          // A chart with plenty of markers, and a Place with matching photos.
          state.maps = (state.maps || []).filter(m => m.id !== 'chart_eyes');
          const pins = Array.from({ length: 9 }, (_, i) => ({
            id: 'pin' + i, label: ['Giant Stairs','Giant Dock','Shipwreck','Tideborn Mannor','Ruins','Demon Harpy Peak','Large Corral','Plague House','Horny Cows'][i],
            kind: 'place', type: 'Chart marker', x: 10 + i, y: 10 + i
          }));
          state.maps.push({ id:'chart_eyes', name:'Island of Empty Eyes', chartType:'place', pins, notes:'' });
          state.locations = (state.locations || []).filter(l => l.id !== 'loc_eyes');
          state.locations.push({ id:'loc_eyes', name:'Island of Empty Eyes', kind:'Island', region:'The Shackles', summary:'', gallery:[] });
          state.npcs = (state.npcs || []).filter(n => n.id !== 'npc_eyes');
          state.npcs.push({ id:'npc_eyes', name:'Mott', status:'Living', notes:'Lives on the Island of Empty Eyes.' });
          Utils.invalidateDerivedCaches?.();
          const data = Utils.codexConnectionData({ type:'map', id:'chart_eyes' });
          return { keys: data.categories.map(c => c.key) };
        }""")
        check("a chart no longer lists its own markers", "markers" not in made["keys"], str(made["keys"]))
        check("  but it still has other connections", len(made["keys"]) > 0, str(made["keys"]))

        page.evaluate("() => App.openCodexConnections('map', 'chart_eyes')")
        page.wait_for_timeout(600)
        text = page.evaluate("() => document.getElementById('modal')?.textContent || ''")
        check("the sheet opens for the chart", "Island of Empty Eyes" in text)
        check("  with no Markers section", "Markers" not in text, text[:120])

        # v42.59: the full view's sections are .cx-section (Connections-sheet.html).
        cats = page.evaluate("""() => [...document.querySelectorAll('.cx-section, .codex-connection-explorer-group')].map(d => ({
          tag: d.tagName, open: d.open, count: d.querySelectorAll('.cx-row, .codex-connection-item, .codex-connection-row, button.codex-connection').length,
          summary: d.querySelector('summary') ? d.querySelector('summary').tagName : null }))""")
        check("every category is collapsible", cats and all(c["tag"] == "DETAILS" and c["summary"] == "SUMMARY" for c in cats), str(cats))
        toggled = page.evaluate("""() => { const d = document.querySelector('.cx-section, .codex-connection-explorer-group');
          const was = d.open; d.querySelector('summary').click(); const now = d.open; d.open = was; return was !== now; }""")
        check("  and tapping the heading folds it", toggled is True)

        threshold = page.evaluate("""() => {
          const mk = n => ({ key:'test', title:'Location views', group:'direct', tone:'sea',
            items: Array.from({ length: n }, (_, i) => ({ type:'locationView', id:'x' + i, name:'View ' + i, kind:'Location view', reason:'', status:'' })) });
          const ref = { type:'map', id:'chart_eyes' };
          const small = Components.codexConnectionGroup(ref, mk(4), { full:true });
          const big = Components.codexConnectionGroup(ref, mk(9), { full:true });
          const openOf = html => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild.open; };
          return { small: openOf(small), big: openOf(big) };
        }""")
        check("a short category starts open", threshold["small"] is True, str(threshold))
        check("  and a long one starts collapsed", threshold["big"] is False, str(threshold))

        chips = page.evaluate("""() => {
          const wrap = document.querySelector('.cx-type-rail, .codex-connection-filters');
          const idle = [...wrap.querySelectorAll('.cx-chip, .fchip')].find(c => !c.classList.contains('active'));
          const active = wrap.querySelector('.cx-chip.active, .fchip.active');
          const sheet = getComputedStyle(document.querySelector('#modal .modal-body, #modal') ).backgroundColor;
          const bg = (el) => { let n = el; while (n) { const c = getComputedStyle(n).backgroundColor; if (c && !c.includes('rgba(0, 0, 0, 0)')) return c; n = n.parentElement; } return 'rgb(239,228,195)'; };
          return { idleColour: getComputedStyle(idle).color, idleOn: bg(idle.parentElement),
                   activeColour: getComputedStyle(active).color, activeOn: getComputedStyle(active).backgroundColor };
        }""")
        idle_ratio = contrast(parse(chips["idleColour"]), parse(chips["idleOn"]))
        active_ratio = contrast(parse(chips["activeColour"]), parse(chips["activeOn"]))
        check("an unselected chip is readable on the sheet", idle_ratio >= 4.5, f"{idle_ratio:.2f}:1 ({chips['idleColour']})")
        check("the selected chip still reads", active_ratio >= 4.5, f"{active_ratio:.2f}:1")

        clear = page.evaluate("""() => { const btn = document.querySelector('.codex-connection-explorer .search-clear');
          const input = document.querySelector('.codex-connection-explorer input[type="search"]');
          const hidden = getComputedStyle(btn).display;
          input.value = 'giant'; App.searchCodexConnections(input);
          const shown = getComputedStyle(btn).display;
          const r = btn.getBoundingClientRect(), ir = input.getBoundingClientRect();
          const inside = r.top >= ir.top - 1 && r.bottom <= ir.bottom + 1 && r.right <= ir.right + 1;
          input.value = ''; App.searchCodexConnections(input);
          return { hidden, shown, inside, hiddenAgain: getComputedStyle(btn).display };
        }""")
        check("the clear button is hidden until you type", clear["hidden"] == "none" and clear["hiddenAgain"] == "none", str(clear))
        check("  and sits inside the search field, not as a stray box below it",
              clear["shown"] != "none" and clear["inside"], str(clear))

        search = page.evaluate("""() => { const input = document.querySelector('.codex-connection-explorer input[type="search"]');
          input.value = 'mott'; App.searchCodexConnections(input);
          // v42.59: count visible rows in the rebuilt view's sections.
          const rows = () => [...document.querySelectorAll('.cx-row')].filter(r => !r.hidden && !r.closest('[hidden]')).length;
          const shown = rows();
          input.value = ''; App.searchCodexConnections(input);
          document.querySelectorAll('.cx-section').forEach(s => { s.dataset.expanded = '1'; s.open = true; });
          App.applyCodexConnectionFilters(document.querySelector('.codex-connection-explorer'));
          return { shown, all: rows() }; }""")
        check("search still narrows the sheet", search["shown"] < search["all"], str(search))

        page.evaluate("() => { Modal.close(); App.openNpc('npc_eyes'); }")
        page.wait_for_timeout(500)
        hub = page.evaluate("""() => { const d = document.querySelector('.cxn-cluster');
          return d ? { tag: d.tagName, summary: !!d.querySelector('summary.cxn-cluster-head') } : null; }""")
        check("hub clusters are collapsible too", hub and hub["tag"] == "DETAILS" and hub["summary"], str(hub))

        page.evaluate("() => Modal.close()")
        for scr in ("overview", "codex", "maps", "fleet", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(180)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
