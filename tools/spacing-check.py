#!/usr/bin/env python3
"""
tools/spacing-check.py — v46.1. Things crammed together or cut off.

Alex (2026-10-26): "cards and features that are way too close together and
clipping … so nothing is clipping into itself or the walls." This measures the
rendered page (as layout-check does) on every group and channel the shell can
reach, at 360, 390 and 1280px, and reports five defects:

  CLIPPED  text cut off: an element whose text is wider (or taller) than its
           box while it hides the overflow, and no ellipsis says so on purpose.
  WALL     a control or text box inside a card closer than 6px to the card's
           inner edge (its border) on the left or right: it touches the wall.
  CRAMPED  two visible siblings (cards, buttons, chips) closer than 6px side
           by side, or 4px stacked, but not overlapping. Joined segmented
           controls (role=tablist / radiogroup children) are left out.
  CUTOFF   an item a scroller (or a clipping box) cuts off partway at its edge,
           so it reads as clipped rather than as more to scroll to. A scroller
           with an edge fade (mask-image) is left out: the fade says "more".
  WIDE     anything wider than the screen (sideways scroll), except scrollers
           that are meant to scroll (overflow-x auto/scroll).

Each defect prints the view, the width and a short selector; the totals go at
the end. Exit 1 if any are found, so it can gate a release once they are fixed.

Run:  python3 -m http.server 8899   (app root)
      python3 tools/spacing-check.py            # every view, three widths
      python3 tools/spacing-check.py ship       # only views whose name has "ship"
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
WIDTHS = [360, 390, 1280]

# (name, js to open it). Groups and channels go through AppNav.pick, the way a tap does.
# v48.2: a busy quest giver (made-up quests, open and finished), for the three screens that show it.
GIVER = ("const g = state.npcs[0]; for (let i = 0; i < 9; i++) if (!state.quests.some(q => q.id === 'sp' + i)) state.quests.push({ id: 'sp' + i,"
         " title: ['Settle the long quarrel at the old harbour light', 'Find the ledger', 'Mend the bell'][i % 3], giver: g.name, giverRef: { type: 'npc', id: g.id },"
         " status: i < 5 ? ['Active', 'Lead', 'On Hold'][i % 3] : 'Completed', completedDay: i < 5 ? '' : i, location: 'Saltmere', notes: '', secret: false, visible: true, handoutIds: [] });"
         " Utils.invalidateDerivedCaches(); ")

VIEWS = [
    ("giver/sheet", GIVER + "App.openNpc(g.id)"), ("giver/list", GIVER + "App.openQuestsGiven('npc', g.id); document.querySelector('#modal .qg-done').open = true"),
    ("giver/picker", GIVER + "Forms.quest('sp0'); const f = document.getElementById('qGiver'); f.focus(); f.value = g.name.slice(0, 2); f.dispatchEvent(new Event('input', { bubbles: true }))"),
    ("codex/all", "AppNav.pick('codex','all')"), ("codex/npcs", "AppNav.pick('codex','npcs')"),
    ("codex/quests", "AppNav.pick('codex','quests')"), ("codex/places", "AppNav.pick('codex','places')"),
    ("codex/orgs", "AppNav.pick('codex','orgs')"), ("codex/ships", "AppNav.pick('codex','ships')"),
    ("codex/treasure", "AppNav.pick('codex','treasure')"), ("codex/handouts", "AppNav.pick('codex','handouts')"),
    ("codex/characters", "AppNav.pick('codex','characters')"), ("codex/other", "AppNav.pick('codex','other')"),
    ("maps/charts", "AppNav.pick('maps','charts')"), ("maps/places", "AppNav.pick('maps','places')"),
    ("ship/helm", "AppNav.pick('ship','helm')"), ("ship/stores", "AppNav.pick('ship','stores')"),
    ("ship/loadout", "AppNav.pick('ship','loadout')"), ("ship/actions", "AppNav.pick('ship','actions')"),
    ("ship/fleet", "AppNav.pick('ship','fleet')"), ("ship/favour", "AppNav.pick('ship','favour')"),
    ("ship/damage-sheet", "AppNav.pick('ship','helm'); ShipScreens.part('hull')"),
    ("ship/adjust-sheet", "AppNav.pick('ship','stores'); ShipScreens.adjust('supplies')"),
    ("calendar/calendar", "AppNav.pick('calendar','calendar')"), ("calendar/events", "AppNav.pick('calendar','events')"),
    ("calendar/crafting", "AppNav.pick('calendar','crafting')"),
    ("holdings", "AppNav.openGroup('holdings')"),
    ("holdings/page", "AppNav.openGroup('holdings'); HoldingsScreens.open(App.bastionCore.bastions()[0].id)"),
    ("holdings/turn", "AppNav.openGroup('holdings'); Forms.bastionTurn('', true); Forms.bastionTurnStep(2)"), ("council", "App.go('council')"), ("council/member", "App.go('council'); setTimeout(() => { const n = Council.members()[0]; if (n) CouncilPage.member(n.id); }, 50)"), ("council/add", "App.go('council'); setTimeout(() => CouncilPage.add(), 50)"), ("popups/alerts", "App.openAlerts()"), ("popups/log", "App.openLog()"), ("popups/suggest", "Forms.suggestionTicket()"), ("table", "AppNav.openChannel('table', 'party')"), ("table/nextgame", "AppNav.openChannel('table', 'nextgame')"), ("table/logs", "AppNav.openChannel('table', 'logs'); { const ids = LogTurns.stack().map(x => x.id); state.logTurns = { orderIds: ids, doneIds: ids.slice(-1), counts: Object.fromEntries(ids.map((x, i) => [x, 9 + i])), rolls: Object.fromEntries(ids.map((x, i) => [x, 20 - i])) }; Render.all(); }"),
    ("table/logs/count", "AppNav.openChannel('table', 'logs'); LogTurns.edit(LogTurns.stack()[0].id)"),
    ("table/logs/roll", "AppNav.openChannel('table', 'logs'); LogTurns.roll(); document.querySelectorAll('.lt-roller input').forEach((f, i) => { if (i < 2) { f.value = 14; f.dispatchEvent(new Event('input', { bubbles: true })); } })"),
    ("table/dice", "AppNav.openChannel('table', 'dice')"), ("table/dice/count", "AppNav.openChannel('table', 'dice'); DiceCount.openTonight(); document.querySelector('#diceCount .dc-tile').click()"), ("table/dice/type", "AppNav.openChannel('table', 'dice'); DiceCount.openTonight(); document.querySelector('#diceCount .dc-who').click()"), ("table/dice/game", "AppNav.openChannel('table', 'dice'); DiceCount.openTonight(); DiceCount.gameSheet()"), ("table/dice/person", "AppNav.openChannel('table', 'dice'); DiceCount.openPerson(DiceRolls.people()[0].id)"), ("table/coins", "AppNav.openChannel('table', 'coins')"), ("table/documents", "AppNav.openChannel('table', 'documents')"), ("dm", "AppNav.openGroup('dm')"),
    ("menu", "App.go('menu')"), ("settings", "App.go('more')"),
    ("settings/you", "SettingsPages.open('you')"), ("settings/backups", "SettingsPages.open('backups')"),
    ("settings/setup", "SettingsPages.open('setup')"),
    ("bar/day", "CampaignBar.toggle && CampaignBar.toggle('day')"), ("bar/switch", "CampaignBar.toggle && CampaignBar.toggle('switch')"),
    # v48.0: ties
    ("tie: a person's sheet", "const [a, b, c] = state.npcs.map(n => ({ type: 'npc', id: String(n.id) })), me = { type: 'player', id: String(App.nonDmRoster()[0].id) }; Ties.write(Ties.plan({ source: a, target: b, word: 'rival', feel: 'Hostile', line: 'Neither will say who cut the anchor that night.' }).tie); Ties.write(Ties.plan({ source: a, target: me, word: 'creditor', feel: 'Suspicious' }).tie); App.openNpc(a.id)"),
    ("tie: a player's sheet", "App.openRosterProfile(App.nonDmRoster()[0].id)"),
    ("tie: all ties", "Ties.page('npc', String(state.npcs[0].id))"),
    ("tie: the tie", "Ties.edit('npc:' + state.npcs[0].id, 'npc:' + state.npcs[1].id)"),
    ("tie: the tags", "Ties.edit('npc:' + state.npcs[0].id, 'npc:' + state.npcs[1].id); Ties.show('tags')"),
    ("tie: a new tag", "Ties.edit('npc:' + state.npcs[0].id, 'npc:' + state.npcs[1].id); Ties.show('new')"),
    # v48.4: where a word this table made goes
    ("tie: a table's tag", "const N = i => ({ type: 'npc', id: String(state.npcs[i].id) }), p = Ties.plan({ source: N(1), target: N(0), tag: Ties.makeTag({ label: 'Harbour informant', other: 'Handler' }) }); if (p && p.tie) Ties.write(p.tie, p.fresh); Ties.edit('npc:' + state.npcs[0].id, 'npc:' + state.npcs[1].id); document.querySelector('[data-k^=place-]').click()"),
    ("tie: the picker", "Ties.add('npc', String(state.npcs[0].id))"),
    # v48.6: the notes tidy-up
    ("tidy: the list", "while (state.npcs.length < 3) state.npcs.push({ id: 'tn' + state.npcs.length, name: 'Dunstan Low', attitude: 'Indifferent', status: 'Alive', job: '', location: '', notes: '', visible: true }); const [a, b, c] = state.npcs.map(n => ({ type: 'npc', id: String(n.id) })), tied = Ties.plan({ source: a, target: b, word: 'rival' }); if (tied && tied.tie) Ties.write(tied.tie); state.npcs[0].notes = 'Keeps the harbour ledger, and nobody else may touch it. Rival of ' + state.npcs[1].name + '. Hates ' + state.npcs[2].name + ' for what happened to the boat.'; state.npcs[1].notes = 'Rival of ' + state.npcs[0].name + '.'; state.npcs[2].notes = 'Friend of ' + state.npcs[0].name + '.'; Utils.invalidateDerivedCaches(); TidyNotes.open()"),
    ("tidy: one note", "TidyNotes.from('npc:' + state.npcs[0].id)"),
    ("tidy: the link on a sheet", "Modal.close(); App.openNpc(String(state.npcs[0].id))"),
    ("tidy: the notes box", "Modal.close(); state.npcs[0].notes += ' Swears that the old bell was taken off the wall the night the fire went up, and says so to anyone at the harbour who buys them a drink or two.'; Forms.npc(String(state.npcs[0].id))"),
    # v48.3: the same ties as a picture (a desktop always draws it)
    ("tie picture: a person", "while (state.npcs.length < 6) state.npcs.push({ id: 'tp' + state.npcs.length, name: ['Bartholomew Pike', 'Father Oswin', 'Old Tam', 'The Grey Widow', 'Dunstan Low', 'Pip'][state.npcs.length], attitude: 'Indifferent', status: 'Alive', job: '', location: '', notes: '' }); const N = i => ({ type: 'npc', id: String(state.npcs[i].id) }), P = i => ({ type: 'player', id: String(App.nonDmRoster()[i].id) }), t = x => { const p = Ties.plan(x); if (p && p.tie) Ties.write(p.tie, p.fresh); }; t({ source: N(1), target: N(0), word: 'sibling', line: 'Went to sea at nine and never wrote.' }); t({ source: N(2), target: N(0), word: 'friend', line: 'Grew up on the same boat.' }); t({ source: N(3), target: N(0), word: 'rival', line: 'Both after the harbour bell.' }); t({ source: N(4), target: N(0), word: 'worker' }); t({ source: N(0), target: P(0), feel: 'Friendly', line: 'Found the child on the rocks.' }); t({ source: N(0), target: P(1), feel: 'Suspicious' }); t({ source: N(5), target: N(0), line: 'Nobody knows what they said.' }); try { localStorage.setItem('codex-ties-view', 'picture'); } catch (_) {} App.openNpc(String(state.npcs[0].id)); document.querySelector('.tp-one[aria-pressed]')?.click()"),
    # v48.5: the dead who share a tag, as one row
    ("tie picture: a trail of victims", "const N = i => ({ type: 'npc', id: String(state.npcs[i].id) }), me = { type: 'player', id: String(App.nonDmRoster()[0].id) }, tag = Ties.makeTag({ label: 'Harbour killer', other: 'Harbour victim', group: 'bad' }); for (const i of [1, 2, 3]) { state.npcs[i].status = 'Dead'; const p = Ties.plan({ source: me, target: N(i), tag }); if (p && p.tie) Ties.write(p.tie, p.fresh); } for (const [i, w] of [[0, 'Friend'], [4, 'Rival']]) { const p = Ties.plan({ source: N(i), target: me, word: w }); if (p && p.tie) Ties.write(p.tie, []); } localStorage.setItem('codex-ties-view', 'picture'); App.openPlayerCharacter(me.id); document.querySelector('.tie-pic').scrollIntoView()"),
    ("tie picture: one side's list", "Ties.page('npc', String(state.npcs[0].id), 'work')"),
    ("tie picture: the list and its switch", "while (state.npcs.length < 6) state.npcs.push({ id: 'tp' + state.npcs.length, name: ['Bartholomew Pike', 'Father Oswin', 'Old Tam', 'The Grey Widow', 'Dunstan Low', 'Pip'][state.npcs.length], attitude: 'Indifferent', status: 'Alive', job: '', location: '', notes: '' }); const N = i => ({ type: 'npc', id: String(state.npcs[i].id) }), P = i => ({ type: 'player', id: String(App.nonDmRoster()[i].id) }), t = x => { const p = Ties.plan(x); if (p && p.tie) Ties.write(p.tie, p.fresh); }; t({ source: N(1), target: N(0), word: 'sibling', line: 'Went to sea at nine and never wrote.' }); t({ source: N(2), target: N(0), word: 'friend', line: 'Grew up on the same boat.' }); t({ source: N(3), target: N(0), word: 'rival', line: 'Both after the harbour bell.' }); t({ source: N(4), target: N(0), word: 'worker' }); t({ source: N(0), target: P(0), feel: 'Friendly', line: 'Found the child on the rocks.' }); t({ source: N(0), target: P(1), feel: 'Suspicious' }); t({ source: N(5), target: N(0), line: 'Nobody knows what they said.' }); try { localStorage.setItem('codex-ties-view', 'list'); } catch (_) {} App.openNpc(String(state.npcs[0].id))"),
]

MEASURE = r"""() => {
  const out = [];
  const vis = el => { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const sel = el => { let s = el.tagName.toLowerCase(); if (el.id) return s + '#' + el.id; const c = [...el.classList].filter(x => !/^(is-|has-)/.test(x)).slice(0, 2); if (c.length) s += '.' + c.join('.'); const p = el.parentElement; if (p && (p.id || p.classList.length)) s = (p.id ? '#' + p.id : '.' + [...p.classList][0]) + ' > ' + s; return s; };
  const text = el => (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  // v46.7: a transparent border is no surface (the bar sheet's plain list rows read as one list).
  const clear = c => !c || c === 'transparent' || /rgba\(.*, 0\)$/.test(c);
  const surface = el => { const s = getComputedStyle(el); return !clear(s.backgroundColor) || (parseFloat(s.borderTopWidth) > 0 && !clear(s.borderTopColor)) || (parseFloat(s.borderLeftWidth) > 0 && !clear(s.borderLeftColor)); };
  const roots = [...document.querySelectorAll('.screen.active, #modal, #cbSheet:not([hidden]), #diceCount.is-on, .campaign-bar, #groupStrip, #bottomNav, #deskNav, #deskHead')].filter(vis);
  const seen = new Set();
  const vw = document.documentElement.clientWidth;
  for (const root of roots) for (const el of [root, ...root.querySelectorAll('*')]) {
    if (seen.has(el) || !vis(el)) continue; seen.add(el);
    if (el.closest('svg, .leaflet-container, .mpc, [aria-hidden="true"], .sr-only')) continue;
    // Visually hidden on purpose (a 1px clipped box, like a sheet's own title row).
    let tiny = false; for (let a = el; a && a !== document.body; a = a.parentElement) { const ar = a.getBoundingClientRect(); if (ar.width <= 1 || ar.height <= 1 || (getComputedStyle(a).clip || 'auto') !== 'auto') { tiny = true; break; } } if (tiny) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    // CLIPPED
    const hides = ['hidden', 'clip'].includes(s.overflowX) || ['hidden', 'clip'].includes(s.overflowY);
    if (hides && el.children.length === 0 && (el.textContent || '').trim()) {
      const ell = s.textOverflow === 'ellipsis' || parseInt(s.webkitLineClamp || '0') > 0;
      if (!ell && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) out.push(['CLIPPED', sel(el), text(el)]);
    }
    if (!hides && el.children.length === 0 && (el.textContent || '').trim() && el.parentElement) {
      const p = el.parentElement, ps = getComputedStyle(p);
      if ((['hidden', 'clip'].includes(ps.overflowX)) && r.right > p.getBoundingClientRect().right + 1 && s.textOverflow !== 'ellipsis' && ps.textOverflow !== 'ellipsis') out.push(['CLIPPED', sel(el), text(el)]);
    }
    // WIDE
    if (r.right > vw + 1 && !el.closest('[style*="overflow"], .cl-pills, .sh-pills') ) {
      let a = el.parentElement, scroller = false;
      while (a) { const as = getComputedStyle(a); if (['auto', 'scroll'].includes(as.overflowX) || ['hidden', 'clip'].includes(as.overflowX)) { scroller = true; break; } a = a.parentElement; }
      if (!scroller && s.position !== 'fixed') out.push(['WIDE', sel(el), `${Math.round(r.right - vw)}px past`]);
    }
    // CUTOFF: a scroller or clipping box that cuts one of its items partway at its edge
    // v46.7: a scroller whose edge fades (mask-image, the Codex rail's Option C) shows a part-item on purpose.
    const fades = /gradient/.test(s.maskImage || s.webkitMaskImage || '');
    if (!fades && (['auto', 'scroll', 'hidden', 'clip'].includes(s.overflowX)) && el.scrollWidth > el.clientWidth + 2 && el.children.length) {
      for (const c of el.children) {
        if (!vis(c)) continue;
        const cr = c.getBoundingClientRect();
        if (cr.left < r.right - 2 && cr.right > r.right + 2 && (c.innerText || '').trim()) { out.push(['CUTOFF', sel(c), `"${text(c)}" cut at the edge of ${sel(el)}`]); break; }
      }
    }
    // WALL: interactive or text boxes against a card's inner edge
    if (surface(el) && el.children.length && parseFloat(s.borderRadius) >= 6 && r.width < vw - 4 && !['tablist', 'radiogroup', 'group'].includes(el.getAttribute('role') || '')) {
      const bl = r.left + parseFloat(s.borderLeftWidth), br = r.right - parseFloat(s.borderRightWidth);
      for (const c of el.children) {
        if (!vis(c)) continue;
        const cs = getComputedStyle(c); if (['absolute', 'fixed'].includes(cs.position)) continue;
        const cr = c.getBoundingClientRect();
        const full = cr.width >= (br - bl) - 1;    // a full-bleed row (a list inside a card) is fine
        if (full) continue;
        if ((cr.left - bl) < 6 || (br - cr.right) < 6) { if (cr.height > 8 && (c.innerText || '').trim()) out.push(['WALL', sel(c), `${Math.round(Math.min(cr.left - bl, br - cr.right))}px in ${sel(el)}`]); }
      }
    }
    // CRAMPED: siblings that both show a surface
    if (el.children.length > 1 && !['tablist', 'radiogroup', 'group'].includes(el.getAttribute('role') || '')) {
      const kids = [...el.children].filter(c => vis(c) && surface(c) && !['absolute', 'fixed'].includes(getComputedStyle(c).position));
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
        const vOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top), hOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        if (vOverlap > 4 && hOverlap < 0 && -hOverlap < 6) out.push(['CRAMPED', `${sel(kids[i])} | ${sel(kids[j])}`, `${Math.round(-hOverlap)}px apart`]);
        else if (hOverlap > 4 && vOverlap < 0 && -vOverlap < 4) out.push(['CRAMPED', `${sel(kids[i])} / ${sel(kids[j])}`, `${Math.round(-vOverlap)}px apart`]);
      }
    }
  }
  return out;
}"""

SEED = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
  App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  // v46.7: a council of five, one of each allegiance, for the council views.
  ['hostile', 'opposed', 'undecided', 'supportive', 'allied'].forEach((l, i) => { const n = (state.npcs || [])[i]; if (n) { n.council = true; n.pirateLord = true; n.councilAllegiance = l; } });
  if ((state.npcs || [])[2]) state.councilHeadNpcId = state.npcs[2].id; }"""


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else ''
    found = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for w in WIDTHS:
            pg = b.new_page(viewport={"width": w, "height": 844 if w < 900 else 800}, reduced_motion="reduce")
            pg.goto(BASE, wait_until="load")
            pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined'", timeout=20000)
            pg.wait_for_timeout(600)
            pg.evaluate(SEED); pg.wait_for_timeout(300)
            for name, js in VIEWS:
                if only and only not in name:
                    continue
                pg.evaluate("() => { try { Modal.close(); } catch (e) {} try { CampaignBar.close(); } catch (e) {} try { DiceCount.close(); } catch (e) {} }")
                try:
                    pg.evaluate(f"() => {{ {js}; }}")
                except Exception as e:
                    print(f"  skip {name} @{w}: {str(e).splitlines()[0][:80]}")
                    continue
                pg.wait_for_timeout(450)
                for kind, where, note in pg.evaluate(MEASURE):
                    key = (kind, name, where)
                    found.setdefault(key, {"note": note, "widths": []})["widths"].append(w)
            pg.close()
        b.close()
    totals = {}
    for (kind, name, where), v in sorted(found.items()):
        totals[kind] = totals.get(kind, 0) + 1
        print(f"{kind:8} {name:22} {','.join(map(str, v['widths'])):14} {where}  — {v['note']}")
    print("\n" + (json.dumps(totals) if totals else "nothing cramped or cut off"))
    sys.exit(1 if totals else 0)


if __name__ == "__main__":
    main()
