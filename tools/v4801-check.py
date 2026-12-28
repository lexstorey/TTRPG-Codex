#!/usr/bin/env python3
"""v48.1: short names in ties. "Mr Pike" is never cut to "Mr", and a nickname in quotes stands
without them. Run a server at the repo root on 8899 (or set BASE_URL)."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
NAMES = [("Mr Pike", "Mr Pike"), ("Miss Fern Hollow", "Miss Fern"), ("“Pip” Marrow", "Pip"), ('"Nettle" Rusk', "Nettle"),
         ("Old Tam", "Old Tam"), ("Captain Ysolde Vane", "Captain Ysolde"), ("The Grey Widow", "The Grey Widow"),
         ("D’Arcy Finch", "D’Arcy"), ("Wick “Tar” Bell", "Wick"), ("Brin", "Brin")]
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else f"  {detail}"))


with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof Ties !== 'undefined' && !!state")
    got = pg.evaluate("""names => {
      document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
      const npc = (id, name) => ({ id, name, attitude: 'Indifferent', status: 'Alive', job: '', location: '', notes: '' });
      state.npcs = [npc('hub', 'Mira Saltwind'), ...names.map((n, i) => npc('n' + i, n))];
      state.ties = []; state.tieTags = []; Utils.invalidateDerivedCaches?.();
      App.selectPlayer(state.roster.find(r => r.role === 'dm').name);
      return names.map((n, i) => { const x = Ties.plan({ source: { type: 'npc', id: 'n' + i }, target: { type: 'npc', id: 'hub' }, word: 'friend' });
        Ties.write(x.tie, x.fresh); const t = Ties.between({ type: 'npc', id: 'n' + i }, { type: 'npc', id: 'hub' });
        return [...Ties.says(t, 'a'), ...Ties.says(t, 'b')].join(' '); }); }""", [n for n, _ in NAMES])
    for (name, short), said in zip(NAMES, got):
        check(f"{name} is called {short}", f"{short} is Mira’s friend." in said and f"Mira is {short}’s friend." in said, said)
    pg.evaluate("() => { Modal.close(); Ties.page('npc', 'hub'); }")
    pg.wait_for_timeout(200)
    marks = pg.evaluate("() => [...document.querySelectorAll('#modal .tie-row .tie-face')].map(f => f.textContent.trim())")
    check("the round mark is a letter, never a quote mark", sorted(marks) == sorted(s[0].upper() for _, s in NAMES) and all(m and m.isalpha() for m in marks), marks)
    check("no script errors", not errors, errors)
    b.close()
print("All passed" if not fails else f"{fails} failed")
sys.exit(1 if fails else 0)
