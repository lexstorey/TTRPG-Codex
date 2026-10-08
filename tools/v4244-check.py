#!/usr/bin/env python3
"""
tools/v4244-check.py — the shared record sheet, on the organisation first.

Five types had five skeletons. This checks the one skeleton holds: the order of
the blocks, the name appearing once, no pin inside a record, the fixed action
order, and the two reflow points (phone stack, side-by-side above 560px, capped
and centred on a desktop).

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4244-check.py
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
  state.npcs = [{ id:'n1', name:'Lucien Bellafont', status:'Living' }, { id:'n2', name:'Anetta Gerrie', status:'Living' }];
  state.ships = [{ id:'s1', name:'The Eternal', status:'Active', relation:'Owned' }];
  state.orgs = [{ id:'o1', name:'Absalom Chapter', leaderNpcId:'n1', location:'Absalom', aliases:['Sczarni'],
    notes:'Sczarni gang working the Absalom trade.', memberNpcIds:['n1','n2'], memberShipIds:['s1'],
    createdDay:120, updatedDay:127, updatedBy:'Alex' }];
  Utils.invalidateDerivedCaches?.();
  App.go('codex'); App.openOrg('o1');
}"""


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
            App.selectPlayer(App.dmRosterEntry().name);
            devMode = true;
        """)
        page.wait_for_timeout(1200)
        ver = page.evaluate("APP_VERSION")
        check("version is v42.44 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 44), ver)

        page.evaluate(SEED)
        page.wait_for_timeout(700)

        print("\nThe skeleton holds")
        order = page.evaluate("""() => {
          const sheet = document.querySelector('#modal .record-sheet');
          if (!sheet) return null;
          return [...sheet.children].map(el => el.className.split(' ')[0] || el.tagName.toLowerCase());
        }""")
        check("the sheet is built from the shared component", order is not None, str(order))
        if order:
            seen = [c for c in order if c in ('rs-identity', 'rs-facts', 'rs-media', 'rs-body', 'rs-section', 'rs-actions')]
            check("  identity first, actions last", seen[0] == 'rs-identity' and seen[-1] == 'rs-actions', str(seen))
            check("  facts before the sections", seen.index('rs-facts') < seen.index('rs-section'), str(seen))

        placement = page.evaluate("""() => {
          const sheet = document.querySelector('#modal .record-sheet');
          const kids = [...sheet.children];
          const conn = kids.findIndex(el => el.querySelector('.codex-connections-hub, [class*=connection]') || /connection/i.test(el.className));
          const acts = kids.findIndex(el => el.classList.contains('rs-actions'));
          return { conn, acts };
        }""")
        check("connections sit above the actions",
              placement["conn"] > -1 and placement["conn"] < placement["acts"], str(placement))

        names = page.evaluate("""() => {
          const header = document.getElementById('modalTitle')?.textContent?.trim() || '';
          const inSheet = [...document.querySelectorAll('#modal .record-sheet *')]
            .filter(el => !el.children.length && el.textContent.trim() === header && getComputedStyle(el).clipPath === 'none');
          return { header, visibleCopies: inSheet.length };
        }""")
        check("the name appears once, in the sheet header",
              names["header"] == "Absalom Chapter" and names["visibleCopies"] == 0, str(names))

        print("\nNo pin, and one action order")
        pin = page.evaluate("""() => document.querySelectorAll('#modal .codex-row-pin, #modal .place-pin-btn, #modal [aria-label^="Pin "], #modal [aria-label^="Unpin "]').length""")
        check("no pin control inside the record", pin == 0, str(pin))
        acts = page.evaluate("""() => [...document.querySelectorAll('#modal .rs-actions .button')].map(b => ({
          label: b.textContent.trim(), cls: b.className }))""")
        labels = [a["label"] for a in acts]
        check("actions run primary, Edit, Share, Delete",
              labels == ["Members…", "Edit", "Share", "Delete"], str(labels))
        # v42.45: NPC and Place migrated too — same skeleton, same order.
        for rec_type, opener, rid in (('npc', 'App.openNpc', 'n1'), ('location', 'App.openLocation', 'l1')):
            page.evaluate("""([opener, rid]) => { Modal.close();
              state.npcs = [{ id:'n1', name:'Mama Dung', attitude:'Romantic', status:'Living', notes:'x', updatedDay:127, updatedBy:'Alex' }];
              state.locations = [{ id:'l1', name:'Port Peril', kind:'Settlement', region:'The Shackles', summary:'x', updatedDay:120, updatedBy:'Alex' }];
              Utils.invalidateDerivedCaches?.();
              window[opener.split('.')[0]][opener.split('.')[1]](rid);
            }""", [opener, rid])
            page.wait_for_timeout(450)
            got = page.evaluate("""() => ({
              sheet: !!document.querySelector('#modal .record-sheet'),
              actions: [...document.querySelectorAll('#modal .rs-action-row .button')].map(b => b.textContent.trim()),
              hubs: document.querySelectorAll('#modal .codex-connections-wrap').length,
              pins: document.querySelectorAll('#modal .codex-row-pin, #modal .place-pin-btn').length,
              edited: !!document.querySelector('#modal .rs-edited')
            })""")
            check(f"{rec_type} uses the shared sheet", got["sheet"] is True, str(got))
            check(f"  with Edit, Share, Delete in order", got["actions"] == ["Edit", "Share", "Delete"], str(got["actions"]))
            check(f"  one connections block, no pin", got["hubs"] == 1 and got["pins"] == 0, str(got))
            check(f"  and the last-edited line", got["edited"] is True, str(got))
        page.evaluate(SEED)
        page.wait_for_timeout(450)
        check("  the destructive one is the only danger button",
              [a["label"] for a in acts if "danger" in a["cls"]] == ["Delete"], str(acts))
        check("  and buttons keep their own width",
              page.evaluate("""() => { const b = document.querySelector('#modal .rs-action');
                const row = b.parentElement; return b.getBoundingClientRect().width < row.getBoundingClientRect().width - 20; }""") is True)
        edited = page.evaluate("() => document.querySelector('#modal .rs-edited')?.textContent || ''")
        check("the quiet last-edited line is there", "Day 127" in edited and "Alex" in edited, edited)

        print("\nScaling")
        widths = {}
        for w in (412, 559, 560, 1280, 1920):
            page.set_viewport_size({"width": w, "height": 900})
            page.wait_for_timeout(200)
            page.evaluate(SEED)
            page.wait_for_timeout(450)
            widths[w] = page.evaluate("""() => { const s = document.querySelector('#modal .record-sheet');
              const r = s.getBoundingClientRect();
              // Compare with the space it is given, not the viewport: the sheet
              // sits inside the modal, which has its own padding.
              const host = s.parentElement.getBoundingClientRect();
              return { sheet: Math.round(r.width), host: Math.round(host.width), window: window.innerWidth,
                       fills: r.width >= host.width - 2,
                       centred: Math.abs((r.left) - (window.innerWidth - r.right)) < 40 }; }""")
        check("the sheet never grows past its cap",
              all(v["sheet"] <= 622 for v in widths.values()), str({k: v["sheet"] for k, v in widths.items()}))
        check("  it fills the space it is given on a phone", widths[412]["fills"] is True, str(widths[412]))
        # The modal itself caps at ~578px, below the sheet's own 620 cap, so the
        # sheet fills its host at every width and the two caps simply agree.
        check("  the modal's own cap is the binding one, and it is under 620",
              widths[1920]["host"] <= 620, str(widths[1920]))
        check("  and centres on a desktop", widths[1920]["centred"] and widths[1280]["centred"], str(widths[1920]))
        page.set_viewport_size({"width": 412, "height": 915})

        print("\nThe rules hold on sheets that still use their own markup")
        page.evaluate("""() => {
          state.npcs = [{ id:'rn1', name:'Mama Dung', race:'Ogre', job:'Cook', location:'Port Peril',
            status:'Living', attitude:'Romantic', notes:'Huge, violent and simple.', createdDay:12, updatedDay:127, updatedBy:'Alex' }];
          state.locations = [{ id:'rl1', name:'Port Peril', kind:'Settlement', pinned:true, notes:'The free city.',
            createdDay:1, updatedDay:120, updatedBy:'Alex' }];
          Utils.invalidateDerivedCaches?.();
        }""")
        for opener, title in (("App.openNpc('rn1')", "Mama Dung"), ("App.openLocation('rl1')", "Port Peril")):
            page.evaluate(f"() => {{ Modal.close(); {opener}; }}")
            page.wait_for_timeout(600)
            got = page.evaluate("""(title) => {
              const modal = document.getElementById('modal');
              const vis = el => getComputedStyle(el).clipPath === 'none';
              const conn = modal.querySelector('.codex-connections-wrap');
              const acts = modal.querySelector('.list-actions, .detail-actions, .rs-actions');
              const order = (conn && acts) ? (conn.compareDocumentPosition(acts) & Node.DOCUMENT_POSITION_FOLLOWING) > 0 : null;
              return {
                header: document.getElementById('modalTitle')?.textContent?.trim() || '',
                copies: [...modal.querySelectorAll('*')].filter(e => !e.children.length && e.textContent.trim() === title && vis(e)).length,
                pins: modal.querySelectorAll('.codex-row-pin, .place-pin-btn, .map-card-pin').length,
                connAboveActions: order,
                labels: [...(acts ? acts.querySelectorAll('button, .button') : [])].map(b => b.textContent.trim()),
                edited: modal.querySelector('.rs-edited')?.textContent || ''
              };
            }""", title)
            check(f"{title}: the header still shows the name", got["header"] == title, str(got["header"]))
            check(f"  and it is not repeated in the card", got["copies"] == 1, str(got["copies"]))
            check(f"  no pin inside the record", got["pins"] == 0, str(got["pins"]))
            check(f"  connections above the actions", got["connAboveActions"] is True, str(got["connAboveActions"]))
            check(f"  actions end with Delete", got["labels"] and got["labels"][-1] == "Delete", str(got["labels"]))
            check(f"  and the last-edited line is there", "Last edited Day" in got["edited"], got["edited"])

        print("\nPictures, and no relationship history")
        page.evaluate("""() => {
          const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.npcs = [{ id:'pn1', name:'With one photo', imageUrl:png, status:'Living' },
                        { id:'pn2', name:'With an album', imageUrl:png, photos:[{id:'a',imageUrl:png},{id:'b',imageUrl:png}], status:'Living' }];
          state.locations = [{ id:'pl1', name:'With a photo', kind:'Settlement', imageUrl:png }];
          Utils.invalidateDerivedCaches?.();
        }""")
        for opener, label in (("App.openNpc('pn1')", "an NPC"), ("App.openLocation('pl1')", "a place")):
            page.evaluate(f"() => {{ Modal.close(); {opener}; }}")
            page.wait_for_timeout(600)
            shown = page.evaluate("""() => {
              const m = document.getElementById('modal');
              // v42.50: a place's picture comes from the card's own cover block,
              // not the media slot, so this counts what the reader sees: one
              // image wider than the thumbnail.
              return { media: [...m.querySelectorAll('img')].filter(i => i.getBoundingClientRect().width > 200).length,
                       thumbOnly: m.querySelectorAll('.rs-thumb').length,
                       history: m.querySelectorAll('.relationship-history').length,
                       historyText: (m.textContent || '').includes('Relationship history') };
            }""")
            check(f"{label} with a picture shows it once, full width", shown["media"] == 1, str(shown))
            check(f"  and no relationship history", shown["history"] == 0 and shown["historyText"] is False, str(shown))
        dupes = page.evaluate("""() => { Modal.close(); App.openNpc('pn1');
          return [...document.querySelectorAll('#modal img')].filter(i => i.getBoundingClientRect().width > 200).length; }""")
        page.wait_for_timeout(400)
        check("one photo is not shown twice", dupes == 1, str(dupes))
        album = page.evaluate("""() => { Modal.close(); App.openNpc('pn2');
          return { media: document.querySelectorAll('#modal .rs-media').length,
                   gallery: document.querySelectorAll('#modal .profile-photo-view-button').length }; }""")
        page.wait_for_timeout(400)
        # v42.56: with an album the carousel shows the picture, so the small
        # copy beside the facts is dropped rather than repeating it.
        check("an album shows its carousel instead of a second copy",
              album["media"] == 0 and album["gallery"] >= 2, str(album))
        check("CodexHistory records nothing now",
              page.evaluate("() => { CodexHistory.recordChange(); return CodexHistory.events({type:'npc',id:'pn1'}).length; }") == 0)

        print("\nEditors: one verb, a way out, and paired fields")
        for call, label in (("Forms.npc()", "NPC"), ("Forms.quest()", "Quest"), ("Forms.ship()", "Ship"),
                            ("Forms.location()", "Place"), ("Forms.org()", "Organisation"), ("Forms.handout()", "Handout")):
            page.evaluate(f"() => {{ Modal.close(); {call}; }}")
            page.wait_for_timeout(420)
            form = page.evaluate("""() => { const m = document.getElementById('modal');
              const grid = m.querySelector('.modal-form-grid, .form-grid');
              // v42.57: Cancel moved to the header (Cancel · title · Save), so the
              // way out is looked for in both places.
              return { actions: [...m.querySelectorAll('.form-actions button, .modal-head button')].map(b => b.textContent.trim()),
                       cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0,
                       height: grid ? Math.round(grid.getBoundingClientRect().height) : 0 }; }""")
            check(f"{label}: one Save and a Cancel",
                  "Save" in form["actions"] and "Cancel" in form["actions"], str(form["actions"]))
            check(f"  no 'Save {label}' wording", not any(a.startswith("Save ") and "another" not in a for a in form["actions"]), str(form["actions"]))
        pairing = page.evaluate("""() => { Modal.close(); Forms.npc();
          // v42.57: fields pair inside each section of the six-section skeleton.
          return new Promise(r => setTimeout(() => { const g = document.querySelector('.modal-form-grid');
            const d = document.querySelector('#modal .ed-section[data-ed-section="details"] .ed-section-body') || g;
            r({ cols: getComputedStyle(d).gridTemplateColumns, height: Math.round(g.getBoundingClientRect().height) }); }, 400)); }""")
        check("short fields pair two across", len(pairing["cols"].split(" ")) == 2, pairing["cols"])
        check("  and the NPC form is shorter than it was (1,772px)", pairing["height"] < 1700, f'{pairing["height"]}px')

        print("\nA place shows its picture once")
        dupe = page.evaluate("""() => { Modal.close();
          const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.locations = [{ id:'dup', name:'Beachcomber', kind:'Settlement', imageUrl: png, notes:'A town.' }];
          Utils.invalidateDerivedCaches?.();
          App.openLocation('dup');
          return new Promise(r => setTimeout(() => r({
            big: [...document.querySelectorAll('#modal img')].filter(i => i.getBoundingClientRect().width > 200).length,
            total: document.querySelectorAll('#modal img').length }), 600)); }""")
        check("one large image, not two", dupe["big"] == 1, str(dupe))

        print("\nPictures crop from the top, and desktop splits")
        crop = page.evaluate(r"""() => { Modal.close();
          const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.npcs = [{ id:'cz', name:'Tall Portrait', race:'Ogre', job:'Cook', location:'Port Peril',
                          status:'Living', attitude:'Romantic', imageUrl: png }];
          Utils.invalidateDerivedCaches?.();
          App.openNpc('cz');
          return new Promise(r => setTimeout(() => {
            const img = document.querySelector('#modal .rs-media img');
            const split = document.querySelector('#modal .rs-split');
            r({ pos: img ? getComputedStyle(img).objectPosition : '',
                thumbPos: getComputedStyle(document.querySelector('#modal .rs-thumb img')).objectPosition,
                split: !!split, display: split ? getComputedStyle(split).display : '' }); }, 600)); }""")
        check("a sheet picture crops from the top", crop["pos"].endswith("0%"), str(crop))
        check("  and so does the thumbnail", crop["thumbPos"].endswith("0%"), str(crop))
        check("facts and picture are wrapped for the desktop split", crop["split"] is True, str(crop))
        page.set_viewport_size({"width": 1280, "height": 900})
        page.wait_for_timeout(300)
        wide = page.evaluate("() => { const s = document.querySelector('#modal .rs-split'); return s ? getComputedStyle(s).display : ''; }")
        check("  which goes side by side on a wide screen", wide == "flex", wide)
        page.set_viewport_size({"width": 412, "height": 915})
        page.wait_for_timeout(300)

        print("\nList thumbnails crop from the top too")
        thumb = page.evaluate(r"""() => { Modal.close();
          const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.npcs = [{ id:'tz', name:'With photo', imageUrl: png, status:'Living', attitude:'Romantic', location:'Port Peril' }];
          Utils.invalidateDerivedCaches?.();
          App.go('codex'); App.setCodexOverviewType('npc');
          return new Promise(r => setTimeout(() => {
            const img = document.querySelector('#screen-codex .lrow img');
            r(img ? getComputedStyle(img).objectPosition : ''); }, 600)); }""")
        check("a row thumbnail crops from the top", thumb.endswith("0%"), thumb)

        print("\nThe crew is a face pile, not a list")
        pile = page.evaluate(r"""() => { Modal.close();
          state.ships = [{ id:'fp', name:'Wormwood', captain:'Barnabas Harrigan', homePort:'Quent', status:'Active', relation:'Enemy' }];
          state.npcs = Array.from({length:28},(_,i)=>({ id:'fc'+i, name:'Crew '+i, job:'Hand', location:'Wormwood', status:'Living' }));
          Utils.invalidateDerivedCaches?.();
          App.openShip('fp');
          return new Promise(r => setTimeout(() => {
            const m = document.getElementById('modal');
            r({ faces: m.querySelectorAll('.rs-face').length,
                more: m.querySelector('.rs-face-more')?.textContent || '',
                rows: m.querySelectorAll('.rs-section .rs-row').length,
                facts: [...m.querySelectorAll('.rs-fact dt')].map(d => d.textContent.trim()) }); }, 600)); }""")
        check("28 crew become a stack of faces", pile["faces"] <= 6 and pile["rows"] == 0, str(pile))
        check("  with a +N overflow", pile["more"] == "+23", str(pile["more"]))
        check("  and the captain is on the sheet", "Captain" in pile["facts"], str(pile["facts"]))
        unassigned = page.evaluate(r"""() => { Modal.close();
          state.ships = [{ id:'fu', name:'Little Duck', status:'Active', relation:'Unknown' }];
          Utils.invalidateDerivedCaches?.();
          App.openShip('fu');
          return new Promise(r => setTimeout(() => {
            r([...document.querySelectorAll('#modal .rs-fact')].map(f => f.textContent.replace(/\s+/g,' ').trim())); }, 500)); }""")
        check("  a ship with no captain still shows the row",
              any("Captain" in row and "Unassigned" in row for row in unassigned), str(unassigned))

        print("\nA section that is a list still caps itself")
        capped = page.evaluate(r"""() => { Modal.close();
          // Sections built from rows (not a face pile) show three and offer the
          // rest; the ship's crew uses the face pile instead, checked above.
          const rows = Array.from({length: 9}, (_, i) => ({ label: 'Thing ' + i, onclick: '' }));
          const html = Components.recordSheet({ name: 'Capped', showName: true,
            sections: [{ title: 'Many', max: 3, more: 'void 0', rows }] });
          const host = document.createElement('div');
          host.innerHTML = html;
          const items = [...host.querySelectorAll('.rs-section .rs-row')];
          return { count: items.length, last: items.length ? items[items.length - 1].textContent.trim() : '' }; }""")
        check("a nine-row section shows three and a See all", capped["count"] == 4, str(capped))
        check("  with the count in the last row", capped["last"].startswith("See all 9"), str(capped))

        print("\nEvery type on the shared skeleton")
        page.evaluate(r"""() => { Modal.close();
          state.quests = [{ id:'mq', title:'Find Scags', giver:'Tessa', location:"Dagon's Jaws", status:'Active', createdDay:95, notes:'x', updatedDay:127, updatedBy:'Alex' }];
          state.pcs = [{ id:'mp', name:'Old Sal', player:'Nick', diedDay:88, notes:'y' }];
          state.ships = [{ id:'ms', name:'Wormwood', captain:'Harrigan', homePort:'Quent', status:'Active', relation:'Enemy' }];
          // The name must differ from the type, or the Type fact matches the
          // title and the "name appears once" check counts it as a repeat.
          state.playerItems = [{ id:'mi', name:'Flask of the Deep', owner:'Dave', type:'Potion', rarity:'common', qty:3, price:50 }];
          state.campaign.currentDay = 128;
          Utils.invalidateDerivedCaches?.();
        }""")
        for label, call, expect in (("Quest", "App.openQuest('mq')", ["Complete", "Edit", "Share", "Delete"]),
                                    ("Fallen PC", "App.openPc('mp')", ["Edit", "Share", "Delete"]),
                                    ("Ship", "App.openShip('ms')", ["Crew", "Edit", "Share", "Delete"]),
                                    ("Item", "App.openPlayerItem('mi')", ["Use one", "Edit", "Delete"])):
            page.evaluate(f"() => {{ Modal.close(); {call}; }}")
            page.wait_for_timeout(520)
            got = page.evaluate("""() => { const m = document.getElementById('modal');
              const header = document.getElementById('modalTitle')?.textContent?.trim() || '';
              const vis = el => getComputedStyle(el).clipPath === 'none';
              return { skeleton: !!m.querySelector('.record-sheet'),
                       facts: [...m.querySelectorAll('.rs-fact dt')].map(d => d.textContent.trim()),
                       actions: [...m.querySelectorAll('.rs-actions .button')].map(b => b.textContent.trim()),
                       nameCopies: [...m.querySelectorAll('.record-sheet *')]
                         .filter(e => !e.children.length && e.textContent.trim() === header && vis(e)).length,
                       pins: m.querySelectorAll('.codex-row-pin, .place-pin-btn').length }; }""")
            check(f"{label} renders through the shared sheet", got["skeleton"] is True, str(got))
            check(f"  with facts as label/value rows", len(got["facts"]) >= 2, str(got["facts"]))
            check(f"  actions {' · '.join(expect)}", got["actions"] == expect, str(got["actions"]))
            check(f"  the name once and no pin", got["nameCopies"] == 0 and got["pins"] == 0, str(got))
        running = page.evaluate("""() => { Modal.close(); App.openQuest('mq');
          return new Promise(r => setTimeout(() => {
            const rows = [...document.querySelectorAll('#modal .rs-fact')].map(f => f.textContent.replace(/\s+/g,' ').trim());
            r(rows); }, 500)); }""")
        check("a running quest says how long it has been running",
              any("Running" in row and "33" in row for row in running), str(running))

        print("\nCodex list rows")
        listrow = page.evaluate(r"""() => { Modal.close();
          state.npcs = [{ id:'lr1', name:'Sandra Quinn', job:'Cleric of Besmara', location:'The Eternal',
                          status:'Living', attitude:'Romantic', pinned:true },
                        { id:'lr2', name:'Kerdak Bonefist', job:'Pirate Lord', location:'Port Peril',
                          status:'Living', attitude:'Indifferent' }];
          Utils.invalidateDerivedCaches?.();
          App.go('codex'); App.setCodexOverviewType('npc');
          return new Promise(r => setTimeout(() => {
            const row = document.querySelector('#screen-codex .lrow.codex-entry-row');
            const pin = row.querySelector('.codex-row-pin');
            const cs = getComputedStyle(pin);
            r({ pinSvg: !!pin.querySelector('svg'), pinEmoji: pin.textContent.trim().length > 0,
                pinBg: cs.backgroundColor, pinBorder: cs.borderStyle,
                tagUnderName: !!row.querySelector('.lrow-sub .row-tag-inline'),
                tagInEnd: !!row.querySelector('.lrow-end .row-tag-column'),
                chevrons: row.querySelectorAll('.lrow-end .lrow-chevron, .lrow-end > span:last-child').length,
                title: Math.round(row.querySelector('.lrow-title').getBoundingClientRect().width) });
          }, 700)); }""")
        check("the pin is a drawn glyph, not an emoji",
              listrow["pinSvg"] and listrow["pinEmoji"] is False, str(listrow))
        check("  and carries no blue disc",
              "193, 138, 42" in listrow["pinBg"] and listrow["pinBorder"] in ("none", "none none none none"), str(listrow))
        # v42.56: the tag moved to a fixed column on the right so tags line up
        # down the list. That costs the name some width — 184px against 270 —
        # which is the trade asked for.
        check("the tag sits in the row's right column",
              listrow["tagInEnd"] is True, str(listrow))
        check("  and the name still has room", listrow["title"] > 160, str(listrow["title"]))

        print("\nTags line up, pins differ, long lists tighten")
        polish = page.evaluate(r"""() => { Modal.close();
          const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.npcs = Array.from({length: 14}, (_, i) => ({ id:'pz'+i, name:'NPC '+i, job:'Cleric of Besmara',
            location:'The Eternal', status:'Living', imageUrl: png,
            attitude:['Romantic','Friendly','Enemy','Indifferent'][i % 4], pinned: i < 2 }));
          Utils.invalidateDerivedCaches?.();
          App.go('codex'); App.setCodexOverviewType('npc');
          return new Promise(r => setTimeout(() => {
            const rows = [...document.querySelectorAll('#screen-codex .lrow.codex-entry-row')].slice(0, 4);
            const rights = rows.map(x => { const t = x.querySelector('.row-tag-column');
              return t ? Math.round(t.getBoundingClientRect().right) : null; });
            const list = document.querySelector('#screen-codex .lrow-list');
            r({ rights, spread: Math.max(...rights) - Math.min(...rights),
                inEnd: !!rows[0].querySelector('.lrow-end .row-tag-column'),
                dense: list ? list.classList.contains('is-dense') : null }); }, 700)); }""")
        check("every tag ends on the same edge", polish["spread"] <= 4, str(polish["rights"]))
        check("  because the tag sits in the row's right column", polish["inEnd"] is True, str(polish))
        check("a long list uses the dense row", polish["dense"] is True, str(polish))

        pins = page.evaluate("""() => {
          const shared = document.querySelector('#screen-codex .codex-row-pin.on.shared');
          const own = document.querySelector('#screen-codex .codex-row-pin.on:not(.shared)');
          const colour = el => el ? getComputedStyle(el).backgroundColor : '';
          return { shared: colour(shared), own: colour(own), hasOwn: !!own };
        }""")
        check("a shared pin is brass", "193, 138, 42" in pins["shared"], str(pins))
        if pins["hasOwn"]:
            check("  and a personal pin is not the same colour", pins["own"] != pins["shared"], str(pins))

        print("\nThe header condenses once you scroll")
        cond = page.evaluate("""() => {
          const screen = document.getElementById('screen-codex');
          const search = screen.querySelector('.codex-global-search');
          const before = Math.round(search.getBoundingClientRect().height);
          window.scrollTo(0, 400);
          return new Promise(r => setTimeout(() => {
            const after = Math.round(search.getBoundingClientRect().height);
            const on = screen.classList.contains('codex-condensed');
            window.scrollTo(0, 0);
            setTimeout(() => r({ before, after, on,
              back: !screen.classList.contains('codex-condensed') }), 400);
          }, 450)); }""")
        check("the header shrinks when you scroll down", cond["on"] and cond["after"] < cond["before"], str(cond))
        check("  and comes back at the top", cond["back"] is True, str(cond))

        print("\nThe header stays while the list scrolls")
        sticky = page.evaluate("""() => {
          const search = document.querySelector('#screen-codex .codex-global-search');
          const rail = document.querySelector('#screen-codex #codexCategoryRail');
          return { search: search ? getComputedStyle(search).position : '(none)',
                   rail: rail ? getComputedStyle(rail).position : '(none)' };
        }""")
        check("search stays put", sticky["search"] == "sticky", str(sticky))
        check("  and so does the type rail", sticky["rail"] == "sticky", str(sticky))

        print("\nConnection rows")
        rows = page.evaluate("""() => { Modal.close();
          state.locations = [{ id:'rpp', name:'Port Peril', kind:'Settlement' }];
          state.npcs = [{ id:'rhub', name:'Mama Dung', location:'Port Peril', status:'Living' }];
          Utils.invalidateDerivedCaches?.();
          App.openCodexConnections('npc','rhub');
          return new Promise(r => setTimeout(() => {
            document.querySelectorAll('.codex-connection-explorer-group').forEach(g => g.setAttribute('open',''));
            setTimeout(() => {
              const row = document.querySelector('.codex-connection-item');
              if (!row) return r(null);
              const visible = [...row.querySelectorAll('*')]
                .filter(e => !e.children.length && e.textContent.trim() && e.getBoundingClientRect().width > 2)
                .map(e => e.textContent.trim());
              const box = row.getBoundingClientRect();
              r({ icon: !!row.querySelector('.cxn-row-icon svg'), visible,
                  wide: box.width > 200, tall: Math.round(box.height) });
            }, 300);
          }, 700)); }""")
        check("a connection row has its type icon", rows and rows["icon"] is True, str(rows))
        check("  and names the type once, not three times",
              rows and sum(1 for t in rows["visible"] if t.lower() in ("place", "location")) <= 1, str(rows["visible"]))
        check("  with the row still laid out across, not stacked",
              rows and rows["wide"] and rows["tall"] < 140, str(rows))
        page.evaluate("() => Modal.close()")

        print("\nThe Codex tab rail (option C)")
        rail = page.evaluate("""() => { Modal.close(); App.go('codex');
          return new Promise(r => setTimeout(() => {
            const rail = document.querySelector('.codex-type-chips');
            if (!rail) return r(null);
            const chips = [...rail.querySelectorAll('.fchip')];
            const active = chips.find(c => c.classList.contains('active')) || chips[0];
            const idle = chips.find(c => !c.classList.contains('active'));
            const bar = getComputedStyle(active, '::after');
            r({ chips: chips.length,
                icons: chips.filter(c => c.querySelector('.codex-tab-icon svg')).length,
                activeUnderline: bar.backgroundColor, activeHeight: bar.height,
                idleUnderline: getComputedStyle(idle, '::after').backgroundColor,
                pill: getComputedStyle(idle).backgroundColor,
                radius: getComputedStyle(idle).borderRadius,
                counts: getComputedStyle(rail.querySelector('.fcount')).fontVariantNumeric,
                hairline: getComputedStyle(rail).borderBottomWidth,
                tall: Math.round(idle.getBoundingClientRect().height) }); }, 600)); }""")
        check("every type has an icon", rail and rail["icons"] == rail["chips"], str(rail))
        check("  the active tab is underlined in brass",
              rail["activeUnderline"].startswith("rgb(") and rail["activeHeight"] == "3px", str(rail["activeUnderline"]))
        check("  an idle tab has no underline and no pill",
              "rgba(0, 0, 0, 0)" in (rail["idleUnderline"], rail["pill"]) and rail["pill"] == "rgba(0, 0, 0, 0)", str(rail))
        check("  counts use tabular figures", "tabular-nums" in rail["counts"], rail["counts"])
        check("  the rail carries one hairline", rail["hairline"] == "1px", rail["hairline"])
        check("  and a tab is still 44px to tap", rail["tall"] >= 44, str(rail["tall"]))
        # The point of the change is that tabs and filters stop looking alike,
        # so compare the rail against a filter rail: the connections explorer,
        # which opens on demand rather than only when a panel happens to render.
        others = page.evaluate("""() => { Modal.close();
          state.locations = [{ id:'tpp', name:'Port Peril', kind:'Settlement' }];
          state.npcs = [{ id:'tn1', name:'A local', location:'Port Peril', status:'Living' }];
          Utils.invalidateDerivedCaches?.();
          App.openCodexConnections('location','tpp');
          return new Promise(r => setTimeout(() => {
            // v42.59: the Connections view's filter rail is .cx-type-rail (Connections-sheet.html).
            const chip = document.querySelector('.cx-type-rail .cx-chip, .codex-connection-filters .fchip');
            r(chip ? { radius: getComputedStyle(chip).borderRadius, label: chip.textContent.trim().slice(0, 12) } : null);
          }, 700)); }""")
        check("filter chips elsewhere keep their pills",
              others and others["radius"] not in ("0px", ""), str(others))
        page.evaluate("() => Modal.close()")

        print("\nThe rules stay inside the Codex")
        outside = page.evaluate("""() => { Modal.close(); Forms.craftProject();
          return new Promise(r => setTimeout(() => {
            const craft = [...document.querySelectorAll('#modal .form-actions button')].map(b => b.textContent.trim());
            Modal.close(); Forms.gameDates();
            setTimeout(() => r({ craft, dates: [...document.querySelectorAll('#modal .form-actions button')].map(b => b.textContent.trim()) }), 350);
          }, 350)); }""")
        check("crafting keeps its own wording", "Start project" in outside["craft"], str(outside["craft"]))
        check("  and Game Dates is left alone",
              "Save" not in outside["dates"] and "Cancel" not in outside["dates"], str(outside["dates"]))

        print("\nConnections: tools stay, long groups fold")
        cxn = page.evaluate("""() => { Modal.close();
          state.locations = [{ id:'cpp', name:'Port Peril', kind:'Settlement' }];
          state.npcs = Array.from({length:15},(_,i)=>({ id:'cn'+i, name:'Crewmate '+i, location:'Port Peril', status:'Living' }));
          Utils.invalidateDerivedCaches?.();
          App.openCodexConnections('location','cpp');
          return new Promise(r => setTimeout(() => {
            // v42.59: rebuilt on Connections-sheet.html — a long section shows
            // three rows (the board) and a "Show N more" button.
            const tools = document.querySelector('.cx-tools, .codex-connection-explorer-tools');
            const rows = [...document.querySelectorAll('.cx-row')];
            r({ sticky: tools ? getComputedStyle(tools).position : '',
                hidden: rows.filter(x => x.hidden).length,
                more: [...document.querySelectorAll('.cx-more')].filter(b => !b.hidden).map(b => b.textContent.trim()),
                items: document.querySelectorAll('.codex-connection-item').length }); }, 700)); }""")
        check("search and filters stay put while the list scrolls", cxn["sticky"] == "sticky", cxn["sticky"])
        check("a long group shows three and offers the rest",
              cxn["hidden"] == 12 and cxn["more"] == ["Show 12 more"], str(cxn))
        opened = page.evaluate("""() => { [...document.querySelectorAll('.cx-more')].find(b => !b.hidden)?.click();
          return { hidden: [...document.querySelectorAll('.cx-row')].filter(x => x.hidden).length,
                   more: [...document.querySelectorAll('.cx-more')].filter(b => !b.hidden).length }; }""")
        check("  and the rest appear when asked for", opened == {"hidden": 0, "more": 0}, str(opened))

        for scr in ("overview", "codex", "maps", "more"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(180)
        check("no JS errors", not errors, "; ".join(errors[:4]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
