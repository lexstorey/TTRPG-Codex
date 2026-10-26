#!/usr/bin/env python3
"""
tools/v45081-check.py — v45.8.1 (each group's strip, the sticky header and
its condensed state: design/shell Ship, Calendar, Condensed and the strips of
ship/Main, calendar/Main, holdings/Main, table/Main, table/DM;
design/structure step 3 items 2–3).

  1  Ship: the ship's name, captain and At sea / Anchored, and its channels
     as tabs with the open pane lit; a tab switches pane; Fleet off drops
     its tab; Ship's old pane chips are hidden
  2  Calendar: weekday · moon over the date, Calendar · Crafting tabs;
     simple days read "Day N"
  3  Holdings, Table and DM have their strip; Codex, Maps, Menu and
     Settings have none
  4  the bar and the strip stay put; the Codex's search and rail and Maps'
     header sit under them, and --sticky-offset is the header's height
  5  past 120px it condenses (a 48px bar, the strip's title folds, tabs stay)
     and holds until under 40px
  6  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v45081-check.py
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


STRIP = """() => { const s = document.getElementById('groupStrip'); return { hidden: s.hidden, group: s.dataset.group,
  title: s.querySelector('.gs-title')?.textContent || '', aside: s.querySelector('.gs-aside')?.textContent || '',
  kicker: s.querySelector('.gs-kicker')?.textContent || '', tabs: [...s.querySelectorAll('.gs-tab')].map(t => t.textContent),
  on: s.querySelector('.gs-tab.is-on')?.textContent || '' }; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof GroupStrip !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
          state.settings.scavengeMode = false; state.ship.name = 'The Eternal'; state.ship.currentCrew = 72;
          const cap = state.officers.find(o => o.role === 'Captain'); cap.name = 'Guy';
          for (let i = 0; i < 40; i++) state.npcs.push({ id: 'v45081-' + i, name: 'Filler ' + i, attitude: 'Neutral' });
          App.setShipPane('helm'); App.go('overview'); }""")
        pg.wait_for_timeout(400)

        # 1
        s = pg.evaluate(STRIP)
        # v46.1 (ship/Main): the strip names the kind of ship and its captain; Anchored shows only when it is.
        check("1 Ship: the ship's name and its captain", s["title"] == "The Eternal" and "Captain Guy" in s["aside"] and "At sea" not in s["aside"], json.dumps(s))
        check("1 its channels as tabs, Helm lit", s["tabs"] == ["Helm", "Stores", "Loadout", "Actions", "Fleet", "Favour"] and s["on"] == "Helm", json.dumps(s))
        check("1 Ship's own pane chips are hidden", pg.evaluate("() => { const c = document.querySelector('#screen-overview .ship-pane-chips'); return !c || getComputedStyle(c).display === 'none'; }"))
        pg.locator("#groupStrip .gs-tab", has_text="Loadout").click(); pg.wait_for_timeout(300)
        check("1 a tab switches pane and lights", pg.evaluate("() => App.shipPane()") == "loadout" and pg.evaluate(STRIP)["on"] == "Loadout")
        pg.evaluate("() => App.toggleScavengeMode(true)"); pg.wait_for_timeout(300)
        check("1 Anchored shows in the strip", "Anchored · no supplies spent" in pg.evaluate(STRIP)["aside"])
        pg.evaluate("async () => { App.toggleScavengeMode(false); state.campaign.features.fleet = false; await Actions.commit('t'); }"); pg.wait_for_timeout(300)
        check("1 Fleet off drops its tab", "Fleet" not in pg.evaluate(STRIP)["tabs"], json.dumps(pg.evaluate(STRIP)["tabs"]))
        pg.evaluate("async () => { state.campaign.features.fleet = true; await Actions.commit('t'); }")

        # 2
        pg.evaluate("() => App.go('calendar')"); pg.wait_for_timeout(400)
        s = pg.evaluate(STRIP)
        want = pg.evaluate("() => [Calendar.formatAR(state.campaign.currentDay), Calendar.weekday(state.campaign.currentDay).name]")
        check("2 Calendar: weekday · moon over the date", s["title"] == want[0] and s["kicker"].startswith(want[1] + " · ") and "full" in s["kicker"], json.dumps(s))
        # v46.2: Events is a channel of Calendar.
        check("2 Calendar · Events · Crafting tabs, Calendar lit", s["tabs"] == ["Calendar", "Events", "Crafting"] and s["on"] == "Calendar", json.dumps(s))
        pg.locator("#groupStrip .gs-tab", has_text="Crafting").click(); pg.wait_for_timeout(400)
        check("2 the Crafting tab opens Crafting", pg.evaluate("() => activeScreen") == "crafting" and pg.evaluate(STRIP)["on"] == "Crafting")
        pg.evaluate("async () => { state.campaign.calendar = 'simple'; await Actions.commit('t'); App.go('calendar'); }"); pg.wait_for_timeout(300)
        check("2 simple days read Day N", pg.evaluate(STRIP)["title"] == f"Day {pg.evaluate('() => state.campaign.currentDay')}", json.dumps(pg.evaluate(STRIP)))
        pg.evaluate("async () => { state.campaign.calendar = 'golarion'; await Actions.commit('t'); }")

        # 3
        got = {}
        for screen in ("holdings", "admin", "dmscreen", "codex", "maps", "menu", "more"):
            pg.evaluate(f"() => App.go('{screen}')"); pg.wait_for_timeout(300)
            st = pg.evaluate(STRIP)
            got[screen] = "" if st["hidden"] else st["title"]
        check("3 Holdings, Table and DM have strips", got["holdings"] == "Holdings" and got["admin"] == "Table" and got["dmscreen"] == "DM Screen", json.dumps(got))
        check("3 Codex, Maps, Menu and Settings don't", not any(got[k] for k in ("codex", "maps", "menu", "more")), json.dumps(got))

        # 4
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('npc'); }"); pg.wait_for_timeout(400)
        pg.evaluate("() => window.scrollTo(0, 900)"); pg.wait_for_timeout(400)
        r = pg.evaluate("""() => { const bar = document.querySelector('.campaign-bar').getBoundingClientRect();
          return { bar: Math.round(bar.top), barH: Math.round(bar.height), search: Math.round(document.querySelector('#screen-codex .codex-global-search').getBoundingClientRect().top),
            rail: Math.round(document.querySelector('#codexCategoryRail').getBoundingClientRect().top),
            offset: getComputedStyle(document.documentElement).getPropertyValue('--sticky-offset').trim(), shell: getComputedStyle(document.documentElement).getPropertyValue('--shell-h').trim() }; }""")
        check("4 the bar stays at the top", r["bar"] == 0, json.dumps(r))
        check("4 the Codex search and rail sit under it", r["search"] >= r["barH"] and r["rail"] > r["search"] + 30, json.dumps(r))
        check("4 --sticky-offset is the header's height", r["offset"] == r["shell"] == f"{r['barH']}px", json.dumps(r))
        # v46.1: the Helm board is short enough not to scroll 120px; Actions is taller.
        pg.evaluate("() => { window.scrollTo(0, 0); App.setShipPane('actions'); App.go('overview'); }"); pg.wait_for_timeout(300)
        pg.evaluate("() => window.scrollTo(0, 700)"); pg.wait_for_timeout(400)
        r = pg.evaluate("""() => { const bar = document.querySelector('.campaign-bar').getBoundingClientRect(), s = document.getElementById('groupStrip').getBoundingClientRect();
          return { bar: Math.round(bar.top), barH: Math.round(bar.height), strip: Math.round(s.top), cond: document.body.classList.contains('shell-condensed'),
            title: getComputedStyle(document.querySelector('#groupStrip .gs-head')).display, tabs: getComputedStyle(document.querySelector('#groupStrip .gs-tabs')).display }; }""")
        check("4 on Ship the strip stays under the bar", r["bar"] == 0 and r["strip"] == r["barH"], json.dumps(r))

        # 5
        check("5 scrolled, it condenses: a 48px bar, the title folds, tabs stay", r["cond"] and r["barH"] == 48 and r["title"] == "none" and r["tabs"] != "none", json.dumps(r))
        pg.evaluate("() => window.scrollTo(0, 80)"); pg.wait_for_timeout(250)
        check("5 at 80px it holds (hysteresis)", pg.evaluate("() => document.body.classList.contains('shell-condensed')") is True)
        pg.evaluate("() => window.scrollTo(0, 10)"); pg.wait_for_timeout(250)
        r = pg.evaluate("() => [document.body.classList.contains('shell-condensed'), Math.round(document.querySelector('.campaign-bar').getBoundingClientRect().height)]")
        check("5 near the top it opens again", r == [False, 56], json.dumps(r))

        # 6
        check("6 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
