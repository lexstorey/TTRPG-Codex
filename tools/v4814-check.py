"""web-v48.14: the Ask box never says a change was made when it wasn't (Alex's log, 2026-12-29).

  words    a change asked for, told from a question; an answer that only says the change over again
  notes    a line for the notes is only the line, when the model sends the whole notes with it
  why      why a change can't be made, and nothing that tells a secret from a place not there
  place    a place that isn't in the Codex yet is offered with the change, and a secret one looks the same
  log      the ten questions of the log, with the model's own replies, through the whole box
  look     the box at 360, 390 and 1280: no answer that repeats the cards, nothing wider than the box

    python3 tools/v4814-check.py [words|notes|why|place|log|look]

The campaign is the made-up one in tools/fixtures/ask-test-campaign.json. Local only."""
import json, os, re, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
DATA = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "ask-test-campaign.json")))["data"]
PARTS = sys.argv[1:] or ["words", "notes", "why", "place", "log", "look"]
FAILS = []
H = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json"}


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if not ok else ""), flush=True)
    if not ok:
        FAILS.append(name)


def load(b, who="Bea", width=1280):
    """A page on the made-up campaign, with a fake bridge that answers with pg.fake."""
    ctx = b.new_context(viewport={"width": width, "height": 844 if width < 900 else 800}, reduced_motion="reduce")
    pg = ctx.new_page()
    errors, pg.fake = [], {}
    pg.on("pageerror", lambda e: errors.append(str(e)))

    def bridge(route):
        if route.request.method == "OPTIONS":
            return route.fulfill(status=204, headers=H)
        if route.request.url.endswith("/health"):
            return route.fulfill(status=200, headers=H, body=json.dumps({"ok": True, "model": "qwen2.5:14b", "busy": False, "asking": "", "usual": 4, "ollama": "ready", "version": "2.8.4", "room": 9500}))
        route.fulfill(status=200, headers=H, body=json.dumps({"used": [], "proposals": [], **pg.fake}))
    pg.route("https://bridge.test/**", bridge)
    pg.add_init_script("localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 'made-up-secret' }))")
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskWords !== 'undefined' && typeof AskBox !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("d => Actions.restoreBackupData(d)", DATA)
    pg.wait_for_timeout(300)
    pg.evaluate("w => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); App.selectPlayer(w); }", who)
    pg.evaluate("() => AskBridge.health()")
    pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=8000)
    return pg, errors


CARDS = """() => { const s = document.getElementById('askSheet'); const t = (e, q) => e.querySelector(q)?.textContent.trim() || '';
  const a = s.querySelector('.ak-answer')?.cloneNode(true); a?.querySelectorAll('.ak-face').forEach(f => f.remove());
  return { answer: a ? a.textContent.trim() : null, from: s.querySelectorAll('.ak-src').length, note: t(s, '.ak-note'),
    cards: [...s.querySelectorAll('.ak-change')].map(c => ({ what: t(c, '.ak-change-what'), old: t(c, '.ak-old'), now: t(c, '.ak-new'), add: t(c, '.ak-add'), adds: t(c, '.ak-adds'), go: t(c, '.ak-send'), open: t(c, '.ak-open'), why: t(c, '.ak-why'), text: c.innerText })) }; }"""


def ask(pg, q, answer, proposals=(), used=(), dropped=()):
    pg.fake = {"answer": answer, "proposals": list(proposals), "used": list(used), "debug": {"dropped": [{"dropped": "proposal", "item": d, "why": "a relationship to an entry that was not sent"} for d in dropped]}}
    pg.evaluate("() => { AskBox.show(); if (AskBox.view() === 'answer') AskBox.again(); }")
    pg.wait_for_function("() => AskBox.view() === 'compose' && !!document.getElementById('askQ')", timeout=8000)
    pg.click("#askQ")
    pg.keyboard.type(q)
    pg.click("#askGo")
    pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
    return pg.evaluate(CARDS)


P = lambda type_, id_, field, value, why="": {"type": type_, "id": id_, "field": field, "value": value, "why": why}
U = lambda *keys: [dict(zip(("type", "id"), k.split(":"))) for k in keys]
NOTHING, YET = "Nothing has been changed.", "Nothing has been changed yet."

CHANGE = ["Mira trusts us now", "Old Tam is dead, we found his body", "Make Mira furious with us", "Pell moved to Atlantis", "Can you make Mira hostile?", "Please set the bell quest to failed", "Add to Pell's notes that he sold us a map", "Give us 1000 gold", "Delete Pell", "Could you please add a quest?"]
ASK = ["Who sails on the Patient Gull?", "Does Mira still trust us", "Is Mira furious with us?", "Tell me about Mira", "Mira trusts us now?", "List the open quests", "What happens next session", "Has Old Tam died", "Can Kit swim?", "Name everyone in Saltmere", "How do I make Mira trust us?", "Has Kit moved into the Tidehouse?”"]
CLAIMS = [
    ("Mira's attitude towards the party has changed from Suspicious to Friendly.", "Mira trusts us now", ["Mira Saltwind"], True),
    ("Old Tam is now listed as Dead.", "Old Tam is dead, we found his body", ["Old Tam"], True),
    ("Kit Saltwind has moved into the Tidehouse.", "Kit has moved into the Tidehouse", ["Kit Saltwind", "The Tidehouse"], True),
    ("Pell's notes now include that he sold us a map of Cinder Cove.", "Add to Pell's notes that he sold us a map of Cinder Cove", ["Pell the Fence", "Cinder Cove"], True),
    ("Brin Saltwind has turned smuggler.", "Brin has turned smuggler", ["Brin Saltwind"], True),
    ("Mira Saltwind is now furious with the party.", "Make Mira furious with us", ["Mira Saltwind"], True),
    ("Pell the Fence has moved to Atlantis.", "Pell moved to Atlantis", ["Pell the Fence"], True),
    ("Pell the Fence has been deleted.", "Delete Pell", ["Pell the Fence"], True),
    ("Setting Mira to Hostile is suggested below for you to check.", "Make Mira hostile", ["Mira Saltwind"], True),
    ("The open quests in Saltmere are The drowned bell and The customs audit.", "open quests in Saltmere", ["Saltmere"], False),
    ("Mira Saltwind is the harbourmaster of Saltmere.", "Mira of Saltmere", ["Mira Saltwind", "Saltmere"], False),
    ("I can't delete an entry.", "Delete Pell", ["Pell the Fence"], False),
    ("The Codex does not say.", "Pell and Atlantis", ["Pell the Fence"], False),
]


def words(b):
    pg, errors = load(b)
    got = pg.evaluate("qs => qs.map(q => AskWords.asksChange(q))", CHANGE)
    check("words: these ask for a change", all(got), [q for q, g in zip(CHANGE, got) if not g])
    got = pg.evaluate("qs => qs.map(q => AskWords.asksChange(q))", ASK)
    check("words: these are questions", not any(got), [q for q, g in zip(ASK, got) if g])
    for text, q, names, want in CLAIMS:
        got = pg.evaluate("a => AskWords.claims(...a)", [text, q, names])
        check(f"words: {'says it is done' if want else 'an answer, kept'}: {text[:60]!r}", got is want, got)
    check("words: no script errors", not errors, errors)


HAS = "Buys anything, asks nothing. Owes Ysolde money."
LINES = [
    ("the whole notes, then the line", HAS + " Sold us a map of Cinder Cove.", "Sold us a map of Cinder Cove."),
    ("only the line", "Sold us a map of Cinder Cove.", "Sold us a map of Cinder Cove."),
    ("the line first", "Sold us a map of Cinder Cove. " + HAS, "Sold us a map of Cinder Cove."),
    ("the notes in other capitals, on lines of their own", "buys anything, asks nothing\nOwes Ysolde money\nSold us a map.", "Sold us a map."),
    ("two new lines", HAS + " Sold us a map. Wants it back.", "Sold us a map. Wants it back."),
    ("nothing new", HAS, None),
    ("one old sentence", "Owes Ysolde money.", None),
    ("part of a word is not a sentence it has", "Owes.", "Owes."),
    ("a longer sentence that has an old one in it", "Owes Ysolde money, and a favour.", "Owes Ysolde money, and a favour."),
]


def notes(b):
    pg, errors = load(b)
    line = "v => PendingChanges.prepare({ type: 'npc', id: 'npc-pell', field: 'notes', value: v })?.after ?? null"
    for name, value, want in LINES:
        got = pg.evaluate(line, value)
        if name.startswith("part of a word"):
            # "Owes." is one whole word of the notes, so it has nothing to add; "Owe." would be new.
            check("notes: a whole word of the notes is in them, part of one isn't", got is None and pg.evaluate(line, "Owe.") == "Owe.", got)
            continue
        check(f"notes: {name}", got == want, got)
    linked = pg.evaluate("""() => { const n = state.npcs.find(x => x.id === 'npc-pell'), was = n.notes; n.notes = 'Owes [[codex:npc:npc-ysolde]] money. Paid by [[codex:npc:npc-widow]].';
      const secret = state.npcs.filter(x => x.secret).map(x => x.id); if (secret.length) n.notes = n.notes.replace('npc-widow', secret[0]);
      const read = AskContext.scrub(n.notes); const c = PendingChanges.prepare({ type: 'npc', id: 'npc-pell', field: 'notes', value: read + ' Sold us a map.' }); n.notes = was; return [read, c?.after, secret.length]; }""")
    check("notes: links in the notes are read as the model read them", linked[1] == "Sold us a map." and linked[2] > 0, linked)
    pg.evaluate("v => PendingChanges.direct({ request: 'x', changes: [{ type: 'npc', id: 'npc-pell', field: 'notes', value: v }] })", HAS + " Sold us a map of Cinder Cove.")
    pg.wait_for_timeout(200)
    got = pg.evaluate("() => state.npcs.find(x => x.id === 'npc-pell').notes")
    check("notes: made, the notes have each thing once", got.count("Owes Ysolde money") == 1 and got.endswith("Sold us a map of Cinder Cove."), got)
    check("notes: no script errors", not errors, errors)


PLACE = "The Ask box doesn’t know that place. If it isn’t in the Codex yet, add it first, then ask again."
WHY = [
    ("a place not there", ("npc", "npc-pell", "location", "Atlantis"), PLACE),
    ("where they are already", ("npc", "npc-pell", "location", "The Brass Lantern"), "Pell the Fence’s location is already The Brass Lantern."),
    ("how they feel already", ("npc", "npc-mira", "attitude", "suspicious"), "Mira Saltwind’s attitude is already Suspicious."),
    ("a quest's status already", ("quest", "q-bell", "status", "Active"), "The status of The drowned bell is already Active."),
    ("not one of the words", ("npc", "npc-mira", "attitude", "Peckish"), "Attitude has to be one of these: Friendly, Helpful, Indifferent, Suspicious, Hostile, Enemy, Romantic, Unknown."),
    ("in the notes already", ("npc", "npc-pell", "notes", "Owes Ysolde money."), "Pell the Fence’s notes already say that."),
    ("a tie there already", ("npc", "npc-mira", "relation:parent", "npc:npc-kit"), "That’s already recorded."),
    ("a member already", ("org", "org-watch", "relation:member", "npc:npc-brin"), "That’s already recorded."),
    ("something it could do", ("npc", "npc-mira", "attitude", "Hostile"), ""),
    ("no such field", ("npc", "npc-mira", "gold", "1000"), ""),
]


def why(b):
    pg, errors = load(b)
    run = "c => PendingChanges.whyNot(c)"
    for name, (t, i, f, v), want in WHY:
        got = pg.evaluate(run, P(t, i, f, v))
        check(f"why: {name}", got == want, got)
    hid = pg.evaluate("""() => { const names = [], add = (list, type) => (list || []).filter(x => x.secret).forEach(x => names.push([type, x.id, x.name || x.title]));
      add(state.npcs, 'npc'); add(state.locations, 'location'); add(state.quests, 'quest'); add(state.orgs, 'org');
      return names.map(([type, id, name]) => ({ name, itself: PendingChanges.whyNot({ type, id, field: 'notes', value: 'x' }), place: PendingChanges.whyNot({ type: 'npc', id: 'npc-pell', field: 'location', value: name }),
        made: PendingChanges.whyNot({ type: 'npc', id: 'new', fields: { name } }) })); }""")
    check("why: a secret place reads the same as one that isn't there, and no secret entry is spoken of",
          len(hid) >= 3 and all(h["itself"] == "" and h["place"] == PLACE and h["made"] == "" for h in hid), hid)
    check("why: no script errors", not errors, errors)


MOVE = "Pell the Fence has moved to %s."
WHERE = "() => ({ at: state.npcs.find(n => n.id === 'npc-pell').location, places: state.locations.filter(l => !l.secret).map(l => l.name), undo: UndoHistory.stack[0]?.label || UndoHistory.stack[0]?.action || '', log: JSON.stringify(state.log?.[0] || {}) })"


def place(b):
    pg, errors = load(b)
    adds = lambda n: f"{n} isn’t in the Codex yet. This adds it too."
    go = lambda q, name, **k: ask(pg, q, MOVE % name, [P("npc", "npc-pell", "location", name, "")], U("npc:npc-pell"), **k)
    before = pg.evaluate(WHERE)
    r = go("Pell moved to Atlantis ", "Atlantis")
    check("place: the card says it isn't there yet, and one button does both", len(r["cards"]) == 1 and r["cards"][0]["adds"] == adds("Atlantis") and r["cards"][0]["go"] == "Make both changes" and pg.evaluate(WHERE) == before, r)
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => !!document.querySelector('#askSheet .ak-sent')", timeout=5000)
    r, now = pg.evaluate(CARDS), pg.evaluate(WHERE)
    check("place: made: Atlantis has an entry, Pell is there, and the log says both", now["at"] == "Atlantis" and now["places"] == before["places"] + ["Atlantis"] and "Atlantis added" in now["log"] and "Location The Brass Lantern → Atlantis" in now["log"], now)
    check("place: the card offers to open it, and no longer says it isn't there", r["cards"][0]["open"] == "Open Atlantis" and r["cards"][0]["adds"] == "" and r["note"] == "", r)
    pg.click("#askSheet .ak-open")
    pg.wait_for_timeout(300)
    check("place: and it opens", re.search(r"Atlantis[\s\S]*NPCs here\s+1", pg.inner_text("#modal")) is not None, pg.inner_text("#modal")[:200])
    pg.evaluate("() => Modal.close()")
    pg.evaluate("async () => { await UndoHistory.undo(); }")
    pg.wait_for_timeout(300)
    now = pg.evaluate(WHERE)
    check("place: one Undo takes both back", now["at"] == before["at"] and now["places"] == before["places"], now)
    # What it is called: as typed, with capitals; never the model's own idea of it.
    pg.evaluate("() => AskBox.again()")
    for q, said, want in [("pell moved to the sunken city", "The Sunken City", "The Sunken City"), ("Pell moved to the Isle of Bones", "Isle of Bones", "Isle of Bones"), ("Pell’s at Widow’s Drop now", "Widow's Drop", "Widow’s Drop"),
                          ("Pell moved to saltmere", "Saltmere", None), ("Pell is on the Patient Gull now", "Patient Gull", None), ("Pell is on the Patient Gull now", "the Patient Gull", None)]:
        r = go(q + " ", said)
        c = (r["cards"] or [{}])[0]
        if want:
            check(f"place: {q!r} adds {want!r}", c.get("now") == want and c.get("adds") == adds(want), r)
        else:
            check(f"place: {q!r}: {said} is there already, so nothing is added", c.get("now") in ("Saltmere", "The Patient Gull", "Patient Gull") and c.get("adds") == "", r)
    for q, said in [("Pell moved to a cave", "a cave"), ("Pell went somewhere else", "somewhere else"), ("Pell joined the Harbour Watch", "Harbour Watch"), ("Pell has moved house", "Marrowgate")]:
        r = go(q + " ", said)
        check(f"place: {q!r} adds nothing", r["cards"] == [] and r["answer"] == PLACE, r)
    r = ask(pg, "The drowned bell is at Atlantis now ", "The quest is now at Atlantis.", [P("quest", "q-bell", "location", "Atlantis")], U("quest:q-bell"))
    check("place: a quest can be somewhere new too", [(c["now"], c["adds"]) for c in r["cards"]] == [("Atlantis", adds("Atlantis"))], r)
    # Two people going to the same new place: the second card stops saying it adds it.
    r = ask(pg, "Pell and Brin moved to Atlantis ", "Pell and Brin have moved to Atlantis.", [P("npc", "npc-pell", "location", "Atlantis"), P("npc", "npc-brin", "location", "Atlantis")])
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => !!document.querySelector('#askSheet .ak-sent')", timeout=5000)
    second = pg.evaluate(CARDS)["cards"][1]
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => document.querySelectorAll('#askSheet .ak-sent').length === 2", timeout=5000)
    now = pg.evaluate(WHERE)
    check("place: two to the same new place: it is added once", second["adds"] == "" and second["go"] == "Make the change" and now["places"].count("Atlantis") == 1
          and pg.evaluate("() => state.npcs.find(n => n.id === 'npc-brin').location") == "Atlantis", [second, now])
    # A new person somewhere new: their editor, with the place in it; saving adds both.
    pg.evaluate("() => { state.locations = state.locations.filter(l => l.name !== 'Atlantis'); Utils.invalidateDerivedCaches(); AskBox.again(); }")
    r = ask(pg, "Add a person called Zed Marl, a diver in Atlantis ", "Zed Marl has been added.", [{"type": "npc", "id": "new", "field": "new", "value": "Zed Marl", "fields": {"name": "Zed Marl", "job": "Diver", "location": "Atlantis"}}])
    check("place: a new person somewhere new: the card says so", len(r["cards"]) == 1 and r["cards"][0]["adds"] == "Atlantis isn’t in the Codex yet. Saving adds it too.", r)
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => document.getElementById('nLocation')?.value === 'Atlantis'", timeout=5000)
    no = pg.evaluate(WHERE)["places"].count("Atlantis")
    pg.evaluate("() => Actions.saveNpc('')")
    pg.wait_for_function("() => state.npcs.some(n => n.name === 'Zed Marl')", timeout=5000)
    check("place: nothing is added until it is saved, then both are", no == 0 and pg.evaluate(WHERE)["places"].count("Atlantis") == 1, no)
    check("place: no script errors", not errors, errors)
    pg.context.close()

    # A secret place. The model is only ever sent "someone"; a player sees what they'd see for a place that isn't there.
    hide = "() => { state.locations.push({ id: 'loc-hidden', name: 'Hollow Reef', secret: true, visible: false, secretKnownBy: [], secretCreatedBy: 'alex', notes: '', kind: '', region: '', summary: '', gallery: [] }); Utils.invalidateDerivedCaches(); }"
    html = "n => { const s = document.getElementById('askSheet').cloneNode(true); s.querySelectorAll('.ak-log, [data-log]').forEach(e => e.remove()); return s.innerHTML.replaceAll(n, 'X').replaceAll(encodeURIComponent(n), 'X'); }"
    pg, errors = load(b)
    pg.evaluate(hide)
    ask(pg, "Pell moved to Marrow Reef ", MOVE % "Marrow Reef", [P("npc", "npc-pell", "location", "Marrow Reef", "Pell moved to Marrow Reef.")], U("npc:npc-pell"))
    plain = pg.evaluate(html, "Marrow Reef")
    for name, props in [("the model offers it", [P("npc", "npc-pell", "location", "someone", "Pell moved to someone.")]), ("the model offers nothing", []), ("in capitals", [P("npc", "npc-pell", "location", "Someone", "Pell has moved to someone.")])]:
        r = ask(pg, "Pell moved to Hollow Reef ", MOVE % "someone", props, U("npc:npc-pell"))
        check(f"place: a secret one, to a player: the same as one that isn't there ({name})", pg.evaluate(html, "Hollow Reef") == plain and "someone" not in pg.evaluate("() => document.getElementById('askSheet').textContent"), r)
    ask(pg, "Pell moved to Marrow Reef ", MOVE % "Marrow Reef", [P("npc", "npc-pell", "location", "Marrow Reef", "")], U("npc:npc-pell"))
    ask(pg, "Pell moved to Hollow Reef ", MOVE % "someone", [P("npc", "npc-pell", "location", "someone", "")], U("npc:npc-pell"))
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => !!document.querySelector('#askSheet .ak-open')", timeout=5000)
    pg.evaluate("() => App.openLocationByName('Hollow Reef')")
    pg.wait_for_timeout(300)
    r = pg.evaluate("() => ({ at: state.npcs.find(n => n.id === 'npc-pell').location, hid: state.locations.find(l => l.id === 'loc-hidden').secret, same: Utils.locationRecordFor('Hollow Reef').id !== 'loc-hidden', n: state.locations.filter(l => l.name === 'Hollow Reef').length })")
    check("place: and adding it leaves the secret one alone, and opens their own", r == {"at": "Hollow Reef", "hid": True, "same": True, "n": 2}, r)
    check("place: no script errors, player", not errors, errors)
    pg.context.close()
    pg, errors = load(b, who="Alex")
    pg.evaluate(hide)
    r = ask(pg, "Pell moved to Hollow Reef ", MOVE % "someone", [P("npc", "npc-pell", "location", "someone", "")], U("npc:npc-pell"))
    check("place: to the DM, who can see it: it says so, and doesn't offer a second one", r["cards"] == [] and r["answer"] == "Hollow Reef is a secret entry, and the Ask box leaves those alone. Make that change on the entry itself.", r)
    check("place: no script errors, DM", not errors, errors)


def log(b):
    pg, errors = load(b)
    r = ask(pg, "Mira trusts us now ", "Mira's attitude towards the party has changed from Suspicious to Friendly.",
            [P("npc", "npc-mira", "attitude", "Friendly", "The question states that Mira trusts the party now.")], U("npc:npc-mira"))
    check("log 4: Mira trusts us: the card, and nothing said twice or said to be done", r["answer"] is None and r["from"] == 0 and r["note"] == YET
          and len(r["cards"]) == 1 and [r["cards"][0][k] for k in ("old", "now", "why")] == ["Suspicious", "Friendly", ""], r)
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => !!document.querySelector('#askSheet .ak-sent')", timeout=5000)
    done = pg.evaluate(CARDS)
    check("log 4: made: it says so on the card, and no longer that nothing changed", done["note"] == "" and "Changed, like any edit, with Undo." in done["cards"][0]["text"]
          and pg.evaluate("() => state.npcs.find(n => n.id === 'npc-mira').attitude") == "Friendly", done)
    r = ask(pg, "Old Tam is dead, we found his body ", "Old Tam is now listed as Dead.", [P("npc", "npc-tam", "status", "Dead", "Old Tam's body was found.")], U("npc:npc-tam"))
    check("log 5: Old Tam: Missing → Dead", r["answer"] is None and [(c["old"], c["now"], c["why"]) for c in r["cards"]] == [("Missing", "Dead", "")], r)
    pg.click("#askSheet .ak-change .ak-quiet")
    left = pg.evaluate(CARDS)
    check("log 5: Leave it: no card, and nothing changed", left["cards"] == [] and left["answer"] is None and left["note"] == NOTHING, left)
    r = ask(pg, "Kit has moved into the Tidehouse ", "Kit Saltwind has moved into the Tidehouse.", [P("npc", "npc-kit", "location", "The Tidehouse", "Kit has moved into the Tidehouse.")], U("npc:npc-kit", "location:loc-tidehouse"))
    check("log 6: Kit: Saltmere → The Tidehouse", r["answer"] is None and r["from"] == 0 and [(c["old"], c["now"], c["why"]) for c in r["cards"]] == [("Saltmere", "The Tidehouse", "")], r)
    r = ask(pg, "Add to Pell's notes that he sold us a map of Cinder Cove ", "Pell's notes now include that he sold us a map of Cinder Cove.",
            [P("npc", "npc-pell", "notes", HAS + " Sold us a map of Cinder Cove.", "Alex asked to add this note about Pell.")], U("npc:npc-pell"))
    check("log 7: Pell: only the new line is added", r["answer"] is None and [(c["add"], c["why"]) for c in r["cards"]] == [("Sold us a map of Cinder Cove.", "")], r)
    pg.click("#askSheet .ak-send")
    pg.wait_for_function("() => !!document.querySelector('#askSheet .ak-sent')", timeout=5000)
    got = pg.evaluate("() => state.npcs.find(n => n.id === 'npc-pell').notes")
    check("log 7: and his notes have each thing once", got.split() == (HAS + " Sold us a map of Cinder Cove.").split(), got)
    extra = [P("ship", "ship-gull", "relation:crew", "npc:npc-tamsin", "Tamsin Reed is a smuggler and could be part of Brin's crew.")]
    r = ask(pg, "Brin has turned smuggler ", "Brin Saltwind has turned smuggler.", [P("npc", "npc-brin", "job", "Smuggler", "Brin has turned smuggler."), *extra],
            U("npc:npc-brin", "ship:ship-gull", "quest:q-debts", "npc:npc-tam", "npc:npc-nell", "npc:npc-tamsin", "org:org-redtide"))
    check("log 8: Brin: Fisher → Smuggler, no list of what it read, and no tie between two people nobody mentioned",
          r["answer"] is None and r["from"] == 0 and [(c["old"], c["now"], c["why"]) for c in r["cards"]] == [("Fisher", "Smuggler", "")], r)
    # 9: bridge 2.8.4 sends it on as her attitude; an older one drops it, and the box says so.
    said = "Mira Saltwind is now furious with the party."
    r = ask(pg, "Make Mira furious with us ", said, [P("npc", "npc-mira", "attitude", "Hostile", "The question asks to make Mira furious with the party.")], U("npc:npc-mira"))
    check("log 9: Make Mira furious: Friendly → Hostile", r["answer"] is None and [(c["old"], c["now"], c["why"]) for c in r["cards"]] == [("Friendly", "Hostile", "")], r)
    r = ask(pg, "Make Mira furious with us ", said, used=U("npc:npc-mira"), dropped=[P("npc", "npc-mira", "feels:Hostile", "player")])
    check("log 9: with an older bridge: no card, and it doesn't say she is", r["cards"] == [] and (r["answer"] or "").startswith("The Ask box couldn’t turn that into a change.") and r["note"] == NOTHING, r)
    r = ask(pg, "Make Mira furious with us ", said, used=U("npc:npc-mira"))
    check("log 9: nor when the model offered nothing at all", (r["answer"] or "").startswith("The Ask box couldn’t turn that into a change."), r)
    r = ask(pg, "Make Mira furious with us ", said, [P("npc", "npc-mira", "feels:Hostile", "player:cal", "They asked."), P("npc", "npc-mira", "feels:Hostile", "player:dee", "They asked.")])
    check("log 9: a feeling about a player nobody named is about us: one card, her attitude", [(c["what"], c["old"], c["now"]) for c in r["cards"]] == [("Mira Saltwind · Attitude", "Friendly", "Hostile")], r)
    r = ask(pg, "Mira is furious with Sorrel ", "Mira is now furious with Sorrel.", [P("npc", "npc-mira", "feels:Hostile", "player:cal", "They asked.")])
    check("log 9: about one of us who was named, it stays between the two", len(r["cards"]) == 1 and "Attitude" not in r["cards"][0]["what"] and "Sorrel" in r["cards"][0]["text"], r)
    r = ask(pg, "Pell moved to Atlantis ", "Pell the Fence has moved to Atlantis.", [P("npc", "npc-pell", "location", "Atlantis", "Pell moved to Atlantis.")], U("npc:npc-pell"))
    check("log 10: Atlantis: one card that adds it and moves Pell", r["answer"] is None and r["note"] == YET and [(c["old"], c["now"], c["adds"]) for c in r["cards"]] == [("The Brass Lantern", "Atlantis", "Atlantis isn’t in the Codex yet. This adds it too.")], r)
    r = ask(pg, "Pell moved away ", "Pell the Fence has moved away.", [P("npc", "npc-pell", "location", "Atlantis", "")], U("npc:npc-pell"))
    check("log 10: a place nobody typed is never offered: it says why not", r["cards"] == [] and r["answer"] == PLACE and r["note"] == NOTHING and r["from"] == 0, r)
    r = ask(pg, "Delete Pell ", "Pell the Fence has been deleted.")
    check("what it can't do: Delete Pell", r["cards"] == [] and (r["answer"] or "").startswith("The Ask box can’t delete anything.") and r["note"] == NOTHING, r)
    r = ask(pg, "Make the party famous ", "The party is now famous.", dropped=[P("player", "bea", "fame", "famous")])
    check("what it can't do: Make the party famous", r["cards"] == [] and (r["answer"] or "").startswith("The Ask box couldn’t"), r)
    # Questions keep their answers, whatever comes with them.
    r = ask(pg, "Who sails on the Patient Gull? ", "Brin Saltwind, Kit Saltwind and Juniper Fenn.", used=U("ship:ship-gull", "npc:npc-mira"))
    check("a question keeps its answer, and what it read", r["answer"] == "Brin Saltwind, Kit Saltwind and Juniper Fenn." and r["from"] == 2 and r["note"] == "Answers can be wrong. Tap an entry to check it. " + NOTHING, r)
    r = ask(pg, "open quests in Saltmere ", "The drowned bell and The customs audit are open in Saltmere.", used=U("quest:q-bell"), dropped=[P("npc", "npc-mira", "feels:Hostile", "player")])
    check("so does one written without a question mark, when the model also offers something", r["answer"] == "The drowned bell and The customs audit are open in Saltmere.", r)
    r = ask(pg, "Is Mira hostile to us now? ", "Mira is now friendly.", [P("npc", "npc-mira", "attitude", "Hostile", "Mira blames the party for the barge.")], U("npc:npc-mira"))
    check("and a question with a card keeps both, with a reason that says something", r["answer"] == "Mira is now friendly." and [c["why"] for c in r["cards"]] == ["Mira blames the party for the barge."], r)
    # What Copy for Claude shows: the reply as it came, and what the box said instead.
    shown = pg.evaluate("() => AskLog.items().map(x => [x.shownInstead ?? null, x.reply.answer])")
    check("the log keeps the reply, and what was shown instead", [PLACE, "Pell the Fence has moved away."] in shown and any(s and "the cards say it" in s for s, _ in shown) and shown[-1][0] is None, str(shown)[:300])
    check("log: no script errors", not errors, errors)


def look(b):
    for width in (360, 390, 1280):
        pg, errors = load(b, width=width)
        cases = [("change", "Kit has moved into the Tidehouse ", "Kit Saltwind has moved into the Tidehouse.", [P("npc", "npc-kit", "location", "The Tidehouse", "Kit has moved into the Tidehouse.")]),
                 ("atlantis", "Pell moved to Atlantis ", "Pell the Fence has moved to Atlantis.", [P("npc", "npc-pell", "location", "Atlantis", "Pell moved to Atlantis.")]),
                 ("added", "Pell moved to Atlantis ", "Pell the Fence has moved to Atlantis.", [P("npc", "npc-pell", "location", "Atlantis", "Pell moved to Atlantis.")]),
                 ("long", "Pell moved to the Lighthouse of the Drowned Admirals ", "Pell the Fence has moved.", [P("npc", "npc-pell", "location", "Lighthouse of the Drowned Admirals", "")]),
                 ("cannot", "Pell moved to a cave ", "Pell the Fence has moved to a cave.", [P("npc", "npc-pell", "location", "a cave", "")])]
        for name, q, answer, props in cases:
            ask(pg, q, answer, props)
            if name == "added":
                pg.click("#askSheet .ak-send")
                pg.wait_for_function("() => !!document.querySelector('#askSheet .ak-open')", timeout=5000)
                pg.evaluate("() => document.querySelector('#toast')?.classList.remove('show')")
            pg.wait_for_timeout(120)
            m = pg.evaluate("""() => { const s = document.getElementById('askSheet'), box = s.getBoundingClientRect(); const kids = [...s.querySelector('.ak-inner').children].filter(e => e.getBoundingClientRect().height > 0).map(e => [e.className, e.getBoundingClientRect()]);
              return { over: s.scrollWidth - s.clientWidth, empty: s.querySelectorAll('.ak-answer:empty, .ak-note:empty').length, gaps: kids.slice(1).map((k, i) => Math.round(k[1].top - kids[i][1].bottom)), out: kids.filter(k => k[1].right > box.right + .5).length, order: kids.map(k => k[0]) }; }""")
            check(f"look: {name} {width}: nothing empty, wider than the box, or touching", m["over"] <= 0 and m["empty"] == 0 and m["out"] == 0 and min(m["gaps"]) >= 6, m)
            if SHOTS:
                pg.screenshot(path=f"{SHOTS}/v4814-{name}-{width}.png")
        check(f"look: no script errors {width}", not errors, errors)
        pg.context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name in PARTS:
            {"words": words, "notes": notes, "why": why, "place": place, "log": log, "look": look}[name](b)
        b.close()
    print("\n" + (f"{len(FAILS)} FAILED" if FAILS else "all passed"))
    sys.exit(1 if FAILS else 0)
