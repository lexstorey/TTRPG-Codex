#!/usr/bin/env python3
"""
tools/v4509-check.py — v45.9 (the desktop rail and sidebar: design/shell/
Desktop, design/icons/Desktop; design/structure step 5).

  1  at 1280px: the rail (badge, a tile per group, Settings at the foot),
     the sidebar and a page header; the phone's bar, strip and bottom bar
     are hidden and the page starts right of the sidebar
  2  the sidebar: the campaign and who you are; Day and the date, the anchor
     (Ship on) and a sync dot that follows the sync state
  3  the Codex's channels with counts (All is their sum), the open one lit;
     a channel opens and names the page; the Codex's type rail is hidden
  4  a rail tile opens its group's last channel; Ship's heading names the
     ship; the sidebar picks channels
  5  Pinned folds open and lists pinned entries, which open
  6  the badge and the name open the campaigns list beside the sidebar; Day
     opens Pass time; the anchor switches Anchored; a due turn dots the rail
  7  the page header is the sticky header (--shell-h 64) and the Codex search
     sits under it; at 390px none of this shows and the phone shell does
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4509-check.py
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


SIDE = """() => ({ tiles: [...document.querySelectorAll('#deskNav .dk-tiles .dk-tile')].map(t => t.getAttribute('title')),
  on: document.querySelector('#deskNav .dk-tile.is-on')?.getAttribute('title') || '',
  heading: document.querySelector('#deskNav .dk-heading')?.textContent || '',
  channels: [...document.querySelectorAll('#deskNav .dk-channels .dk-channel')].map(c => [c.querySelector('.dk-channel-name').textContent, Number(c.querySelector('.dk-count')?.textContent ?? -1)]),
  lit: document.querySelector('#deskNav .dk-channels .dk-channel.is-on .dk-channel-name')?.textContent || '',
  title: document.querySelector('#deskHead .dk-title')?.textContent || '' })"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof DesktopShell !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
          localStorage.removeItem(Campaign.localKey('shackles-last-channel')); localStorage.removeItem('shackles-desk-pinned');
          state.settings.scavengeMode = false; state.bastionNextTurnDay = 999;
          for (let i = 0; i < 40; i++) state.npcs.push({ id: 'v4509-' + i, name: 'Filler ' + i, attitude: 'Neutral' });
          App.go('codex'); App.setCodexOverviewType('npc'); }""")
        pg.wait_for_timeout(500)

        # 1
        lay = pg.evaluate("""() => { const vis = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; };
          return { rail: vis('#deskNav .dk-rail'), side: vis('#deskNav .dk-side'), head: vis('#deskHead'), bar: vis('.topbar.campaign-bar'), strip: vis('#groupStrip'), nav: vis('.bottom-nav'),
            app: Math.round(document.querySelector('.app').getBoundingClientRect().left), badge: document.querySelector('#deskNav .dk-badge')?.textContent,
            settings: !!document.querySelector('#deskNav .dk-settings') }; }""")
        check("1 rail, sidebar and page header show; the phone's bar, strip and bottom bar don't",
              lay["rail"] and lay["side"] and lay["head"] and not lay["bar"] and not lay["strip"] and not lay["nav"], json.dumps(lay))
        check("1 the page starts right of the sidebar", lay["app"] == 320, json.dumps(lay))
        s = pg.evaluate(SIDE)
        check("1 a tile per group, Settings at the foot", s["tiles"] == ["Codex", "Maps", "Ship", "Holdings", "Calendar", "Table", "DM"] and lay["settings"] and lay["badge"] == "S", json.dumps(s))

        # 2
        t = pg.inner_text("#deskNav .dk-side")
        d = pg.evaluate("() => [state.campaign.currentDay, Calendar.formatAR(state.campaign.currentDay)]")
        check("2 the campaign and who you are", "The Shackles" in t and "DM" in t, t[:120])
        check("2 Day, its date, the anchor", f"Day {d[0]}" in t and d[1] in t and pg.locator("#deskNav .dk-anchor").count() == 1, t[:200])
        pg.evaluate("() => App.updateSyncPill('cloud', 'Cloud live')"); pg.wait_for_timeout(100)
        live = pg.get_attribute("#deskNav .dk-sync", "data-state")
        pg.evaluate("() => App.updateSyncPill('error', 'Sync error')"); pg.wait_for_timeout(100)
        err = pg.get_attribute("#deskNav .dk-sync", "data-state")
        check("2 the sync dot follows the sync state", live == "live" and err == "error", f"{live} {err}")

        # 3
        s = pg.evaluate(SIDE)
        counts = dict(s["channels"])
        check("3 the Codex's channels with counts, People lit, the page named",
              s["heading"] == "Codex" and s["lit"] == "People" and counts.get("People", 0) >= 40 and s["title"] == "People", json.dumps(s))
        check("3 All is the sum of the others", counts.get("All") == sum(v for k, v in counts.items() if k != "All"), json.dumps(counts))
        check("3 the Codex's type rail is hidden", pg.evaluate("() => getComputedStyle(document.querySelector('#codexCategoryRail')).display") == "none")
        pg.locator("#deskNav .dk-channel", has_text="Quests").click(); pg.wait_for_timeout(400)
        check("3 a channel opens and names the page", pg.evaluate("() => App.currentCodexType()") == "quest" and pg.evaluate(SIDE)["title"] == "Quests")

        # 4
        pg.click('#deskNav .dk-tile[title="Ship"]'); pg.wait_for_timeout(400)
        s = pg.evaluate(SIDE)
        check("4 Ship opens Helm; its heading names the ship", pg.evaluate("() => activeScreen") == "overview" and s["lit"] == "Helm" and s["heading"].startswith("Ship · ") and s["on"] == "Ship" and s["title"] == "Helm", json.dumps(s))
        pg.locator("#deskNav .dk-channel", has_text="Stores").click(); pg.wait_for_timeout(300)
        check("4 the sidebar picks a channel", pg.evaluate("() => App.shipPane()") == "stores" and pg.evaluate(SIDE)["title"] == "Stores")
        pg.click('#deskNav .dk-tile[title="Codex"]'); pg.wait_for_timeout(300)
        pg.click('#deskNav .dk-tile[title="Ship"]'); pg.wait_for_timeout(300)
        check("4 back on Ship it remembers Stores", pg.evaluate("() => App.shipPane()") == "stores")

        # 5
        pg.click('#deskNav .dk-tile[title="Codex"]'); pg.wait_for_timeout(300)
        pg.evaluate("async () => { const n = state.npcs.find(x => x.id === 'v4509-3'); n.pinned = true; await Actions.commit('t'); }"); pg.wait_for_timeout(300)
        pg.click("#deskNav .dk-fold"); pg.wait_for_timeout(200)
        pins = pg.evaluate("() => [...document.querySelectorAll('#deskNav .dk-pin')].map(e => e.textContent.trim())")
        check("5 Pinned opens and lists the pinned entry", "Filler 3" in pins and pg.get_attribute("#deskNav .dk-fold", "aria-expanded") == "true", json.dumps(pins))
        pg.locator("#deskNav .dk-pin", has_text="Filler 3").click(); pg.wait_for_timeout(400)
        check("5 a pinned entry opens", "Filler 3" in pg.evaluate("() => document.getElementById('modalBackdrop').classList.contains('active') ? document.getElementById('modal').innerText : ''"))
        pg.evaluate("() => Modal.close()")

        # 6
        pg.click("#deskNav .dk-camp"); pg.wait_for_timeout(250)
        r = pg.evaluate("() => { const s = document.getElementById('cbSheet'); const b = s.getBoundingClientRect(); return [CampaignBar.current(), Math.round(b.left), Math.round(b.top), s.innerText.includes('Your campaigns'.toUpperCase()) || s.innerText.toUpperCase().includes('YOUR CAMPAIGNS')]; }")
        check("6 the name opens the campaigns list beside the sidebar", r[0] == "switch" and 60 <= r[1] <= 120 and r[3], json.dumps(r))
        pg.keyboard.press("Escape")
        pg.click("#deskNav .dk-daybtn"); pg.wait_for_timeout(200)
        check("6 Day opens Pass time", pg.evaluate("() => CampaignBar.current()") == "day" and "Pass 1 day" in pg.inner_text("#cbSheet"))
        pg.keyboard.press("Escape")
        pg.click("#deskNav .dk-anchor"); pg.wait_for_timeout(300)
        check("6 the anchor switches Anchored", pg.evaluate("() => state.settings.scavengeMode") is True and pg.get_attribute("#deskNav .dk-anchor", "aria-pressed") == "true")
        pg.evaluate("async () => { App.toggleScavengeMode(false); state.bastionNextTurnDay = state.campaign.currentDay; await Actions.commit('t'); }"); pg.wait_for_timeout(300)
        check("6 a due bastion turn dots the Holdings tile", pg.locator('#deskNav .dk-tile[title="Holdings"] .dk-dot').count() == 1)

        # 7
        pg.evaluate("() => { App.setCodexOverviewType('npc'); }"); pg.wait_for_timeout(300)
        pg.evaluate("() => window.scrollTo(0, 900)"); pg.wait_for_timeout(400)
        r = pg.evaluate("""() => ({ shell: getComputedStyle(document.documentElement).getPropertyValue('--shell-h').trim(), head: Math.round(document.getElementById('deskHead').getBoundingClientRect().top),
          search: Math.round(document.querySelector('#screen-codex .codex-global-search').getBoundingClientRect().top) })""")
        check("7 the page header stays; the Codex search sits under it", r["shell"] == "64px" and r["head"] == 0 and r["search"] >= 64, json.dumps(r))
        pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(400)
        r = pg.evaluate("() => [getComputedStyle(document.getElementById('deskNav')).display, getComputedStyle(document.querySelector('.topbar.campaign-bar')).display, getComputedStyle(document.querySelector('.bottom-nav')).display]")
        check("7 at 390px the phone shell shows instead", r[0] == "none" and r[1] != "none" and r[2] != "none", json.dumps(r))

        # 8
        check("8 no script errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
