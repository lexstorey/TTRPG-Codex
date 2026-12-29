#!/usr/bin/env python3
"""tools/v4809-check.py — v48.9: a hidden tie stays hidden on the way between devices (137).

v48.7 gave the DM's hidden tie a row of its own. Three ways were left for a player to hear of one:
  1  two browsers and one made-up cloud: a player adds, changes and removes a tie over a hidden one while
     the DM changes theirs, and undoes it; both are kept, and the message on the player's device when the
     DM saves doesn't mention it (it said "Changed a tie only the DM sees")
  2  a sheet a player had open when the DM hid the tie: saving it keeps what they changed, and doesn't
     show everyone the rest again; the DM's own switch still moves a whole tie
  3  a device whose last save failed has nothing to compare with: its open copy of a tie hidden since
     follows it, and a tie that is really the player's own stays

Made-up people only, and never the production project: the cloud is answered here. Run a server at the
repo root on 8899 (or set BASE_URL). Parts: devices sheet lost"""
import datetime
import json
import os
import sys
import urllib.parse

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
FAKE = "https://v4809-fixture.invalid"
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:900]))


# A made-up table: Ines runs it; Bea, Colm and Dot play. Mira and Rook are who it's about.
SEED = """async () => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const pl = (id, name, role, character) => ({ id, name, role, character, notes: '', familyLinks: [], romanceLinks: [] });
  state.roster = [pl('dm1', 'Ines', 'dm', ''), pl('p1', 'Bea', 'player', 'Wren Halloway'), pl('p2', 'Colm', 'player', 'Sorrel Finch'), pl('p3', 'Dot', 'player', 'Tolly Marsh')];
  const npc = (id, name, more) => ({ id, name, attitude: 'Indifferent', status: 'Alive', job: '', location: '', notes: '', secret: false, visible: true, ...more });
  state.npcs = [npc('mira', 'Mira Saltwind', { job: 'Harbourmaster', notes: 'Keeps the harbour ledger.' }), npc('rook', 'Rook Tallow', { job: 'Smuggler' }),
    npc('kit', 'Kit Saltwind'), npc('yso', 'Ysolde Vane'), npc('tam', 'Tam Orrin'), npc('bess', 'Bess Quill')];
  ['pcs', 'locations', 'quests', 'ships', 'gods', 'handouts', 'orgs', 'ties', 'tieTags', 'timeEvents', 'loot', 'playerItems', 'log', 'plotHooks', 'pendingChanges'].forEach(k => { state[k] = []; });
  Utils.invalidateDerivedCaches?.();
}"""
HELP = """() => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  window.N = id => ({ type: 'npc', id }); window.P = id => ({ type: 'player', id });
  window.__as = name => App.selectPlayer(name); window.__dm = () => __as('Ines');
  window.__tie = (source, word, target, line = '', feel = '') => Ties.apply({ source, target, line, ...(word ? { word } : {}), ...(feel ? { feel } : {}) });
  // The rows as they are in the campaign, whoever is asking.
  window.OPEN = 'tie:npc:mira|npc:rook'; window.DMS = 'tie:npc:mira|npc:rook|dm';
  window.raw = id => JSON.parse(JSON.stringify(state.ties.find(t => t.id === id) || null));
  window.say = t => t && [Object.entries(t.tags).map(e => e.join('=')).sort().join(' '), t.feel.a, t.feel.b, t.line, t.secret === true].join('|');
  window.fresh = () => { UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = []; };
  window.__wait = wait;
}"""


def start(p, w=390, h=844, touch=False):
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce", has_touch=touch)
    pg.set_default_timeout(6000)
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof TidyNotes !== 'undefined' && !!state", timeout=20000)
    pg.wait_for_timeout(250)
    pg.evaluate(SEED)
    pg.evaluate(HELP)
    pg.evaluate("() => { __dm(); fresh(); Render.all(); }")
    return b, pg, errors


def done(b, errors, name):
    bad = [e for e in errors if "Transition was" not in e]
    check(f"{name} no page errors", not bad, bad)
    b.close()


class Cloud:
    """One table, held here: what the app's own saves and pulls talk to."""

    def __init__(self):
        self.rows, self.clashes = {}, 0

    def handle(self, route):
        req = route.request
        head = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        send = lambda status, body: route.fulfill(status=status, headers=head, content_type="application/json", body=json.dumps(body))
        url = urllib.parse.urlparse(req.url)
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=head)
        if not url.path.endswith("/shackles_campaign_state"):
            return send(200, [])
        q = {k: v[0] for k, v in urllib.parse.parse_qs(url.query).items()}
        one = "vnd.pgrst.object" in (req.headers.get("accept") or "")
        want = (q.get("id") or "").replace("eq.", "", 1)
        give = lambda row: send(200, row if one else [row]) if row else (send(406, {"code": "PGRST116", "details": "The result contains 0 rows", "hint": None, "message": "Cannot coerce the result to a single JSON object"}) if one else send(200, []))
        if req.method == "GET":
            return give(self.rows.get(want))
        body = json.loads(req.post_data or "{}")
        body = body[0] if isinstance(body, list) else body
        if req.method == "PATCH":
            row = self.rows.get(want)
            if not row or ("updated_at" in q and self.stamp(q["updated_at"][3:]) != self.stamp(row["updated_at"])):
                self.clashes += 1
                return give(None)
        row = {"id": body.get("id") or want, "data": body["data"], "updated_at": body["updated_at"]}
        self.rows[row["id"]] = row
        return give(row)

    stamp = staticmethod(lambda s: datetime.datetime.fromisoformat(s.replace("Z", "+00:00").replace(" ", "+")))


def devices(p):
    cloud, b, errors = Cloud(), p.chromium.launch(), []

    def device():
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4807_fixture' }};")
        ctx.route(f"{FAKE}/**", cloud.handle)
        pg = ctx.new_page()
        pg.set_default_timeout(8000)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof TidyNotes !== 'undefined' && !!state", timeout=20000)
        pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; App.startApp(); }")
        pg.wait_for_function("() => cloudReady", timeout=10000)
        pg.wait_for_timeout(400)
        pg.evaluate("() => { window.__told = []; const t = App.toast; App.toast = function(x, o) { __told.push(String(x)); return t.call(this, x, o); }; }")
        pg.evaluate(HELP)
        return pg

    ines = device()
    check("1 the app is pointed at the made-up cloud", ines.evaluate("() => DEFAULT_CLOUD_URL") == FAKE)
    ines.evaluate(SEED)
    ines.evaluate("async () => { __dm(); await Store.saveCloud({ force: true, changeSummary: 'Set up' }); }")
    row = next((r for k, r in cloud.rows.items() if r["data"].get("npcs") and any(n["id"] == "mira" for n in r["data"]["npcs"])), None)
    check("1 the DM's device saved the campaign there", bool(row), list(cloud.rows))
    if not row:
        return done(b, errors, "1")
    bea = device()
    bea.evaluate("async () => { await Store.pullCloud({ silent: true }); __as('Bea'); await Store.pullCloud({ silent: true }); }")
    check("1 the player's device has it", bea.evaluate("() => [state.npcs.length, App.currentRosterEntry()?.name, App.isDM()]") == [6, "Bea", False])
    pull = "async () => { await Store.pullCloud({ silent: false }); await __wait(60); }"
    settle = "async () => { for (let i = 0; i < 40 && (syncState.saving || Store.hasLocalChanges()); i++) await __wait(50); }"
    cloudties = lambda: {{"tie:npc:mira|npc:rook": "open", "tie:npc:mira|npc:rook|dm": "dm"}.get(t["id"], t["id"]): t for t in row_now()["ties"]}
    row_now = lambda: cloud.rows[row["id"]]["data"]

    # The DM adds a hidden one; the player, who hasn't pulled, adds theirs.
    ines.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook'); Ties.toggle('rival'); Ties.line('Rook put the powder in her cup.'); Ties.secret(); await Ties.save(); }")
    ines.evaluate(settle)
    n = cloud.clashes
    bea.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook'); Ties.toggle('friend'); Ties.line('Drink together.'); await Ties.save(); }")
    bea.evaluate(settle)
    t = cloudties()
    check("1 the player's save met the DM's in the cloud (a real clash)", cloud.clashes > n, [n, cloud.clashes])
    check("1 both ties are in the cloud", set(t) == {"open", "dm"} and t["dm"]["line"] == "Rook put the powder in her cup." and t["open"]["tags"] == {"friend": "="}, t)
    r = bea.evaluate("() => [Ties.list().map(t => t.id), __told]")
    check("1 the player sees one and is told nothing about another", r[0] == ["tie:npc:mira|npc:rook"] and not any(w in " ".join(r[1]) for w in ("DM", "powder", "hidden", "Rival")), r)
    # The DM changes theirs; the player pulls and hears only that somebody saved.
    ines.evaluate(pull)
    ines.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook', true); Ties.line('Rook did it twice.'); await Ties.save(); }")
    ines.evaluate(settle)
    summary = row_now()["meta"].get("lastChangeSummary")
    bea.evaluate("() => { __told.length = 0; }")
    bea.evaluate("async () => { const row = await Store.fetchCloudRow({ fresh: true }); Store.applyCloudRow(row, { source: 'realtime' }); await __wait(50); }")
    told = bea.evaluate("() => __told")
    check("1 the message on the player's device doesn't mention the DM's tie", summary == "updated the campaign" and told == ["Ines: updated the campaign. Latest loaded."], [summary, told])
    # Both at once again, now each changing their own; then the player takes theirs off.
    ines.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook', true); Ties.feel('a', 'Hostile'); await Ties.save(); }")
    ines.evaluate(settle)
    bea.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook'); Ties.line('Drink on Sundays.'); await Ties.save(); }")
    bea.evaluate(settle)
    t = cloudties()
    check("1 each changes their own at once: both kept", t["dm"]["feel"]["a"] == "Hostile" and t["dm"]["line"] == "Rook did it twice." and t["open"]["line"] == "Drink on Sundays.", t)
    ines.evaluate(pull)
    ines.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook', true); Ties.line('Three times.'); await Ties.save(); }")
    ines.evaluate(settle)
    bea.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook'); await Ties.remove(); }")
    bea.evaluate(settle)
    t = cloudties()
    check("1 the player takes theirs off over the DM's change: the hidden one is still there", list(t) == ["dm"] and t["dm"]["line"] == "Three times.", t)
    # Undo on the player's device, after the DM has saved again.
    ines.evaluate(pull)
    ines.evaluate("async () => { Ties.edit('npc:mira', 'npc:rook', true); Ties.line('Four.'); await Ties.save(); }")
    ines.evaluate(settle)
    bea.evaluate("async () => { await UndoHistory.undo(); await Store.saveCloud({ changeSummary: 'Undo' }); }")
    bea.evaluate(settle)
    t = cloudties()
    check("1 the player's Undo brings theirs back and leaves the DM's last save alone", t.get("open", {}).get("line") == "Drink on Sundays." and t["dm"]["line"] == "Four.", t)
    ines.evaluate(pull)
    r = ines.evaluate("() => Ties.forRef(N('mira')).map(t => [t.secret, t.line]).sort()")
    check("1 and the DM's device has the two", r == [[False, "Drink on Sundays."], [True, "Four."]], r)
    done(b, errors, "1")


HIDE = "(() => { const t = state.ties.find(x => x.id === OPEN); state.ties = state.ties.filter(x => x !== t).concat({ ...t, id: DMS, secret: true }); Utils.invalidateDerivedCaches(); })()"
F, DM = "friend==|||Drink together.|false", "friend==|||Drink together.|true"


def sheet(p):
    b, pg, errors = start(p)
    # The DM's change arrives as it would from another device, while the sheet is open.
    r = pg.evaluate("""async () => { __as('Bea'); await __tie(N('mira'), 'Friend', N('rook'), 'Drink together.'); const kept = JSON.stringify(state.ties), back = () => { state.ties = JSON.parse(kept); Utils.invalidateDerivedCaches(); }; const out = {}, T = App.toast, told = []; App.toast = x => told.push(x);
      const go = async (away, change) => { back(); Ties.edit('npc:mira', 'npc:rook'); change(); away(); told.length = 0; await Ties.save(); Modal.close(); return [say(raw(DMS)), say(raw(OPEN)), [...told]]; };
      const hide = () => %s, gone = () => { state.ties = []; Utils.invalidateDerivedCaches(); };
      out.word = await go(hide, () => Ties.toggle('boss')); out.line = await go(hide, () => Ties.line('Owes her a boat.')); out.none = await go(hide, () => {}); out.gone = await go(gone, () => {}); out.gonetoo = await go(gone, () => Ties.toggle('boss'));
      back(); Ties.edit('npc:mira', 'npc:rook'); hide(); await Ties.remove(); out.removed = [say(raw(DMS)), raw(OPEN)]; App.toast = T; return out; }""" % HIDE)
    check("2 a player adds a word on a sheet they had open: the word is kept, what was hidden isn't shown again", r["word"][:2] == [DM, "boss=b||||false"], r)
    check("2 the same with the line", r["line"][:2] == [DM, "|||Owes her a boat.|false"], r)
    check("2 with nothing changed on it, nothing comes back", r["none"][:2] == [DM, None], r)
    check("2 and it says and does what it would if the tie had only been removed", r["none"][1:] == r["gone"][1:] == [None, ["That tie was changed a moment ago. Have another look."]] and r["gonetoo"][1:] == r["word"][1:], r)
    check("2 removing it from that sheet leaves the DM's", r["removed"] == [DM, None], r)
    r = pg.evaluate("""async () => { Modal.close(); __dm(); state.ties = []; await __tie(N('mira'), 'Friend', N('rook'), 'Drink together.'); const kept = JSON.stringify(state.ties); const out = [];
      Ties.edit('npc:mira', 'npc:rook'); Ties.secret(); await Ties.save(); out.push(say(raw(DMS)), raw(OPEN)); Modal.close();
      state.ties = JSON.parse(kept); Utils.invalidateDerivedCaches(); Ties.edit('npc:mira', 'npc:rook'); Ties.secret(); state.ties = []; Utils.invalidateDerivedCaches(); await Ties.save(); out.push(say(raw(DMS)), raw(OPEN)); Modal.close();
      Ties.edit('npc:mira', 'npc:rook', true); Ties.secret(); await Ties.save(); out.push(raw(DMS), say(raw(OPEN))); return out; }""")
    check("2 the DM hides a whole tie, even one a player took off meanwhile, and shows it again", r == [DM, None, DM, None, None, F], r)
    done(b, errors, "2")


def lost(p):
    b, pg, errors = start(p)
    r = pg.evaluate("""() => { const c = x => JSON.parse(JSON.stringify(x)), at = d => `2026-03-0${d}T00:00:00.000Z`;
      const row = (more = {}) => ({ id: OPEN, a: N('mira'), b: N('rook'), tags: { friend: '=' }, feel: { a: '', b: '' }, line: 'Drink together.', secret: false, day: 5, by: 'p1', at: at(1), updatedAt: at(1), ...more });
      const dm = (more = {}) => row({ id: DMS, secret: true, updatedAt: at(2), ...more }), S = ties => ({ ...c(Store.cloudPayload()), ties: c(ties) });
      const go = (was, x, y) => [[x, y], [y, x]].map(([l, r]) => { const s = [was && S(was), S(l), S(r)], keep = JSON.stringify(s), m = Store.mergeStates(...s).ties; if (JSON.stringify(s) !== keep) throw new Error('the copies were changed'); return Object.fromEntries(m.map(t => [t.id === DMS ? 'dm' : t.id === OPEN ? 'open' : t.id, say(t)])); });
      const other = dm({ tags: { rival: '=' }, line: 'Poisoned her.', at: at(3) });
      return { hidden: go(null, [row()], [dm()]), edited: go(null, [row({ tags: { friend: '=', boss: 'a' }, updatedAt: at(4) })], [dm()]), own: go(null, [row()], [other]), both: go(null, [row()], [dm(), row({ line: 'New.', at: at(4), updatedAt: at(4) })]), base: go([row()], [row()], [dm()]) }; }""")
    check("3 a device that lost track, and a tie hidden since: it stays hidden, whichever side merges", r["hidden"] == [{"dm": DM}] * 2, r)
    check("3 also when it was changed there since", all(list(x) == ["dm"] and x["dm"].endswith("|true") for x in r["edited"]), r)
    check("3 a tie that is the player's own stays beside the DM's", r["own"] == [{"open": F, "dm": "rival==|||Poisoned her.|true"}] * 2, r)
    check("3 with an open one on the other side too, neither is lost", all(set(x) == {"open", "dm"} and x["dm"] == DM for x in r["both"]), r)
    check("3 a device that knows what it last saw is as before", r["base"] == [{"dm": DM}] * 2, r)
    done(b, errors, "3")


PARTS = {"devices": devices, "sheet": sheet, "lost": lost}
if __name__ == "__main__":
    with sync_playwright() as p:
        for part in sys.argv[1:] or PARTS:
            PARTS[part](p)
    print(f"\n{fails} FAIL" if fails else "\nall ok")
    sys.exit(1 if fails else 0)
