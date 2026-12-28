#!/usr/bin/env python3
"""
tools/v4706-check.py — v47.6, bigger changes (135-pending-changes.js, 134-ask-box.js,
76/77 CSS, bridge 2.4.0; AI-ASSISTANT phase 7, BUILD-PLAN A5).

  1  "changeable" lists relationships and memberships as relation:<role>
  2  checked like the editors: a secret, the DM's row, an entry already related, the
     opposite of a recorded relationship and a made-up role are all dropped; a new
     entry with a name already taken, or no name, is dropped; a made-up place is left out
  3  done-when: an approved relationship, membership, god's follower and new quest each
     leave the entry exactly as doing it by hand does (ids and times aside)
  4  an approval is one Undo, and Undo puts the request back to waiting
  5  a new quest: Check and add opens the quest editor filled in; Cancel leaves it waiting,
     Save adds it and marks it approved
  6  the Ask box: a relationship and a new quest show as cards, a relationship to an entry
     that wasn't sent is dropped; (v48.0) Make the change makes it at once, for a player too
  7  360/390/1280: the pending page and the cards fit, contrast; no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4706-check.py
"""
import importlib.util
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
spec = importlib.util.spec_from_file_location("v4702", os.path.join(os.path.dirname(__file__), "v4702-check.py"))
v4702 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4702)
LAYOUT = v4702.LAYOUT
SHOTS = "/tmp/claude-0/s/108028487206/scratchpad"
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:400]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const me = App.nonDmRoster()[0];
  App.selectPlayer(me.name);
  state.npcs = [
    { id: 'n1', name: 'Mira Saltwind', attitude: 'Suspicious', status: 'Alive', job: 'Harbourmaster', location: 'Port Peril', notes: '' },
    { id: 'n3', name: 'Brin Saltwind', attitude: 'Friendly', status: 'Alive', job: 'Fisher', location: 'Port Peril', notes: '' },
    { id: 'n4', name: 'Old Tam', attitude: 'Indifferent', status: 'Alive', job: 'Keeper', location: 'Port Peril', notes: '' },
    { id: 'n2', name: 'Orsolya Darkwater', attitude: 'Hostile', secret: true, visible: false } ];
  state.quests = [{ id: 'q1', title: 'The drowned bell', status: 'Active', location: 'Port Peril', notes: '' }];
  state.orgs = [{ id: 'o1', name: 'Harbour Watch', memberNpcIds: [], memberPlayerIds: [], memberShipIds: [] }];
  state.ships = []; state.gods = [{ id: 'g1', name: 'Besmara', favour: 'Watchful', followerNpcIds: [], followerPlayerIds: [] }];
  state.locations = [{ id: 'l1', name: 'Port Peril', summary: 'A pirate city.' }];
  state.pendingChanges = [];
  localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 's' }));
  Render.all();
  return AskBridge.health();
}"""

# Records compared without ids, times and history (each path stamps its own).
NORM = """(r) => JSON.parse(JSON.stringify(r, (k, v) => (/^(id|at|by|createdAt|updatedAt|updatedBy|codexRelationshipHistory|createdDay)$/.test(k) ? undefined : v)))"""

HELPERS = """
  window.__dm = () => App.selectPlayer(state.roster.find(r => r.role === 'dm').name);
  window.__me = () => App.selectPlayer(App.nonDmRoster()[0].name);
  window.__norm = %s;
  window.__snap = () => JSON.parse(JSON.stringify({ npcs: state.npcs, quests: state.quests, orgs: state.orgs, gods: state.gods, ties: state.ties || [], tieTags: state.tieTags || [], pendingChanges: state.pendingChanges }));
  window.__restore = s => { Object.assign(state, JSON.parse(JSON.stringify(s))); Utils.invalidateDerivedCaches && Utils.invalidateDerivedCaches(); };
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
""" % NORM


def run(width, height, first):
    tag = f"@{width}"
    fake = {"bodies": [], "reply": None}

    def handle(route, req):
        if req.url.endswith("/health"):
            return route.fulfill(status=200, json={"ok": True, "busy": False, "asking": "", "usual": 18, "ollama": "ready", "model": "m"})
        fake["bodies"].append(json.loads(req.post_data or "{}"))
        route.fulfill(status=200, json=fake["reply"])

    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("https://bridge.test/**", handle)
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof PendingChanges !== 'undefined' && typeof AskBox !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED)
        pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=5000)
        pg.evaluate("() => {" + HELPERS + "}")

        if first:
            # 1
            ch = pg.evaluate("() => ({ npc: PendingChanges.changeable('npc'), org: PendingChanges.changeable('org'), god: PendingChanges.changeable('god') })")
            line = ch["npc"].get("relation:<role>", "")
            check("1 an NPC may be given a sibling, parent, lover … (v48.0: the tags)", all(f"{k}" in line for k in ["sibling", "parent", "lover", "ally", "rival"]) and "npc, player or pc" in line, line[:200])
            org = ch["org"].get("relation:<role>", "")
            check("1 an organisation lists members and leader by what they point to", "leader, member → the type:id of a sent npc" in org and "ship → the type:id of a sent ship" in org, org)
            check("1 a god lists its followers", "follower → the type:id of a sent npc or player" in ch["god"].get("relation:<role>", ""), ch["god"])
            size = pg.evaluate("() => JSON.stringify(PendingChanges.changeable('npc')).length")
            check("1 an NPC's list stays small (one line for some 70 roles)", size < 2500, size)

            # 2
            r = pg.evaluate("""() => {
              const P = PendingChanges.prepare;
              const rel = (id, role, value) => P({ type: 'npc', id, field: 'relation:' + role, value });
              const dmId = state.roster.find(x => x.role === 'dm').id;
              return {
                good: rel('n1', 'sibling', 'npc:n3'),
                bare: rel('n1', 'sibling', 'n3'),
                secret: rel('n1', 'sibling', 'npc:n2'),
                dmRow: rel('n1', 'ally', 'player:' + dmId),
                self: rel('n1', 'ally', 'npc:n1'),
                role: rel('n1', 'archnemesisOfShoes', 'npc:n3'),
                fromSecret: rel('n2', 'ally', 'npc:n1'),
                org: P({ type: 'org', id: 'o1', field: 'relation:member', value: 'npc:n2' }),
                orgShipTarget: P({ type: 'org', id: 'o1', field: 'relation:member', value: 'location:l1' }),
                taken: P({ type: 'quest', id: 'new', fields: { title: 'the drowned bell' } }),
                noName: P({ type: 'quest', id: 'new', fields: { status: 'Active' } }),
                place: P({ type: 'quest', id: 'new', fields: { title: 'Find the keeper', location: 'Atlantis', status: 'rumour' } }),
                newPlace: P({ type: 'location', id: 'new', fields: { name: 'Nowhere' } }),
                alone: PendingChanges.prepare && null
              };
            }""")
            check("2 a good relationship is kept, by type:id or bare id", r["good"] and r["good"]["mode"] == "relate" and r["good"]["after"] == "Brin Saltwind" and r["bare"] and r["bare"]["target"] == {"type": "npc", "id": "n3"}, r["good"])
            check("2 a secret, the DM's row, itself, a made-up role, a secret source: dropped",
                  not any(r[k] for k in ["secret", "dmRow", "self", "role", "fromSecret", "org", "orgShipTarget"]), {k: r[k] for k in ["secret", "dmRow", "self", "role", "fromSecret", "org", "orgShipTarget"]})
            check("2 a new quest with a taken name, or none, is dropped; a new place isn't allowed", not r["taken"] and not r["noName"] and not r["newPlace"], r)
            check("2 a made-up place is left out, the status spelled as the list has it",
                  r["place"] and r["place"]["fields"] == {"title": "Find the keeper", "status": "Rumour"}, r["place"])
            r = pg.evaluate("""async () => {
              __dm();
              await CodexRelations.change({ type: 'npc', id: 'n1' }, 'parent', { type: 'npc', id: 'n4' }, 'add');
              await __wait(100);
              const opposite = PendingChanges.prepare({ type: 'npc', id: 'n4', field: 'relation:parent', value: 'npc:n1' });
              const again = PendingChanges.prepare({ type: 'npc', id: 'n1', field: 'relation:parent', value: 'npc:n4' });
              const mixed = PendingChanges.prepare && null;
              __me();
              return { opposite, again };
            }""")
            check("2 the opposite of a recorded relationship, and one already there, are dropped", not r["opposite"] and not r["again"], r)
            r = pg.evaluate("""async () => {
              await PendingChanges.add({ request: 'both', changes: [
                { type: 'npc', id: 'n1', field: 'attitude', value: 'Friendly' },
                { type: 'npc', id: 'n1', field: 'relation:sibling', value: 'npc:n3' } ] });
              const p = state.pendingChanges.at(-1); state.pendingChanges = []; return p.changes.map(c => c.mode);
            }""")
            check("2 a relationship stands alone in its request", r == ["relate"], r)

            # 3, 4: by hand, then through the queue, from the same start
            start = pg.evaluate("() => __snap()")
            cases = [
                ("sibling", "{type:'npc',id:'n1'}", "sibling", "{type:'npc',id:'n3'}", "npc", "n1", "relation:sibling", "npc:n3", "ties", "tie:npc:n1|npc:n3"),   # v48.0: a tie, not codexRelations
                ("membership", "{type:'org',id:'o1'}", "member", "{type:'npc',id:'n3'}", "org", "o1", "relation:member", "npc:n3", "orgs", "o1"),
                ("leader", "{type:'org',id:'o1'}", "leader", "{type:'npc',id:'n1'}", "org", "o1", "relation:leader", "npc:n1", "orgs", "o1"),
            ]
            for name, src, role, tgt, typ, sid, field, value, coll, rid in cases:
                pg.evaluate("s => __restore(s)", start)
                hand = pg.evaluate(f"""async () => {{ __dm(); await CodexRelations.change({src}, '{role}', {tgt}, 'add'); await __wait(80);
                  return __norm(state.{coll}.find(x => x.id === '{rid}')); }}""")
                pg.evaluate("s => __restore(s)", start)
                q = pg.evaluate(f"""async () => {{
                  __me(); await PendingChanges.add({{ request: 'by the queue', changes: [{{ type: '{typ}', id: '{sid}', field: '{field}', value: '{value}' }}] }});
                  __dm(); const top0 = UndoHistory.stack[0]; const p = state.pendingChanges.at(-1);
                  PendingChanges.approve(p.id); await __wait(250);
                  const rec = __norm(state.{coll}.find(x => x.id === '{rid}'));
                  const log = state.log[0]?.action, status = p.status, steps = (UndoHistory.stack[0] !== top0 ? 1 : 0) + (UndoHistory.stack[1] !== top0 && UndoHistory.stack[0] !== top0 ? 1 : 0);
                  Modal.close(); return {{ rec, log, status, steps }}; }}""")
                check(f"3 {name}: approved = done by hand", q["rec"] == hand, {"queue": q["rec"], "hand": hand})
                check(f"3 {name}: logged as the DM's approval, one step", q["status"] == "approved" and "approved" in (q["log"] or "") and q["steps"] == 1, q)
                if name == "sibling":
                    u = pg.evaluate("""async () => { await Actions.undoLast(); await __wait(200);
                      return { rels: (state.ties || []).filter(t => t.tags.sibling).length, status: state.pendingChanges.at(-1)?.status }; }""")
                    check("4 one Undo takes the relationship back and the request waits again", u["rels"] == 0 and u["status"] == "pending", u)

            # god's follower, by hand = the god editor's field
            pg.evaluate("s => __restore(s)", start)
            q = pg.evaluate("""async () => {
              __me(); await PendingChanges.add({ request: 'faith', changes: [{ type: 'god', id: 'g1', field: 'relation:follower', value: 'npc:n3' }] });
              __dm(); PendingChanges.approve(state.pendingChanges.at(-1).id); await __wait(250); Modal.close();
              return { ids: state.gods[0].followerNpcIds, worships: App.characterGods('npc', 'n3').map(g => g.name) }; }""")
            check("3 god's follower: stored as the god editor stores it", q["ids"] == ["n3"] and q["worships"] == ["Besmara"], q)

            # 3, 5: a new quest by hand (the quest editor) and through the queue
            pg.evaluate("s => __restore(s)", start)
            FILL = """() => { qTitle.value = 'Find the keeper'; qStatus.value = 'Rumour'; qLocation.value = 'Port Peril'; qNotes.value = 'He was last seen at the lighthouse.'; }"""
            pg.evaluate("() => { __dm(); Forms.quest(); }")
            pg.wait_for_timeout(150)
            pg.evaluate(FILL)
            pg.evaluate("() => Actions.saveQuest()")
            pg.wait_for_timeout(200)
            hand = pg.evaluate("() => __norm(state.quests.find(q => q.title === 'Find the keeper'))")
            pg.evaluate("s => __restore(s)", start)
            pg.evaluate("""async () => { __me(); await PendingChanges.add({ request: 'a new lead', changes: [{ type: 'quest', id: 'new',
              fields: { title: 'Find the keeper', status: 'Rumour', location: 'Port Peril', notes: 'He was last seen at the lighthouse.' } }] });
              __dm(); PendingChanges.page(); }""")
            pg.wait_for_timeout(150)
            card = pg.evaluate("() => { const c = document.querySelector('.pq-card'); return { text: c.textContent.replace(/\\s+/g, ' '), btns: [...c.querySelectorAll('button')].map(b => b.textContent.trim()) }; }")
            check("5 the card lists the new quest's fields; Check and add · Turn down", "New quest: Find the keeper" in card["text"] and "Rumour" in card["text"] and card["btns"] == ["Check and add", "Turn down"], card)
            lay = pg.evaluate(LAYOUT)
            check(f"7 pending page with a new quest {tag}: fits, contrast", not lay["outside"] and not lay["sideways"] and not lay["lowContrast"], lay)
            pg.click(".pq-card .pq-btn.is-primary")
            pg.wait_for_timeout(250)
            filled = pg.evaluate("() => ({ t: document.getElementById('qTitle')?.value, s: document.getElementById('qStatus')?.value, l: document.getElementById('qLocation')?.value, n: document.getElementById('qNotes')?.value })")
            check("5 Check and add opens the quest editor filled in", filled == {"t": "Find the keeper", "s": "Rumour", "l": "Port Peril", "n": "He was last seen at the lighthouse."}, filled)
            pg.evaluate("() => Modal.close()")
            pg.wait_for_timeout(100)
            r = pg.evaluate("() => ({ n: state.quests.length, status: state.pendingChanges.at(-1).status })")
            check("5 Cancel adds nothing and leaves it waiting", r == {"n": 1, "status": "pending"}, r)
            pg.evaluate("() => PendingChanges.approve(state.pendingChanges.at(-1).id)")
            pg.wait_for_timeout(250)
            pg.evaluate("() => { window.__top0 = UndoHistory.stack[0]; }")
            pg.evaluate("() => Actions.saveQuest()")
            pg.wait_for_timeout(300)
            r = pg.evaluate("() => ({ rec: __norm(state.quests.find(q => q.title === 'Find the keeper')), status: state.pendingChanges.at(-1).status, page: !!document.querySelector('.pq-page') })")
            steps = pg.evaluate("() => (UndoHistory.stack[0] !== __top0 ? 1 : 0) + (UndoHistory.stack[1] !== __top0 && UndoHistory.stack[0] !== __top0 ? 1 : 0)")
            check("3 new quest: approved = added by hand", r["rec"] == hand, {"queue": r["rec"], "hand": hand})
            check("5 Save marks it approved in the same step and shows the queue again", r["status"] == "approved" and steps == 1 and r["page"], {**r, "steps": steps})
            pg.evaluate("() => Modal.close()")
            u = pg.evaluate("async () => { await Actions.undoLast(); await __wait(200); return { n: state.quests.length, status: state.pendingChanges.at(-1).status }; }")
            check("4 one Undo removes the quest and the request waits again", u == {"n": 1, "status": "pending"}, u)
            pg.evaluate("s => { __restore(s); __me(); }", start)

        # 6 the Ask box
        def ask(q, reply):
            fake["reply"] = reply
            pg.evaluate("() => { AskBox.close(); AskBox.show(); }")
            pg.wait_for_timeout(100)
            pg.click("#askQ")
            pg.keyboard.type(q)
            pg.keyboard.press("Space")
            pg.wait_for_function("() => !document.getElementById('askGo').disabled", timeout=5000)
            pg.click("#askGo")
            pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
            pg.wait_for_timeout(100)

        pg.evaluate("() => { state.pendingChanges = []; }")
        ask("Mira Saltwind is Brin Saltwind's sister, and add a quest to find the keeper", {
            "answer": "Both have been suggested for approval.", "used": [],
            "proposals": [
                {"type": "npc", "id": "n1", "field": "relation:sibling", "value": "npc:n3", "why": "They share a family name and a boat."},
                {"type": "npc", "id": "n1", "field": "relation:ally", "value": "npc:n2"},
                {"type": "quest", "id": "new", "field": "new", "value": "Find the keeper", "fields": {"title": "Find the keeper", "status": "Rumour", "location": "Port Peril"}, "why": "You asked for it."},
            ]})
        sent = {f"{e['type']}:{e['id']}" for e in fake["bodies"][-1].get("entries", [])}
        cards = pg.evaluate("""() => [...document.querySelectorAll('#askSheet .ak-change')].map(c => ({ what: (c.querySelector('.ak-change-what') || c.querySelector('.tie-card-say p'))?.textContent,
          text: c.textContent.replace(/\\s+/g, ' '), btns: [...c.querySelectorAll('button')].map(x => x.textContent.trim()) }))""")
        whats = [c["what"] for c in cards]
        check(f"6 the relationship and the new quest show; the one to a secret doesn't {tag}",
              whats == ["Mira is Brin’s sibling.", "New quest: Find the keeper"] and "npc:n2" not in sent, {"whats": whats, "sent": sorted(sent)})
        check(f"6 the new quest card shows its fields {tag}", len(cards) > 1 and "Rumour" in cards[1]["text"] and "Port Peril" in cards[1]["text"], cards[1:])
        lay = pg.evaluate(LAYOUT)
        check(f"7 answer with the new cards {tag}: fits, contrast", not lay["outside"] and not lay["sideways"] and not lay["lowContrast"], lay)
        pg.locator("#askSheet .ak-change").first.scroll_into_view_if_needed()
        pg.screenshot(path=f"{SHOTS}/v4706-answer-{width}.png")
        pg.locator("#askSheet .ak-send").first.click()
        # v48.0: whoever asked makes the change; nothing waits for the DM
        pg.wait_for_function("() => (state.ties || []).some(t => t.tags.sibling)", timeout=5000)
        pg.wait_for_timeout(200)
        r = pg.evaluate("() => ({ n: state.pendingChanges.length, dm: App.isDM(), log: state.log[0], done: document.querySelector('#askSheet .ak-sent')?.textContent })")
        check(f"6 a player's tie is made at once, logged as theirs with the why {tag}",
              r["n"] == 0 and r["dm"] is False and "changed from the Ask box" in r["log"]["action"] and "They share a family name and a boat." in json.dumps(r["log"]) and "Changed" in (r["done"] or ""), r)
        pg.locator("#askSheet .ak-change").nth(1).locator(".ak-send").click()
        pg.wait_for_timeout(400)
        r = pg.evaluate("() => ({ title: document.getElementById('qTitle')?.value, place: document.getElementById('qLocation')?.value, quests: state.quests.length })")
        check(f"6 the new quest opens its editor filled in, for a player too {tag}", r == {"title": "Find the keeper", "place": "Port Peril", "quests": 1}, r)
        pg.evaluate("() => Actions.saveQuest()")
        pg.wait_for_timeout(300)
        check(f"6 and Save adds it {tag}", pg.evaluate("() => state.quests.length") == 2)
        pg.evaluate("() => { AskBox.close(); __me(); }")

        if first:
            # as a player: members, leaders and followers are anyone's to edit in their own editors; a quest's giver link is the DM's (61)
            r = pg.evaluate("""async () => { const out = {}; const me = App.isDM();
              for (const [k, ch] of Object.entries({
                member: { type: 'org', id: 'o1', field: 'relation:member', value: 'npc:n3' },
                leader: { type: 'org', id: 'o1', field: 'relation:leader', value: 'npc:n4' },
                giver: { type: 'quest', id: state.quests[0].id, field: 'relation:giver', value: 'npc:n4' },
                fromHerSide: { type: 'npc', id: 'n1', field: 'relation:member', value: 'org:o1' },
                ours: { type: 'player', id: String(App.nonDmRoster()[0].id), field: 'relation:member', value: 'org:o1' },
                noSuch: { type: 'npc', id: 'n4', field: 'relation:rival', value: 'org:o1' },
                follower: { type: 'god', id: 'g1', field: 'relation:follower', value: 'npc:n4' } })) {
                const c = PendingChanges.prepare(ch); out[k] = c ? !!(await PendingChanges.direct({ request: 'x', changes: [ch] })) : 'refused'; await __wait(60); }
              const o = state.orgs.find(x => x.id === 'o1');
              return { me, out, member: (o.memberNpcIds || []).includes('n3'), side: (o.memberNpcIds || []).includes('n1') && (o.memberPlayerIds || []).map(String).includes(String(App.nonDmRoster()[0].id)), leader: o.leaderNpcId, giver: state.quests[0].giverRef, follower: state.gods[0].followerNpcIds, asked: CodexRelations.asked || '' }; }""")
            check("6 a player's membership, leader and follower are saved too; the giver link stays the DM's",
                  r["me"] is False and r["out"] == {"member": True, "leader": True, "giver": "refused", "fromHerSide": True, "ours": True, "noSuch": "refused", "follower": True} and r["side"] and r["member"] and r["leader"] == "n4" and not r["giver"] and "n4" in r["follower"] and r["asked"] == "", r)

        check(f"7 no script errors {tag}", not errors, errors)
        b.close()


run(390, 844, True)
run(360, 760, False)
run(1280, 860, False)
print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
