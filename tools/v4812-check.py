"""web-v48.12: names as tiles in the Ask box's answers, and lists worked out by the app.

  lists   the question the model got wrong ("open quests in Saltmere", Alex's log, 2026-12-28) and
          others like it: the app works out which entries fit, and leaves out the ones that mislead
  items   an item is found by its owner's name as well as their id
  names   which words in an answer become tiles, and which never do
  box     the answer, the question and the wait, with a fake bridge, at 360, 390 and 1280

    python3 tools/v4812-check.py [lists|items|names|box]

The campaign is the made-up one in tools/fixtures/ask-test-campaign.json. Local only."""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
DATA = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "ask-test-campaign.json")))["data"]
PARTS = sys.argv[1:] or ["lists", "items", "names", "box"]
FAILS = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if not ok else ""), flush=True)
    if not ok:
        FAILS.append(name)


def load(b, width=390, height=844, before=None):
    ctx = b.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce", device_scale_factor=2 if SHOTS else 1)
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


L = lambda i: [{"type": "location", "id": i}]
N = lambda *ids: [{"type": "npc", "id": i} for i in ids]
SALT, COVE, INN, SALTWORKS = L("loc-saltmere"), L("loc-cinder"), L("loc-lantern"), L("loc-saltworks")
Q = "Every quest whose Status is "
P = "Every person whose "
# The question, what is linked in it, and the lists that must go with it (None: none at all).
ASKED = [
    ("Which quests are still open in Saltmere?", SALT, {Q + "Active and whose Location is Saltmere": "The drowned bell; The customs audit"}),
    ("Which quests are still open?", [], {Q + "Active or Lead": "The drowned bell; The smuggler's ledger; Find Old Tam; Kit's lost charm; The customs audit; Mend the lighthouse lens"}),
    ("What is still open?", [], {Q + "Active or Lead": "The drowned bell; The smuggler's ledger; Find Old Tam; Kit's lost charm; The customs audit; Mend the lighthouse lens"}),
    ("Which quests have we finished?", [], {Q + "Completed": "Old debts"}),
    ("Which quests haven't we finished?", [], {Q + "Active or Lead": "The drowned bell; The smuggler's ledger; Find Old Tam; Kit's lost charm; The customs audit; Mend the lighthouse lens"}),
    ("What quests do we still have to finish in Saltmere?", SALT, {Q + "Active and whose Location is Saltmere": "The drowned bell; The customs audit"}),
    ("What did we fail to do?", [], {Q + "Failed": "Escort the salt barge"}),
    ("Which quests failed in Saltmere?", SALT, {Q + "Failed and whose Location is Saltmere": "none"}),
    ("Which quests are in Saltmere?", SALT, {"Every quest whose Location is Saltmere": "The drowned bell (active); Old debts (completed); The customs audit (active)"}),
    ("Who has died?", [], {P + "Status is Dead": "Harlan Moss; Rook Ashby"}),
    ("Who is missing?", [], {P + "Status is Missing": "Old Tam"}),
    ("Who is missing in Cinder Cove?", COVE, {P + "Status is Missing and whose Location is Cinder Cove": "none"}),
    ("Who are our enemies?", [], {P + "Attitude is Hostile": "Captain Ysolde Vane"}),
    ("Who is in Cinder Cove?", COVE, {P + "Location is Cinder Cove": "Captain Ysolde Vane; Corvin Ashe; Tamsin Reed"}),
    ("Who do we know at the Brass Lantern?", INN, {P + "Location is The Brass Lantern": "Pell the Fence; Nell Brightwater"}),
    ("Which ships dock in Saltmere?", SALT, {"Every ship whose Home port is Saltmere": "The Patient Gull (active)"}),
    ("Who runs the Brass Lantern?", INN, None),
    ("Who killed the kraken?", [], None),
    ("What is the drowned bell?", [{"type": "quest", "id": "q-bell"}], None),
    ("Who hates Mira?", N("npc-mira"), None),
    ("Where are the Saltworks?", SALTWORKS, None),
    ("When is the spring tide?", [], None),
]


def lists(b):
    pg, errors = load(b)
    ask = lambda q, linked: pg.evaluate("([q, l]) => AskContext.gather(q, l).entries", [q, linked])
    for q, linked, want in ASKED:
        got = {e["name"]: e["names"] for e in ask(q, linked) if e["type"] == "list"}
        check(f"lists: {q}", got == (want or {}), got)
    got = ask("Which quests are still open in Saltmere?", SALT)
    check("lists: no other quest goes with it, only the two that fit", [e["name"] for e in got if e["type"] == "quest"] == ["The drowned bell", "The customs audit"], [e["name"] for e in got])
    check("lists: the list and today come last, straight before the question", [e["type"] for e in got[-2:]] == ["list", "today"], [e["type"] for e in got])
    got = ask("Who is missing?", [])
    check("lists: people who don't fit may still help, so they stay", {"Kit Saltwind", "Brin Saltwind"} & {e["name"] for e in got} or len(got) < 6, [e["name"] for e in got])
    got = ask("Is Mirabel related to Mira?", N("npc-mirabel", "npc-mira"))
    tie = [e for e in got if e["id"] == "between"]
    check("lists: two people with nothing between them, said outright", len(tie) == 1 and tie[0]["name"] == "Ties between Mirabel Crane and Mira Saltwind" and "none recorded" in tie[0]["names"], tie)
    for a, c, why in [("npc-mira", "npc-ysolde", "rivals"), ("npc-mira", "npc-brin", "a mention in the notes"), ("npc-kit", "npc-tam", "a connection")]:
        got = ask("Are they related?", N(a, c))
        check(f"lists: not when there is something: {why}", not any(e["id"] == "between" for e in got))
    got = ask("Sorrel and Kit are friends now", [{"type": "player", "id": "alex"}, *N("npc-kit")]) + ask("Mirabel and Mira are friends now", N("npc-mirabel", "npc-mira")) + ask("The drowned bell quest is finished", [{"type": "quest", "id": "q-bell"}])
    check("lists: news is not a question, so nothing talks the model out of a suggestion", not any(e["type"] == "list" for e in got), [e["name"] for e in got if e["type"] == "list"])
    # A tie only the DM sees gives no sign of itself: it reads as none, for the DM too.
    got = pg.evaluate("""() => { const was = state.ties.slice(); state.ties.push({ id: 'tie:npc:npc-mira|npc:npc-mirabel|dm', a: { type: 'npc', id: 'npc-mira' }, b: { type: 'npc', id: 'npc-mirabel' }, tags: { rival: '=' }, feel: {}, line: 'Hidden.', secret: true, day: 1, by: 'alex', at: '2026-01-01' });
      const l = [{ type: 'npc', id: 'npc-mira' }, { type: 'npc', id: 'npc-mirabel' }]; const out = AskContext.gather('Is Mirabel related to Mira?', l).entries; state.ties = was; return JSON.stringify(out); }""")
    check("lists: a hidden tie reads as none", "none recorded" in got and "Hidden." not in got)
    all_text = json.dumps([ask(q, l) for q, l, _ in ASKED])
    check("lists: nothing secret in any of them", not any(w in all_text for w in ("Grey Widow", "cantor", "Drowned Choir")), "")
    check("lists: no script errors", not errors, errors)


def items(b):
    pg, errors = load(b)
    r = pg.evaluate("""() => { const out = {}; const it = state.playerItems[0]; const was = it.owner; const wren = () => { const g = AskContext.gather('What does Wren carry?', [{ type: 'player', id: 'bea' }]).entries;
        return [g[0].Carries, (g.find(e => e.type === 'playerItem' && e.id === String(it.id)) || {})['Held by']]; };
      for (const o of ['bea', 'Bea', 'bea ', 'Wren Halloway']) { it.owner = o; out[o] = wren(); } it.owner = 'Party'; out.party = wren(); it.owner = 'Alex'; out.dm = wren(); it.owner = was; out.name = it.name; return out; }""")
    for k in ("bea", "Bea", "bea ", "Wren Halloway"):
        check(f"items: owner written {k!r}", r[k][0] and r["name"] in r[k][0] and r[k][1] == "Wren Halloway", r)
    check("items: one the party or the DM holds isn't hers", r["name"] not in (r["party"][0] or "") and r["name"] not in (r["dm"][0] or ""), r)
    check("items: no script errors", not errors, errors)


NAMES = [   # the answer, and the tiles in it
    ("Sorrel Quill is romantically involved with Mirabel Crane.", ["Sorrel Quill", "Mirabel Crane"]),
    ("The customs audit and mend the lighthouse lens are still open in Saltmere.", ["The customs audit", "Mend the lighthouse lens", "Saltmere"]),
    ("Mira Saltwind is the harbourmaster. Mira grew up with Brin, and Mira's child is Kit.", ["Mira Saltwind", "Brin", "Kit"]),
    ("The Saltwind family is large.", []),
    ("The gull flew over the bell, and old debts were paid.", ["Old debts"]),
    ("Ysolde wants the drowned bell.", ["Ysolde", "The drowned bell"]),
    ("The stone is covered in moss.", []),
    ("I don't know.", []),
    ("", []),
]


def names(b):
    pg, errors = load(b)
    read = pg.evaluate("() => AskContext.safeView()")
    for text, want in NAMES:
        got = pg.evaluate("([t, e]) => AskBox.named(t, e).map(m => m.typed)", [text, read])
        check(f"names: {text[:52]!r}", got == want, got)
    r = pg.evaluate("""e => { const t = n => AskBox.named(n, e).map(m => m.typed), n = (x, l) => AskBox.named(x, l).map(m => m.typed);
      return { secret: t("The Grey Widow and the Drowned Choir's cantor were there."), dm: t('Alex said so.'), unread: n('They saw Harlan Moss. harlan was cold.', []), low: n('they saw harlan moss.', []),
        list: n('Harlan Moss and Rook have died.', [{ type: 'list', id: 'people-status', names: 'Harlan Moss (dead); Rook Ashby' }]) }; }""", read)
    check("names: never a secret, nor the DM's own row", r["secret"] == [] and r["dm"] == [], r)
    check("names: an entry it didn't read only when spelled in full", r["unread"] == ["Harlan Moss"] and r["low"] == [], r)
    check("names: one it read in a list counts as read", r["list"] == ["Harlan Moss", "Rook"], r)
    r = pg.evaluate("() => ['What does Kit do?', 'What does Tam’s boat look like?', 'What does Bea carry?', 'a kit of tools', 'Can Ken go?', 'Who is Tim?'].map(q => AskBox._spot(q).map(s => s.entry))")
    check("names: a three-letter name is spotted as you type, with its capital and spelled right", r == [["Kit Saltwind"], ["Old Tam"], ["Wren Halloway"], [], [], []], r)
    q = pg.evaluate("""() => { const n = state.npcs.find(x => x.id === 'npc-nell'); const was = n.name; n.name = 'Nell “Nettles” Brightwater, the Bold'; Utils.invalidateDerivedCaches && Utils.invalidateDerivedCaches(); AskBox.fresh();
      const e = [{ type: 'npc', id: 'npc-nell', name: n.name }]; const out = ['Nell "Nettles" Brightwater, the Bold, is here.', 'Nell Brightwater is here.'].map(t => AskBox.named(t, e).map(m => [m.typed, t.slice(m.start, m.end)])); n.name = was; AskBox.fresh(); return out; }""")
    check("names: nicknames and titles, with straight or curly quotes", q[0] == [["Nell “Nettles” Brightwater, the Bold", 'Nell "Nettles" Brightwater, the Bold']] and q[1] == [["Nell Brightwater", "Nell Brightwater"]], q)
    html = pg.evaluate("() => AskBox.answerHtml('One <b> Mira Saltwind.\\n\\nTwo & Brin Saltwind\\nThree.', AskBox.named('One <b> Mira Saltwind.\\n\\nTwo & Brin Saltwind\\nThree.', AskContext.safeView()))")
    check("names: paragraphs, line breaks and escaping", html.count("<p") == 2 and "One &lt;b&gt; <button" in html and "Two &amp; <button" in html and "</button><br>Three." in html and html.count("<button") == 2, html)
    check("names: no script errors", not errors, errors)


def box(b):
    for width in (360, 390, 1280):
        fake = {"answer": "sorrel quill is romantically involved with mirabel crane.", "used": [{"type": "npc", "id": "npc-mirabel"}], "wait": False}
        held = []

        def reply(route):
            h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json"}
            route.fulfill(status=200, headers=h, body=json.dumps({"answer": fake["answer"], "used": fake["used"], "proposals": []}))

        def handle(route):
            h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json"}
            if route.request.method == "OPTIONS":
                return route.fulfill(status=204, headers=h)
            if route.request.url.endswith("/health"):
                return route.fulfill(status=200, headers=h, body=json.dumps({"ok": True, "model": "qwen2.5:14b", "busy": False, "asking": "", "usual": 4, "ollama": "ready", "version": "2.8.2", "room": 9600}))
            held.append(route) if fake["wait"] else reply(route)

        def before(pg):
            pg.route("https://bridge.test/**", handle)
            pg.add_init_script("localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 'made-up-secret' }))")
        pg, errors = load(b, width, 844 if width < 900 else 800, before)
        pg.evaluate("() => AskBridge.health()")
        pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=8000)

        def ask(q):
            pg.evaluate("() => { AskBox.show(); if (AskBox.view() === 'answer') AskBox.again(); }")
            pg.click("#askQ")
            pg.keyboard.type(q)
            pg.click("#askGo")
        fake["wait"] = True
        ask("  Who is Sorrel in love with? ")
        pg.wait_for_function("() => AskBox.view() === 'asking'", timeout=8000)
        text = pg.inner_text("#askSheet")
        check(f"box: while it reads, the name you typed keeps its tile, once {width}", pg.locator("#askSheet .ak-asked .ak-tag").count() == 1 and pg.locator("#askSheet .ak-asked .ak-chip").count() == 0, text)
        check(f"box: and it says how long it usually takes {width}", "Usually about 4 seconds." in text, text)
        for r in held:
            reply(r)
        fake["wait"] = False
        pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
        tiles = pg.eval_on_selector_all("#askSheet .ak-answer button.ak-tag", "els => els.map(e => e.innerText.trim())")
        check(f"box: the people in the answer are tiles {width}", tiles == ["Sorrel Quill", "Mirabel Crane"], tiles)
        check(f"box: so is the one in the question {width}", pg.eval_on_selector_all("#askSheet .ak-asked .ak-tag", "els => els.map(e => e.innerText.trim())") == ["Sorrel"])
        text = pg.inner_text("#askSheet")
        check(f"box: Read from doesn't say them again {width}", "Read from" not in text and "Tap an entry to check it" in text, text)
        line = """() => { const mid = r => r.bottom; const p = document.querySelector('#askSheet .ak-answer p'); const words = [...p.childNodes].find(n => n.nodeType === 3 && n.data.includes('romantically'));
          const at = (n, i) => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); return mid(r.getBoundingClientRect()); };
          return at(words, 2) - at(p.querySelector('.ak-tag-text').firstChild, 0); }"""
        off = [pg.evaluate(line)]
        pg.evaluate("() => { const f = document.querySelector('#askSheet .ak-answer .ak-face'); const i = document.createElement('img'); i.className = 'ak-face'; i.src = 'favicon-32x32.png'; i.width = i.height = 20; f.replaceWith(i); }")
        pg.wait_for_timeout(150)
        off.append(pg.evaluate(line))
        check(f"box: a tile's words sit on the sentence's own line, with a letter or a photo {width}", all(abs(o) < 0.6 for o in off), off)
        if SHOTS:
            pg.screenshot(path=f"{SHOTS}/v4812-{width}.png")
        m = pg.evaluate("""() => { const s = document.querySelector('#askSheet'); const box = s.getBoundingClientRect(); const t = [...s.querySelectorAll('.ak-tag')].map(e => e.getBoundingClientRect());
          return { over: s.scrollWidth - s.clientWidth, out: t.filter(r => r.left < box.left || r.right > box.right + 0.5).length, tall: Math.max(...t.map(r => r.height)), weight: getComputedStyle(s.querySelector('.ak-answer .ak-tag')).fontWeight }; }""")
        check(f"box: tiles stay inside the box, the height of a line, in the body weight {width}", m["over"] <= 0 and m["out"] == 0 and m["tall"] <= 34 and m["weight"] == "400", m)
        pg.click("#askSheet .ak-answer .ak-tag:has-text('Mirabel Crane')")
        pg.wait_for_function("() => document.querySelector('#modalBackdrop')?.classList.contains('active')", timeout=5000)
        check(f"box: a tap opens the entry {width}", "Mirabel Crane" in pg.inner_text("#modal"))
        pg.evaluate("() => Modal.close()")
        # An entry it read but didn't name is still listed; a long list drops the faces.
        fake.update(answer="Harlan Moss drowned.", used=[{"type": "npc", "id": "npc-harlan"}, {"type": "npc", "id": "npc-mira"}])
        ask("What happened to the bell-ringer? ")
        pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
        check(f"box: one it read but didn't name is still under Read from {width}", pg.eval_on_selector_all("#askSheet .ak-src", "els => els.map(e => e.innerText.trim())") == ["Mira Saltwind"])
        everyone = pg.evaluate("() => AskContext.safeView().filter(e => ['npc', 'pc', 'player', 'location'].includes(e.type)).map(e => e.name)")
        fake.update(answer="They are " + ", ".join(everyone) + ".", used=[])
        ask("Who is everyone? ")
        pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
        n, faces = pg.locator("#askSheet .ak-answer .ak-tag").count(), pg.locator("#askSheet .ak-answer .ak-face").count()
        check(f"box: a long list of names is tiles without faces {width}", n == len(everyone) > 12 and faces == 0, (n, len(everyone), faces))
        if SHOTS:
            pg.screenshot(path=f"{SHOTS}/v4812-long-{width}.png")
        check(f"box: no script errors {width}", not errors, errors)


with sync_playwright() as p:
    b = p.chromium.launch()
    for name in PARTS:
        {"lists": lists, "items": items, "names": names, "box": box}[name](b)
    b.close()
print("\n" + (f"{len(FAILS)} FAILED" if FAILS else "all passed"))
sys.exit(1 if FAILS else 0)
