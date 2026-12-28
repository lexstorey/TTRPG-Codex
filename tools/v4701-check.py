#!/usr/bin/env python3
"""
tools/v4701-check.py — v47.1, the Ask box's safe view (133-ask-context.js).

Seeds one of every kind of secret, each carrying its own made-up marker word, then reads
AskContext.safeView() and AskContext.gather() as the DM and as a player who has been told
one of the secrets. None of the markers may appear anywhere in what would be sent.

  1  every kind of secret is out of the safe view, for the DM and for a player:
     secret people, quests, places, ships, organisations, gods, handouts, both kinds of
     item, past characters, DM-only events, secret charts and their markers, a marker
     that names a secret quest, secret borders and borders on a secret chart, plot hooks,
     a DM-only field inside a public entry, the DM's password, the known-by lists
  2  links to secret entries inside public text say "someone"; links to public ones say
     the name; a secret's name typed in plain text says "someone"
  3  gather: a wide question as the DM and as a player sends none of them either
  4  gather: a linked entry comes first, then what it is connected to; a linked secret is
     not sent; a secret named in the question is taken out of the question
  5  gather stays under 20 entries and 60 KB with 300 long entries
  6  public things still reach it: names, facts, notes, chart markers, connections
  7  the viewer is put back: App.isDM and the signed-in person are unchanged after
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4701-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []

MARKERS = {
    "secret person": "Vexathorn", "their alias": "Gloomwhisk", "their notes": "LEAKnpcnotes",
    "secret quest": "Quillmorrow", "quest notes": "LEAKquestnotes",
    "secret place": "Brackenhollow", "secret ship": "Saltgrieve", "secret organisation": "Ashveil",
    "secret god": "Morrowkin", "secret handout": "Inkbleed", "secret ship item": "Gildrake",
    "secret player item": "Hushstone", "secret past character": "Fennwraith",
    "DM-only event": "Duskreckoning", "secret chart": "Mirevault", "its marker": "Thornspire",
    "secret border": "Coldmarch", "border on a secret chart": "Fogreach", "plot hook": "Ravelhook",
    "plot hook text": "LEAKhooktext", "DM-only field": "LEAKdmfield", "DM password": "LEAKdmpassword",
}

SEED = """(M) => {
  const me = App.dmRosterEntry();
  const p = App.nonDmRoster();
  const pid = String(p[0].id);
  me.dmPassword = M['DM password'];
  const sec = extra => Object.assign({ secret: true, visible: false, secretKnownBy: [pid], secretCreatedBy: '' }, extra);
  state.npcs = [
    { id: 'n-pub', name: 'Mara Vell', job: 'Harbourmaster', location: 'Port Peril', attitude: 'Friendly', status: 'Alive',
      notes: 'Owes money to [[codex:npc:n-sec]] and to [[codex:npc:n-pub2]]. Was seen with ' + M['secret person'] + ' Brightwater at the docks.',
      dmNotes: M['DM-only field'], secretNotes: M['DM-only field'] },
    { id: 'n-pub2', name: 'Tobin Rusk', job: 'Smuggler', location: 'Port Peril', notes: 'Runs the Rickety Squibs.' },
    sec({ id: 'n-sec', name: M['secret person'] + ' Brightwater', aliases: [M['their alias']], notes: M['their notes'], location: 'Port Peril' }),
  ];
  state.quests = [
    { id: 'q-pub', title: 'The drowned bell', status: 'Open', giver: 'Mara Vell', location: 'Port Peril', notes: 'Find the bell.' },
    sec({ id: 'q-sec', title: M['secret quest'] + ' affair', status: 'Open', notes: M['quest notes'] }),
  ];
  state.locations = [
    { id: 'l-pub', name: 'Port Peril', region: 'The Shackles', summary: 'A pirate city.' },
    sec({ id: 'l-sec', name: M['secret place'], summary: 'hidden' }),
  ];
  state.ships = [{ id: 's-pub', name: 'Wormwood', homePort: 'Port Peril', notes: 'A brig.' },
    sec({ id: 's-sec', name: M['secret ship'], notes: 'x' })];
  state.orgs = [{ id: 'o-pub', name: 'Free Captains', memberNpcIds: ['n-pub', 'n-sec'], notes: 'Pirates.' },
    sec({ id: 'o-sec', name: M['secret organisation'], memberNpcIds: ['n-pub'], notes: 'x' })];
  state.gods = [{ id: 'g-pub', name: 'Besmara', domains: ['Water'], description: 'The pirate queen.' },
    sec({ id: 'g-sec', name: M['secret god'], followerNpcIds: ['n-pub'] })];
  state.handouts = [sec({ id: 'h-sec', name: M['secret handout'], notes: 'x' })];
  state.loot = [{ id: 'lo-pub', name: 'Silver sextant', note: 'Fine work.' }, sec({ id: 'lo-sec', name: M['secret ship item'] })];
  state.playerItems = [sec({ id: 'pi-sec', name: M['secret player item'], owner: p[0].name })];
  state.pcs = [sec({ id: 'pc-sec', name: M['secret past character'], reason: 'x' })];
  state.timeEvents = [{ id: 'e-pub', name: 'Market day', day: 3, notes: 'Busy.' },
    sec({ id: 'e-sec', name: M['DM-only event'], day: 5, notes: 'x', secretKnownBy: [] })];
  state.maps = [
    { id: 'm-pub', name: 'The Shackles', chartType: 'world', pins: [
      { id: 'pin1', kind: 'port', label: 'Port Peril', x: .5, y: .5 },
      { id: 'pin2', kind: 'quest', label: M['secret quest'] + ' affair', x: .4, y: .4 },
      { id: 'pin3', kind: 'port', label: M['secret place'], x: .3, y: .3 } ] },
    sec({ id: 'm-sec', name: M['secret chart'], pins: [{ id: 'pin4', kind: 'landmark', label: M['its marker'], x: .1, y: .1 }] }),
  ];
  state.territories = [
    { id: 't-pub', chartId: 'm-pub', name: 'Free waters', status: 'Claimed', ruler: 'org:o-pub', notes: 'Open sea.' },
    { id: 't-sec', chartId: 'm-pub', name: M['secret border'], secret: true },
    { id: 't-on-sec', chartId: 'm-sec', name: M['border on a secret chart'] },
  ];
  state.plotHooks = [{ id: 'ph1', title: M['plot hook'], text: M['plot hook text'], ownerId: pid }];
  return pid;
}"""


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


def leaks(text):
    return [k for k, m in MARKERS.items() if m.lower() in text.lower()]


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AskContext !== 'undefined'", timeout=20000)
        pg.evaluate("() => document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'))")
        pg.evaluate("() => App.selectPlayer(App.dmRosterEntry().name)")
        pid = pg.evaluate(SEED, MARKERS)
        player_name = pg.evaluate("() => App.nonDmRoster()[0].name")

        def as_(who):
            # The DM row carries a password marker; clear it around the switch so the lock doesn't ask.
            pg.evaluate("""(n) => { const d = App.dmRosterEntry(); const pw = d.dmPassword; d.dmPassword = '';
              App.selectPlayer(n); d.dmPassword = pw; if (n === d.name) App._dmUnlocked.add(String(d.id)); }""", who)
            pg.wait_for_timeout(100)

        dm_name = pg.evaluate("() => App.dmRosterEntry().name")
        wide = "Tell me everything about every person, place, quest, ship, god, item, event, chart and border."
        for who, label in ((dm_name, "the DM"), (player_name, "a player told a secret")):
            as_(who)
            sees = pg.evaluate("() => Utils.canViewSecret(state.npcs.find(n => n.id === 'n-sec'))")
            check(f"(setup) {label} can see the secret person in the app", sees is True)
            view = pg.evaluate("() => JSON.stringify(AskContext.safeView())")
            check(f"1 nothing secret in the safe view, as {label}", not leaks(view), leaks(view))
            got = pg.evaluate("(q) => JSON.stringify(AskContext.gather(q, []))", wide)
            check(f"3 a wide question sends nothing secret, as {label}", not leaks(got), leaks(got))
            got = pg.evaluate("(q) => JSON.stringify(AskContext.gather(q, [{type:'npc',id:'n-pub'},{type:'org',id:'o-pub'},{type:'location',id:'l-pub'},{type:'god',id:'g-pub'}]))", wide)
            check(f"3 linked public entries' connections send nothing secret, as {label}", not leaks(got), leaks(got))

        as_(dm_name)
        view = pg.evaluate("() => AskContext.safeView()")
        by = {(e["type"], e["id"]): e for e in view}
        mara = by.get(("npc", "n-pub"), {})
        check("1 the DM-only fields of a public entry are not read", "dmNotes" not in json.dumps(mara) and "secretNotes" not in mara and "secretKnownBy" not in json.dumps(view))
        check("1 the DM's own roster row is not there", not any(e["type"] == "player" and e["name"] == dm_name for e in view))
        check("2 a link to a secret says someone, a link to a public entry its name",
              "Owes money to someone and to Tobin Rusk" in mara.get("notes", ""), mara.get("notes"))
        check("2 a secret's name in plain text says someone", "seen with someone at the docks" in mara.get("notes", ""), mara.get("notes"))
        check("2 scrub() does the same for any text", pg.evaluate("(m) => AskContext.scrub('Where is ' + m + ' Brightwater?')", MARKERS["secret person"]) == "Where is someone?")

        types = {e["type"] for e in view}
        check("6 public entries of every kind are there", {"npc", "quest", "location", "ship", "org", "god", "loot", "event", "map", "territory", "player"} <= types, sorted(types))
        check("6 with their facts and notes", mara.get("Role") == "Harbourmaster" and mara.get("Location") == "Port Peril" and mara.get("Attitude") == "Friendly")
        chart = by.get(("map", "m-pub"), {})
        check("6 a public chart lists its public markers only", chart.get("Markers") == "Port Peril", chart.get("Markers"))
        terr = by.get(("territory", "t-pub"), {})
        check("6 a public border names its ruler", terr.get("Ruler") == "Free Captains" and terr.get("Chart") == "The Shackles", terr)

        g = pg.evaluate("""(m) => AskContext.gather('What does ' + m + ' Brightwater want from Mara?', [{type:'org',id:'o-pub'},{type:'npc',id:'n-sec'}])""", MARKERS["secret person"])
        ents = g["entries"]
        check("4 a linked entry comes first", ents and ents[0]["type"] == "org" and ents[0]["id"] == "o-pub", [e.get("name") for e in ents])
        check("4 then what it is connected to", any(e["id"] == "n-pub" and str(e.get("why", "")).startswith("connected to") for e in ents), [(e["id"], e.get("why")) for e in ents])
        check("4 a linked secret is not sent", not any(e["id"] == "n-sec" for e in ents))
        check("4 a secret named in the question is taken out of it", g["question"] == "What does someone want from Mara?", g["question"])
        # v48.13: an organisation's people are its Leader and Members; the rest are its connections.
        conns = json.dumps([[e.get(k, "") for k in ("Leader", "Members", "Followers", "Captain", "connections")] for e in ents])
        check("6 connections go by name, never to a secret", "Mara Vell" in conns and not leaks(conns), conns)
        g = pg.evaluate("() => AskContext.gather('who is the harbourmaster', [])")
        check("6 without links the search finds the right entry", g["entries"] and g["entries"][0]["id"] == "n-pub", [e["name"] for e in g["entries"][:3]])

        pg.evaluate("""() => { const long = 'A very long story about the sea. '.repeat(80);
          for (let i = 0; i < 300; i++) state.npcs.push({ id: 'bulk' + i, name: 'Sailor ' + i, job: 'Sailor', location: 'Port Peril', notes: long }); }""")
        g = pg.evaluate("() => { const r = AskContext.gather('sailor sea story port peril', []); return { n: r.entries.length, bytes: new Blob([JSON.stringify(r.entries)]).size, note: Math.max(...r.entries.map(e => (e.notes || '').length)) }; }")
        check("5 at most 20 entries, under 60 KB, notes trimmed", g["n"] <= 20 and g["bytes"] <= 60 * 1024 and g["note"] <= 600, g)

        before = pg.evaluate("() => [App.isDM(), App.currentRosterEntry()?.id]")
        pg.evaluate("() => AskContext.gather('anything', [{type:'npc',id:'n-pub'}])")
        check("7 the viewer is put back afterwards", pg.evaluate("() => [App.isDM(), App.currentRosterEntry()?.id]") == before, before)
        as_(player_name)
        before = pg.evaluate("() => [App.isDM(), App.currentRosterEntry()?.id]")
        pg.evaluate("() => AskContext.safeView()")
        check("7 for a player too", pg.evaluate("() => [App.isDM(), App.currentRosterEntry()?.id]") == before and before[1] == pid, before)

        check("8 no script errors", not errors, errors[:3])
        b.close()
    print(f"\n{len(failures)} failed" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
