#!/usr/bin/env python3
"""
tools/v4263-check.py — v42.63.  Gods (design/codex-entries/God.html, Edit-God.html)

  · Codex › Other offers All · Treasure · Gods · Events, and Add there adds a god
  · the editor is the six-section skeleton: Identity (name, titles), Details
    (domains), Picture, Visibility, Notes; Cancel/Save in the header, Save and
    Save & add another in the footer, no Delete
  · domains are cleaned (split on , and ;, capitalised, no repeats)
  · titles are searchable aliases
  · followers are chosen with the member picker and drawn as a face pile
  · the sheet is the record skeleton: Followers… · Edit · Share · Delete,
    connections present, nothing wider than the phone
  · an NPC's Connections lists the god they follow; a god's lists its followers
  · the Domain filter narrows Gods

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4263-check.py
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
        pg = b.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
        pg.on("dialog", lambda d: d.dismiss())
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
          localStorage.removeItem('shackles-editor-sections');
          state.npcs = [{ id:'n1', name:'Mama Dung', status:'Alive' }, { id:'n2', name:'Kerdak Bonefist', status:'Alive' }, { id:'n3', name:'Tessa Fairwind', status:'Alive' }];
          state.gods = [{ id:'g0', name:'Gozreh', domains:['Air','Water'], aliases:[], followerNpcIds:[], followerPlayerIds:[] }];
          Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('god'); }""")
        pg.wait_for_timeout(500)
        ver = pg.evaluate("APP_VERSION")
        check("version is v42.63 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 63), ver)

        print("\nGods (its own category since v46.11; it was Other › Gods)")
        chips = pg.evaluate("() => [...document.querySelectorAll('#screen-codex .codex-type-chips .fchip')].filter(c => !c.hidden).map(c => c.textContent.trim().replace(/\\s+\\d+$/, ''))")
        check("the rail has Gods and Events and no Other", "Gods" in chips and "Events" in chips and "Other" not in chips, str(chips))
        check("  Gods is selected and lists Gozreh", pg.evaluate("() => document.querySelector('#screen-codex .codex-type-chips .fchip.active')?.textContent.trim().startsWith('Gods') && [...document.querySelectorAll('#screen-codex .lrow-title')].map(t => t.textContent).includes('Gozreh')"))

        print("\nThe editor")
        pg.evaluate("() => App.addCurrentCodexEntry()"); pg.wait_for_timeout(500)
        ed = pg.evaluate("""() => ({ editor: document.getElementById('modal').classList.contains('codex-editor'), title: document.getElementById('modalTitle').textContent,
          sections: [...document.querySelectorAll('#modal .ed-section')].map(s => s.dataset.edSection + ':' + [...s.querySelectorAll('input:not([type=hidden]),textarea')].map(i => i.id).filter(Boolean).join(',')),
          head: [...document.querySelectorAll('#modal .modal-head button')].map(b => b.textContent.trim()),
          footer: [...document.querySelectorAll('#modal .ed-footer .button')].map(b => b.textContent.trim()),
          deletes: [...document.querySelectorAll('#modal button')].filter(b => /delete/i.test(b.textContent)).length })""")
        check("Add god opens the six-section editor", ed["editor"] and ed["title"] == "Add god", str(ed["title"]))
        check("  sections: Identity, Details, Picture, Visibility, Notes",
              [s.split(":")[0] for s in ed["sections"]] == ["identity", "details", "picture", "visibility", "notes"]
              and ed["sections"][0] == "identity:godName,godAliases" and ed["sections"][1] == "details:godDomains", str(ed["sections"]))
        check("  Cancel · Save in the header, Save · Save & add another in the footer, no Delete",
              ed["head"] == ["Cancel", "Save"] and ed["footer"] == ["Save", "Save & add another"] and ed["deletes"] == 0, str([ed["head"], ed["footer"], ed["deletes"]]))
        pg.fill("#godName", "Besmara"); pg.fill("#godAliases", "The Pirate Queen, Queen of the Sea")
        pg.fill("#godDomains", "chaos, Luck; water, Luck"); pg.click("#godDescriptionReadable"); pg.keyboard.type("Goddess of piracy.")
        pg.locator("#modal .ed-footer .button.primary").click(); pg.wait_for_timeout(1500)
        g = pg.evaluate("() => state.gods.find(x => x.name === 'Besmara')")
        check("Save stores the god", bool(g))
        check("  domains cleaned: split on , and ;, capitalised, no repeats", g and g["domains"] == ["Chaos", "Luck", "Water"], str(g and g["domains"]))
        check("  titles stored as aliases", g and g["aliases"] == ["The Pirate Queen", "Queen of the Sea"], str(g and g["aliases"]))
        check("  the description is a linked-text field and saves", g and g["description"] == "Goddess of piracy.", str(g and g["description"]))
        pg.evaluate("() => { Modal.close(); App.setCodexOverviewSearch('pirate queen'); }"); pg.wait_for_timeout(500)
        check("searching a title finds the god", "Besmara" in pg.evaluate("() => [...document.querySelectorAll('#screen-codex .lrow-title')].map(t => t.textContent)"))
        pg.evaluate("() => App.setCodexOverviewSearch('')"); pg.wait_for_timeout(300)

        print("\nFollowers and the sheet")
        gid = g["id"]
        pg.evaluate(f"() => Forms.godFollowers('{gid}')"); pg.wait_for_timeout(400)
        pg.check('.org-pick input[value="n1"]'); pg.check('.org-pick input[value="n2"]')
        pg.locator("#modal .form-actions .primary").click(); pg.wait_for_timeout(1000)
        saved = pg.evaluate(f"() => state.gods.find(x => x.id === '{gid}').followerNpcIds")
        check("the picker saves two followers", sorted(map(str, saved or [])) == ["n1", "n2"], str(saved))
        pg.evaluate(f"() => {{ Modal.close(); App.openCodexReference('god', '{gid}'); }}"); pg.wait_for_timeout(600)
        sh = pg.evaluate("""() => { const m = document.getElementById('modal'), body = m.querySelector('[data-modal-body]') || m;
          return { title: document.getElementById('modalTitle').textContent,
            facts: [...m.querySelectorAll('.rs-fact dt')].map(d => d.textContent.trim()),
            domains: [...m.querySelectorAll('.god-domain')].map(d => d.textContent),
            faces: m.querySelectorAll('.rs-facepile .rs-face').length,
            actions: [...m.querySelectorAll('.rs-action-row .button, .rs-actions .button')].map(b => b.textContent.trim()),
            connections: !!m.querySelector('.codex-connections-hub, .rs-connections, [data-connections]'),
            wide: body.scrollWidth > body.clientWidth + 1 }; }""")
        check("the sheet opens from a Codex row", sh["title"] == "Besmara", sh["title"])
        check("  facts: Favour (v42.66), Titles, Domains (as chips)", sh["facts"] == ["Favour", "Titles", "Domains"] and sh["domains"] == ["Chaos", "Luck", "Water"], str(sh))
        check("  followers as a face pile", sh["faces"] == 2, str(sh["faces"]))
        check("  actions: Followers… · Edit · Share · Delete", sh["actions"] == ["Followers…", "Edit", "Share", "Delete"], str(sh["actions"]))
        check("  connections present", sh["connections"])
        check("  nothing wider than the phone", not sh["wide"])

        print("\nConnections, both ways")
        pg.evaluate("() => { Modal.close(); Utils.invalidateDerivedCaches?.(); App.openCodexConnections('npc', 'n1'); }"); pg.wait_for_timeout(500)
        check("Mama Dung's Connections lists Besmara under Gods",
              pg.evaluate("() => document.getElementById('modal').innerText.includes('Besmara') && [...document.querySelectorAll('#modal .cx-type-rail .cx-chip')].some(c => c.textContent.trim().startsWith('Gods'))"))
        pg.evaluate(f"() => {{ Modal.close(); App.openCodexConnections('god', '{gid}'); }}"); pg.wait_for_timeout(500)
        text = pg.evaluate("() => document.getElementById('modal').innerText")
        check("Besmara's Connections lists both followers", "Mama Dung" in text and "Kerdak Bonefist" in text)

        print("\nDomain filter")
        pg.evaluate("() => { Modal.close(); App.setCodexOverviewType('god'); App.setCodexFacet('god', 'domain', 'Air'); }"); pg.wait_for_timeout(500)
        rows = pg.evaluate("() => [...document.querySelectorAll('#screen-codex .lrow-title')].map(t => t.textContent)")
        check("Domain: Air leaves only Gozreh", rows == ["Gozreh"], str(rows))

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
