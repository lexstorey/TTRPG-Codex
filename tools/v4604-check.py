#!/usr/bin/env python3
"""
tools/v4604-check.py — v46.4 Table and the DM Screen (design/table Main,
NextGame, Dice, Person, Coins, DM, Dossier, Desktop; IMPLEMENTATION step 15).

  1  Table has six channels in its strip (Party · Next game · Logs (v49.7) ·
     Dice · Coins · Docs) and the strip follows the one that is open
  2  Party: a card per player and the DM's row, each opening the profile
  3  Next game: the countdown card ticking, the dates after it, Set the dates
  4  Dice ledger: the totals, the last 8 sessions as bars, Who · 20s · 1s
     with 20s first; a person opens their page (‹ Dice ledger, their totals,
     Before the ledger, sessions newest first, each opening its form)
  5  Coins: which session each count was last updated after, red when older;
     Documents: the links with their kind, Add a link
  6  DM Screen (v46.34: 131's tabs and a player's page): the three counts in the strip, a row
     per player with what they know, opening their page (secrets with who else knows, plot
     hooks); DM-only secrets and All plot hooks stay
  7  desktop: the channel in the sidebar and the header, 12 sessions, the
     next game at the foot of the sidebar
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4604-check.py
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
  const ps = App.activeNonDmRoster(); const ids = ps.map(r => String(r.id));
  const day = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  state.sessions = Array.from({ length: 14 }, (_, i) => ({ id: 'ts' + i, number: 11 + i, date: day(-14 * (14 - i)), ones: 2, twenties: 3,
    byPlayer: { [ids[0]]: { ones: 1, twenties: i % 2 ? 2 : 1 } } }));
  state.diceBacklog = { [ids[0]]: { ones: 2, twenties: 4 } };
  state.playerCoins = {}; ps.forEach((r, j) => state.playerCoins[r.name] = { gold: 1290 + j, silver: 5, inspiration: 1, updatedAt: (j === 1 ? day(-40) : day(-1)) + 'T10:00:00Z' });
  const g = n => { const x = new Date(); x.setDate(x.getDate() + n); x.setHours(19, 0, 0, 0); return { iso: x.toISOString() }; };
  state.gameDates = [g(6), g(20), g(34)];
  state.documents = [{ id: 'doc1', title: 'Sailing house rules', url: 'https://docs.google.com/document/d/x', desc: '' }, { id: 'doc2', title: 'Player guide', url: 'https://example.com/guide.pdf', desc: '' }];
  state.officers = (state.officers || []); const qm = state.officers.find(o => o.role) ; if (qm) qm.name = ps[0].name;
  state.quests.forEach(q => { q.secret = false; }); state.npcs.forEach(n => { n.secret = false; });
  const q = state.quests[0]; q.secret = true; q.secretKnownBy = [ids[0], ids[1]];
  const n = state.npcs[0]; n.secret = true; n.secretKnownBy = [ids[0]];
  const n2 = state.npcs[1]; n2.secret = true; n2.secretKnownBy = [];
  state.plotHooks = [{ id: 'h1', title: 'The ledger in the cabin', ownerId: ids[0], sharedWith: [], status: 'Open', notes: 'A page names their family.', createdDay: 3 }];
  await Actions.commit('Seeded table'); return { ids, names: ps.map(r => r.name), q: q.title || q.name, qm: qm ? qm.role : '' }; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof TableScreens !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        seed = pg.evaluate(SEED); pg.wait_for_timeout(400)
        ids, names = seed["ids"], seed["names"]

        # 1
        pg.evaluate("() => AppNav.openChannel('table', 'party')"); pg.wait_for_timeout(500)
        tabs = pg.evaluate("() => [...document.querySelectorAll('#groupStrip .gs-tab')].map(t => t.textContent)")
        check("1 six channels in the strip", tabs == ["Party", "Next game", "Logs", "Dice", "Coins", "Docs"], json.dumps(tabs))
        pg.click("#groupStrip .gs-tab:has-text('Coins')"); pg.wait_for_timeout(500)
        lit = pg.evaluate("() => [document.querySelector('#groupStrip .gs-tab.is-on')?.textContent, TableScreens.view(), AppNav.here().channel]")
        check("1 tapping a tab opens it and lights it", lit == ["Coins", "coins", "coins"], json.dumps(lit))
        check("1 the old admin key lands on Party", pg.evaluate("() => JSON.stringify(App.channelFor('admin'))") == '{"group":"table","channel":"party"}')

        # 2
        pg.evaluate("() => AppNav.openChannel('table', 'party')"); pg.wait_for_timeout(400)
        party = pg.evaluate("() => ({ cards: [...document.querySelectorAll('.tb-pc')].map(c => [c.querySelector('.tb-pc-name').textContent.trim(), c.querySelector('small').textContent, (c.getAttribute('onclick') || '').includes('Forms.rosterMember')]), dm: document.querySelector('.tb-dm small')?.textContent || '' })")
        check("2 a card per player, opening their profile", len(party["cards"]) == len(names) and all(c[2] for c in party["cards"]), json.dumps(party))
        check("2 a player's ship role is on their card", not seed["qm"] or seed["qm"] in party["cards"][0][1], json.dumps(party["cards"][:1]))
        check("2 the DM's row", party["dm"].endswith("· DM"), party["dm"])

        # 3
        pg.evaluate("() => AppNav.openChannel('table', 'nextgame')"); pg.wait_for_timeout(1300)
        ng = pg.evaluate("() => ({ days: document.getElementById('cdDays')?.textContent, labels: [...document.querySelectorAll('.tb-cd-cell small')].map(e => e.textContent), after: [...document.querySelectorAll('.tb-after-row span')].map(e => e.textContent), set: !!document.querySelector('.tb-screen .tb-btn') })")
        check("3 the countdown ticks", ng["days"] in ("5", "6") and ng["labels"] == ["Days", "Hours", "Minutes", "Seconds"], json.dumps(ng))
        check("3 the dates after it, with how far off", ng["after"] == ["in 20 days", "in 34 days"], json.dumps(ng["after"]))
        check("3 Set the dates for the DM", ng["set"])

        # 4
        pg.evaluate("() => AppNav.openChannel('table', 'dice')"); pg.wait_for_timeout(400)
        # v49.1 retargeted: the ledger, the person's page and the game are 144's (design/dice).
        d = pg.evaluate("""() => ({ tiles: [...document.querySelectorAll('.dc-totals > div')].map(t => t.innerText.replace(/\\s+/g, ' ').trim()), cols: document.querySelectorAll('.dc-col').length,
          first: document.querySelector('.dc-crew [data-row]')?.innerText.replace(/\\s+/g, ' ').trim() })""")
        check("4 the totals and the button to count", [t.split(" ", 1)[1] if t.startswith("20 ") or t.startswith("1 ") else t for t in d["tiles"]] == ["42 natural 20s", "28 natural 1s"] and pg.locator(".dc-offer").count() == 1, json.dumps(d))
        check("4 the last 8 games as bars", d["cols"] == 8, str(d["cols"]))
        check("4 who rolled them, most 20s first", pg.evaluate("id => App.rosterEntries().find(r => String(r.id) === id).name", ids[0]) in d["first"], json.dumps(d))
        pg.click(f".dc-crew [data-key='{ids[0]}']"); pg.wait_for_timeout(400)
        pp = pg.evaluate("""() => ({ back: document.querySelector('#diceCount .dc-back').textContent.trim(), big: [...document.querySelectorAll('#diceCount .dc-sum b')].map(e => e.textContent),
          before: !!document.querySelector('#diceCount [data-key=before]'), rows: [...document.querySelectorAll('#diceCount .dc-line-what b')].map(e => e.textContent) })""")
        check("4 their page: ‹ Dice ledger", pp["back"] == "‹ Dice ledger", json.dumps(pp["back"]))
        check("4 their totals include before the ledger", pp["big"] == ["25", "16"] and pp["before"], json.dumps(pp))
        check("4 games newest first", len(pp["rows"]) == 15 and pp["rows"][0] == "Game 24", json.dumps(pp["rows"][:2]))
        pg.locator("#diceCount .dc-line[data-key]").first.click(); pg.wait_for_timeout(400)
        check("4 a game opens", pg.inner_text("#dcTitle") == "Game 24", pg.inner_text("#dcTitle"))
        pg.evaluate("() => DiceCount.close()"); pg.wait_for_timeout(300)

        # 5
        pg.evaluate("() => AppNav.openChannel('table', 'coins')"); pg.wait_for_timeout(400)
        c = pg.evaluate("() => [...document.querySelectorAll('.tb-coin')].map(r => [r.querySelector('small').textContent, r.querySelector('small').classList.contains('is-stale'), r.querySelector('.is-gold').textContent, r.querySelector('.is-gold').getBoundingClientRect().height < 24])")
        check("5 updated after the latest session", c[0][:2] == ["Updated after game 24", False], json.dumps(c[:2]))
        check("5 red when not updated since an older one", c[1][1] and c[1][0].startswith("Not updated since game"), json.dumps(c[1]))
        check("5 the gold never wraps", all(x[3] for x in c), json.dumps(c))
        pg.evaluate("() => AppNav.openChannel('table', 'documents')"); pg.wait_for_timeout(400)
        docs = pg.evaluate("() => [...document.querySelectorAll('.tb-doc-open')].map(a => [a.querySelector('b').textContent, a.querySelector('small').textContent])")
        check("5 documents with their kind", docs == [["Sailing house rules", "Google Docs"], ["Player guide", "PDF"]], json.dumps(docs))
        check("5 Add a link", pg.locator(".tb-btn:has-text('Add a link')").count() == 1)

        # 6
        pg.evaluate("() => AppNav.openGroup('dm')"); pg.wait_for_timeout(500)
        dm = pg.evaluate("""() => ({ tiles: [...document.querySelectorAll('#groupStrip .gs-tile')].map(t => t.innerText.replace(/\\s+/g, ' ')),
          rows: [...document.querySelectorAll('.dm-player')].map(r => [r.querySelector('b').textContent.split(' · ')[0], r.querySelector('small').textContent, r.querySelectorAll('.dm-pill').length]),
          tabs: [...document.querySelectorAll('.dm-tab')].map(e => e.textContent.trim().replace(/ \\d+$/, '')) })""")
        want = pg.evaluate("""() => { const all = Utils.secretRecords(); const solo = all.filter(i => !Utils.normaliseSecretIds(i.record.secretKnownBy).length).length;
          return [`${all.length - solo} Shared secrets`, `${solo} DM only`, `${(state.plotHooks || []).length} Plot hooks`]; }""")
        # v46.34 retargeted: the DM Screen is 131's tabs (Players · Every secret · Plot hooks) and a
        # player's page in place of the dossier card.
        check("6 the three counts in the strip", dm["tiles"] == want and want[0].startswith("2 "), json.dumps([dm["tiles"], want]))
        check("6 a row per player with what they know", len(dm["rows"]) == len(names) and dm["rows"][0] == [names[0], "Knows 2 secrets · 1 plot hook", 2] and dm["rows"][2][1] == "Nothing yet", json.dumps(dm["rows"][:3]))
        check("6 every secret and the plot hooks are their own tabs", dm["tabs"] == ["Players", "Every secret", "Plot hooks"], json.dumps(dm["tabs"]))
        pg.locator(".dm-player").first.click(); pg.wait_for_timeout(400)
        ds = pg.evaluate("() => ({ back: document.querySelector('#modal .dm-back')?.textContent.trim(), secrets: [...document.querySelectorAll('#modal .dm-secret small')].map(e => e.textContent), hooks: [...document.querySelectorAll('#modal .dm-page .ch-section:last-of-type .ch-row b')].map(e => e.textContent) })")
        check("6 their page: ‹ DM Screen", ds["back"] == "‹ DM Screen", json.dumps(ds))
        check("6 its secrets say who else knows", any(s.endswith(f"also {names[1]}") for s in ds["secrets"]) and any(s.endswith(f"only {names[0]}") for s in ds["secrets"]), json.dumps(ds["secrets"]))
        check("6 its plot hooks", ds["hooks"] == ["The ledger in the cabin"], json.dumps(ds["hooks"]))
        pg.evaluate("() => Modal.close()")

        # 7
        pg.set_viewport_size({"width": 1280, "height": 800}); pg.wait_for_timeout(400)
        pg.evaluate("() => AppNav.openChannel('table', 'dice')"); pg.wait_for_timeout(600)
        dk = pg.evaluate("""() => ({ on: document.querySelector('#deskNav .dk-channel.is-on')?.textContent.trim(), title: document.querySelector('#deskHead')?.innerText || '',
          cols: document.querySelectorAll('.dc-col').length, boxes: document.querySelectorAll('.dc-ledger [data-tap]').length, next: document.querySelector('#deskNav .dk-next')?.innerText.replace(/\\s+/g, ' ') || '' })""")
        check("7 the sidebar and header follow the channel", dk["on"] == "Dice ledger" and "Dice ledger" in dk["title"] and "42 natural 20s · 28 natural 1s" in dk["title"], json.dumps(dk))
        check("7 the chart shows 8 games, and the table has the boxes", dk["cols"] == 8 and dk["boxes"] >= 6, json.dumps(dk))
        check("7 the next game at the foot of the sidebar", dk["next"].startswith("Next game") and "in 6 days" in dk["next"], dk["next"])

        check("8 no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
