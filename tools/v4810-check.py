"""web-v48.10: capitals in what the Ask box says, and nothing cut off what the model reads.

  words   140's AskWords on answers as the model really wrote them (Alex's log, 2026-12-28), and
          on ones it must leave alone
  sent    what is sent for the seven questions of group 1: the list of what may change once, the
          open quests in Saltmere straight after it, and never more than the bridge can read
  box     the whole way round with a fake bridge: the answer, a suggested change and the log

    python3 tools/v4810-check.py [words|sent|box]

The campaign is the made-up one in tools/fixtures/ask-test-campaign.json. Local only."""
import json, os, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA = json.load(open(os.path.join(HERE, "fixtures", "ask-test-campaign.json")))["data"]
PARTS = sys.argv[1:] or ["words", "sent", "box"]
FAILS = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if not ok else ""), flush=True)
    if not ok:
        FAILS.append(name)


# What the model wrote, the entries behind it, and how it should read.
ANSWERS = [
    ("old tam is missing and not seen since the light went out. his last known location is gull rock.", ["n:Old Tam"],
     "Old Tam is missing and not seen since the light went out. His last known location is Gull Rock."),
    ("the spring tide event is on campaign day 18, which is 9 Sarenith, 4712 ar at 9 in the evening.", ["e:spring tide"],
     "The spring tide event is on campaign day 18, which is 9 Sarenith, 4712 AR at 9 in the evening."),
    ("wren carries the lantern of warding.", ["p:Wren"], "Wren carries the lantern of warding."),
    ("harlan moss and rook ashby have died.", ["n:Harlan Moss", "pc:Rook Ashby"], "Harlan Moss and Rook Ashby have died."),
    ("you failed to escort the salt barge to its destination, which was taken by the Red Tide on day 7.", ["q:Escort the salt barge"],
     "You failed to escort the salt barge to its destination, which was taken by the Red Tide on day 7."),
    ("the open quests in saltmere are the drowned bell and the customs audit.", ["l:Saltmere", "q:The drowned bell", "q:The customs audit"],
     "The open quests in Saltmere are the drowned bell and the customs audit."),
    ("you still have to find old tam and mend the lighthouse lens on gull rock.", ["q:Find Old Tam", "q:Mend the lighthouse lens"],
     "You still have to find Old Tam and mend the lighthouse lens on Gull Rock."),
    ("nell keeps the brass lantern; the red tide company wants it.", ["n:Nell Brightwater", "l:The Brass Lantern", "o:Red Tide"],
     "Nell keeps the Brass Lantern; the Red Tide Company wants it."),
    ("captain vane is hostile. mira’s rival is ysolde, and i don’t know why.", ["n:Captain Ysolde Vane", "n:Mira Saltwind"],
     "Captain Vane is hostile. Mira’s rival is Ysolde, and I don’t know why."),
    ("two people have died:\n- harlan moss\n- rook ashby", ["n:Harlan Moss", "pc:Rook Ashby"], "Two people have died:\n• Harlan Moss\n• Rook Ashby"),
    # Already right, or not a name: left alone.
    ("Nell Brightwater runs the Brass Lantern.", ["n:Nell Brightwater", "l:The Brass Lantern"], "Nell Brightwater runs the Brass Lantern."),
    ("The stone is covered in moss.", ["n:Harlan Moss"], "The stone is covered in moss."),
    ("the stone is covered in the moss, e.g. on its north side.", ["n:Harlan Moss"], "The stone is covered in the moss, e.g. on its north side."),
    ("The tide was at 9 p.m. on the day they left… and nobody saw it.", ["e:spring tide"], "The tide was at 9 p.m. on the day they left… and nobody saw it."),
    ("I don't know.", ["n:Old Tam"], "I don't know."),
    ("", ["n:Old Tam"], ""),
]
FIND = """keys => { const T = { n: 'npc', q: 'quest', l: 'location', p: 'player', pc: 'pc', e: 'event', o: 'org' };
  return keys.map(k => { const [t, name] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1).toLowerCase()];
    return AskContext.safeView().find(e => e.type === T[t] && (e.name + ' ' + (e.Character || '')).toLowerCase().includes(name)); }); }"""


def page(b, width=390, height=844):
    ctx = b.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    return pg, errors


def load(pg):
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskWords !== 'undefined' && typeof AskBox !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("d => Actions.restoreBackupData(d)", DATA)
    pg.wait_for_timeout(500)
    pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); App.selectPlayer('Alex'); }")


def words(b):
    pg, errors = page(b)
    load(pg)
    for text, keys, want in ANSWERS:
        entries = pg.evaluate(FIND, keys)
        if not all(entries):
            check(f"words: the entries are there for {text[:40]!r}", False, keys)
            continue
        got = pg.evaluate("([t, e]) => AskWords.tidy(t, e)", [text, entries])
        check(f"words: {want[:58]!r}", got == want, got)
    # Only raises, never lowers; twice is the same as once; no entries is fine.
    r = pg.evaluate("""list => { const all = AskContext.safeView(); let lowered = 0, twice = 0, longer = 0;
      const texts = list.concat(all.map(e => e.notes || '').filter(Boolean));
      for (const t of texts) { const a = AskWords.tidy(t, all); if (a.length !== t.length) longer++;
        for (let i = 0; i < t.length; i++) if (a[i] !== t[i] && a[i] !== t[i].toUpperCase() && a[i] !== '•') lowered++;
        if (AskWords.tidy(a, all) !== a) twice++; }
      return { n: texts.length, lowered, twice, longer, none: AskWords.tidy('mira left. then tam did.', []), odd: AskWords.tidy(null, null) }; }""", [a[0] for a in ANSWERS])
    check("words: letters are only ever raised, the length never changes, and twice is the same as once",
          r["n"] > 20 and r["lowered"] == 0 and r["longer"] == 0 and r["twice"] == 0, r)
    check("words: with no entries it still starts its sentences with a capital", r["none"] == "Mira left. Then tam did." and r["odd"] == "", r)
    # The notes people wrote are properly written: nothing inside them moves.
    moved = pg.evaluate("""() => { const all = AskContext.safeView(); return all.filter(e => e.notes && !/…$/.test(e.notes)).map(e => [e.notes, AskWords.tidy(e.notes, all)]).filter(([a, z]) => a !== z); }""")
    check("words: notes people wrote come back as they were", moved == [], moved[:3])
    p = pg.evaluate("""() => { const all = AskContext.safeView();
      return [AskWords.proposal({ type: 'npc', id: 'npc-mira', field: 'notes', value: 'found a boat on gull rock.', why: 'you said so.' }, all),
              AskWords.proposal({ type: 'npc', id: 'npc-mira', field: 'relation:rival', value: 'npc:npc-ysolde', line: 'mira wants ysolde gone.', why: 'x' }, all),
              AskWords.proposal({ type: 'npc', id: 'new', field: 'new', value: 'kessa of the reeds', fields: { name: 'kessa of the reeds', job: 'boat builder', location: 'saltmere', notes: 'builds boats in saltmere.' } }, all),
              AskWords.proposal(null, all)]; }""")
    check("words: a note to add and its reason", p[0]["value"] == "Found a boat on Gull Rock." and p[0]["why"] == "You said so.", p[0])
    check("words: a tie's line, and never the id it points to", p[1]["line"] == "Mira wants Ysolde gone." and p[1]["value"] == "npc:npc-ysolde" and p[1]["field"] == "relation:rival", p[1])
    check("words: a new person", p[2]["fields"]["name"] == "Kessa of the Reeds" and p[2]["fields"]["job"] == "Boat builder" and p[2]["fields"]["location"] == "saltmere"
          and p[2]["fields"]["notes"] == "Builds boats in Saltmere." and p[3] is None, p[2])
    # Nothing secret can come back this way: only what was sent teaches it.
    s = pg.evaluate("""() => { const all = AskContext.safeView(); const hidden = state.npcs.filter(n => n.secret === true).map(n => n.name);
      return { hidden: hidden.length, back: hidden.map(n => AskWords.tidy('they met ' + n.toLowerCase() + ' at noon.', all)).filter((t, i) => t.includes(hidden[i])) }; }""")
    check("words: a secret name is never recognised", s["hidden"] >= 1 and s["back"] == [], s)
    check("words: no script errors", not errors, errors)


QS = ["Who runs the Brass Lantern?", "Where is Old Tam?", "Which quests are still open in Saltmere?", "When is the spring tide?",
      "What does Wren carry?", "Who has died?", "What did we fail to do?"]
CATCH = """async ([qs, room]) => { const sent = []; const was = [AskBridge.ask, AskBridge.status, AskBridge.configured, AskBridge.health, AskBridge.room];
  AskBridge.ask = async p => { sent.push(JSON.parse(JSON.stringify(p))); return { answer: 'x', used: [], proposals: [] }; };
  AskBridge.status = () => 'ready'; AskBridge.configured = () => true; AskBridge.health = () => {}; AskBridge.room = () => room;
  AskBox.show();
  for (const q of qs) { const el = document.getElementById('askQ'); el.textContent = q; AskBox.edit({}); await AskBox.ask(); AskBox.again(); }
  AskBox.close(); [AskBridge.ask, AskBridge.status, AskBridge.configured, AskBridge.health, AskBridge.room] = was;
  return sent; }"""


def as_bridge(x):
    return json.dumps({"question": x["question"], "asker": x["asker"], "entries": x["entries"]}, ensure_ascii=False)


def sent(b):
    pg, errors = page(b)
    load(pg)
    old_room = pg.evaluate("() => AskContext.OLD_ROOM")
    for room, label in ((0, "an older bridge"), (17354, "bridge 2.8.0")):
        got = pg.evaluate(CATCH, [QS, room])
        most = room or old_room
        sizes = [len(as_bridge(x)) for x in got]
        check(f"sent: never more than {label} can read", len(got) == 7 and max(sizes) <= most, (sizes, most))
        q3 = got[2]["entries"]
        names = [e["name"] for e in q3]
        check(f"sent: the open quests in Saltmere come straight after it, to {label}", names[:3] == ["Saltmere", "The drowned bell", "The customs audit"], names[:5])
        check(f"sent: and say why, to {label}", [e.get("why") for e in q3[:3]] == ["linked", "Active, at Saltmere", "Active, at Saltmere"], [e.get("why") for e in q3[:3]])
        check(f"sent: today is still last, to {label}", all(x["entries"][-1]["type"] == "today" for x in got), names[-1])
        if room:
            whole = pg.evaluate("q => AskContext.gather(q, [{ type: 'location', id: 'loc-saltmere' }]).entries.map(e => e.name)", "Which quests are still open in Saltmere?")
            check("sent: with room for it, nothing is left out", names == whole and len(names) > 12, (names, whole))
            check("sent: nor a quest that isn't one of them (v48.12)", not any(e["type"] == "quest" for e in q3[3:]), names)
        lists = pg.evaluate("() => Object.fromEntries(['npc', 'quest', 'location', 'ship', 'org', 'god', 'player', 'pc'].map(t => [t, JSON.stringify(PendingChanges.changeable(t))]))")
        for i, x in enumerate(got):
            full, seen, bad = {}, set(), []
            for e in x["entries"]:
                c = e.get("changeable")
                ref = f"{e['type']}:{e['id']}"
                if isinstance(c, str):
                    if not (c.startswith("same as ") and c[8:] in seen and lists[c[8:].split(":")[0]] == lists[e["type"]]):
                        bad.append((ref, c))
                elif c:
                    if e["type"] in full:
                        bad.append((ref, "said twice"))
                    full[e["type"]] = c
                    seen.add(ref)
            if bad or not full:
                check(f"sent: what may change is said once a type, question {i + 1}, to {label}", False, bad)
                break
        else:
            check(f"sent: what may change is said once a type, to {label}", True)
    r = pg.evaluate("""() => { const v = AskContext.safeView(), n = v.filter(e => e.type === 'npc'), q = v.filter(e => e.type === 'quest');
      const lord = JSON.parse(JSON.stringify(state.npcs.find(x => x.id === 'npc-mira'))); lord.council = true; lord.councilAllegiance = 'allied';
      const was = state.npcs; state.npcs = was.map(x => x.id === lord.id ? lord : x);
      const seen = AskContext.safeView().find(e => e.id === lord.id)['Council allegiance']; state.npcs = was;
      const big = n.map((e, i) => ({ ...e, why: i < 2 ? 'linked' : undefined, notes: 'word '.repeat(300) })).concat([{ type: 'today', id: 'today', name: 'Today' }]);
      const fitted = AskContext.fit(big, 2500);
      return { council: n.filter(e => e['Council allegiance']).length, title: q.filter(e => e.Title).length, seen,
        kept: fitted.map(e => e.id), size: AskContext.size(fitted), untouched: big[0].notes.length, py: AskContext.size([{ a: 'x, y: z', b: ['c', 'd'], n: 'he said "no"' }]) }; }""")
    check("sent: council allegiance only for a lord, and no title that repeats the name", r["council"] == 0 and r["title"] == 0 and r["seen"] == "allied", r)
    check("sent: over the limit, the linked ones and today stay and their notes shorten", len(r["kept"]) == 3 and r["kept"][-1] == "today" and r["size"] <= 2500 and r["untouched"] == 1500, r)
    check("sent: the size is counted as the bridge writes it", r["py"] >= len(json.dumps([{"a": "x, y: z", "b": ["c", "d"], "n": 'he said "no"'}])), r["py"])
    check("sent: no script errors", not errors, errors)


def box(b):
    for width in (390, 1280):
        pg, errors = page(b, width, 844 if width < 900 else 800)
        fake = {"bodies": [], "room": 17354}

        def handle(route):
            h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json"}
            if route.request.method == "OPTIONS":
                return route.fulfill(status=204, headers=h)
            if route.request.url.endswith("/health"):
                out = {"ok": True, "model": "qwen2.5:14b", "busy": False, "asking": "", "usual": 5, "ollama": "ready", "version": "2.8.0"}
                if fake["room"]:
                    out["room"] = fake["room"]
                return route.fulfill(status=200, headers=h, body=json.dumps(out))
            fake["bodies"].append(json.loads(route.request.post_data))
            route.fulfill(status=200, headers=h, body=json.dumps({"answer": "old tam is missing. his last known location is gull rock.",
                "used": [{"type": "npc", "id": "npc-tam"}],
                "proposals": [{"type": "npc", "id": "npc-tam", "field": "notes", "value": "last seen by brin near gull rock.", "why": "brin saw him from the boat."}],
                "debug": {"version": "2.8.0", "raw": "{}", "model_ms": 1, "dropped": []}}))
        pg.route("https://bridge.test/**", handle)
        pg.add_init_script("localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 'made-up-secret' }))")
        load(pg)
        pg.evaluate("() => { devMode = true; return AskBridge.health(); }")
        pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=8000)
        check(f"box: the bridge says how much it can read {width}", pg.evaluate("() => AskBridge.room()") == 17354)
        tam = pg.evaluate("() => state.npcs.find(n => n.name === 'Old Tam').id")
        pg.evaluate("() => AskBox.show()")
        pg.click("#askQ")
        pg.keyboard.type("Where is Old Tam? ")
        pg.click("#askGo")
        pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
        text = pg.inner_text("#askSheet")
        said = pg.evaluate("() => { const c = document.querySelector('#askSheet .ak-answer').cloneNode(true); c.querySelectorAll('.ak-face').forEach(f => f.remove()); return c.textContent; }")   # names are tiles (v48.12)
        check(f"box: the answer reads with its capitals {width}", "Old Tam is missing. His last known location is Gull Rock." in said, said)
        if tam == "npc-tam":
            check(f"box: so does a suggested note and its reason {width}", "Last seen by Brin near Gull Rock." in text and "Brin saw him from the boat." in text, text)
        log = pg.evaluate("() => AskLog.items().slice(-1)[0]")
        check(f"box: the log keeps the reply as it came {width}", log["reply"]["answer"].startswith("old tam is missing"), log["reply"])
        check(f"box: and only what was sent {width}", [e["id"] for e in log["entries"]] == [e["id"] for e in fake["bodies"][-1]["entries"]], len(log["entries"]))
        if SHOTS:
            pg.screenshot(path=f"{SHOTS}/v4810-{width}.png")
        # An older bridge says nothing about it: the app goes back to the smaller size.
        fake["room"] = 0
        pg.evaluate("() => AskBridge.health()")
        check(f"box: an older bridge says nothing, and the smaller size is used {width}", pg.evaluate("() => AskBridge.room()") == 0)
        check(f"box: no script errors {width}", not errors, errors)


with sync_playwright() as p:
    b = p.chromium.launch()
    for name in PARTS:
        {"words": words, "sent": sent, "box": box}[name](b)
    b.close()
print("\n" + (f"{len(FAILS)} FAILED" if FAILS else "all passed"))
sys.exit(1 if FAILS else 0)
