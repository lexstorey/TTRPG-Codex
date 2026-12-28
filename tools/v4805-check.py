#!/usr/bin/env python3
"""tools/v4805-check.py — v48.5: the ties picture says each thing once (137, 138), the name and
   aliases too (08b), and the desktop sidebar stays still (113, 134).

  1  a feeling the tag already says isn't said again under it; one that differs still is
  2  Romantic (an NPC's attitude) isn't added beside Lover, Spouse or Admirer, or over how they
     feel about that one player
  3  the dead who share a tag on Bad terms or Also tied are one row, however many; it opens the list
  4  a character's sheet: the name once, a way to the family, only the aliases that tell you something
  5  the sidebar: nothing in it moves on a category click, in any frame, and the Ask row, the
     scroll and the focus stay
  6  360 / 390 / 1280: targets, contrast, weights, nothing cut

Run a server at the repo root on 8899 (or set BASE_URL).  Parts: logic sheet sidebar 360 390 1280"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
read = lambda f: open(os.path.join(HERE, f), encoding="utf-8").read()
base = {"__file__": __file__}
src = read("v4803-check.py")
exec(src[:src.index("def logic(p)")], base)          # its people and its start()
start = base["start"]
LAYOUT = read("v4804-check.py").split('LAYOUT = """', 1)[1].split('"""', 1)[0].replace("\\\\", "\\").replace(".tie-sheet", ".tie-block, #modal .tie-page")
fails = 0

# Wren has a friend who is friendly, a crush who is hostile, a lover, and a trail of the dead.
FULL = """async (n) => { const kills = n || 7; __dm(); const W = P(0), npc = (id, name, more) => state.npcs.push({ ...state.npcs.find(n => n.id === 'low'), id, name, ...more });
  for (let i = 1; i <= kills; i++) npc('v' + i, ['Fipps Marlow', 'Jaundiced Jeb', 'Corlan Reed', 'Ada Pike', 'Tobias Fenn', 'Wat Grice', 'Lorne Hask', 'Silas Moor', 'Ned Quill'][i - 1], { status: 'Dead' });
  npc('mam', 'Mama Dunk'); npc('ros', 'Rosie Vale', { attitude: 'Romantic', romanticWith: App.nonDmRoster()[0].name }); npc('mate', 'Halloway Senior', { name: 'Garrick Halloway', status: 'Dead' });
  const killer = Ties.makeTag({ label: 'Killer', other: 'Victim', group: 'bad' });
  for (let i = 1; i <= kills; i++) await Ties.apply({ source: W, target: N('v' + i), tag: killer, line: 'Executed in the bilges.' });
  await __tie(N('brin'), 'Friend', W, 'Shares the night watch.', 'Friendly'); await __tie(N('mam'), 'Crush', W, '', 'Hostile'); await __tie(N('ros'), 'Lover', W); await __tie(N('mate'), 'Parent', W);
  await __tie(W, '', N('pell'), 'Wren liked him for his magic.', 'Friendly'); await __tie(N('yso'), 'Rival', W, '', 'Suspicious');
  const me = App.nonDmRoster()[0]; me.aliases = ['Wren', 'Halloway', 'The Gull'];
  __as(0); Utils.invalidateDerivedCaches?.(); UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = []; localStorage.setItem('codex-ties-view', 'picture'); Render.all(); document.querySelector('#toast')?.classList.remove('show'); }"""


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:700]))


def logic(p):
    b, pg, errors = start(p, 390, 844)
    ev = pg.evaluate
    ev(FULL)
    of = "(ref, id) => { const p = TiesPicture.people(ref).find(x => x.key === id); return p && [p.chips.map(c => c[0]), p.line, p.said, p.side]; }"
    who = lambda ref, key: ev(f"([r, k]) => ({of})(eval(r), k)", [ref, key])
    check("1 Friend and friendly: said once", who("P(0)", "npc:brin") == [["Friend"], "Shares the night watch.", "", "good"], who("P(0)", "npc:brin"))
    check("1 friendly with a line: the word and the line", who("P(0)", "npc:pell") == [["Friendly"], "Wren liked him for his magic.", "", "good"], who("P(0)", "npc:pell"))
    check("1 a rival who is suspicious: said once", who("P(0)", "npc:yso") == [["Rival"], "", "", "bad"], who("P(0)", "npc:yso"))
    check("1 a crush who is hostile is news", who("P(0)", "npc:mam") == [["Crush"], "", "Mama Dunk is hostile to Wren.", "family"], who("P(0)", "npc:mam"))
    check("2 a lover isn't Romantic as well", who("P(0)", "npc:ros") == [["Lover"], "", "", "family"], who("P(0)", "npc:ros"))
    r = ev(f"""async () => {{ __dm(); const out = {{}}, f = {of}, n = state.npcs.find(x => x.id === 'mam'); n.attitude = 'Romantic'; n.romanticWith = App.nonDmRoster()[0].name; Utils.invalidateDerivedCaches?.();
      out.hostile = f(P(0), 'npc:mam')[0]; const t = Ties.between(N('mam'), P(0)); t.feel = {{ a: '', b: '' }}; out.mutual = f(P(0), 'npc:mam')[0]; t.tags = {{ crush: t.a.id === 'mam' ? 'b' : 'a' }}; out.admirer = f(P(0), 'npc:mam')[0];
      t.tags = {{}}; t.line = 'Old news.'; out.line = f(P(0), 'npc:mam')[0]; t.tags = {{ ex: '=' }}; out.ex = f(P(0), 'npc:mam')[0]; return out; }}""")
    check("2 Romantic is said when nothing else says it", r == {"hostile": ["Crush"], "mutual": ["Crush", "Romantic"], "admirer": ["Admirer"], "line": ["Romantic"], "ex": ["Ex", "Romantic"]}, r)
    r = ev("""() => { const t = (tags, feel) => ({ a: N('brin'), b: N('pell'), tags, feel: { a: '', b: '', ...feel } }), u = Ties.parts.unsaid;
      return [u(t({ friend: '=' }, { a: 'Friendly', b: 'Helpful' })), u(t({ friend: '=' }, { b: 'Hostile' })), u(t({}, { a: 'Friendly', b: 'Hostile' }), 'Friendly'), u(t({}, { a: 'Friendly' })), u(t({ boss: 'a' }, { b: 'Indifferent' })), u(t({ enemy: '=' }, { a: 'Enemy' })), u(t({ friend: '=' }, { a: 'Suspicious' }))]; }""")
    check("1 both ways, contradictions, and with no chip to say it", r == [[], ["Pell the Fence is hostile to Brin."], ["Pell the Fence is hostile to Brin."], ["Brin is friendly to Pell the Fence."], ["Pell the Fence is indifferent to Brin."], [], ["Brin is suspicious of Pell the Fence."]]
          or r == [[], ["Pell is hostile to Brin."], ["Pell is hostile to Brin."], ["Brin is friendly to Pell."], ["Pell is indifferent to Brin."], [], ["Brin is suspicious of Pell."]], r)
    r = ev("() => Ties.sentences(P(0)).filter(x => /friendly|hostile/.test(x)).length")
    check("1 the Ask box is still told every feeling", r >= 2, r)

    bad = "() => { const s = TiesPicture.sides(P(0)).find(x => x.id === 'bad'); return [s.all.length, s.rows.map(p => [p.name, p.line, !!p.pile])]; }"
    r = ev(bad)
    check("3 seven victims and a rival: two rows", r == [8, [["Captain Ysolde Vane", "", False], ["7 victims", "Ada Pike, Corlan Reed and 5 more", True]]], r)
    r = ev("""async () => { __dm(); const set = (n, st) => { state.npcs.forEach(x => { if (/^v/.test(x.id)) x.status = Number(x.id.slice(1)) <= n ? st : 'Alive'; }); const s = TiesPicture.sides(P(0)).find(x => x.id === 'bad'); return s.rows.filter(p => p.pile).map(p => [p.name, p.line]); };
      const out = [set(1, 'Dead'), set(2, 'Dead'), set(3, 'Dead'), set(2, 'Missing')]; set(7, 'Dead'); return out; }""")
    check("3 one stays a person; two are named; three count on; the missing aren't dead", r == [[], [["2 victims", "Fipps Marlow and Jaundiced Jeb"]], [["3 victims", "Corlan Reed, Fipps Marlow and 1 more"]], []], r)
    r = ev("""async () => { __dm(); await __tie(N('v1'), 'Enemy', P(1)); await __tie(N('v2'), 'Enemy', P(1)); await __tie(N('v3'), 'Friend', P(1)); await __tie(N('v4'), 'Friend', P(1)); await __tie(N('v5'), '', P(1), 'Drowned.'); await __tie(N('v6'), '', P(1), 'Drowned too.');
      return TiesPicture.sides(P(1)).map(s => [s.id, s.rows.filter(p => p.pile).map(p => p.name), s.rows.length]); }""")
    check("3 dead enemies are; dead friends, and those with only a line, aren't", [x for x in r if x[0] in ("good", "bad", "also")] == [["good", [], 2], ["bad", ["2 enemies"], 2], ["also", [], 2]] or
          {x[0]: x[1] for x in r if x[1]} == {"bad": ["2 enemies"]}, r)
    check("  no script errors [logic]", not errors, errors)
    b.close()


def sheet(p):
    for w, h in ((390, 844), (1280, 860)):
        b, pg, errors = start(p, w, h)
        ev = pg.evaluate
        ev(FULL)
        ev("() => App.openPlayerCharacter(P(0).id)")
        pg.wait_for_timeout(400)
        r = ev("""() => { const m = document.getElementById('modal'), seen = e => !!e && getComputedStyle(e).display !== 'none' && e.offsetHeight > 2;
          return [[...m.querySelectorAll('h1, h2, h3, .npc-detail-title, #modalTitle')].filter(e => seen(e) && e.textContent.trim() === 'Wren Halloway').length, m.querySelector('.npc-detail-meta').innerText.trim(), [...m.querySelectorAll('.profile-alias-chips .chip')].map(e => e.textContent)]; }""")
        check(f"4 the name once, the family, and only the alias that tells you something [{w}]", r[0] == 1 and r[1].endswith("· Halloway family") and r[1].startswith("Played by") and r[2] == ["The Gull"], r)
        r = ev("() => { const e = document.querySelector('#modal [data-k=\"dead-Victim\"]'), t = document.querySelector('#modal .tie-pic').innerText; return [!!e, e?.getAttribute('aria-label'), /Fipps Marlow/.test(t), (t.match(/Romantic/g) || []).length, /friendly to/.test(t)]; }")
        check(f"3 the picture shows one row for them, and says nothing twice [{w}]", r == [True, "7 victims, dead: Ada Pike, Corlan Reed and 5 more. See them", False, 1, False], r)       # Romantic: Tamsin's, and only hers
        pg.click('#modal [data-k="dead-Victim"]')
        pg.wait_for_timeout(300)
        r = ev("() => [document.getElementById('modalTitle').textContent, [...document.querySelectorAll('#modal .tie-gh')].map(e => e.textContent.trim()), document.querySelectorAll('#modal .tie-row').length]")
        check(f"3 and opens everyone there [{w}]", r == ["Bad terms", ["Victim 7", "Rival 1"], 8], r)
        ev("() => { Modal.close(); App.openPlayerCharacter(P(0).id); }")
        pg.wait_for_timeout(300)
        pg.click("#modal .family-surname-link")
        pg.wait_for_timeout(300)
        check(f"4 the family opens [{w}]", ev("() => document.getElementById('modalTitle').textContent") == "Halloway family")
        ev("() => { Modal.close(); App.openPlayerCharacter(P(0).id); }")
        r = ev("() => [...document.querySelectorAll('#modal .button')].map(e => getComputedStyle(e).textShadow).filter(x => x !== 'none')")
        check(f"4 no shadow under a dialog's buttons [{w}]", r == [], r)
        r = ev("() => { App.nonDmRoster()[0].aliases = ['Wren', 'Halloway']; Modal.close(); App.openPlayerCharacter(P(0).id); return [!!document.querySelector('#modal .profile-aliases'), Utils.tellingAliases(['Wren H.', 'Halloways', 'Wren Halloway', 'Élan', '海'], 'Wren Halloway')]; }")
        check(f"4 no block when no alias says more than the name [{w}]", r == [False, ["Wren H.", "Halloways", "Élan", "海"]], r)
        check(f"  no script errors [sheet {w}]", not errors, errors)
        b.close()


SPY = """async click => { const out = []; let on = true;
  const frame = () => { if (!on) return; const nav = document.getElementById('deskNav'), box = nav.querySelector('.dk-scroll'); const r = {}; [...box.children].forEach((e, i) => { r[(e.className || e.tagName).split(' ')[0] + i] = Math.round(e.getBoundingClientRect().top); });
    r.rows = [...box.querySelectorAll('.dk-channel')].map(e => Math.round(e.getBoundingClientRect().top)).join(); r.scroll = box.scrollTop; r.head = Math.round(document.getElementById('deskHead').getBoundingClientRect().height); out.push(JSON.stringify(r)); requestAnimationFrame(frame); };
  frame(); await new Promise(r => setTimeout(r, 50)); window.__row = document.querySelector('#deskNav .dk-ask');
  const b = [...document.querySelectorAll('#deskNav .dk-channel')].find(e => e.textContent.trim().startsWith(click)); b.focus({ preventScroll: true }); b.click();
  await new Promise(r => setTimeout(r, 800)); on = false;
  return [new Set(out).size, out.length > 10, document.querySelector('#deskNav .dk-ask') === window.__row, document.activeElement?.textContent.trim().startsWith(click), document.querySelector('#deskNav .dk-channel.is-on')?.textContent.trim().startsWith(click)]; }"""


def sidebar(p):
    for h in (860, 420):
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1280, "height": h}, reduced_motion="no-preference")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.add_init_script("localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'http://localhost:9', secret: 'x'.repeat(24) }))")
        pg.goto(base["BASE"], wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof TiesPicture !== 'undefined' && typeof AskBox !== 'undefined' && !!state")
        pg.wait_for_timeout(400)
        pg.evaluate(base["SEED"])
        pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('all'); Render.all(); }")
        pg.wait_for_timeout(900)
        if h < 500:
            pg.evaluate("() => { document.querySelector('#deskNav .dk-scroll').scrollTop = 90; }")
            check("5 a short window scrolls the sidebar", pg.evaluate("() => document.querySelector('#deskNav .dk-scroll').scrollTop") == 90)
        for name in ("People", "Quests", "Characters", "All"):
            r = pg.evaluate(SPY, name)
            check(f"5 {name}: one layout in every frame; the same Ask row; focus and the lit row right [{h}]", r == [1, True, True, True, True], r)
        if h > 500:
            r = pg.evaluate("""async () => { const at = () => [document.querySelectorAll('#deskNav .dk-ask').length, document.querySelector('#deskNav .dk-scroll').firstElementChild.className];
              const out = []; for (const g of ['ship', 'calendar', 'maps', 'settings', 'codex']) { AppNav.openGroup(g); out.push(at()); await new Promise(r => setTimeout(r, 500)); out.push(at()); } return out.filter(x => x[0] !== 1 || x[1] !== 'dk-ask'); }""")
            check("5 and at the top in every group, at once", r == [], r)
            r = pg.evaluate("async () => { AskBox.toggle(); const on = document.querySelector('#deskNav .dk-ask').getAttribute('aria-pressed'); AskBox.close(); return [on, document.querySelector('#deskNav .dk-ask').getAttribute('aria-pressed'), document.querySelector('#deskNav .dk-ask-sub').textContent]; }")
            check("5 it still shows open, shut and asleep", r[:2] == ["true", "false"] and r[2] in ("Asleep", "Ready"), r)
        errors = [e for e in errors if "Transition was skipped" not in e]      # 43's, when screens change quickly
        check(f"  no script errors [sidebar {h}]", not errors, errors)
        b.close()


def width(p, w, h):
    b, pg, errors = start(p, w, h)
    ev = pg.evaluate
    ev(FULL)
    for name, js in (("a character with seven victims", "() => App.openPlayerCharacter(P(0).id)"), ("the list they open", "() => Ties.page('player', P(0).id, 'bad')")):
        ev(js)
        pg.wait_for_timeout(300)
        r = ev(LAYOUT)
        check(f"6 {name}: nothing cut, pale, small or heavy [{w}]", not any(r.values()), r)
    ev("() => { Modal.close(); App.openPlayerCharacter(P(0).id); }")
    pg.wait_for_timeout(200)
    r = ev("""() => { const e = document.querySelector('#modal [data-k="dead-Victim"]'), s = e.closest('.tp-side').getBoundingClientRect(), f = [...e.querySelectorAll('.tie-face')].map(x => { const r = x.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom, o: getComputedStyle(x).opacity }; }), t = e.querySelector('b').getBoundingClientRect(), a = e.getBoundingClientRect();
      return [f.length, f.every(x => Number(x.o) === 1) && f.every(r => r.left >= s.left + 4 && r.right <= s.right - 4 && (r.bottom <= t.top + 1 || r.right <= t.left)), a.height >= 44 && a.width >= 44]; }""")
    check(f"6 two faces, inside the panel, clear of the words [{w}]", r == [2, True, True], r)
    check(f"  no script errors [{w}]", not errors, errors)
    b.close()


PARTS = {"logic": logic, "sheet": sheet, "sidebar": sidebar, "360": lambda p: width(p, 360, 740), "390": lambda p: width(p, 390, 844), "1280": lambda p: width(p, 1280, 860)}
for part in sys.argv[1:] or list(PARTS):
    with sync_playwright() as pw:
        PARTS[part](pw)
print(f"\n{fails} FAIL")
sys.exit(1 if fails else 0)
