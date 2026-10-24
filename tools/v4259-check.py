#!/usr/bin/env python3
"""
tools/v4259-check.py — v42.59 fixes, asserted against the rendered app.

  1  ship officers: the sheet, the list row and the editor resolve Captain and
     Commodore the same way (NPC, player character, retired character, a kept
     link to a missing record, a secret NPC, nobody) and nothing is written
  2  close and photo-remove buttons are 44x44 circles
  3  every editor's footer is flush, full width and opaque; the last field
     scrolls clear; with the keyboard up no focused field sits behind it
  4  a linked fact value has the value's weight; labels never wrap
  5  the filter sheet: draft, live counts, Show applies, Escape discards,
     Clear all resets the draft, focus returns, background locked
  6  Connections: type rail, compact sections, provenance badges, archived
     state kept, Show more, search
  7  record sheets: left title, no outer card, outlined Edit/Share,
     destructive-outline Delete, link tools inside Connections
  8  place section heading and count use the shared weights
  9  row tags share both edges and are centred, at 360, 390, 412
  10 the category rail keeps its position across switches, search, filters

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4259-check.py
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
  state.npcs = [{ id:'n1', name:'Mama Dung', aliases:['Mama'], race:'Ogre', job:'Cook', location:'Port Peril', status:'Alive', attitude:'Romantic', notes:'Huge.', imageUrl:png }];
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


def boot(p, width=390, height=844):
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": width, "height": height})
    pg.on("dialog", lambda d: d.dismiss())
    errors = []
    ignore = lambda t: any(s in (t or "").lower() for s in ("supabase", "status of 403", "tunnel", "err_"))
    pg.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("""() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
      document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name);
      localStorage.removeItem('shackles-editor-sections'); }""")
    pg.wait_for_timeout(300)
    return b, pg, errors


def fresh(pg, call):
    pg.evaluate("() => { try { Modal.close(); } catch (e) {} }")
    pg.evaluate(SEED)
    pg.evaluate(f"() => {{ {call}; }}")
    pg.wait_for_timeout(450)


def leadership(pg):
    print("\n1 · Ship officers resolve one way everywhere")
    pg.evaluate("""() => {
      Store.saveCloud = async () => true;
      const roster = App.rosterEntries(); const pc = roster.find(r => r.role !== 'dm'); pc.character = 'Kosilius Dawnbringer';
      const retired = { ...Utils.clone(roster.find(r => r.role !== 'dm' && r.id !== pc.id)), id:'retired-pc', active:false, name:'Retiree', character:'Old Salt' };
      state.roster = [...(state.roster || []).filter(r => r.id !== 'retired-pc'), retired];
      state.npcs = [{ id:'npc-cap', name:'Captain Vex', status:'Alive' }, { id:'npc-com', name:'Commodore Ash', status:'Alive' },
                    { id:'npc-secret', name:'Hidden Hand', status:'Alive', secret:true, secretKnownBy:[] }];
      state.ships = [
        { id:'s-pc', name:'Player Ship', status:'Active', relation:'Owned', captainPlayerId: pc.id, commodoreNpcId:'npc-com' },
        { id:'s-npc', name:'NPC Ship', status:'Active', relation:'Enemy', captainNpcId:'npc-cap', commodorePlayerId: pc.id },
        { id:'s-ret', name:'Retired Ship', status:'Active', relation:'Owned', captainPlayerId:'retired-pc' },
        { id:'s-gone', name:'Orphan Ship', status:'Active', relation:'Owned', captainNpcId:'npc-deleted', commodorePlayerId:'pc-deleted' },
        { id:'s-secret', name:'Secret Ship', status:'Active', relation:'Owned', captainNpcId:'npc-secret' },
        { id:'s-none', name:'Empty Ship', status:'Active', relation:'Owned' },
        { id:'s-cap', name:'Captain Only', status:'Active', relation:'Owned', captainPlayerId: pc.id } ];
      Utils.invalidateDerivedCaches?.(); }""")
    one = """(id) => { Modal.close(); App.openShip(id);
      const facts = Object.fromEntries([...document.querySelectorAll('#modal .rs-fact')].map(f => [f.querySelector('dt').textContent.trim(),
        { text: f.querySelector('dd').textContent.replace(/\\s+/g,' ').trim(), link: f.querySelector('dd button')?.getAttribute('onclick') || '' }]));
      const before = JSON.stringify(state.ships.find(s => s.id === id));
      Modal.close(); Forms.ship(id);
      const sel = k => { const s = document.getElementById(k); return s ? s.options[s.selectedIndex]?.textContent.trim() : null; };
      const editor = { captain: sel('codexShipCaptain'), commodore: sel('codexShipCommodore') };
      Modal.close(); App.go('codex'); App.setCodexOverviewType('ship');
      const row = [...document.querySelectorAll('#screen-codex .lrow.codex-entry-row')].find(r => r.querySelector('.lrow-title')?.textContent.trim() === state.ships.find(s => s.id === id).name);
      return { facts, editor, list: row?.querySelector('.lrow-sub')?.textContent.trim() || '', unchanged: before === JSON.stringify(state.ships.find(s => s.id === id)) }; }"""
    cases = {
        "s-pc": (("Kosilius Dawnbringer", "openPlayerCharacter"), ("Commodore Ash", "openNpc")),
        "s-npc": (("Captain Vex", "openNpc"), ("Kosilius Dawnbringer", "openPlayerCharacter")),
        "s-ret": (("Old Salt", "openPlayerCharacter"), None),
        "s-gone": (("Unavailable NPC", ""), ("Unavailable character", "")),
        "s-secret": (("Hidden Hand", "openNpc"), None),
        "s-none": (("Unassigned", ""), None),
        "s-cap": (("Kosilius Dawnbringer", "openPlayerCharacter"), None),
    }
    for sid, (cap, com) in cases.items():
        got = pg.evaluate(one, sid)
        f = got["facts"]
        ok_cap = "Captain" in f and f["Captain"]["text"].startswith(cap[0]) and cap[1] in f["Captain"]["link"]
        ok_com = ("Commodore" not in f) if com is None else ("Commodore" in f and f["Commodore"]["text"].startswith(com[0]) and com[1] in f["Commodore"]["link"])
        check(f"{sid}: sheet Captain/Commodore", ok_cap and ok_com, str(f))
        if cap[0] not in ("Unassigned", "Unavailable NPC"):
            check(f"  the list row names the same captain", got["list"].startswith(cap[0]), got["list"])
        check(f"  opening sheet and editor changed nothing", got["unchanged"] is True)
        if sid == "s-cap":
            check("  the editor does not invent a Commodore", got["editor"]["commodore"] == "No commodore selected", str(got["editor"]))
        if sid == "s-ret":
            check("  a retired character is named in the editor, not 'unavailable'", "Old Salt" in (got["editor"]["captain"] or ""), str(got["editor"]))
    pg.evaluate("() => { const pc = App.rosterEntries().find(r => r.role !== 'dm'); App.selectPlayer(pc.name); }")
    pg.wait_for_timeout(200)
    secret = pg.evaluate("() => { Modal.close(); App.openShip('s-secret'); return [...document.querySelectorAll('#modal .rs-fact')].map(f => f.textContent.replace(/\\s+/g,' ').trim()); }")
    check("a player who cannot see a secret NPC captain sees 'Secret'", any("Secret" in t for t in secret) and not any("Hidden Hand" in t for t in secret), str(secret))
    pg.evaluate("() => App.selectPlayer(App.dmRosterEntry().name)")


def buttons(pg):
    print("\n2 · Circular buttons are square boxes")
    for name, call in (("sheet close", "App.openNpc('n1')"), ("dialog close", "Modal.open('Game dates','<p>x</p>')")):
        fresh(pg, call)
        r = pg.evaluate("() => { const b = document.querySelector('#modal .modal-head .x'); const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), getComputedStyle(b).borderRadius]; }")
        check(f"{name} is 44x44 and round", r[0] == 44 and r[1] == 44 and r[2] == "50%", str(r))
    fresh(pg, "state.npcs[0].photos=[{id:'a',imageUrl:state.npcs[0].imageUrl},{id:'b',imageUrl:state.npcs[0].imageUrl}]; Forms.npc('n1'); document.querySelectorAll('#modal .ed-section[data-open=false] .ed-section-head').forEach(h=>h.click())")
    r = pg.evaluate("() => [...document.querySelectorAll('#modal .profile-photo-delete')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })")
    check("photo-remove buttons are 44x44", r and all(w == 44 and h == 44 for w, h in r), str(r))
    pg.evaluate("() => localStorage.removeItem('shackles-editor-sections')")


def footer(pg):
    print("\n3 · Editor footers cover the bottom edge")
    forms = [("npc", "Forms.npc('n1')"), ("quest", "Forms.quest('q1')"), ("place", "Forms.location('l1')"), ("ship", "Forms.ship('s1')"),
             ("organisation", "Forms.org('o1')"), ("loot", "Forms.loot('i1')"), ("player item", "Forms.playerItem('pi1')"),
             ("handout", "Forms.handout('h1')"), ("pc", "Forms.pc('p1')"), ("chart (older editor)", "Forms.map()")]
    for name, call in forms:
        fresh(pg, call)
        r = pg.evaluate("""() => { const m = document.getElementById('modal'), b = m.querySelector('[data-modal-body]'), f = b.querySelector(':scope > .form-actions');
          b.scrollTop = b.scrollHeight; const br = b.getBoundingClientRect(), fr = f.getBoundingClientRect(), mr = m.getBoundingClientRect();
          const fields = [...b.querySelectorAll('input:not([type=hidden]),select,textarea,label,.field-hint')].filter(e => e.getClientRects().length && !f.contains(e) && getComputedStyle(e).position !== 'absolute');
          const last = fields.at(-1).getBoundingClientRect(); const bg = getComputedStyle(f).backgroundColor;
          return { gap: Math.round(Math.min(br.bottom, mr.bottom) - fr.bottom), width: Math.round(fr.width) - Math.round(br.width), clear: Math.round(fr.top - last.bottom), opaque: !/rgba\\(.*,\\s*0(\\.\\d+)?\\)$/.test(bg) && bg !== 'transparent' }; }""")
        check(f"{name}: flush, full width, opaque, last field clear",
              r["gap"] == 0 and r["width"] == 0 and r["opaque"] and r["clear"] >= 0, str(r))
    pg.evaluate("() => { try { Modal.close(); } catch (e) {} }")
    for call in ("Forms.npc()", "Forms.ship()", "Forms.loot()"):
        pg.set_viewport_size({"width": 390, "height": 844}); fresh(pg, call)
        pg.set_viewport_size({"width": 390, "height": 400}); pg.wait_for_timeout(300)
        ids = pg.evaluate("""() => { let n = 0; return [...document.querySelectorAll('#modal [data-modal-body] :is(input,select,textarea)')]
          .filter(e => !['hidden','file','checkbox','radio'].includes(e.type) && !e.classList.contains('tomselected') && !e.closest('details:not([open]), .form-actions, [hidden]')
            && e.getBoundingClientRect().width > 4 && getComputedStyle(e).position !== 'absolute').map(e => { if (!e.id) e.id = 'kbd' + (n++); return e.id; }); }""")
        hidden = []
        for i in ids:
            pg.evaluate(f"() => document.getElementById({i!r}).focus()"); pg.wait_for_timeout(240)
            below = pg.evaluate(f"() => Math.round(document.getElementById({i!r}).getBoundingClientRect().bottom - document.querySelector('#modal [data-modal-body] > .form-actions').getBoundingClientRect().top)")
            if below > 0: hidden.append((i, below))
        check(f"{call} keyboard up: no focused field behind the footer ({len(ids)} fields)", not hidden, str(hidden))
    pg.set_viewport_size({"width": 390, "height": 844})


def facts(pg):
    print("\n4 · Linked facts read like the other facts")
    pg.evaluate("""() => { Modal.close(); state.ships = [{ id:'s9', name:'The Strix of the Long Southern Reach', status:'Active' }];
      state.npcs = [{ id:'n9', name:'Merril Pegsworthy', job:'Cook', race:'Halfling', status:'Alive', location:'The Strix of the Long Southern Reach' }];
      Utils.invalidateDerivedCaches?.(); App.openNpc('n9'); }""")
    pg.wait_for_timeout(400)
    r = pg.evaluate("""() => [...document.querySelectorAll('#modal .rs-fact')].map(f => { const dt = f.querySelector('dt'), dd = f.querySelector('dd'), a = dd.querySelector('button') || dd;
      const range = document.createRange(); range.selectNodeContents(dt);
      return { label: dt.textContent, lines: new Set([...range.getClientRects()].map(x => Math.round(x.top))).size, weight: getComputedStyle(a).fontWeight, ddWeight: getComputedStyle(dd).fontWeight, size: getComputedStyle(a).fontSize === getComputedStyle(dd).fontSize }; })""")
    loc = next(x for x in r if x["label"] == "Location")
    check("the linked value has the value weight and size", loc["weight"] == loc["ddWeight"] and loc["size"], str(loc))
    check("no label wraps, even beside a long ship name", all(x["lines"] == 1 for x in r), str(r))


def filters(pg):
    print("\n5 · The filter sheet")
    pg.evaluate("""() => { Modal.close(); const att = ['Friendly','Friendly','Indifferent','Indifferent','Indifferent','Enemy','Romantic'];
      state.npcs = Array.from({length: 14}, (_, i) => ({ id:'f'+i, name:'NPC '+String.fromCharCode(65+i), status: i < 10 ? 'Alive' : 'Dead', attitude: att[i % 7], location: i % 2 ? 'Port Peril' : 'Quent' }));
      Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('npc'); window.scrollTo(0, 60); }""")
    pg.wait_for_timeout(500)
    rows = lambda: pg.evaluate("() => [...document.querySelectorAll('#screen-codex .lrow.codex-entry-row .lrow-title')].map(t => t.textContent.trim())")
    base = rows()
    pg.click("#codexFilterToggle"); pg.wait_for_timeout(300)
    s = pg.evaluate("""() => ({ title: document.getElementById('modalTitle').textContent, inline: !!document.querySelector('#screen-codex .codex-facet-grid select'),
      locked: document.body.style.position, show: document.querySelector('#modal .cf-show')?.textContent,
      top: Math.round(document.getElementById('modal').getBoundingClientRect().bottom) === innerHeight })""")
    check("the funnel opens 'Filter NPCs' as a bottom sheet, nothing inline", s["title"] == "Filter NPCs" and not s["inline"] and s["top"], str(s))
    check("  background locked; Show counts the applied view", s["locked"] == "fixed" and s["show"] == f"Show {len(base)} NPCs", str(s))
    pg.click('#modal .cf-chip:has-text("Enemy")'); pg.wait_for_timeout(150)
    check("  a chip changes the draft count, not the list", pg.evaluate("() => document.querySelector('#modal .cf-show').textContent") == "Show 1 NPC" and rows() == base)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    check("  Escape discards; focus returns to the funnel; scroll unlocked",
          rows() == base and pg.evaluate("() => document.activeElement.id") == "codexFilterToggle" and pg.evaluate("() => document.body.style.position") == "")
    pg.click("#codexFilterToggle"); pg.wait_for_timeout(300)
    pg.click('#modal .cf-chip:has-text("Dead")'); pg.click('#modal .cf-chip:has-text("Romantic")'); pg.wait_for_timeout(150)
    pg.select_option("#cf-sort", "name-desc"); pg.click("#modal .cf-show"); pg.wait_for_timeout(400)
    applied = rows()
    check("  Show applies the draft", applied == ["NPC N"], str(applied))
    pg.click("#codexFilterToggle"); pg.wait_for_timeout(300)
    pg.click("#modal .cf-clear"); pg.wait_for_timeout(150)
    check("  Clear all resets the draft only", rows() == applied and pg.evaluate("() => document.querySelector('#modal .cf-show').textContent") == "Show 14 NPCs")
    pg.click("#modal .cf-show"); pg.wait_for_timeout(400)
    check("  and Show then clears the list", len(rows()) == 14, str(len(rows())))


def connections(pg):
    print("\n6 · The Connections view")
    pg.evaluate("""async () => { Modal.close();
      state.locations = [{ id:'l1', name:'Port Peril', kind:'Settlement' }];
      state.orgs = [{ id:'o1', name:'The Hurricane Crown', memberNpcIds:['n1'] }];
      state.npcs = [{ id:'n1', name:'Mama Dung', status:'Alive', location:'Port Peril', notes:'Works with Kerdak Bonefist and Peg Leg.' },
        { id:'n2', name:'Kerdak Bonefist', status:'Alive' }, { id:'n3', name:'Peg Leg', status:'Alive' }, { id:'n4', name:'Ann', status:'Dead' }].concat([5,6,7,8,9,10,11,12].map(i => ({ id:'n'+i, name:'Deckhand '+i, status:'Alive' })));
      Utils.invalidateDerivedCaches?.();
      for (const [role, t] of [['ally','n2'],['sibling','n4'],['friend','n5'],['friend','n6'],['friend','n7'],['friend','n8'],['friend','n9'],['friend','n10'],['friend','n11'],['friend','n12']]) { try { await CodexRelations.change({type:'npc',id:'n1'}, role, {type:'npc',id:t}, 'add'); } catch (e) {} }
      Utils.invalidateDerivedCaches?.(); App.openNpc('n1'); document.querySelector('#modal .codex-connections-hub').open = true;
      document.querySelector('#modal .codex-connections-view-all').click(); }""")
    pg.wait_for_timeout(600)
    r = pg.evaluate("""() => { const m = document.getElementById('modal'); return {
      title: document.getElementById('modalTitle').textContent, back: !!m.querySelector('.modal-back'),
      rail: [...m.querySelectorAll('.cx-chip')].map(c => c.textContent.trim().replace(/\\s+/g,' ')),
      sections: [...m.querySelectorAll('.cx-section')].map(s => s.dataset.cxSection),
      oldTabs: m.querySelectorAll('[data-connection-filter], .cxn-explorer-band').length,
      ann: [...m.querySelectorAll('.cx-row')].find(r => r.textContent.includes('Ann'))?.querySelector('.cx-badge')?.textContent || '',
      mention: !!m.querySelector('.cx-section-notes .cx-section-note'),
      more: [...m.querySelectorAll('.cx-more')].filter(b => !b.hidden).map(b => b.textContent) }; }""")
    check("Back · 'Connections · Mama Dung' · Close", r["title"] == "Connections · Mama Dung" and r["back"], str(r["title"]))
    check("  a type rail, not provenance tabs", r["rail"][0].startswith("All") and any(x.startswith("People") for x in r["rail"]) and r["oldTabs"] == 0, str(r["rail"]))
    check("  sections by how a tie is known, in order", r["sections"][:3] == ["hand", "data", "notes"], str(r["sections"]))
    check("  a tie to a dead record says so", r["ann"] == "Recorded · Dead", r["ann"])
    check("  mentions say they do not confirm a tie", r["mention"] is True)
    check("  long sections show eight and 'Show N more'", r["more"] == ["Show 2 more"], str(r["more"]))  # v44.25: eight first
    pg.fill("#modal .cx-tools input", "kerdak"); pg.wait_for_timeout(250)
    found = pg.evaluate("() => [...document.querySelectorAll('#modal .cx-row')].filter(r => !r.hidden && !r.closest('[hidden]')).map(r => r.querySelector('b').textContent)")
    check("  search narrows the rows", "Kerdak Bonefist" in found and "Deckhand 5" not in found, str(found))


def sheets(pg):
    print("\n7 · Record-sheet hierarchy, every type")
    for name, call in (("npc", "App.openNpc('n1')"), ("ship", "App.openShip('s1')"), ("org", "App.openOrg('o1')"), ("quest", "App.openQuest('q1')"),
                       ("place", "App.openLocation('l1')"), ("handout", "App.openHandout('h1')"), ("loot", "App.openLoot('i1')"),
                       ("player item", "App.openPlayerItem('pi1')"), ("pc", "App.openPc('p1')")):
        fresh(pg, call)
        r = pg.evaluate("""() => { const m = document.getElementById('modal'), s = m.querySelector('.record-sheet');
          const row = [...m.querySelectorAll('.rs-action-row > .button')];
          const tools = m.querySelector('.codex-reader-tools');
          return { left: getComputedStyle(document.getElementById('modalTitle')).textAlign === 'left', card: s ? getComputedStyle(s).borderTopWidth : 'none',
            secondary: row.filter(b => b.classList.contains('secondary')).every(b => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)'),
            danger: row.filter(b => b.classList.contains('danger')).every(b => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(b).color === 'rgb(143, 36, 22)'),
            tools: !tools || !!tools.closest('.codex-connections-wrap'), order: s ? [...s.children].map(c => c.className.split(' ')[0]) : [] }; }""")
        conn = [c for c in r["order"] if c == "codex-connections-wrap"]
        ok_order = not conn or r["order"].index("codex-connections-wrap") < r["order"].index("rs-actions")
        check(f"{name}: left title, no outer card, outline actions, tools in Connections",
              r["left"] and r["card"] == "0px" and r["secondary"] and r["danger"] and r["tools"] and ok_order, str(r))


def place_heading(pg):
    print("\n8 · Place section heading")
    pg.evaluate("""() => { Modal.close(); const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
      state.locations = [{ id:'l1', name:'Port Peril', kind:'Settlement', gallery:[{id:'g1',imageUrl:png},{id:'g2',imageUrl:png}] }];
      Utils.invalidateDerivedCaches?.(); App.openLocation('l1'); }""")
    pg.wait_for_timeout(400)
    r = pg.evaluate("() => { const s = document.querySelector('#modal .loc-gallery-panel > summary'); return [getComputedStyle(s.querySelector('span')).fontWeight, getComputedStyle(s.querySelector('.loc-section-count')).fontWeight, s.querySelector('.loc-section-count').textContent]; }")
    check("'Location views' uses the shared heading (700) and count (400) weights", r[0] == "700" and r[1] == "400" and r[2] == "2", str(r))


def pills(p):
    print("\n9 · Row tags")
    for w in (360, 390, 412):
        b, pg, _ = boot(p, w, 900)
        r = pg.evaluate("""() => { const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
          state.npcs = ['Unknown','Romantic','Friendly','Enemy','Indifferent','Suspicious'].map((a, i) => ({ id:'t'+i, name:'NPC '+i, job:'Cleric', status:'Alive', attitude:a, pinned:i%2===0, imageUrl:png }));
          Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('npc');
          return new Promise(res => setTimeout(() => res([...document.querySelectorAll('#screen-codex .lrow.codex-entry-row')].map(x => {
            const t = x.querySelector('.row-tag-column'), tr = t.getBoundingClientRect(), xr = x.getBoundingClientRect();
            const range = document.createRange(); range.selectNodeContents(t); const tx = range.getBoundingClientRect();
            return { l: Math.round(tr.left), r: Math.round(tr.right), h: Math.round(tr.height), v: Math.round(tr.top + tr.height/2 - xr.top - xr.height/2),
                     c: Math.round(tx.left + tx.width/2 - tr.left - tr.width/2), clip: t.scrollWidth > t.clientWidth + 1,
                     ch: Math.round(x.querySelector('.lrow-chevron').getBoundingClientRect().left), name: Math.round(x.querySelector('.lrow-title').getBoundingClientRect().width) }; })), 700)); }""")
        same = lambda k: len({x[k] for x in r}) == 1
        # v42.66: tags are as wide as their text, so they share the right edge only.
        check(f"{w}px: one right edge, one height, centred text, no clipping",
              same("r") and same("h") and all(abs(x["v"]) <= 1 and abs(x["c"]) <= 1 and not x["clip"] for x in r), str(r[:2]))
        # v44.5: 56px portraits cost names 12px (v4258 says the same).
        check(f"  chevrons line up; names keep 53px or more", same("ch") and min(x["name"] for x in r) >= 53, str([x["name"] for x in r]))
        b.close()


def rail(pg):
    print("\n10 · The category rail keeps its place")
    pg.evaluate("() => { Modal.close(); App.go('codex'); }"); pg.wait_for_timeout(400)
    for mode in ("plain", "search", "filters"):
        pg.evaluate("() => { App.setCodexOverviewSearch(''); App.setCodexOverviewType('all'); }"); pg.wait_for_timeout(500)
        pg.evaluate("() => { const r = document.querySelector('#screen-codex .codex-type-chips'); r.scrollLeft = r.scrollWidth; }"); pg.wait_for_timeout(100)
        if mode == "search": pg.evaluate("() => App.setCodexOverviewSearch('a')"); pg.wait_for_timeout(500)
        bad = []
        for t in ["other", "handout", "org", "other", "other", "handout"]:
            pg.evaluate(f"() => document.querySelector(\"#screen-codex .codex-type-chips .fchip[onclick*=\\\"'{t}'\\\"]\").click()")
            pg.wait_for_timeout(350)
            if mode == "filters" and t == "org":
                pg.click("#codexFilterToggle"); pg.wait_for_timeout(250); pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
            st = pg.evaluate("""() => { const r = document.querySelector('#screen-codex .codex-type-chips'), a = r.querySelector('.fchip.active');
              const rr = r.getBoundingClientRect(), ar = a.getBoundingClientRect(); return { left: Math.round(r.scrollLeft), visible: ar.left >= rr.left - 1 && ar.right <= rr.right + 1 }; }""")
            if not st["visible"] or st["left"] < 200: bad.append((t, st))
        check(f"{mode}: never back at the start, the selected chip always visible", not bad, str(bad))


def main():
    with sync_playwright() as p:
        b, pg, errors = boot(p)
        ver = pg.evaluate("APP_VERSION")
        check("version is v42.59 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (42, 59), ver)
        for fn in (leadership, footer, buttons, facts, filters, connections):
            pg.evaluate(SEED)
            fn(pg)
        pg.evaluate(SEED)
        sheets(pg); place_heading(pg); rail(pg)
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
        pills(p)
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
