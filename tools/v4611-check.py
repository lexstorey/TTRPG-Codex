#!/usr/bin/env python3
"""
tools/v4611-check.py — v46.11 (the DM, on a PC: "allow lists up to 3
columns"; "gods and events should have their own menu on the side rather
than under Other"; Alex: no Undo on "<campaign> is ready"; the border
history was 85% of the campaign's size).

  1  wide Codex: People, Treasure and All's threads are three columns at
     1600px, two at 1280px, one at 390px
  2  Gods and Events are their own rail chips and sidebar channels; Other is
     gone; each lists only its own entries, + adds the right kind, and an
     old saved "Other" session lands on Gods or Events
  3  Treasure at 1600px: the coins sit beside Who holds what, not above it
  4  a border change keeps its history without the shapes
  5  a new campaign's "is ready" toast has no Undo and Undo history does
     not hold "Set up the campaign"
  7  (Alex) moving between a plan's levels lands on Fit the chart, not
     zoomed in
  8  a picture file is not removed from storage while the campaign still
     names it (Alfie Coyne's first photo was found missing)
  9  the regular cloud check asks only for the stamp, and downloads the
     campaign only when the stamp has changed
  6  no script errors

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4611-check.py
"""
import importlib.util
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


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
  Store.saveCloud = async () => true; devMode = false;
  const day = state.campaign.currentDay || 1;
  state.npcs = Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, name: 'Person ' + String.fromCharCode(65 + i), role: 'Sailor', location: 'Port Peril', attitude: 'Friendly', status: 'Alive' }));
  state.gods = [{ id: 'g1', name: 'Besmara', favour: 'Patron' }, { id: 'g2', name: 'Gozreh', favour: 'Watchful' }, { id: 'g3', name: 'Norgorber', favour: 'Unknown' }];
  state.timeEvents = [{ id: 'e1', name: 'The storm', day: day + 3, hour: 0, completed: false, visible: true, notes: '' },
    { id: 'e2', name: 'The market', day: day + 9, hour: 0, completed: false, visible: true, notes: '' },
    { id: 'e3', name: 'The duel', day: Math.max(1, day - 2), hour: 0, completed: true, visible: true, notes: '' }];
  state.playerItems = Array.from({ length: 6 }, (_, i) => ({ id: 'pi' + i, name: 'Item ' + i, owner: 'Unheld', rarity: 'Common', type: 'Weapon' }));
  await Actions.commit('Test seed'); App.go('codex'); }"""

COLS = """sel => { const kids = [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.getBoundingClientRect().width > 50);
  return new Set(kids.map(e => Math.round(e.getBoundingClientRect().left))).size; }"""


def boot(b, w, h=900):
    ctx = b.new_context(viewport={"width": w, "height": h})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.setCodexOverviewType === 'function'", timeout=20000)
    pg.wait_for_timeout(600)
    pg.evaluate(SEED)
    pg.wait_for_timeout(500)
    return ctx, pg, errs


def cols_for(pg, type_):
    pg.evaluate(f"() => App.setCodexOverviewType('{type_}')")
    pg.wait_for_timeout(500)
    return pg.evaluate(COLS, "#codexOverviewBody .lrow-list > *")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        all_errs = []

        # 1 columns
        for w, want in ((1600, 3), (1280, 2), (390, 1)):
            ctx, pg, errs = boot(b, w)
            n = cols_for(pg, "npc")
            check(f"1 People at {w}px: {want} column(s)", n == want, str(n))
            n = cols_for(pg, "treasure")
            check(f"1 Treasure rows at {w}px: {want} column(s)", n == want, str(n))
            if w == 1600:
                # 3 Treasure: coins beside the table
                r = pg.evaluate("""() => { const c = document.querySelector('#codexOverviewBody .treasure-coins')?.getBoundingClientRect(), t = document.querySelector('#codexOverviewBody .codex-inventory-table')?.getBoundingClientRect();
                  return c && t ? { cl: c.left, tr: t.right, ct: c.top, tt: t.top, tb: t.bottom } : null; }""")
                check("3 Treasure at 1600px: the coins are to the right of Who holds what", bool(r) and r["cl"] >= r["tr"] and r["ct"] < r["tb"], str(r))
            if w == 390:
                r = pg.evaluate("""() => { const c = document.querySelector('#codexOverviewBody .treasure-coins')?.getBoundingClientRect(), t = document.querySelector('#codexOverviewBody .codex-inventory-table')?.getBoundingClientRect();
                  return c && t ? c.bottom <= t.top + 1 : null; }""")
                check("3 Treasure at 390px: the coins stay above the table", r is True, str(r))
            all_errs += errs
            ctx.close()

        # 2 Gods and Events
        ctx, pg, errs = boot(b, 1600)
        chips = pg.evaluate("() => [...document.querySelectorAll('#screen-codex .codex-type-chips .fchip')].filter(c => !c.hidden).map(c => c.textContent.replace(/\\s+/g, ' ').trim())")
        check("2 the rail has Gods and Events", any(c.startswith("Gods") for c in chips) and any(c.startswith("Events") for c in chips), str(chips))
        check("2 the rail has no Other", not any(c.startswith("Other") for c in chips), str(chips))
        side = pg.evaluate("() => [...document.querySelectorAll('#deskNav .dk-side *')].filter(e => !e.children.length).map(e => e.textContent.trim()).filter(Boolean)")
        check("2 the desktop sidebar lists Gods and Events", "Gods" in side and "Events" in side and "Other" not in side, str(side[:30]))
        pg.evaluate("() => App.setCodexOverviewType('god')")
        pg.wait_for_timeout(500)
        names = pg.evaluate("() => [...document.querySelectorAll('#codexOverviewBody .lrow-list .lrow-title, #codexOverviewBody .lrow-list b')].map(e => e.textContent.trim())")
        check("2 Gods lists the three gods and nothing else", all(any(g in n for n in names) for g in ("Besmara", "Gozreh", "Norgorber")) and not any("storm" in n for n in names), str(names[:8]))
        lit = pg.evaluate("() => document.querySelector('#screen-codex .codex-type-chips .fchip.active')?.textContent.trim()")
        check("2 the Gods chip is lit", (lit or "").startswith("Gods"), str(lit))
        here = pg.evaluate("() => AppNav.here()")
        check("2 the nav knows it is Codex › Gods", here.get("channel") == "gods", str(here))
        pg.evaluate("() => App.addCurrentCodexEntry()")
        pg.wait_for_timeout(500)
        title = pg.evaluate("() => document.querySelector('#modalTitle')?.textContent.trim()")
        check("2 + on Gods opens a new god", "god" in (title or "").lower(), str(title))
        pg.evaluate("() => Modal.close()")
        pg.wait_for_timeout(300)
        pg.evaluate("() => App.setCodexOverviewType('event')")
        pg.wait_for_timeout(500)
        names = pg.evaluate("() => document.querySelector('#codexOverviewBody .lrow-list')?.innerText || ''")
        check("2 Events lists the coming events and not the gods", "The storm" in names and "The market" in names and "Besmara" not in names, names[:200])
        check("2 Events starts on what is still to come", "The duel" not in names, names[:200])
        pg.evaluate("() => App.addCurrentCodexEntry()")
        pg.wait_for_timeout(500)
        title = pg.evaluate("() => document.querySelector('#modalTitle')?.textContent.trim()")
        check("2 + on Events opens a new event", "event" in (title or "").lower(), str(title))
        pg.evaluate("() => Modal.close()")
        pg.evaluate("() => App.setCodexOverviewType('other')")
        pg.wait_for_timeout(400)
        check("2 the old name Other opens Events", pg.evaluate("() => App.currentCodexType()") == "event")
        pg.evaluate("() => App.setCodexSubcategory('god')")
        pg.wait_for_timeout(400)
        check("2 the old Other › Gods opens Gods", pg.evaluate("() => App.currentCodexType()") == "god")
        # an old saved session
        pg.evaluate("() => { const k = Object.keys(sessionStorage).find(k => /codex/i.test(k) && /codexType/.test(sessionStorage.getItem(k) || '')); if (k) { const v = JSON.parse(sessionStorage.getItem(k)); v.codexType = 'other'; v.otherMode = 'god'; sessionStorage.setItem(k, JSON.stringify(v)); } }")
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.currentCodexType === 'function'", timeout=20000)
        pg.wait_for_timeout(600)
        check("2 a saved Other › Gods session reopens on Gods", pg.evaluate("() => App.currentCodexType()") == "god", pg.evaluate("() => App.currentCodexType()"))
        all_errs += errs
        ctx.close()

        # 4 border history without shapes
        ctx, pg, errs = boot(b, 1280)
        pg.evaluate("""async () => { const img = 'assets/img/shackles-map-seed.webp';
          const sq = (x, y, s) => [[[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]]];
          state.maps = [{ id: 'm1', name: 'Isles', chartType: 'world', imageUrl: img, pins: [] }];
          state.territories = [{ id: 't1', chartId: 'm1', levelId: 'x', name: 'Kepre', status: 'Independent', colour: '#7ad151', geometry: sq(.3, .3, .2), vertices: sq(.3, .3, .2)[0][0] }];
          state.territoryEvents = [{ id: 'old', at: '2026-01-01', type: 'created', territoryId: 't1', chartId: 'm1', levelId: 'x', name: 'Kepre', previous: null, next: { id: 't1', name: 'Kepre', geometry: sq(.3, .3, .2), vertices: [[0, 0]] }, previousOwner: 'Unassigned', nextOwner: 'Unassigned' }];
          await Actions.commit('Test seed'); MapEditor.open('m1'); }""")
        pg.wait_for_function("() => MapPreview.chart?.id === 'm1' && !MapPreview.mounting", timeout=15000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => { const P = MapPreview; P.read(); P.commit(P.items.map(t => t.id === 't1' ? { ...t, name: 'Kepre Dua', geometry: [[[[.3,.3],[.6,.3],[.6,.6],[.3,.6],[.3,.3]]]] } : t), 'Renamed.'); }")
        pg.wait_for_timeout(500)
        ev = pg.evaluate("() => state.territoryEvents.map(e => ({ id: e.id, type: e.type, name: e.name, shapes: !!(e.previous?.geometry || e.previous?.vertices || e.next?.geometry || e.next?.vertices), nextName: e.next?.name }))")
        check("4 the change is in the history", len(ev) == 2 and ev[-1]["nextName"] == "Kepre Dua", str(ev))
        check("4 no history entry keeps a shape, old or new", ev and not any(e["shapes"] for e in ev), str(ev))
        check("4 the border itself keeps its shape", pg.evaluate("() => !!state.territories.find(t => t.id === 't1')?.geometry"))
        all_errs += errs
        ctx.close()

        # 5 new campaign: no Undo on "is ready"
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof NewCampaign !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.selectPlayer(App.dmRosterEntry().name); NewCampaign.open(); }")
        pg.fill("#ncName", "Testbed")
        pg.click("#ncNext")
        pg.fill("#ncPw", "test-word")
        pg.click("#ncNext")
        pg.evaluate("() => [...document.querySelectorAll('#newCampaignFlow [role=switch]')].forEach(s => { if (s.getAttribute('aria-checked') === 'true') s.click(); })")
        pg.wait_for_timeout(150)
        pg.click("#ncNext")
        pg.wait_for_function("() => typeof Campaign !== 'undefined' && Campaign.slug === 'testbed' && typeof UndoHistory !== 'undefined'", timeout=20000)
        pg.wait_for_function("() => /is ready/.test(document.getElementById('toast')?.textContent || '')", timeout=15000)
        r = pg.evaluate("() => ({ undo: !!document.querySelector('#toast .tst-act'), label: UndoHistory.peekLabel(), text: document.getElementById('toast').textContent.trim() })")
        check("5 the 'is ready' toast has no Undo", not r["undo"], str(r))
        check("5 Undo history does not hold the setup", r["label"] != "Set up the campaign", str(r))
        check("5 the campaign is blank (one roster entry)", pg.evaluate("() => state.roster.length === 1 && state.npcs.length === 0"))
        all_errs += errs
        ctx.close()

        # 7 levels open on Fit the chart
        ctx, pg, errs = boot(b, 390, 844)
        pg.evaluate("""async () => { const img = 'assets/img/shackles-map-seed.webp';
          state.maps = [{ id: 'b1', name: 'Fort plan', chartType: 'bastion', imageUrl: img, pins: [],
            levels: [{ id: 'b1', name: 'Ground' }, { id: 'up', name: 'Upstairs', imageUrl: img }] }];
          await Actions.commit('Test seed'); MapEditor.open('b1'); }""")
        pg.wait_for_function("() => MapPreview.chart?.id === 'b1' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
        pg.wait_for_timeout(1200)
        z0 = pg.evaluate("() => MapPreview.map.getZoom()")
        pg.evaluate("() => MapPreview.setLevel('up')")
        pg.wait_for_function("() => String(MapPreview.levelId) === 'up' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
        pg.wait_for_timeout(1500)
        z1 = pg.evaluate("() => MapPreview.map.getZoom()")
        pg.evaluate("() => MapPreview.fitView(false)")
        pg.wait_for_timeout(800)
        zf = pg.evaluate("() => MapPreview.map.getZoom()")
        check("7 a chart opens on Fit the chart", abs(z0 - zf) < 0.05, f"open {z0}, fit {zf}")
        check("7 another level opens on Fit the chart, not zoomed in", abs(z1 - zf) < 0.05, f"level {z1}, fit {zf}")
        pg.evaluate("() => MapPreview.setLevel('b1')")
        pg.wait_for_function("() => String(MapPreview.levelId) === 'b1' && !!MapPreview.map && !MapPreview.mounting", timeout=15000)
        pg.wait_for_timeout(1500)
        z2 = pg.evaluate("() => MapPreview.map.getZoom()")
        check("7 and back again", abs(z2 - zf) < 0.05, f"back {z2}, fit {zf}")
        all_errs += errs
        ctx.close()

        # 8 storage removal checks the campaign first
        ctx, pg, errs = boot(b, 390, 844)
        r = pg.evaluate("""async () => { const removed = [];
          cloudReady = true; supabaseClient = { storage: { from: () => ({ remove: async paths => { removed.push(...paths); return { error: null }; } }) } };
          state.roster[0].photos = [{ id: 'ph1', imagePath: 'the-eternal/roster/shared-photo.jpg' }];
          Cloud.queueImageDelete('the-eternal/roster/shared-photo.jpg'); Cloud.queueImageDelete('the-eternal/roster/gone.jpg');
          await Cloud.flushPendingImageDeletes();
          const a = await Cloud.deleteImage('the-eternal/roster/shared-photo.jpg'), b2 = await Cloud.deleteImage('the-eternal/roster/gone-too.jpg');
          cloudReady = false; supabaseClient = null; return { removed, a, b: b2 }; }""")
        check("8 a file the campaign still names is kept", "the-eternal/roster/shared-photo.jpg" not in r["removed"] and r["a"] is False, str(r))
        check("8 a file nothing names is still removed", "the-eternal/roster/gone.jpg" in r["removed"] and "the-eternal/roster/gone-too.jpg" in r["removed"], str(r))
        all_errs += errs
        ctx.close()

        # 9 the cloud check (a made-up test project, answered inside the browser)
        FAKE = "https://v4611-fixture.invalid"
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4611_fixture' }};")
        seen = {"stamp": 0, "full": 0}
        stamp = {"v": "2026-10-28T10:00:00.000+00:00"}
        def handle(route):
            u = route.request.url
            if route.request.method == "GET" and "shackles_campaign_state" in u and "the-eternal" in u:
                if "select=updated_at" in u:
                    seen["stamp"] += 1
                    return route.fulfill(status=200, headers=lock_cloud.HEAD, content_type="application/json", body=json.dumps({"updated_at": stamp["v"]}))
                if "select=data" in u:
                    seen["full"] += 1
                    return route.fulfill(status=200, headers=lock_cloud.HEAD, content_type="application/json", body=json.dumps({"data": {}, "updated_at": stamp["v"]}))
            return lock.handle(route)
        spec = importlib.util.spec_from_file_location("lock_cloud", os.path.join(os.path.dirname(os.path.abspath(__file__)), "lock_cloud.py"))
        lock_cloud = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(lock_cloud)
        lock = lock_cloud.Cloud(FAKE)
        ctx.route(f"{FAKE}/**", handle)
        pg = ctx.new_page()
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof Store !== 'undefined' && typeof Store.fetchCloudStamp === 'function' && !!state", timeout=20000)
        pg.wait_for_timeout(1500)
        # v49.0: the signed-in client, on a device that is in (04b).
        lock.seed("the-eternal", "A made-up table", "first-party")
        pg.evaluate("async () => { await PartyLock.enter('the-eternal', 'first-party'); }")
        pg.evaluate(f"() => {{ supabaseClient = PartyLock.client(); cloudReady = true; state.settings.autoPull = true; state.meta.cloudUpdatedAt = '{stamp['v']}'; Store.applyCloudRow = async () => true; }}")
        seen["stamp"] = 0; seen["full"] = 0
        pg.evaluate("async () => { for (let i = 0; i < 5; i++) await Store.checkCloudUpdate({ source: 'poll' }); }")
        check("9 five checks with nothing new ask for the stamp only", seen["stamp"] == 5 and seen["full"] == 0, str(seen))
        stamp["v"] = "2026-10-28T10:05:00.000+00:00"
        pg.evaluate("async () => { await Store.checkCloudUpdate({ source: 'poll' }); }")
        check("9 a changed stamp downloads the campaign once", seen["full"] == 1, str(seen))
        ctx.close()

        check("6 no script errors", not all_errs, "; ".join(all_errs[:3]))
        b.close()

    print()
    if failures:
        print(f"{len(failures)} FAILED")
        sys.exit(1)
    print("all passed")


if __name__ == "__main__":
    main()
