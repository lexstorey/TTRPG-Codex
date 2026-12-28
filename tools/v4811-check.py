"""web-v48.11: a plain answer to the question asked, and whole lists in a long campaign.

  words   the model's own marks (**bold**, # headings, - bullets) never reach the screen
  lists   more people than twenty entries can hold: every name that fits is sent as one line,
          only when the question asks for it, and never a secret one
  love    a Romantic attitude says who it is about
  box     the whole way round with a fake bridge that writes the way it did on Alex's phone

    python3 tools/v4811-check.py [words|lists|love|box]

The campaign is the made-up one in tools/fixtures/ask-test-campaign.json, made longer here.
Local only."""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
DATA = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "ask-test-campaign.json")))["data"]
PARTS = sys.argv[1:] or ["words", "lists", "love", "box"]
FAILS = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if not ok else ""), flush=True)
    if not ok:
        FAILS.append(name)


def load(b, width=390, height=844, before=None):
    ctx = b.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    if before:
        before(pg)
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskWords !== 'undefined' && typeof AskBox !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("d => Actions.restoreBackupData(d)", DATA)
    pg.wait_for_timeout(500)
    pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); App.selectPlayer('Bea'); }")
    return pg, errors


# A long campaign: 30 more dead (12 of them in Saltmere, one of them secret), 25 alive in Cinder
# Cove, 11 sunk ships.
LONG = """() => { const base = state.npcs.find(n => n.id === 'npc-harlan'); const person = (id, name, o) => ({ ...JSON.parse(JSON.stringify(base)), id, name, aliases: [], notes: 'Seen on the docks. '.repeat(12), ...o });
  for (let i = 0; i < 30; i++) state.npcs.push(person('dead' + i, 'Departed ' + String.fromCharCode(65 + i % 26) + (i > 25 ? 'x' : '') + 'le', { status: 'Dead', attitude: 'Unknown', location: i < 12 ? 'Saltmere' : 'Gull Rock', secret: i === 3, secretKnownBy: i === 3 ? ['bea'] : [] }));
  for (let i = 0; i < 25; i++) state.npcs.push(person('cove' + i, 'Cover ' + String.fromCharCode(65 + i) + 'le', { status: 'Alive', attitude: i < 10 ? 'Hostile' : 'Indifferent', location: 'Cinder Cove' }));
  const ship = state.ships[0];
  for (let i = 0; i < 11; i++) state.ships.push({ ...JSON.parse(JSON.stringify(ship)), id: 'sunk' + i, name: 'Lost ' + String.fromCharCode(65 + i) + 'le', status: 'Sunk', aliases: [] });
  Utils.invalidateDerivedCaches && Utils.invalidateDerivedCaches(); }"""


def lists_of(entries):
    return {e["name"]: e["names"].split("; ") for e in entries if e["type"] == "list"}


def words(b):
    pg, errors = load(b)
    for raw, want in [
        ("**Connections: **\n- **Mira Saltwind:** the harbourmaster.\n* Old Tam is missing.", "Connections:\n• Mira Saltwind: the harbourmaster.\n• Old Tam is missing."),
        ("## Quests\n\nThe `drowned bell` is *open*.", "Quests\n\nThe drowned bell is open."),
        ("__Mira__ said it was _hers_.", "Mira said it was _hers_."),
        ("It costs 2 * 3 * 4 gold, or 5*6.", "It costs 2 * 3 * 4 gold, or 5*6."),
        ("Mira is Brin's sister - older by a year.", "Mira is Brin's sister - older by a year."),
        ("Quest #3 is done.", "Quest #3 is done."),
        ("1. Mira\n2. Brin", "1. Mira\n2. Brin"),
    ]:
        got = pg.evaluate("t => AskWords.tidy(t, AskContext.safeView())", raw)
        check(f"words: {raw[:34]!r}", got == want, got)
        check(f"words: {raw[:34]!r}, twice is the same as once", pg.evaluate("t => AskWords.tidy(t, AskContext.safeView())", got) == got)
    p = pg.evaluate("() => AskWords.proposal({ type: 'npc', id: 'npc-tam', field: 'notes', value: '**last seen** near gull rock.', why: '*you* asked.' }, AskContext.safeView())")
    check("words: nor a suggested note's", p["value"] == "Last seen near Gull Rock." and p["why"] == "You asked.", p)
    names = pg.evaluate("() => AskWords.tidy('departed ale and rook ashby have died.', [{ type: 'list', id: 'people-status', name: 'Every person whose Status is Dead', names: 'Departed Ale; Rook Ashby (dead)' }])")
    check("words: names from a list get their capitals", names == "Departed Ale and Rook Ashby have died.", names)
    check("words: no script errors", not errors, errors)


def lists(b):
    pg, errors = load(b)
    ask = lambda q, linked=[], room=17000: pg.evaluate("([q, l, r]) => { const g = AskContext.gather(q, l); return AskContext.fit(AskBox._changeableOnce ? AskBox._changeableOnce(g.entries) : g.entries, r); }", [q, linked, room])
    short = [ask(q) for q in ("Who has died?", "Who are our enemies?", "What did we fail to do?")]
    # v48.12: a short campaign gets them too; the model couldn't pick two quests out of eight.
    check("lists: a short campaign has them too", [list(lists_of(e).values()) for e in short] == [[["Harlan Moss", "Rook Ashby"]], [["Captain Ysolde Vane"]], [["Escort the salt barge"]]], [lists_of(e) for e in short])
    pg.evaluate(LONG)
    want = pg.evaluate("() => AskContext.safeView().filter(e => ['npc', 'pc', 'player'].includes(e.type) && (e.Status || e.Outcome) === 'Dead').map(e => e.name)")
    for room in (17000, 8600):
        got = ask("Who has died?", room=room)
        ls = lists_of(got)
        check(f"lists: every one of the dead by name, in {room} characters", len(want) == 31 and list(ls) == ["Every person whose Status is Dead"] and ls["Every person whose Status is Dead"] == want, ls)
        check(f"lists: and how many, still at most 20 entries, today last ({room})", len(got) <= 20 and got[-1]["type"] == "today" and got[-2]["How many"] == "31", (len(got), got[-2]))
        check(f"lists: it fits ({room})", pg.evaluate("e => AskContext.size(e)", got) <= room)
    text = json.dumps([ask(q, l) for q, l in [("Who has died?", []), ("Who died at Saltmere?", [{"type": "location", "id": "loc-saltmere"}]), ("Who is at Saltmere?", [{"type": "location", "id": "loc-saltmere"}])]])
    secret = pg.evaluate("() => state.npcs.find(n => n.id === 'dead3').name")
    check("lists: a secret one is in none, even for the player who knows", secret not in text and "Grey Widow" not in text, secret)
    salt = [{"type": "location", "id": "loc-saltmere"}]
    ls = lists_of(ask("Who died at Saltmere?", salt))
    dead = ls.get("Every person whose Status is Dead and whose Location is Saltmere", [])
    check("lists: the dead at a place are that place's", len(dead) == 12 and "Harlan Moss" in dead and "Rook Ashby" not in dead, ls)
    cove = [{"type": "location", "id": "loc-cinder"}]
    ls = lists_of(ask("Who is at Cinder Cove?", cove))
    here = pg.evaluate("() => AskContext.safeView().filter(e => e.type === 'npc' && e.Location === 'Cinder Cove').map(e => e.name)")
    check("lists: everyone at a place", list(ls) == ["Every person whose Location is Cinder Cove"] and list(ls.values())[0] == here and len(here) == 28, ls)
    ls = lists_of(ask("Who is at Saltmere?", salt))
    check("lists: and who of them is dead", "Harlan Moss (dead)" in list(ls.values())[0] and "Mira Saltwind" in list(ls.values())[0], ls)
    ls = lists_of(ask("Who hates us at Cinder Cove?", cove))
    check("lists: enemies at a place", len(ls.get("Every person whose Attitude is Hostile and whose Location is Cinder Cove", [])) == 11, ls)
    ls = lists_of(ask("Which ships have been sunk?"))
    check("lists: ships, when it asks for ships", list(ls) == ["Every ship whose Status is Sunk"] and len(ls["Every ship whose Status is Sunk"]) == 11, ls)
    for q, l in [("Who hates Mira?", [{"type": "npc", "id": "npc-mira"}]), ("What does Wren carry?", [{"type": "player", "id": "bea"}])]:
        ls = lists_of(ask(q, l))
        check(f"lists: none for {q!r}", not ls, list(ls))
    got = ask("Who hates Mira?", [{"type": "npc", "id": "npc-mira"}])
    check("lists: and nobody only because they are hostile to the party", not any(e["name"].startswith("Cover") and "why" in e for e in got), [e["name"] for e in got])
    check("lists: no script errors", not errors, errors)


def love(b):
    pg, errors = load(b)
    pg.evaluate("""() => { const n = id => state.npcs.find(x => x.id === id);
      Object.assign(n('npc-nell'), { attitude: 'Romantic', romanticWith: 'Cal' }); Object.assign(n('npc-corvin'), { attitude: 'Romantic', romanticWith: 'Nobody Known' });
      Object.assign(n('npc-widow'), { attitude: 'Romantic', romanticWith: 'Bea' }); Utils.invalidateDerivedCaches && Utils.invalidateDerivedCaches(); }""")
    v = pg.evaluate("() => Object.fromEntries(AskContext.safeView().filter(e => e.type === 'npc').map(e => [e.name, e.Attitude]))")
    check("love: a Romantic attitude says who with, by character", v["Nell Brightwater"] == "Romantic, with Sorrel Quill", v["Nell Brightwater"])
    check("love: and only Romantic when that isn't anyone", v["Corvin Ashe"] == "Romantic", v["Corvin Ashe"])
    check("love: every other attitude is as it was", v["Mira Saltwind"] == "Suspicious", v["Mira Saltwind"])
    got = pg.evaluate("() => AskContext.gather('Who is romantically involved with someone?', []).entries")
    check("love: a romance word finds them", {"Nell Brightwater", "Corvin Ashe"} <= {e["name"] for e in got if e.get("why") == "matches the question"}, [e["name"] for e in got])
    got = json.dumps([got, pg.evaluate("() => AskContext.gather('Who loves Wren?', [{ type: 'player', id: 'bea' }]).entries")])
    check("love: a secret person's stays secret", "Grey Widow" not in got and "with Wren" not in got, got[:200])
    pg.evaluate("() => { for (let i = 0; i < 9; i++) state.npcs.push({ ...JSON.parse(JSON.stringify(state.npcs.find(n => n.id === 'npc-nell'))), id: 'nell' + i, name: 'Admirer ' + i }); }")
    ls = lists_of(pg.evaluate("() => AskContext.gather('Who is in a romance?', []).entries"))
    check("love: a long list says who with too", "Admirer 3 (with Sorrel Quill)" in ls.get("Every person whose Attitude is Romantic", []), ls)
    check("love: no script errors", not errors, errors)


ESSAY = ("sorrel quill's connections are quite extensive. here are some key points based on the provided data:\n\n**Connections: **\n"
         "- **Mira Saltwind:** harbourmaster of saltmere.\n- **Old Tam:** missing.\n\n### Quests\n\n* **The drowned bell:** open.")


def box(b):
    for width in (390, 1280):
        fake = {"bodies": [], "answer": ESSAY, "used": [{"type": "npc", "id": "npc-mira"}, {"type": "list", "id": "people-status"}]}

        def handle(route):
            h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json"}
            if route.request.method == "OPTIONS":
                return route.fulfill(status=204, headers=h)
            if route.request.url.endswith("/health"):
                return route.fulfill(status=200, headers=h, body=json.dumps({"ok": True, "model": "qwen2.5:14b", "busy": False, "asking": "", "usual": 5, "ollama": "ready", "version": "2.8.1", "room": 17000}))
            fake["bodies"].append(json.loads(route.request.post_data))
            route.fulfill(status=200, headers=h, body=json.dumps({"answer": fake["answer"], "used": fake["used"], "proposals": [], "debug": {"version": "2.8.1", "raw": "{}", "model_ms": 1, "dropped": []}}))

        def before(pg):
            pg.route("https://bridge.test/**", handle)
            pg.add_init_script("localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 'made-up-secret' }))")
        pg, errors = load(b, width, 844 if width < 900 else 800, before)
        pg.evaluate(LONG)
        pg.evaluate("() => { devMode = true; return AskBridge.health(); }")
        pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=8000)

        def ask(q):
            pg.evaluate("() => AskBox.show()")
            pg.click("#askQ")
            pg.keyboard.type(q)
            pg.click("#askGo")
            pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
            # v48.12: names are tiles, which inner_text puts on lines of their own.
            return pg.evaluate("() => [...document.querySelectorAll('#askSheet .ak-answer p')].map(p => { const c = p.cloneNode(true); c.querySelectorAll('.ak-face').forEach(f => f.remove()); c.querySelectorAll('br').forEach(b => b.replaceWith('\\n')); return c.textContent; }).join('\\n\\n')"), pg.inner_text("#askSheet")
        said, whole = ask("Who has died? ")
        check(f"box: no marks on the screen {width}", "*" not in said and "#" not in said and "• Mira Saltwind: harbourmaster of Saltmere." in said, said)
        check(f"box: the list was sent, and isn't shown as an entry {width}", any(e["type"] == "list" for e in fake["bodies"][-1]["entries"])
              and "Every person" not in whole and "Read from" not in whole and "Tap an entry to check it" in whole, whole)
        log = pg.evaluate("() => AskLog.items().slice(-1)[0]")
        check(f"box: the log keeps the reply as it came {width}", log["reply"]["answer"] == ESSAY, log["reply"])
        if SHOTS:
            pg.screenshot(path=f"{SHOTS}/v4811-{width}.png")
        fake.update(used=[], answer="I don't know.")
        pg.evaluate("() => AskBox.again()")
        said, whole = ask("What is the tide doing? ")
        check(f"box: with no entry shown it doesn't say to tap one {width}", "Answers can be wrong." in whole and "Tap an entry" not in whole, whole)
        check(f"box: no script errors {width}", not errors, errors)


with sync_playwright() as p:
    b = p.chromium.launch()
    for name in PARTS:
        {"words": words, "lists": lists, "love": love, "box": box}[name](b)
    b.close()
print("\n" + (f"{len(FAILS)} FAILED" if FAILS else "all passed"))
sys.exit(1 if FAILS else 0)
