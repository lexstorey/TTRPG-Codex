#!/usr/bin/env python3
"""
tools/v4179-check.py — phase 6: Organisations in the Codex.

Name, leader picked from the NPCs, location, emblem, notes. Leadership and
membership are separate: swapping the leader leaves every member in place, which
was the explicit ask. An NPC's entry shows the organisations they lead or belong
to, read from the org list rather than stored twice.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4179-check.py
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
        page.wait_for_timeout(2400)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            App.selectPlayer(App.dmRosterEntry().name);
            devMode = true;
        """)
        page.wait_for_timeout(1000)
        page.evaluate("() => { Store.saveCloud = async () => true; }")
        ver = page.evaluate("APP_VERSION")
        check("version is v41.79 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 79), ver)
        check("orgs are part of the campaign state", page.evaluate("() => Array.isArray(DefaultState.orgs)") is True)

        page.evaluate("""() => {
          state.npcs = [
            { id:'n_tessa', name:'Tessa Fairwind', status:'Living', attitude:'Friendly', notes:'' },
            { id:'n_mott',  name:'Old Mott', status:'Living', attitude:'Neutral', notes:'' },
            { id:'n_scags', name:'Scags', status:'Living', attitude:'Hostile', notes:'' },
            { id:'n_hush',  name:'Hushed One', status:'Living', notes:'', secret:true }
          ];
          state.orgs = [];
          Utils.invalidateDerivedCaches?.();
          App.go('codex');
        }""")
        page.wait_for_timeout(400)

        # ------------------------------------------------------------------
        print("\nMaking one")
        # v42.12: the form is driven by the codex editor rollout now, with its
        # own validation and drafts. This checks the fields exist and that a
        # blank name creates nothing, then seeds the record directly so the
        # rest of the check is about organisations, not about form internals.
        page.evaluate("() => { state.orgs = []; Forms.org(); }")
        page.wait_for_timeout(400)
        fields = page.evaluate("""() => ({ ids: [...document.querySelectorAll('.modal input, .modal select, .modal textarea')].map(e => e.id),
          leaders: [...document.querySelectorAll('#orgLeader option')].map(o => o.textContent) })""")
        check("the form asks for name, leader, location, emblem and notes",
              all(i in fields["ids"] for i in ("orgName", "orgLeader", "orgLocation", "orgNotes")), str(fields["ids"][:6]))
        check("  and the leader comes from the NPCs",
              "Tessa Fairwind" in fields["leaders"] and "Old Mott" in fields["leaders"], str(fields["leaders"]))
        page.evaluate("() => { const el = document.getElementById('orgName'); if (el) el.value = ''; Actions.saveOrg(''); }")
        page.wait_for_timeout(300)
        check("a blank name creates nothing", page.evaluate("() => (state.orgs || []).length") == 0)

        page.evaluate("""() => { Modal.close();
          state.orgs = [{ id:'org_hc', name:'The Hurricane Crown', leaderNpcId:'n_tessa', location:'Drenchport',
                          notes:'A loose confederation of captains.', memberNpcIds:[], memberShipIds:[], secret:false }];
          Utils.invalidateDerivedCaches?.();
        }""")
        page.wait_for_timeout(300)
        org = page.evaluate("() => state.orgs[0]")
        check("it holds everything it was given",
              org["name"] == "The Hurricane Crown" and org["leaderNpcId"] == "n_tessa" and org["location"] == "Drenchport", str(org)[:90])

        # ------------------------------------------------------------------
        print("\nMembers, and a leader who changes")
        page.evaluate("(id) => Forms.orgMembers(id)", org["id"])
        page.wait_for_timeout(300)
        page.evaluate("""() => { document.querySelectorAll('.org-pick input').forEach(box => {
          if (['n_mott','n_scags'].includes(box.value)) box.checked = true; }); }""")
        page.evaluate("(id) => Actions.saveOrgMembers(id)", org["id"])
        page.wait_for_timeout(400)
        check("members save on the organisation",
              sorted(page.evaluate("() => state.orgs[0].memberNpcIds")) == ["n_mott", "n_scags"],
              str(page.evaluate("() => state.orgs[0].memberNpcIds")))
        page.evaluate("""(id) => { Forms.org(id); }""", org["id"])
        page.wait_for_timeout(300)
        page.select_option("#orgLeader", "n_scags")
        page.evaluate("(id) => Actions.saveOrg(id)", org["id"])
        page.wait_for_timeout(400)
        after = page.evaluate("() => state.orgs[0]")
        check("swapping the leader leaves the members alone",
              after["leaderNpcId"] == "n_scags" and sorted(after["memberNpcIds"]) == ["n_mott", "n_scags"], str(after))
        check("  and the old leader is not silently dropped from the Codex",
              page.evaluate("() => !!state.npcs.find(n => n.id === 'n_tessa')") is True)

        # ------------------------------------------------------------------
        print("\nThe organisation's card")
        # v42.12: the hand-built leader and member lines were replaced by the
        # shared Connections hub, so this reads the connection data the card is
        # built from rather than the old .org-person-link chips.
        page.evaluate("(id) => { Modal.close(); App.openOrg(id); }", org["id"])
        page.wait_for_timeout(400)
        card = page.evaluate("""(id) => {
          const text = document.getElementById('modal')?.textContent || '';
          const data = Utils.codexConnectionData({ type: 'org', id });
          const items = data.categories.flatMap(c => c.items.map(i => [i.type, i.name || i.id, i.reason || '']));
          return { text, items, hub: !!document.querySelector('#modal .codex-connections-wrap') };
        }""", org["id"])
        check("it shows the seat and notes", "Drenchport" in card["text"] and "loose confederation" in card["text"])
        check("  with a Connections hub", card["hub"] is True)
        check("  naming the leader", any(i[0] == "npc" and "Scags" in i[1] and "ead" in i[2] for i in card["items"]), str(card["items"]))
        check("  and the members", any(i[0] == "npc" and "Old Mott" in i[1] for i in card["items"]), str(card["items"]))

        print("\nThe NPC side")
        npc_links = page.evaluate("""() => {
          const data = Utils.codexConnectionData({ type: 'npc', id: 'n_mott' });
          return data.categories.flatMap(c => c.items.map(i => [i.type, i.name || i.id, i.reason || '']));
        }""")
        check("an NPC's entry names their organisation",
              any(i[0] == "org" and "Hurricane Crown" in i[1] for i in npc_links), str(npc_links))
        leader_links = page.evaluate("""() => {
          const data = Utils.codexConnectionData({ type: 'npc', id: 'n_scags' });
          return data.categories.flatMap(c => c.items.map(i => [i.type, i.name || i.id, i.reason || '']));
        }""")
        check("  and the leader's says they lead it",
              any(i[0] == "org" and "ead" in i[2] for i in leader_links), str(leader_links))
        alone = page.evaluate("""() => {
          const data = Utils.codexConnectionData({ type: 'npc', id: 'n_tessa' });
          return data.categories.flatMap(c => c.items.filter(i => i.type === 'org')).length;
        }""")
        check("  someone in nothing has no organisation link", alone == 0, str(alone))

        # ------------------------------------------------------------------
        print("\nPart of the Codex, like every other type")
        codex = page.evaluate("""() => {
          Utils.invalidateDerivedCaches?.();
          const recs = Utils.codexOverviewRecords().filter(r => r.type === 'org');
          const panel = Components.codexTypePanel ? Components.codexTypePanel('org') : null;
          return { count: recs.length, name: recs[0]?.name, meta: recs[0]?.meta,
                   panel: panel ? panel.body.includes('Hurricane Crown') : false,
                   pinnable: !!Actions._pinStores.org };
        }""")
        check("it appears in Codex search and the type panel",
              codex["count"] == 1 and codex["name"] == "The Hurricane Crown" and codex["panel"], str(codex))
        check("  with the seat and leader in its summary", "Drenchport" in (codex["meta"] or "") and "Scags" in (codex["meta"] or ""), str(codex["meta"]))
        check("  and it can be pinned like anything else", codex["pinnable"] is True)

        secret = page.evaluate("""() => {
          state.orgs.push({ id:'org_secret', name:'The Quiet Hand', leaderNpcId:'', location:'', notes:'', secret:true, memberNpcIds:['n_mott'] });
          Utils.invalidateDerivedCaches?.();
          const asDm = Utils.codexOverviewRecords().filter(r => r.type === 'org').length;
          devMode = false; App.selectPlayer(App.nonDmRoster()[0].name);
          document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          Utils.invalidateDerivedCaches?.();
          const asPlayer = Utils.codexOverviewRecords().filter(r => r.type === 'org').length;
          const npcSees = App.npcOrgs('n_mott').map(r => r.org.name);
          devMode = true; App.selectPlayer(App.dmRosterEntry().name);
          return { asDm, asPlayer, npcSees };
        }""")
        check("a secret organisation is hidden from players",
              secret["asDm"] == 2 and secret["asPlayer"] == 1, str(secret))
        check("  including on an NPC's entry", secret["npcSees"] == ["The Hurricane Crown"], str(secret["npcSees"]))

        page.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); }")
        for scr in ("overview", "codex", "npcs", "maps", "fleet", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(160)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
