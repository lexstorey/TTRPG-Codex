#!/usr/bin/env python3
"""
tools/v4257-check.py — the editor phase: one six-section skeleton.

Boards: design/codex-entries/Edit-skeleton.html, Edit-NPC.html,
Edit-Quest.html (drawn as a ship), Edit-collapsed.html.

Asserts against the rendered editors, for all nine Codex forms (the eight
record types, with Item as both loot and a player's item):

  · sections run Identity, Details, Picture, Links, Visibility, Notes
  · nothing the form rendered is dropped (every id in the form's markup is
    still in the editor)
  · the Secret switch sits under Visibility and nowhere else
  · no Delete in any editor, and Delete is still on every record sheet
  · Cancel · title · Save in the header; Save then Save & add another below
  · a plain field is no taller than the board's 66px (+ a few px for 16px text)
  · a long record opens collapsed with summaries, remembers what you opened,
    and a validation error opens the section it is in
  · Save still saves; Save & add another saves and opens a blank form —
    through all three save paths (53 for NPC, 68 for ship, the item's own)
  · other dialogs are untouched

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4257-check.py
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


SEED = """() => {
  Store.saveCloud = async () => true;
  const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
  state.npcs = [{ id:'n1', name:'Mama Dung', aliases:['Mama'], race:'Ogre', job:'Cook', location:'Port Peril',
    status:'Alive', attitude:'Romantic', notes:'Huge, violent and simple.', imageUrl:png }];
  state.quests = [{ id:'q1', title:'Find the map', giver:'Mama Dung', status:'Active', location:'Port Peril', notes:'x' }];
  state.locations = [{ id:'l1', name:'Port Peril', kind:'Settlement', region:'The Shackles', summary:'x' }];
  state.ships = [{ id:'s1', name:'Wormwood', status:'Active', relation:'Enemy', homePort:'Quent' }];
  state.orgs = [{ id:'o1', name:'Absalom Chapter', leaderNpcId:'n1', location:'Absalom' }];
  state.loot = [{ id:'i1', name:'Cutlass', type:'Weapon', qty:1 }];
  state.playerItems = [{ id:'pi1', name:'Spyglass', type:'Gear', qty:1, owner: App.playerNames()[0] || '' }];
  state.handouts = [{ id:'h1', name:'Letter', notes:'x' }];
  state.pcs = [{ id:'p1', name:'Old Pete', outcome:'Dead', reason:'x' }];
  Utils.invalidateDerivedCaches?.();
}"""

FORMS = [
    ("npc", "Forms.npc('n1')", "App.openNpc('n1')"),
    ("quest", "Forms.quest('q1')", "App.openQuest('q1')"),
    ("place", "Forms.location('l1')", "App.openLocation('l1')"),
    ("ship", "Forms.ship('s1')", "App.openShip('s1')"),
    ("organisation", "Forms.org('o1')", "App.openOrg('o1')"),
    ("item (loot)", "Forms.loot('i1')", "App.openLoot('i1')"),
    ("item (player's)", "Forms.playerItem('pi1')", "App.openPlayerItem('pi1')"),
    ("handout", "Forms.handout('h1')", "App.openHandout('h1')"),
    ("pc", "Forms.pc('p1')", "App.openPc('p1')"),
]

ORDER = ["identity", "details", "picture", "links", "visibility", "notes"]

SHAPE = """() => {
  const m = document.getElementById('modal');
  const body = m.querySelector('[data-modal-body]');
  const grid = body.querySelector('.ed-skeleton');
  const original = new DOMParser().parseFromString(Modal._current.body, 'text/html');
  const ids = [...original.querySelectorAll('input[id],select[id],textarea[id]')].map(e => e.id);
  const secret = [...body.querySelectorAll('input[type=checkbox]')].filter(c => /secret/i.test(c.id || '') && !/^quickCreate|^qNewGiver/.test(c.id || ''));
  return {
    skeleton: !!grid,
    sections: grid ? [...grid.children].map(c => c.dataset.edSection || ('STRAY:' + c.className)) : [],
    oldTitles: body.querySelectorAll('.editor-section-title, .editor-section-head').length,
    missing: ids.filter(id => !document.getElementById(id) || !m.contains(document.getElementById(id))),
    secretOutside: secret.filter(c => !c.closest('.ed-section[data-ed-section="visibility"]')).map(c => c.id),
    head: [...m.querySelectorAll('.modal-head button')].map(b => b.textContent.trim()),
    foot: [...m.querySelectorAll('.form-actions button')].map(b => b.textContent.trim()),
    deletes: [...m.querySelectorAll('button, summary')].filter(b => /^(delete|remove|more actions)/i.test(b.textContent.trim()) && b.getClientRects().length && !b.closest('.ed-section-body')).map(b => b.textContent.trim()),
  };
}"""


def gate(page):
    page.evaluate("""
        document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
        document.body.style.overflow = '';
        App.selectPlayer(App.dmRosterEntry().name);
        devMode = true;
    """)


def fresh(page, call):
    page.evaluate("() => { try { Modal.close(); } catch (e) {} }")
    page.evaluate(SEED)
    page.evaluate(f"() => {{ {call}; }}")
    page.wait_for_timeout(450)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403", "tunnel", "err_"))
        page.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not ignore(m.text) else None)
        page.on("dialog", lambda d: d.dismiss())
        page.goto(BASE, wait_until="load")
        page.wait_for_timeout(2500)
        gate(page)
        page.evaluate("() => localStorage.removeItem('shackles-editor-sections')")
        page.wait_for_timeout(800)
        ver = page.evaluate("APP_VERSION")
        check("version is v42.57 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 57), ver)

        print("\nEvery editor uses the six sections")
        for label, form, _ in FORMS:
            fresh(page, form)
            got = page.evaluate(SHAPE)
            secs = got["sections"]
            check(f"{label}: skeleton", got["skeleton"] and not any(s.startswith("STRAY") for s in secs), str(secs))
            check(f"  in the fixed order, Identity first, Notes last",
                  secs == [s for s in ORDER if s in secs] and secs[0] == "identity" and secs[-1] == "notes", str(secs))
            check(f"  nothing the form rendered was dropped", not got["missing"], str(got["missing"]))
            check(f"  the old ad-hoc headings are gone", got["oldTitles"] == 0, str(got["oldTitles"]))
            check(f"  Secret sits under Visibility only", not got["secretOutside"], str(got["secretOutside"]))
            check(f"  header reads Cancel · Save", got["head"] == ["Cancel", "Save"], str(got["head"]))
            want = ["Save"] if label == "pc" else ["Save", "Save & add another"]
            check(f"  footer reads {' · '.join(want)}", got["foot"] == want, str(got["foot"]))
            check(f"  no Delete in the editor", not got["deletes"], str(got["deletes"]))

        print("\nDelete is still on every record sheet")
        for label, _, opener in FORMS:
            fresh(page, opener)
            labels = page.evaluate("""() => [...document.querySelectorAll('#modal button, #modal .button')]
                .filter(b => b.getClientRects().length).map(b => b.textContent.trim())""")
            check(f"{label}: the sheet has Delete", any(l in ("Delete", "Remove") for l in labels), str(labels[-6:]))

        print("\nField size and form length, NPC (the board's 21-field record)")
        fresh(page, "Forms.npc('n1')")
        sizes = page.evaluate("""() => {
          const row = document.getElementById('nRace').closest('.ed-section-body > *');
          const race = document.getElementById('nRace').getBoundingClientRect();
          const aka = document.getElementById('nAliases').getBoundingClientRect();
          const rowHeight = Math.round(row.getBoundingClientRect().height);
          const body = document.querySelector('#modal [data-modal-body]');
          const collapsed = body.scrollHeight;
          document.querySelectorAll('#modal .ed-section[data-open="false"] .ed-section-head').forEach(h => h.click());
          const open = body.scrollHeight;
          document.querySelectorAll('#modal .ed-section-head').forEach(h => h.click());
          localStorage.removeItem('shackles-editor-sections');
          return { row: rowHeight, collapsed, open, paired: race.height > 0 && Math.abs(race.top - aka.top) < 2 && race.left > aka.right };
        }""")
        check("a plain field row is 70px or less (board 66, was 80)", sizes["row"] <= 70, f"{sizes['row']}px")
        check("short fields pair: Also known as beside Race", sizes["paired"] is True, str(sizes))
        check("an existing NPC opens collapsed, under 1,100px (was 2,456)", sizes["collapsed"] <= 1100, f"{sizes['collapsed']}px")
        check("  and fully open it is still shorter than before", sizes["open"] < 2456, f"{sizes['open']}px")

        print("\nCollapsing, summaries and memory")
        page.evaluate("() => localStorage.removeItem('shackles-editor-sections')")
        fresh(page, "Forms.npc('n1')")
        state = page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('#modal .ed-section')].map(s =>
            [s.dataset.edSection, (s.dataset.open === 'true' ? 'open' : 'shut') + ':' + s.querySelector('.ed-section-summary').textContent]))""")
        check("an existing long record opens as its name and its notes",
              state["identity"].startswith("open") and state["notes"].startswith("open")
              and all(state[k].startswith("shut") for k in ("details", "picture", "links", "visibility")), str(state))
        check("  a shut section says what it holds", state["details"] == "shut:5 set" and state["visibility"] == "shut:not secret"
              and state["picture"] == "shut:set", str(state))
        check("  and Links counts the relationships", state["links"].startswith("shut:1"), state["links"])
        page.evaluate("() => document.querySelector('#modal .ed-section[data-ed-section=details] .ed-section-head').click()")
        fresh(page, "Forms.npc('n1')")
        again = page.evaluate("() => document.querySelector('#modal .ed-section[data-ed-section=details]').dataset.open")
        check("a section left open stays open next time", again == "true", again)
        for label, form in (("ship", "Forms.ship('s1')"), ("organisation", "Forms.org('o1')"), ("quest", "Forms.quest('q1')")):
            fresh(page, form)
            shut = page.evaluate("() => [...document.querySelectorAll('#modal .ed-section')].filter(s => s.dataset.open !== 'true').map(s => s.dataset.edSection)")
            check(f"a short form ({label}) opens with nothing shut", shut == [], str(shut))
        fresh(page, "Forms.npc()")
        new = page.evaluate("() => [...document.querySelectorAll('#modal .ed-section')].every(s => s.dataset.open === 'true')")
        check("a new record starts with every section open", new is True)
        page.evaluate("() => localStorage.removeItem('shackles-editor-sections')")

        print("\nAn error never hides in a shut section")
        fresh(page, "Forms.loot('i1')")
        err = page.evaluate("""async () => {
          const sec = document.querySelector('#modal .ed-section[data-ed-section=details]');
          if (sec.dataset.open === 'true') sec.querySelector('.ed-section-head').click();
          const shut = sec.dataset.open;
          document.getElementById('lootQty').value = '0';
          document.querySelector('#modal .form-actions .primary').click();
          await new Promise(r => setTimeout(r, 200));
          return { shut, open: sec.dataset.open, invalid: document.getElementById('lootQty').getAttribute('aria-invalid'),
                   focused: document.activeElement?.id, saved: state.loot[0].qty };
        }""")
        check("a bad quantity in shut Details opens Details and focuses it",
              err["shut"] == "false" and err["open"] == "true" and err["invalid"] == "true" and err["focused"] == "lootQty", str(err))
        check("  and nothing was saved", err["saved"] == 1, str(err["saved"]))
        page.evaluate("() => localStorage.removeItem('shackles-editor-sections')")

        print("\nSaving")
        fresh(page, "Forms.npc('n1')")
        saved = page.evaluate("""async () => {
          document.getElementById('nName').value = 'Mama Dung the Second';
          document.getElementById('nRace').value = 'Half-ogre';
          document.querySelector('#modal .modal-head .editor-save').click();
          await new Promise(r => setTimeout(r, 900));
          return { name: state.npcs[0].name, race: state.npcs[0].race, job: state.npcs[0].job,
                   open: document.getElementById('modal').classList.contains('codex-editor') };
        }""")
        check("Save in the header saves, including fields in a shut section",
              saved["name"] == "Mama Dung the Second" and saved["race"] == "Half-ogre" and saved["job"] == "Cook" and not saved["open"], str(saved))

        for label, form, field, value, coll, title in (
            ("NPC (53's save path)", "Forms.npc()", "nName", "Peg Leg", "npcs", "Add NPC"),
            ("ship (68's save path)", "Forms.ship()", "codexShipName", "The Sea Hag", "ships", None),
            ("loot (the item's own)", "Forms.loot()", "lootName", "Brass key", "loot", None),
            ("quest", "Forms.quest()", "qTitle", "Raid the Wormwood", "quests", None),
        ):
            fresh(page, form)
            got = page.evaluate("""async ([field, value, coll]) => {
              const before = (state[coll] || []).length;
              const title = document.getElementById('modalTitle').textContent;
              document.getElementById(field).value = value;
              document.querySelector('#modal .form-actions [data-ed-another]').click();
              await new Promise(r => setTimeout(r, 1200));
              const rows = state[coll] || [];
              return { added: rows.length - before, saved: rows.some(r => (r.name || r.title) === value),
                       editor: Modal._current?.opts?.editor || null, title: document.getElementById('modalTitle')?.textContent,
                       before: title, blank: (document.getElementById(field)?.value || '') === '',
                       copies: document.querySelectorAll('#modal').length };
            }""", [field, value, coll])
            check(f"Save & add another, {label}: saved once", got["added"] == 1 and got["saved"], str(got))
            check(f"  and a blank form of the same kind is open", got["editor"] is not None and got["blank"] and got["title"] == got["before"], str(got))
        page.evaluate("() => { try { Modal.close(); } catch (e) {} }")

        # A save with a photo closes the editor only after the upload. The
        # request has to outlive that, not a fixed timer.
        fresh(page, "Forms.npc()")
        slow = page.evaluate("""async () => {
          const prepare = CharacterPhotos.prepare;
          CharacterPhotos.prepare = async (...a) => { await new Promise(r => setTimeout(r, 700)); return prepare.apply(CharacterPhotos, a); };
          const before = state.npcs.length;
          document.getElementById('nName').value = 'Slow Sal';
          document.querySelector('#modal .form-actions [data-ed-another]').click();
          await new Promise(r => setTimeout(r, 1800));
          CharacterPhotos.prepare = prepare;
          return { added: state.npcs.length - before, editor: Modal._current?.opts?.editor || null,
                   blank: (document.getElementById('nName')?.value || '') === '' };
        }""")
        check("Save & add another waits out a slow save (a photo upload)",
              slow["added"] == 1 and slow["editor"] == "npc" and slow["blank"], str(slow))
        page.evaluate("() => { try { Modal.close(); } catch (e) {} }")

        fresh(page, "Forms.npc()")
        failed = page.evaluate("""async () => {
          const before = state.npcs.length;
          document.getElementById('nName').value = '';
          document.querySelector('#modal .form-actions [data-ed-another]').click();
          await new Promise(r => setTimeout(r, 600));
          const stillHere = document.getElementById('modal').classList.contains('codex-editor');
          return { added: state.npcs.length - before, stillHere };
        }""")
        check("Save & add another with no name saves nothing and keeps the form", failed["added"] == 0 and failed["stillHere"], str(failed))
        later = page.evaluate("""async () => {
          document.getElementById('nName').value = 'Later';
          document.querySelector('#modal .modal-head .editor-save').click();
          await new Promise(r => setTimeout(r, 900));
          return { open: document.getElementById('modal').classList.contains('codex-editor'), last: state.npcs.at(-1).name };
        }""")
        check("  a plain Save afterwards closes, it does not reopen a blank form", not later["open"] and later["last"] == "Later", str(later))

        print("\nCancel")
        fresh(page, "Forms.org('o1')")
        page.evaluate("() => document.querySelector('#modal .modal-head .ed-cancel').click()")
        page.wait_for_timeout(300)
        check("Cancel in the header closes the editor",
              page.evaluate("() => !document.getElementById('modal').classList.contains('codex-editor')") is True)

        print("\nDesktop")
        page.set_viewport_size({"width": 1280, "height": 900})
        fresh(page, "Forms.npc()")
        wide = page.evaluate("""() => { const a = document.getElementById('nAttitude').getBoundingClientRect(),
            s = document.getElementById('nStatus').getBoundingClientRect(); return { sideBySide: Math.abs(a.top - s.top) < 2 && s.left > a.right }; }""")
        check("Details sit in two columns on a desktop", wide["sideBySide"] is True, str(wide))
        page.set_viewport_size({"width": 390, "height": 844})

        print("\nOther dialogs are left alone")
        page.evaluate("() => { try { Modal.close(); } catch (e) {} Modal.open('Game dates', '<div class=\"modal-form-grid\"><div><label>Day</label><input id=\"gd\"></div></div><div class=\"form-actions\"><button class=\"button primary\">Save</button><button class=\"button danger\">Delete</button></div>'); }")
        page.wait_for_timeout(300)
        other = page.evaluate("""() => ({ skeleton: !!document.querySelector('#modal .ed-skeleton'),
            x: document.querySelector('#modal .modal-head .x')?.textContent.trim(),
            foot: [...document.querySelectorAll('#modal .form-actions button')].map(b => b.textContent.trim()) })""")
        check("a non-Codex dialog gets no skeleton, keeps ✕ and its own buttons",
              not other["skeleton"] and other["x"] == "✕" and other["foot"] == ["Save", "Delete"], str(other))

        check("no page errors", not errors, "; ".join(errors[:3]))
        browser.close()

    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
