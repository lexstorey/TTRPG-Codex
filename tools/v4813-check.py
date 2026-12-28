"""web-v48.13: the Ask box says who holds which part, and who "us" and "me" are.

  parts    a ship's captain, crew and passengers, an organisation's leader and members, a god's
           followers and a quest's people reach the model under those words ("Who sails on the
           Patient Gull?" had left out the passenger, Alex's log, 2026-12-28)
  lists    who is aboard, in or following, worked out by the app, and only when that is the question
  us       "which of us does Brin know?", and what "me" means for whoever asks
  secrets  nobody secret is read into any part, whoever is asking
  room     what is sent is about as long as it was
  phones   nothing in the app's files that an older iPhone can't read

    python3 tools/v4813-check.py [parts|lists|us|secrets|room|phones]

The campaign is the made-up one in tools/fixtures/ask-test-campaign.json. Local only."""
import json, os, re, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
DATA = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "ask-test-campaign.json")))["data"]
PARTS = sys.argv[1:] or ["parts", "lists", "us", "secrets", "room", "phones"]
FAILS = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if not ok else ""), flush=True)
    if not ok:
        FAILS.append(name)


def load(b, who="Bea"):
    pg = b.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskWords !== 'undefined' && typeof AskBox !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("d => Actions.restoreBackupData(d)", DATA)
    pg.wait_for_timeout(400)
    play(pg, who)
    return pg, errors


def play(pg, who):
    pg.evaluate("w => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); App.selectPlayer(w); }", who)


def ask(pg, q, *linked):
    return pg.evaluate("([q, l]) => AskContext.gather(q, l).entries", [q, [{"type": t, "id": i} for t, i in linked]])


def one(entries, key):
    return next((e for e in entries if f"{e['type']}:{e['id']}" == key), {})


def lists_of(entries):
    return {e["name"]: e["names"] for e in entries if e["type"] == "list"}


GULL, WAGER = ("ship", "ship-gull"), ("ship", "ship-wager")
WATCH, TIDE, MOTHER = ("org", "org-watch"), ("org", "org-redtide"), ("god", "god-tide")
BRIN, YSOLDE, MIRABEL = ("npc", "npc-brin"), ("npc", "npc-ysolde"), ("npc", "npc-mirabel")


def parts(b):
    pg, errors = load(b)
    pick = lambda e, *keys: {k: e.get(k) for k in keys if e.get(k)}
    got = one(ask(pg, "Tell me about the Patient Gull", GULL), "ship:ship-gull")
    check("parts: a ship has its captain, crew and passengers", pick(got, "Captain", "Crew", "Passengers") == {"Captain": "Brin Saltwind", "Crew": "Kit Saltwind", "Passengers": "Juniper Fenn"}, got)
    check("parts: and doesn't say them again, or its home port, as connections", not got.get("connections"), got.get("connections"))
    got = one(ask(pg, "Tell me about the Harbour Watch", WATCH), "org:org-watch")
    check("parts: an organisation has its leader and members, the dead marked", pick(got, "Leader", "Members") == {"Leader": "Mira Saltwind", "Members": "Harlan Moss (dead), Brin Saltwind, Sorrel Quill"}, got)
    got = one(ask(pg, "Tell me about the Red Tide", TIDE), "org:org-redtide")
    check("parts: and its ships", got.get("Ships") == "The Gull's Wager", got)
    got = one(ask(pg, "Tell me about the Tide Mother", MOTHER), "god:god-tide")
    check("parts: a god has followers", got.get("Followers") == "Mira Saltwind, Father Oswin, Wren Halloway", got)
    got = one(ask(pg, "Tell me about Brin", BRIN), "npc:npc-brin")
    conns = got.get("connections", [])
    check("parts: a person's own links say what each one is", {"Harbour Watch (member)", "The Patient Gull (captain)", "Old debts (gave it)", "Mira Saltwind (same surname)"} <= set(conns), conns)
    got = one(ask(pg, "Tell me about the drowned bell", ("quest", "q-bell")), "quest:q-bell")
    check("parts: a quest is not connected to everyone who lives in its town", got.get("connections") == ["A water-stained letter (linked)"], got.get("connections"))
    check("parts: nor to someone its notes already name", "Ysolde" in got.get("notes", ""), got)
    got = one(ask(pg, "Tell me about Saltmere", ("location", "loc-saltmere")), "location:loc-saltmere")
    check("parts: a place still has who and what is there", {"Mira Saltwind (here)", "The drowned bell (quest here)", "The Patient Gull (based here)", "Harbour Watch (based here)"} <= set(got.get("connections", [])), got.get("connections"))
    # A quest's own people, and someone who only lives on the ship.
    pg.evaluate("""() => { const q = state.quests.find(x => x.id === 'q-bell'), rel = (kind, type, id) => ({ id: 'rel-' + kind, kind, target: { type, id } });
      q.codexRelations = [rel('participant', 'player', 'bea'), rel('opponent', 'npc', 'npc-ysolde'), rel('contact', 'npc', 'npc-pell')];
      state.npcs.push({ id: 'npc-tib', name: 'Tib Marrin', location: 'The Patient Gull', status: 'Alive' });
      for (let i = 0; i < 30; i++) { state.npcs.push({ id: 'hand' + i, name: 'Hand Number ' + String.fromCharCode(65 + i % 26) + i }); state.orgs.find(o => o.id === 'org-redtide').memberNpcIds.push('hand' + i); }
      Utils.invalidateDerivedCaches?.(); }""")
    got = one(ask(pg, "Tell me about the drowned bell", ("quest", "q-bell")), "quest:q-bell")
    check("parts: who is taking part, against it, and its contacts", pick(got, "Taking part", "Against it", "Contacts") == {"Taking part": "Wren Halloway", "Against it": "Captain Ysolde Vane", "Contacts": "Pell the Fence"}, got)
    got = one(ask(pg, "Tell me about the Patient Gull", GULL), "ship:ship-gull")
    check("parts: someone who lives aboard, without a post", got.get("Aboard") == "Tib Marrin", got)
    near = one(ask(pg, "Tell me about the Gull's Wager", WAGER), "org:org-redtide")
    check("parts: a long list is cut short on an entry nobody asked about, and says so", near.get("Members", "").endswith(", and 20 more") and near["Members"].count(",") == 12, near.get("Members"))
    full = one(ask(pg, "Tell me about the Red Tide", TIDE), "org:org-redtide")
    check("parts: and whole on the one asked about", "more" not in full.get("Members", "more") and full["Members"].count(",") == 31, full.get("Members"))
    said = pg.evaluate("""es => AskWords.tidy('kit saltwind and juniper fenn sail with brin saltwind. harlan moss is dead.', es)""", [
        {"type": "ship", "id": "s", "name": "The Patient Gull", "Captain": "Brin Saltwind", "Crew": "Kit Saltwind", "Passengers": "Juniper Fenn"},
        {"type": "org", "id": "o", "name": "Harbour Watch", "Members": "Harlan Moss (dead), and 3 more"}])
    check("parts: an answer gets their capitals back from there", said == "Kit Saltwind and Juniper Fenn sail with Brin Saltwind. Harlan Moss is dead.", said)
    check("parts: no script errors", not errors, errors[:2])


ABOARD = {"Everyone who is aboard The Patient Gull": "Brin Saltwind (captain); Kit Saltwind (crew); Juniper Fenn (passenger)"}
IN_WATCH = {"Everyone who is in Harbour Watch": "Mira Saltwind (leader); Harlan Moss (dead); Brin Saltwind; Sorrel Quill"}
ASKED = [
    ("Who sails on the Patient Gull?", [GULL], ABOARD),
    ("Who is on the Patient Gull?", [GULL], ABOARD),
    ("Who's aboard the Patient Gull?", [GULL], ABOARD),
    ("Who are the crew of the Patient Gull?", [GULL], ABOARD),
    ("Who is in the Harbour Watch?", [WATCH], IN_WATCH),
    ("Which people are members of the Harbour Watch?", [WATCH], IN_WATCH),
    ("Who works for the Red Tide?", [TIDE], {"Everyone who is in The Red Tide Company": "Captain Ysolde Vane (leader); Corvin Ashe; Tamsin Reed"}),
    ("Who follows the Tide Mother?", [MOTHER], {"Everyone who follows The Tide Mother": "Mira Saltwind; Father Oswin; Wren Halloway"}),
    ("Who in the Harbour Watch has died?", [WATCH], {"Every person whose Status is Dead and who is in Harbour Watch": "Harlan Moss"}),
    ("Who has died aboard the Patient Gull?", [GULL], {"Every person whose Status is Dead and who is aboard The Patient Gull": "none"}),
    # one person, or not about the people in it at all
    ("Who captains the Patient Gull?", [GULL], {}),
    ("Who leads the Harbour Watch?", [WATCH], {}),
    ("Who runs the Red Tide?", [TIDE], {}),
    ("Who attacked the Patient Gull?", [GULL], {}),
    ("Who sank the Gull's Wager?", [WAGER], {}),
    ("Where is the Patient Gull?", [GULL], {}),
    ("Is Brin on the Patient Gull?", [GULL, BRIN], {}),
    ("Tell me about the Harbour Watch", [WATCH], {}),
    ("Corvin joined the Harbour Watch", [("npc", "npc-corvin"), WATCH], {}),
]


def lists(b):
    pg, errors = load(b)
    for q, linked, want in ASKED:
        got = lists_of(ask(pg, q, *linked))
        check(f"lists: {q}", got == want, got)
    check("lists: no script errors", not errors, errors[:2])


def us(b):
    pg, errors = load(b)
    PARTY = "Wren Halloway, Sorrel Quill, Juniper Fenn"
    today = lambda es: {k: v for k, v in one(es, "today:today").items() if k in ("We, us, the party", "I, me, my")}
    got = ask(pg, "Which of us does Brin know?", BRIN)
    check("us: the ones with a tie to the person named", lists_of(got) == {"Everyone in the party with a tie to Brin Saltwind": "Wren Halloway"}, lists_of(got))
    check("us: and who us is", today(got) == {"We, us, the party": PARTY}, today(got))
    got = ask(pg, "Which of us has met Kit?", ("npc", "npc-kit"))
    check("us: nobody is said outright", lists_of(got) == {"Everyone in the party with a tie to Kit Saltwind": "none recorded"}, lists_of(got))
    for q, linked in [("Which of us does Ysolde hate?", YSOLDE), ("How does Ysolde feel about us?", YSOLDE), ("What do we know about Brin?", BRIN)]:
        got = ask(pg, q, linked)
        check(f"us: named, without a list that would mislead: {q}", today(got) == {"We, us, the party": PARTY} and not lists_of(got), (today(got), lists_of(got)))
    for q in ("Tell us about Brin", "Tell me about Brin", "Who runs the Brass Lantern?", "Give me the news"):
        check(f"us: nobody asked who that is: {q}", today(ask(pg, q)) == {}, today(ask(pg, q)))
    for q in ("Mira trusts us now", "Make Mira furious with us"):
        got = ask(pg, q, ("npc", "npc-mira"))
        check(f"us: a change to how someone feels about the party doesn't name its people: {q}", today(got) == {} and not lists_of(got), (today(got), lists_of(got)))
    may = pg.evaluate("() => PendingChanges.changeable('npc').attitude")
    check("us: and the field says whose feeling it is", may.startswith("how they feel about us, the party: one of Friendly"), may)
    boxed = pg.evaluate("""async qs => { const sent = []; const was = AskBridge.ask; AskBridge.ask = async p => { sent.push(p.entries.filter(e => e.why === 'linked').map(e => e.name)); return { answer: 'x', used: [], proposals: [] }; };
      AskBridge.status = () => 'ready'; AskBridge.configured = () => true; AskBridge.health = () => {}; AskBox.show();
      for (const q of qs) { document.getElementById('askQ').textContent = q; AskBox.edit({}); await AskBox.ask(); AskBox.again(); } AskBox.close?.(); return sent; }""", ["Brin has turned smuggler", "Where is the ledger?", "Where is the smuggler's ledger?", "What did Kit lose?"])
    check("us: a word for whose thing it is isn't the thing", boxed == [["Brin Saltwind"], ["The smuggler's ledger"], ["The smuggler's ledger"], ["Kit Saltwind"]], boxed)
    got = ask(pg, "What do I carry?")
    check("us: me is whoever is asking, and their entry goes too", today(got) == {"I, me, my": "Wren Halloway"} and one(got, "player:bea").get("Carries") == "Lantern of warding", got)
    got = ask(pg, "Does Mirabel like me?", MIRABEL)
    check("us: nothing between me and someone is said outright", lists_of(got) == {"Ties between Mirabel Crane and Wren Halloway": "none recorded, so the Codex does not say"}, lists_of(got))
    play(pg, "Cal")
    got = ask(pg, "Does Mirabel like me?", MIRABEL)
    check("us: and something is left to the ties", not lists_of(got) and today(got) == {"I, me, my": "Sorrel Quill"}, (lists_of(got), today(got)))
    play(pg, "Alex")
    got = ask(pg, "What do I carry?")
    check("us: the DM is nobody in the story", pg.evaluate("() => App.isDM()") and today(got) == {} and not any(e["type"] == "player" and e.get("why") == "the person asking" for e in got), today(got))
    check("us: no script errors", not errors, errors[:2])


def secrets(b):
    pg, errors = load(b)
    # A secret person in every part there is, and Bea told about them.
    pg.evaluate("""() => { state.npcs.push({ id: 'npc-hush', name: 'Quillon Hush', status: 'Alive', location: 'The Patient Gull', secret: true, visible: false, secretKnownBy: ['bea'], secretCreatedBy: 'alex' });
      const rel = kind => ({ id: 'sec-' + kind, kind, target: { type: 'npc', id: 'npc-hush' } });
      const by = (list, id) => state[list].find(x => x.id === id);
      by('ships', 'ship-gull').codexRelations.push(rel('crew'), rel('passenger')); by('ships', 'ship-gull').commodoreNpcId = 'npc-hush'; by('ships', 'ship-wager').captainNpcId = 'npc-hush';
      by('orgs', 'org-watch').memberNpcIds.push('npc-hush'); by('orgs', 'org-redtide').leaderNpcId = 'npc-hush';
      by('gods', 'god-tide').followerNpcIds.push('npc-hush');
      by('quests', 'q-bell').codexRelations = ['participant', 'opponent', 'contact'].map(rel); Utils.invalidateDerivedCaches?.(); }""")
    for who in ("Bea", "Cal", "Alex"):
        play(pg, who)
        text = json.dumps([ask(pg, "Who sails on the Patient Gull?", GULL), ask(pg, "Who is in the Harbour Watch?", WATCH), ask(pg, "Who captains the Gull's Wager?", WAGER),
                           ask(pg, "Who works for the Red Tide?", TIDE), ask(pg, "Who follows the Tide Mother?", MOTHER), ask(pg, "Who is taking part in the drowned bell?", ("quest", "q-bell")),
                           pg.evaluate("() => AskContext.safeView()")])
        check(f"secrets: a secret person holds no part, for {who}", "Hush" not in text and "someone" not in json.dumps([x for x in json.loads(text)[0] if x["type"] == "list"]), [i for i in range(len(text)) if text.startswith("Hush", i)][:3])
        check(f"secrets: nor does the secret choir, or who sings in it, for {who}", "Choir" not in text and "Beneath the lighthouse" not in text, "")
        check(f"secrets: the open ones are still there, for {who}", "Brin Saltwind (captain); Kit Saltwind (crew); Juniper Fenn (passenger)" in text and '"How many": "3"' in text, "")
    check("secrets: no script errors", not errors, errors[:2])


# What each question's entries came to with v48.12, measured there, in characters as the bridge counts them.
BEFORE = [("Who sails on the Patient Gull?", [GULL], 5662), ("Who is in the Harbour Watch?", [WATCH], 6212), ("Which quests are still open in Saltmere?", [("location", "loc-saltmere")], 6897),
          ("Who are Kit's parents?", [("npc", "npc-kit")], 8719), ("Tell me about Mira", [("npc", "npc-mira")], 6638), ("What is Tamsin to Ysolde?", [("npc", "npc-tamsin"), YSOLDE], 5876)]


def phones(b):
    # Safari before iOS 16.4 can't read a look back in a pattern, and drops the whole file: no Ask box.
    root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "js")
    bad = [f for f in sorted(os.listdir(root)) if f.endswith(".js") and re.search(r"\(\?<[!=]", open(os.path.join(root, f), encoding="utf-8").read())]
    check("phones: no pattern an older iPhone can't read", not bad, bad)


def room(b):
    pg, errors = load(b, "Alex")
    for q, linked, was in BEFORE:
        n = pg.evaluate("([q, l]) => AskContext.size(AskContext.gather(q, l).entries)", [q, [{"type": t, "id": i} for t, i in linked]])
        check(f"room: no more than 3% longer than before: {q}", n < was * 1.03, (n, was))
    took = pg.evaluate("""() => { for (let i = 0; i < 400; i++) state.npcs.push({ id: 'bulk' + i, name: 'Sailor ' + i, job: 'Sailor', location: i % 2 ? 'The Patient Gull' : 'Saltmere', status: 'Alive', notes: 'A sailor.' });
      for (let i = 0; i < 60; i++) state.ships.push({ id: 'bs' + i, name: 'Vessel ' + i, status: 'Active', codexRelations: [{ id: 'r' + i, kind: 'crew', target: { type: 'npc', id: 'bulk' + i } }] });
      Utils.invalidateDerivedCaches?.(); return Math.min(...[1, 2, 3].map(() => { const t = performance.now(); AskContext.safeView(); return performance.now() - t; })); }""")
    check("room: reading everyone in a big campaign takes no time you would notice", took < 400, took)
    check("room: no script errors", not errors, errors[:2])


with sync_playwright() as p:
    browser = p.chromium.launch()
    for part in PARTS:
        {"parts": parts, "lists": lists, "us": us, "secrets": secrets, "room": room, "phones": phones}[part](browser)
    browser.close()

print("\nall passed" if not FAILS else f"\n{len(FAILS)} failed")
sys.exit(1 if FAILS else 0)
