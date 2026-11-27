#!/usr/bin/env python3
"""
tools/v4266-check.py — v42.66.

  · Codex › Other: each sub-category's count is its own size — choosing
    Events no longer turns Treasure's count to 0 (Upcoming filtered it)
  · row tags are as wide as their text; they still end on one right edge
  · an organisation's chip counts members, with the person icon
  · story threads are compact rows (faces · place · counts), not cards
  · gods carry a favour tag: Patron, Favoured, Watchful, Indifferent,
    Displeased, Wrathful, Unknown — chosen in the editor, shown on the row,
    the sheet and as a filter

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4266-check.py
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


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          state.loot = [...Array(5)].map((_, i) => ({ id: 'l' + i, name: 'Loot ' + i, qty: 1 }));
          state.timeEvents = [{ id: 'e1', name: 'Past', day: 1, completed: true }, { id: 'e2', name: 'Soon', day: 999 }];
          state.npcs = ['Unknown','Friendly','Suspicious','Enemy'].map((a, i) => ({ id: 'n' + i, name: 'Person ' + i, status: 'Alive', attitude: a, location: 'Port Peril' }));
          state.orgs = [{ id: 'o1', name: 'Absalom Consortium', memberNpcIds: ['n0', 'n1', 'n2'] }];
          state.gods = [{ id: 'g1', name: 'Besmara', favour: 'Favoured', domains: ['Luck'] }, { id: 'g2', name: 'Asmodeus', favour: 'Wrathful' }, { id: 'g3', name: 'Gozreh' }];
          state.locations = [{ id: 'p1', name: 'Port Peril' }];
          state.quests = [{ id: 'q1', title: 'Job', status: 'Active', location: 'Port Peril', giverRef: { type: 'npc', id: 'n1' } }];
          Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('god'); }""")
        pg.wait_for_timeout(400)
        ver = pg.evaluate("APP_VERSION")
        check("version is v42.66 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 66), ver)

        print("\nGods' and Events' counts (their own categories since v46.11)")
        read = "() => [...document.querySelectorAll('#screen-codex .codex-type-chips .fchip')].map(c => c.textContent.trim().replace(/\\s+/g, ' ')).filter(t => /^(Gods|Events) /.test(t))"
        before = pg.evaluate(read)
        pg.evaluate("() => App.setCodexOverviewType('event')"); pg.wait_for_timeout(300)
        events = pg.evaluate(read)
        pg.evaluate("() => App.setCodexOverviewType('god')"); pg.wait_for_timeout(300)
        gods = pg.evaluate(read)
        check("the counts are the same whichever category is open", before == events == gods, str([before, events]))
        check("  Gods 3 · Events 2", before == ["Gods 3", "Events 2"], str(before))

        print("\nGod favour")
        rows = pg.evaluate("() => Object.fromEntries([...document.querySelectorAll('#screen-codex .lrow')].map(r => [r.querySelector('.lrow-title').textContent, [...r.querySelector('.chip').classList].filter(c => ['ok','warn','danger'].includes(c)).join('') + ':' + r.querySelector('.chip').textContent]))")
        check("rows show the favour tag with its tone", rows == {"Asmodeus": "danger:Wrathful", "Besmara": "ok:Favoured", "Gozreh": ":Unknown"}, str(rows))
        pg.evaluate("() => Forms.god('g3')"); pg.wait_for_timeout(500)
        opts = pg.evaluate("() => [...document.querySelectorAll('#godFavour option')].map(o => o.value)")
        check("the editor offers seven favours, in Details", opts == ["Patron", "Favoured", "Watchful", "Indifferent", "Displeased", "Wrathful", "Unknown"]
              and pg.evaluate("() => document.getElementById('godFavour').closest('.ed-section').dataset.edSection") == "details", str(opts))
        pg.select_option("#godFavour", "Patron")
        pg.locator("#modal .ed-footer .button.primary").click(); pg.wait_for_timeout(1200)
        check("  it saves", pg.evaluate("() => state.gods.find(g => g.id === 'g3').favour") == "Patron")
        pg.evaluate("() => { Modal.close(); App.openGod('g3'); }"); pg.wait_for_timeout(400)
        sheet = pg.evaluate("() => ({ chips: [...document.querySelectorAll('#modal .rs-chip')].map(c => c.className.replace('rs-chip ', '') + ':' + c.textContent), bg: getComputedStyle(document.querySelector('#modal .rs-chip-ok')).backgroundColor, fact: [...document.querySelectorAll('#modal .rs-fact')].map(f => f.innerText.replace(/\\s+/g, ' ').trim())[0] })")
        check("the sheet shows the favour as a green chip and a fact", "rs-chip-ok:Patron" in sheet["chips"] and sheet["bg"] == "rgb(207, 231, 189)" and sheet["fact"] == "Favour Patron — actively favours the party", str(sheet))
        pg.evaluate("() => { Modal.close(); App.setCodexFacet('god', 'favour', 'Wrathful'); }"); pg.wait_for_timeout(400)
        check("Favour is a filter", pg.evaluate("() => [...document.querySelectorAll('#screen-codex .lrow-title')].map(t => t.textContent)") == ["Asmodeus"])

        print("\nTags and counts")
        pg.evaluate("() => App.setCodexOverviewType('org')"); pg.wait_for_timeout(400)
        org = pg.evaluate("() => { const c = document.querySelector('#screen-codex .lrow .chip'); return { text: c.textContent.trim(), icon: !!c.querySelector('svg'), title: c.title, w: Math.round(c.getBoundingClientRect().width) }; }")
        check("an organisation's chip counts members with the person icon", org["text"] == "3" and org["icon"] and org["title"] == "3 members" and org["w"] <= 50, str(org))
        pg.evaluate("() => App.setCodexOverviewType('npc')"); pg.wait_for_timeout(500)
        tags = pg.evaluate("() => [...document.querySelectorAll('#screen-codex .row-tag-column')].map(t => { const r = t.getBoundingClientRect(); return [t.textContent.trim(), Math.round(r.width), Math.round(r.right), t.scrollWidth > t.clientWidth + 1]; })")
        widths = {t[0]: t[1] for t in tags}
        check("tags are as wide as their text", widths.get("Enemy", 99) < widths.get("Suspicious", 0), str(widths))
        check("  and still end on one right edge, unclipped", len({t[2] for t in tags}) == 1 and not any(t[3] for t in tags), str(tags))

        print("\nStory threads")
        pg.evaluate("() => { App.setCodexOverviewType('all'); window.scrollTo(0, 0); }"); pg.wait_for_timeout(400)
        card = pg.evaluate("() => { const c = document.querySelector('.codex-thread-card'); return { h: Math.round(c.getBoundingClientRect().height), name: c.querySelector('.ctc-name').textContent, faces: c.querySelectorAll('.ctc-face').length, sub: c.querySelector('.ch-text small')?.textContent, label: c.getAttribute('aria-label') }; }")
        # v46.31 (board A): place over "N quests · names", faces at the right.
        check("a thread is one compact row (≤ 64px): place, its quests in words, faces", card["h"] <= 64 and card["name"] == "Port Peril" and card["faces"] == 1 and card["sub"] == "1 quest · Job", str(card))
        check("  its quests are still in its label", card["label"].endswith("Job"), card["label"])

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
