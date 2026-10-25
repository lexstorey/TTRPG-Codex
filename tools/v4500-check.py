#!/usr/bin/env python3
"""
tools/v4500-check.py — v45.0 (design/structure step 1: groups in the data;
no visible change).

  1  every current NAV_DEFS key and screen id maps to a group and channel
     (council → Codex › Organisations, treasure keys → Codex › Treasure)
  2  the Shackles-style campaign (everything on) keeps every module, part
     and category on, and its bottom bar and screens are unchanged
  3  switches: Holdings follows the old `bastions` flag; Fleet off → the
     Ship group loses only Fleet; Ship off → Ships category off and
     Ship group gone; Calendar off → Events category and Crafting off
  4  codexCategories: a hidden category reads off, People/Quests/Places
     can't be hidden, junk values are dropped on upgrade; featuresVersion 2
  5  the DM group is DM / dev only
  6  sync: a three-way merge keeps codexCategories in both directions while
     the other side (an older client) changes something else; a copy from
     an older build gets the new fields filled in
  7  boot: a saved copy with junk categories loads, reads them safely and
     is cleaned up

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4500-check.py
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


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.channelFor === 'function'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true; }""")

        unmapped = pg.evaluate("""() => { const keys = new Set([...Object.keys(App.NAV_DEFS), ...[...document.querySelectorAll('#main > .screen')].map(s => s.id.replace('screen-', ''))]);
          return [...keys].filter(k => k !== 'menu' && !App.channelFor(k)); }""")  # v45.8: Menu lists groups; it isn't a channel
        check("1 every nav key and screen maps to a channel", unmapped == [], str(unmapped))
        m = pg.evaluate("() => ['council','treasure','shiploot','playeritems','stores','overview','holdings','crafting','admin','dmscreen','maps'].map(k => App.channelFor(k))")
        check("1 council → Codex › Organisations", m[0] == {"group": "codex", "channel": "orgs"}, json.dumps(m[0]))
        check("1 treasure keys → Codex › Treasure", all(x == {"group": "codex", "channel": "treasure"} for x in m[1:4]))
        check("1 the rest land in their groups", [x["group"] for x in m[4:]] == ["ship", "ship", "holdings", "calendar", "table", "dm", "maps"], json.dumps(m[4:]))

        before = pg.evaluate("() => ({ nav: [...document.querySelectorAll('.bottom-nav button, nav.bottom-nav a')].map(b => b.textContent.trim()), features: { ...state.campaign.features } })")
        pg.evaluate("async () => { await Actions.commit('Test upgrade'); }")
        on = pg.evaluate("""() => ({ groups: App.GROUPS.map(g => [g.id, App.groupOn(g.id)]), ship: App.groupChannels('ship').map(c => c.id),
          cats: ['ship','event','org','treasure','handout','player','god'].map(App.categoryOn), version: state.campaign.featuresVersion,
          nav: [...document.querySelectorAll('.bottom-nav button, nav.bottom-nav a')].map(b => b.textContent.trim()), features: { ...state.campaign.features } })""")
        check("2 everything on: every group shows", all(v for _, v in on["groups"]), json.dumps(on["groups"]))
        check("2 every Ship channel, every category", on["ship"] == ["helm", "stores", "loadout", "actions", "fleet", "favour"] and all(on["cats"]), json.dumps(on))
        check("2 feature flags and bottom bar unchanged", on["features"] == before["features"] and on["nav"] == before["nav"], json.dumps([before, on["nav"]]))
        check("4 featuresVersion 2", on["version"] == 2)

        r = pg.evaluate("""async () => { const f = state.campaign.features, out = {};
          f.bastions = false; out.holdings = [App.moduleOn('holdings'), App.groupOn('holdings')]; f.bastions = true;
          f.fleet = false; out.fleet = App.groupChannels('ship').map(c => c.id); f.fleet = true;
          f.ship = false; out.ship = [App.groupOn('ship'), App.categoryOn('ship'), App.groupChannels('codex').some(c => c.id === 'ships')]; f.ship = true;
          f.calendar = false; out.cal = [App.groupOn('calendar'), App.categoryOn('event'), App.partOn('calendar','crafting')]; f.calendar = true;
          return out; }""")
        check("3 Holdings follows the bastions flag", r["holdings"] == [False, False], json.dumps(r["holdings"]))
        check("3 Fleet off removes only Fleet", r["fleet"] == ["helm", "stores", "loadout", "actions", "favour"], json.dumps(r["fleet"]))
        check("3 Ship off: group, Ships category and its Codex channel go", r["ship"] == [False, False, False], json.dumps(r["ship"]))
        check("3 Calendar off: group, Events and Crafting go", r["cal"] == [False, False, False], json.dumps(r["cal"]))

        c = pg.evaluate("""() => { const t = Utils.clone(state); t.campaign.codexCategories = { handout: false, npc: false, god: 'nope', org: true }; Store.upgradeState(t);
          const keep = state.campaign.codexCategories; state.campaign.codexCategories = t.campaign.codexCategories;
          const out = { saved: t.campaign.codexCategories, handout: App.categoryOn('handout'), npc: App.categoryOn('npc'), god: App.categoryOn('god') };
          state.campaign.codexCategories = keep; return out; }""")
        check("4 junk values dropped on upgrade", c["saved"] == {"handout": False, "npc": False, "org": True}, json.dumps(c["saved"]))
        check("4 a hidden category is off; People can't be hidden", c["handout"] is False and c["npc"] is True and c["god"] is True, json.dumps(c))

        d = pg.evaluate("""() => { const dm = App.groupOn('dm'); App.selectPlayer(App.nonDmRoster()[0].name); const player = App.groupOn('dm');
          devMode = true; const dev = App.groupOn('dm'); devMode = false; return [dm, player, dev]; }""")
        check("5 DM group: DM yes, player no, dev mode yes", d == [True, False, True], json.dumps(d))
        m = pg.evaluate("""() => { const base = Utils.clone(Store.cloudPayload()); delete base.campaign.codexCategories; delete base.campaign.featuresVersion;
          const mine = Utils.clone(base); mine.campaign.codexCategories = { handout: false }; mine.campaign.featuresVersion = 2;
          const old = Utils.clone(base); old.campaign.currentDay = (old.campaign.currentDay || 0) + 1;
          const a = Store.mergeStates(base, mine, old), b2 = Store.mergeStates(base, old, mine), d = Store.mergeDefaults(Utils.clone(base));
          return [a.campaign.codexCategories, a.campaign.currentDay === old.campaign.currentDay, b2.campaign.codexCategories, b2.campaign.currentDay === old.campaign.currentDay, d.campaign.codexCategories, d.campaign.featuresVersion]; }""")
        check("6 merges keep hidden categories and the other side's change", m[0] == {"handout": False} and m[1] and m[2] == {"handout": False} and m[3], json.dumps(m))
        check("6 an older build's copy gets the new fields", m[4] == {} and m[5] == 2, json.dumps(m[4:]))

        pg.evaluate("() => { const s = Utils.clone(Store.cloudPayload()); s.campaign.codexCategories = { handout: false, god: 'x' }; delete s.campaign.featuresVersion; localStorage.setItem(Campaign.localKey(STORAGE_KEY), JSON.stringify(s)); }")
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.categoryOn === 'function'", timeout=20000)
        pg.wait_for_timeout(800)
        k = pg.evaluate("() => [App.categoryOn('handout'), App.categoryOn('god'), state.campaign.codexCategories, state.campaign.featuresVersion]")
        check("7 a saved copy with junk loads and reads safely", k[0] is False and k[1] is True, json.dumps(k))
        check("7 and is cleaned up", k[2] == {"handout": False} and k[3] == 2, json.dumps(k))
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
