#!/usr/bin/env python3
"""
tools/v4167-check.py — v41.67 flagship as a one-ship squadron, Damage/Heal,
scaling damage bonus, Very Rare + Artifact, no Mundane column.

Boots the real app and drives the screens, because every change here is either
derived at render time or only visible after a tap:

  * a legacy flagship (typed-in maxHp / damage) migrates to a ship type without
    losing damage taken; the card derives hits, movement and damage; the form
    offers type + armament and no hand-typed hit or damage fields
  * the fixed Heal 5 / Heal 1 / Hit 1 / Hit 5 buttons and "Enter damage" are
    gone; Damage and Heal each open a one-action amount modal
  * the damage bonus equals the dice count (1d8 + 1, 2d8 + 2, 3d8 + 3)
  * Very Rare and Artifact exist in every rarity list, in D&D order
  * the who-holds-what matrix has no Mundane column, but mundane items are still
    filterable, counted and saved

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4167-check.py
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
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 412, "height": 915})
        errors = []
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403"))
        page.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not ignore(m.text) else None)
        page.on("dialog", lambda d: d.dismiss())

        page.goto(BASE, wait_until="load")
        page.wait_for_timeout(2500)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            const who = App.nonDmRoster ? App.nonDmRoster()[0]?.name : (App.crewProfiles && App.crewProfiles()[0]);
            if (who) App.selectPlayer(who);
        """)
        page.wait_for_timeout(1200)
        page.evaluate("() => { Store.saveCloud = async () => {}; Store.saveLocal = () => {}; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.67 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 67), ver)
        check("signed in as a player, not the DM", page.evaluate("() => !App.isDM()"))

        # ------------------------------------------------------------------
        print("\nLegacy flagship migration")
        cases = [
            # (legacy maxHp, legacy hp, expected type, expected hp)
            (0, 0, "moderate", 15),     # never had hits set: full, not sunk
            (20, 12, "heavy", 12),      # max matches a class: that class, damage kept
            (10, 10, "light", 10),
            (40, 30, "moderate", 5),    # no class match: moderate, 10 damage carried
            (40, 0, "moderate", 0),     # already sunk stays sunk
        ]
        for old_max, old_hp, want_type, want_hp in cases:
            got = page.evaluate("""([mx, hp]) => {
              state.fleetSheet.flagship = { name:'The Eternal', admiralNpcId:'', admiralName:'', movement:'',
                hp, maxHp: mx, dv:'15', av:'+7', damage:'2d8 + 3', notes:'' };
              Render.fleet();
              const f = state.fleetSheet.flagship;
              return { type: f.shipType, hp: f.hp, arm: f.armament, count: f.shipCount,
                       hasMax: 'maxHp' in f, hasDmg: 'damage' in f, dv: f.dv };
            }""", [old_max, old_hp])
            check(f"maxHp {old_max} / hp {old_hp} becomes {want_type} at {want_hp}",
                  got["type"] == want_type and got["hp"] == want_hp, str(got))
            check(f"  hand-typed maxHp/damage removed, DV kept, one ship",
                  not got["hasMax"] and not got["hasDmg"] and got["dv"] == "15" and got["count"] == 1, str(got))
        again = page.evaluate("""() => {
          const f = state.fleetSheet.flagship; f.shipType = 'heavy'; f.hp = 7;
          Fleet.normalizeFlagship(f); Fleet.normalizeFlagship(f);
          return { type: f.shipType, hp: f.hp };
        }""")
        check("normalising a migrated flagship changes nothing", again == {"type": "heavy", "hp": 7}, str(again))
        fresh = page.evaluate("() => { const f = Utils.clone(DefaultState.fleetSheet.flagship); return { before: Fleet.hp(f), after: Fleet.hp(Fleet.normalizeFlagship(f)), max: Fleet.maxHp(f) }; }")
        check("a brand-new flagship starts at full hits", fresh["before"] == fresh["max"] == fresh["after"] == 15, str(fresh))

        # ------------------------------------------------------------------
        print("\nThe flagship card")
        page.evaluate("""() => {
          const fs = state.fleetSheet;
          fs.doctrine = 'gunners';
          fs.flagship = { name:'The Eternal', shipType:'heavy', armament:'heavy', shipCount:1, admiralNpcId:'', admiralName:'Gideon',
                          movement:'', hp:20, dv:'15', av:'+7', notes:'' };
          fs.squadrons = [
            { id:'sqA', name:'Red Watch', shipType:'heavy', shipCount:3, armament:'heavy', hp:60, commodoreLink:'', commodoreName:'', movement:'', dv:'15', av:'+7', notes:'', specialShipIds:[] },
            { id:'sqB', name:'Blue Line', shipType:'light', shipCount:6, armament:'light', hp:60, commodoreLink:'', commodoreName:'', movement:'', dv:'12', av:'+4', notes:'', specialShipIds:[] }
          ];
          App.go('fleet');
        }""")
        page.wait_for_timeout(500)
        card = page.evaluate("""() => {
          const c = document.querySelector('#screen-fleet .fleet-flagship');
          const stats = {};
          c.querySelectorAll('.fleet-stat').forEach(s => { stats[s.querySelector('.fleet-stat-label').textContent] = s.querySelector('.fleet-stat-value').textContent; });
          return { stats, config: c.querySelector('.fleet-squadron-config')?.textContent || '',
                   buttons: [...c.querySelectorAll('.fleet-quick button')].map(b => b.textContent.trim()),
                   hpbar: !!c.querySelector('.fleet-hp') };
        }""")
        check("flagship hits derive from type", card["stats"].get("Hits") == "20 / 20", str(card["stats"]))
        check("flagship movement derives from type", card["stats"].get("Movement") == "2 squares", str(card["stats"]))
        check("flagship damage derives from armament", card["stats"].get("Damage") == "1d8 + 1", str(card["stats"]))
        check("flagship shows its type and guns", "Heavy ship" in card["config"] and "Heavy guns" in card["config"], card["config"])
        check("flagship has an HP bar", card["hpbar"])
        check("flagship offers exactly Damage and Heal", card["buttons"] == ["Damage", "Heal"], str(card["buttons"]))

        print("\nThe flagship form")
        page.evaluate("() => Forms.fleetFlagship()")
        page.wait_for_timeout(300)
        form = page.evaluate("""() => ({
          ids: [...document.querySelectorAll('.modal input, .modal select, .modal textarea')].map(e => e.id),
          labels: [...document.querySelectorAll('.modal label')].map(l => l.textContent.trim()),
          arm: [...document.querySelectorAll('#fsArm option')].map(o => o.textContent)
        })""")
        check("form has ship type and armament", "fsType" in form["ids"] and "fsArm" in form["ids"], str(form["ids"]))
        check("form has no hand-typed hits or damage",
              not any(i in form["ids"] for i in ("fsMaxHp", "fsHp", "fsDmg")), str(form["ids"]))
        check("no Hits or Damage labels remain",
              not any(l.lower().startswith(("hits", "damage")) for l in form["labels"]), str(form["labels"]))
        check("armament options state the per-die bonus", all("+1 per die" in t for t in form["arm"]), str(form["arm"]))

        # Take 4 damage, then change heavy -> light: damage taken carries over.
        page.evaluate("() => { Modal.close(); state.fleetSheet.flagship.hp = 16; Forms.fleetFlagship(); }")
        page.wait_for_timeout(250)
        page.select_option("#fsType", "light")
        page.select_option("#fsArm", "medium")
        page.fill("#fsMove", "")
        page.evaluate("() => Actions.saveFleetFlagship()")
        page.wait_for_timeout(400)
        saved = page.evaluate("() => { const f = state.fleetSheet.flagship; return { type: f.shipType, arm: f.armament, hp: f.hp, dmg: Fleet.damageText(f), move: Fleet.movement(f) }; }")
        check("type change keeps damage already taken", saved["type"] == "light" and saved["hp"] == 6, str(saved))
        check("armament change updates damage", saved["dmg"] == "1d6 + 1", str(saved))
        check("saved flagship still has no maxHp/damage fields",
              page.evaluate("() => !('maxHp' in state.fleetSheet.flagship) && !('damage' in state.fleetSheet.flagship)"))

        # ------------------------------------------------------------------
        print("\nDamage and Heal")
        screen_text = page.evaluate("() => document.getElementById('screen-fleet').textContent")
        for gone in ("Heal 5", "Heal 1", "Hit 1", "Hit 5", "Enter damage"):
            check(f"no '{gone}' on the Fleet screen", gone not in screen_text)
        check("no .fleet-enter element", page.evaluate("() => !document.querySelector('.fleet-enter')"))
        sq_buttons = page.evaluate("() => [...document.querySelectorAll('.fleet-squadron')].map(c => [...c.querySelectorAll('.fleet-quick button')].map(b => b.textContent.trim()))")
        check("every squadron offers exactly Damage and Heal",
              len(sq_buttons) == 2 and all(b == ["Damage", "Heal"] for b in sq_buttons), str(sq_buttons))

        def modal_state():
            return page.evaluate("""() => ({
              title: document.querySelector('.modal .modal-title, .modal h2, .modal h3')?.textContent?.trim() || '',
              actions: [...document.querySelectorAll('.modal .form-actions button')].map(b => b.textContent.trim())
            })""")

        # Squadron Damage, via the real button.
        page.locator(".fleet-squadron").nth(0).locator(".fleet-quick button", has_text="Damage").click()
        page.wait_for_timeout(300)
        m = modal_state()
        check("Damage opens a Damage modal", "Damage" in m["title"], str(m))
        check("  with one action and Cancel", m["actions"] == ["Apply damage", "Cancel"], str(m["actions"]))
        page.fill("#fleetDmgAmount", "25")
        page.click(".modal .form-actions button:has-text('Apply damage')")
        page.wait_for_timeout(300)
        sq = page.evaluate("() => { const s = state.fleetSheet.squadrons[0]; return { hp: Fleet.hp(s), afloat: Fleet.shipsAfloat(s), dmg: Fleet.damageText(s) }; }")
        check("25 damage lands on the squadron", sq["hp"] == 35 and sq["afloat"] == 2, str(sq))
        check("dice and bonus fall together", sq["dmg"] == "1d8 + 1", str(sq))

        # Squadron Heal, submitted with Enter.
        page.locator(".fleet-squadron").nth(0).locator(".fleet-quick button", has_text="Heal").click()
        page.wait_for_timeout(300)
        m = modal_state()
        check("Heal opens a Heal modal", "Heal" in m["title"], str(m))
        check("  with one action and Cancel", m["actions"] == ["Apply heal", "Cancel"], str(m["actions"]))
        page.fill("#fleetDmgAmount", "100")
        page.press("#fleetDmgAmount", "Enter")
        page.wait_for_timeout(300)
        sq = page.evaluate("() => { const s = state.fleetSheet.squadrons[0]; return { hp: Fleet.hp(s), dmg: Fleet.damageText(s), open: !!document.querySelector('.modal.active, .modal-backdrop.active, .modal[open]') }; }")
        check("Enter applies the heal, capped at full", sq["hp"] == 60, str(sq))

        # Flagship Damage / Heal via the card buttons.
        page.locator(".fleet-flagship .fleet-quick button", has_text="Damage").click()
        page.wait_for_timeout(300)
        page.fill("#fleetDmgAmount", "4")
        page.click(".modal .form-actions button:has-text('Apply damage')")
        page.wait_for_timeout(300)
        check("flagship Damage applies", page.evaluate("() => state.fleetSheet.flagship.hp") == 2)
        page.locator(".fleet-flagship .fleet-quick button", has_text="Heal").click()
        page.wait_for_timeout(300)
        page.fill("#fleetDmgAmount", "50")
        page.click(".modal .form-actions button:has-text('Apply heal')")
        page.wait_for_timeout(300)
        check("flagship Heal caps at its type's max", page.evaluate("() => state.fleetSheet.flagship.hp") == 10)
        page.evaluate("() => Fleet.damageFlagship(99)")
        page.wait_for_timeout(300)
        sunk = page.evaluate("() => { const c = document.querySelector('.fleet-flagship'); return { cls: c.classList.contains('is-destroyed'), text: c.textContent }; }")
        check("flagship at 0 reads destroyed", sunk["cls"] and "lost its doctrine" in sunk["text"], str(sunk["cls"]))
        page.evaluate("() => Fleet.resetBattle()")
        page.wait_for_timeout(400)
        check("Reset battle restores the flagship", page.evaluate("() => state.fleetSheet.flagship.hp") == 10)

        # ------------------------------------------------------------------
        print("\nDamage bonus scales with dice")
        table = page.evaluate("""() => {
          const out = [];
          for (const [count, hp] of [[6, 60], [6, 50], [6, 40], [6, 30], [6, 20], [6, 10], [6, 0]]) {
            const s = { shipType:'light', shipCount: count, armament:'heavy', hp };
            out.push([hp, Fleet.shipsAfloat(s), Fleet.damageText(s)]);
          }
          return out;
        }""")
        expect = {60: "3d8 + 3", 50: "3d8 + 3", 40: "2d8 + 2", 30: "2d8 + 2", 20: "1d8 + 1", 10: "1d8 + 1", 0: "Destroyed"}
        for hp, afloat, text in table:
            check(f"{afloat} afloat reads {expect[hp]}", text == expect[hp], text)
        shown = page.evaluate("() => [...document.querySelectorAll('.fleet-squadron .fleet-stat')].filter(s => s.textContent.includes('Damage')).map(s => s.querySelector('.fleet-stat-value').textContent)")
        check("squadron cards show the scaled bonus", shown == ["2d8 + 2", "3d4 + 3"], str(shown))

        # ------------------------------------------------------------------
        print("\nItem rarity")
        meta = page.evaluate("() => ['very-rare','artifact','legendary','mundane','nonsense'].map(r => More.rarityMeta(r).label)")
        check("rarityMeta knows Very Rare and Artifact", meta == ["Very Rare", "Artifact", "Legendary", "Mundane", "Mundane"], str(meta))
        order = ["mundane", "common", "uncommon", "rare", "very-rare", "legendary", "artifact"]
        for form_fn, sel in (("Forms.playerItem()", "#pitemRarity"), ("Forms.loot()", "#lootRarity")):
            page.evaluate(f"() => {{ Modal.close(); {form_fn}; }}")
            page.wait_for_timeout(250)
            opts = page.evaluate(f"() => [...document.querySelectorAll('{sel} option')].map(o => o.value)")
            check(f"{sel} offers every tier in D&D order", opts == order, str(opts))
        page.evaluate("() => Modal.close()")

        me = page.evaluate("() => state.settings.playerName")
        page.evaluate("""(me) => {
          state.playerItems = [
            { id:'pi1', owner: me, name:'Rope', type:'Other', rarity:'mundane', price:1, qty:2, note:'' },
            { id:'pi2', owner: me, name:'Ring of Spell Turning', type:'Ring', rarity:'very-rare', price:0, qty:2, note:'' },
            { id:'pi3', owner: me, name:'Axe of the Dwarvish Lords', type:'Weapon', rarity:'artifact', price:0, qty:1, note:'' },
            { id:'pi4', owner: me, name:'Cloak of Elvenkind', type:'Wondrous', rarity:'uncommon', price:0, qty:1, note:'' },
            { id:'pi5', owner: me, name:'Holy Avenger', type:'Weapon', rarity:'legendary', price:0, qty:1, note:'' },
            { id:'pi6', owner: me, name:'Bag of Holding', type:'Wondrous', rarity:'rare', price:0, qty:1, note:'' }
          ];
          pitemRarityFilter = 'All'; pitemOwnerFilter = 'All'; pitemSearchFilter = ''; pitemSortMode = 'default';
          App.go('treasure'); App.switchTreasurePane('players');
        }""", me)
        page.wait_for_timeout(500)
        mx = page.evaluate("""(me) => {
          const m = document.querySelector('.pitem-matrix');
          const head = [...m.querySelectorAll('.pm-head-row .pm-cell')].map(c => c.textContent.trim());
          const row = [...m.querySelectorAll('.pm-row:not(.pm-head-row)')].find(r => r.querySelector('.pm-name').textContent === App.displayName(me));
          const nums = [...row.querySelectorAll('.pm-num')].map(c => c.textContent);
          const cs = el => getComputedStyle(el).color;
          const vr = m.querySelector('.pm-head.rar-v'), a = m.querySelector('.pm-head.rar-a');
          return { head, nums, vr: vr && cs(vr), a: a && cs(a),
                   overflow: m.scrollWidth - m.clientWidth, nameW: Math.round(row.querySelector('.pm-name').getBoundingClientRect().width),
                   tierW: Math.round(row.querySelector('.pm-num').getBoundingClientRect().width) };
        }""", me)
        check("matrix columns are C U R VR L A, no M", mx["head"] == ["Player", "C", "U", "R", "VR", "L", "A"], str(mx["head"]))
        check("counts land in the right columns (qty-weighted, mundane uncounted)",
              mx["nums"] == ["", "1", "1", "2", "1", "1"], str(mx["nums"]))
        check("Very Rare column is purple", mx["vr"] == "rgb(106, 58, 156)", str(mx["vr"]))
        check("Artifact column has its own colour", mx["a"] == "rgb(133, 56, 34)", str(mx["a"]))
        check("matrix does not overflow sideways at 412px", mx["overflow"] <= 0, str(mx["overflow"]))
        check("name column keeps usable width", mx["nameW"] >= 100, f"name {mx['nameW']}px, tier {mx['tierW']}px")

        chips = page.evaluate("() => [...document.querySelectorAll('#screen-treasure .status-chips .fchip')].map(c => c.textContent.replace(/\\s+/g,' ').trim())")
        check("Mundane chip still offered with its count", "Mundane 1" in chips, str(chips))
        check("Very Rare and Artifact chips offered", "Very Rare 1" in chips and "Artifact 1" in chips, str(chips))
        page.evaluate("() => App.setPitemRarity('mundane')")
        page.wait_for_timeout(250)
        rows = page.evaluate("() => [...document.querySelectorAll('#screen-treasure .loot-row')].map(r => r.querySelector('.lrow-title').textContent)")
        check("filtering to Mundane still works", rows == ["Rope"], str(rows))
        page.evaluate("() => App.setPitemRarity('very-rare')")
        page.wait_for_timeout(250)
        vr_row = page.evaluate("() => { const r = document.querySelector('#screen-treasure .loot-row'); return r && { title: r.querySelector('.lrow-title').textContent, sub: r.querySelector('.lrow-sub').textContent, cls: r.className, rail: getComputedStyle(r).borderLeftColor }; }")
        check("filtering to Very Rare shows the ring", vr_row and vr_row["title"] == "Ring of Spell Turning", str(vr_row))
        check("  labelled Very Rare with a purple rail",
              vr_row and "Very Rare" in vr_row["sub"] and vr_row["rail"] == "rgb(142, 79, 196)", str(vr_row))
        page.evaluate("() => { pitemRarityFilter = 'All'; pitemSortMode = 'magic'; Render.treasure(); }")
        page.wait_for_timeout(250)
        sorted_titles = page.evaluate("() => [...document.querySelectorAll('#screen-treasure .loot-row .lrow-title')].map(t => t.textContent)")
        check("magic-tier sort runs Artifact > Legendary > Very Rare > Rare > Uncommon > Mundane",
              sorted_titles == ["Axe of the Dwarvish Lords", "Holy Avenger", "Ring of Spell Turning", "Bag of Holding", "Cloak of Elvenkind", "Rope"],
              str(sorted_titles))
        page.evaluate("() => { pitemSortMode = 'default'; Render.treasure(); App.openPlayerItem('pi2'); }")
        page.wait_for_timeout(300)
        title_col = page.evaluate("() => { const t = document.querySelector('.modal .loot-card .loot-title'); return t && getComputedStyle(t).color; }")
        check("Very Rare detail card title is purple", title_col == "rgb(106, 58, 156)", str(title_col))
        page.evaluate("() => Modal.close()")

        # Saving through the real form keeps the new value.
        page.evaluate("() => Forms.playerItem('pi4')")
        page.wait_for_timeout(250)
        page.select_option("#pitemRarity", "artifact")
        page.evaluate("() => Actions.savePlayerItem('pi4')")
        page.wait_for_timeout(400)
        check("saving a player item as Artifact sticks",
              page.evaluate("() => state.playerItems.find(i => i.id === 'pi4')?.rarity") == "artifact")

        # Take moves the tier across intact.
        page.evaluate("""() => {
          state.loot = [{ id:'lt1', name:'Wand of Orcus', type:'Wand/Rod/Staff', rarity:'artifact', price:0, qty:1, note:'' }];
          Forms.takeLoot('lt1');
        }""")
        page.wait_for_timeout(250)
        page.evaluate("() => Actions.confirmTakeLoot('lt1')")
        page.wait_for_timeout(400)
        taken = page.evaluate("() => state.playerItems.find(i => i.name === 'Wand of Orcus')?.rarity")
        check("taking Artifact loot keeps the tier", taken == "artifact", str(taken))

        # ------------------------------------------------------------------
        print("\nEvery screen boots clean")
        for scr in ("overview", "treasure", "holdings", "codex", "maps", "fleet", "calendar", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(250)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
