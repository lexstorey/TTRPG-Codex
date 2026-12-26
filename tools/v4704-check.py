#!/usr/bin/env python3
"""
tools/v4704-check.py — v47.4, Pending changes (135-pending-changes.js, 77-pending-changes.css;
AI-ASSISTANT phase 5, the "Pending changes" board).

  1  a request added by hand keeps only good changes: a made-up field, a value not in the
     field's list, a place that doesn't exist, a secret entry and an entry that isn't there
     are all dropped; a request with nothing left is not queued
  2  a player can't decide: approve/turn down do nothing, the page is refused
  3  the DM sees it: Things to watch, the Menu dot, the DM Screen row, the page (oldest first)
  4  Approve: the field changes, What changed says who approved whose change, Undo restores it
  5  notes are added to the end, never replaced
  6  Edit then approve: the edited value is saved; a made-up place is refused with a reason
  7  Turn down: nothing changes; the reason is kept; it shows under Decided lately
  8  stale: a field changed since the request shows Now and asks again; Leave it changes
     nothing; Approve anyway saves
  9  expiry: pending after 30 days and decided after a week are hidden and dropped on the next write
 10  sync: two devices each adding a request keep both (id-array merge)
 11  360/390/1280: nothing outside the dialog, contrast; no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4704-check.py
"""
import importlib.util
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
spec = importlib.util.spec_from_file_location("v4702", os.path.join(os.path.dirname(__file__), "v4702-check.py"))
v4702 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4702)
LAYOUT = v4702.LAYOUT.replace("document.getElementById('askSheet')", "document.getElementById('modal')")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


SEED = """() => {
  document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
  const me = App.nonDmRoster()[0];
  App.selectPlayer(me.name);
  state.npcs = [
    { id: 'n1', name: 'Mira Saltwind', attitude: 'Suspicious', status: 'Alive', job: 'Harbourmaster', location: 'Port Peril', notes: 'Keeps the ledger.' },
    { id: 'n2', name: 'Orsolya Darkwater', attitude: 'Hostile', secret: true, visible: false, secretKnownBy: [String(me.id)] } ];
  state.quests = [{ id: 'q1', title: 'The lighthouse', status: 'Active', location: 'Port Peril', notes: '' }];
  state.locations = [{ id: 'l1', name: 'Port Peril', summary: 'A pirate city.' }, { id: 'l2', name: 'Quent', summary: 'An island.' }];
  state.orgs = [{ id: 'o1', name: 'Harbour Guild', notes: 'Old money.' }];
  state.pendingChanges = [];
  Render.all();
  return me.name;
}"""

ADD = """async () => {
  const p = await PendingChanges.add({ request: 'She thanked the party on Day 131, so she should be friendlier.', changes: [
    { type: 'npc', id: 'n1', field: 'attitude', value: 'friendly' },
    { type: 'npc', id: 'n1', field: 'shoeSize', value: '9' },
    { type: 'npc', id: 'n1', field: 'status', value: 'Sleepy' },
    { type: 'npc', id: 'n1', field: 'location', value: 'Atlantis' },
    { type: 'npc', id: 'n2', field: 'attitude', value: 'Friendly' },
    { type: 'npc', id: 'nope', field: 'attitude', value: 'Friendly' } ] });
  const none = await PendingChanges.add({ request: 'x', changes: [{ type: 'npc', id: 'n2', field: 'attitude', value: 'Friendly' }] });
  return { p, none, n: state.pendingChanges.length };
}"""


def as_dm(pg):
    pg.evaluate("() => { const dm = state.roster.find(r => r.role === 'dm'); App.selectPlayer(dm.name); Modal.close(); Render.all(); return App.isDM(); }")


def run(width, height, first):
    tag = f"@{width}"
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof PendingChanges !== 'undefined' && !!state", timeout=20000)
        player = pg.evaluate(SEED)
        pg.wait_for_timeout(150)

        if first:
            # 1
            r = pg.evaluate(ADD)
            ch = r["p"]["changes"] if r["p"] else []
            check("1 one request queued", r["n"] == 1, r)
            check("1 only the good change is kept, spelled as the list has it",
                  len(ch) == 1 and ch[0]["field"] == "attitude" and ch[0]["after"] == "Friendly" and ch[0]["before"] == "Suspicious", ch)
            check("1 a request with only a secret entry is not queued", r["none"] is None, r)
            check("1 who asked is kept", r["p"]["byName"] == player and r["p"]["status"] == "pending", r["p"])
            check("1 asking changed nothing", pg.evaluate("() => state.npcs[0].attitude") == "Suspicious")

            # 2
            r = pg.evaluate("""() => { const id = state.pendingChanges[0].id; PendingChanges.approve(id); PendingChanges.decline(id); PendingChanges.page();
              return { open: !!document.querySelector('#modal .pq-page'), status: state.pendingChanges[0].status, att: state.npcs[0].attitude, count: PendingChanges.count() }; }""")
            check("2 a player can't open the queue or decide", not r["open"] and r["status"] == "pending" and r["att"] == "Suspicious" and r["count"] == 0, r)

        # the rest of the requests, as the player
        pg.evaluate("""async () => {
          await PendingChanges.add({ request: 'Mark it done after Saturday.', changes: [{ type: 'quest', id: 'q1', field: 'status', value: 'completed' }] });
          await PendingChanges.add({ request: '', changes: [{ type: 'org', id: 'o1', field: 'notes', value: 'Owes the party 300 gp for the cargo.' }] });
          await PendingChanges.add({ request: 'She moved.', changes: [{ type: 'npc', id: 'n1', field: 'location', value: 'quent' }] });
        }""")
        as_dm(pg)

        # 3
        r = pg.evaluate("""() => {
          const w = App.watchList();
          App.openAlerts();
          const alert = [...document.querySelectorAll('#modal .pp-watch b')].map(b => b.textContent);
          Modal.close();
          App.go('menu'); const dot = [...document.querySelectorAll('#screen-menu .mn-group')].some(g => /'dm'/.test(g.getAttribute('onclick') || '') && g.querySelector('.mn-dot') && /waiting/.test(g.textContent));
          App.go('dmscreen'); const row = document.querySelector('#screen-dmscreen .pq-dm')?.textContent.replace(/\\s+/g, ' ').trim();
          return { w: w.filter(x => /waiting for you/.test(x.head)).map(x => x.head), alert, dot, row, count: PendingChanges.count() };
        }""")
        n = r["count"]
        check(f"3 count {tag}", n == (4 if first else 3), r)
        check(f"3 Things to watch lists them {tag}", any("waiting for you" in a for a in r["alert"]), r)
        check(f"3 Menu has a dot {tag}", r["dot"], r)
        check(f"3 the DM Screen has the row {tag}", r["row"] and "waiting for you" in r["row"], r)
        pg.evaluate("() => PendingChanges.page()")
        pg.wait_for_timeout(150)
        cards = pg.evaluate("() => [...document.querySelectorAll('#modal .pq-card .pq-who b')].map(b => b.textContent)")
        check(f"3 the page lists them oldest first {tag}", len(cards) == n and ("Mira Saltwind" in cards[0] if first else "The lighthouse" in cards[0]), cards)
        layout = pg.evaluate(LAYOUT)
        check(f"11 page {tag}: nothing outside the dialog, no sideways scroll", not layout["outside"] and not layout["sideways"], layout)
        check(f"11 page {tag}: text contrast", not layout["lowContrast"], layout["lowContrast"])
        pg.screenshot(path=f"/tmp/claude-0/s/108028487206/scratchpad/v4704-page-{width}.png")

        if first:
            # 4
            pg.click("#modal .pq-card:first-child .pq-btn.is-primary")
            pg.wait_for_timeout(300)
            r = pg.evaluate("""() => ({ att: state.npcs[0].attitude, log: state.log[0]?.action, status: state.pendingChanges.find(p => p.changes[0].field === 'attitude').status, page: !!document.querySelector('#modal .pq-page') })""")
            check("4 Approve changes the field", r["att"] == "Friendly", r)
            check("4 What changed says who approved whose change", "approved" in (r["log"] or "") and "Suspicious → Friendly" in (r["log"] or ""), r["log"])
            check("4 the request is approved and the page stays open", r["status"] == "approved" and r["page"], r)
            pg.evaluate("() => App.quickUndo()")
            pg.wait_for_timeout(300)
            r = pg.evaluate("() => ({ att: state.npcs[0].attitude, status: state.pendingChanges.find(p => p.changes[0].field === 'attitude').status })")
            check("4 Undo restores the field and the request", r["att"] == "Suspicious" and r["status"] == "pending", r)
            # approve it again for the rest
            pg.evaluate("() => PendingChanges.approve(state.pendingChanges.find(p => p.changes[0].field === 'attitude').id)")
            pg.wait_for_timeout(300)

            # 5
            pg.evaluate("() => PendingChanges.approve(state.pendingChanges.find(p => p.changes[0].type === 'org').id)")
            pg.wait_for_timeout(300)
            notes = pg.evaluate("() => state.orgs[0].notes")
            check("5 notes are added to the end", notes == "Old money.\n\nOwes the party 300 gp for the cargo.", notes)

            # 6
            pg.evaluate("() => PendingChanges.edit(state.pendingChanges.find(p => p.changes[0].field === 'location').id)")
            pg.wait_for_timeout(150)
            layout = pg.evaluate(LAYOUT)
            check(f"11 edit sheet {tag}: nothing outside, contrast", not layout["outside"] and not layout["sideways"] and not layout["lowContrast"], layout)
            pg.fill("#pqEdit0", "Atlantis")
            pg.click("#pqEdit .pq-btn.is-primary")
            pg.wait_for_timeout(150)
            r = pg.evaluate("() => ({ err: document.getElementById('pqEditErr')?.textContent, hidden: document.getElementById('pqEditErr')?.hidden, loc: state.npcs[0].location })")
            check("6 a made-up place is refused with a reason", not r["hidden"] and "Atlantis" in (r["err"] or "") and r["loc"] == "Port Peril", r)
            pg.fill("#pqEdit0", "port peril")
            pg.click("#pqEdit .pq-btn.is-primary")
            pg.wait_for_timeout(300)
            r = pg.evaluate("() => ({ loc: state.npcs[0].location, p: state.pendingChanges.find(p => p.changes[0].field === 'location') })")
            check("6 Edit then approve saves the edited value", r["loc"] == "Port Peril" and r["p"]["status"] == "approved", r)
            # the change matched what it was, so ask for Quent again for §8
            pg.evaluate("() => { App.selectPlayer(App.nonDmRoster()[0].name); }")
            pg.evaluate("() => PendingChanges.add({ request: 'She moved again.', changes: [{ type: 'npc', id: 'n1', field: 'job', value: 'Smuggler' }] })")
            as_dm(pg)

        # 7
        pg.evaluate("() => PendingChanges.decline(state.pendingChanges.find(p => p.status === 'pending' && p.changes[0].type === 'quest').id)")
        pg.wait_for_timeout(150)
        layout = pg.evaluate(LAYOUT)
        check(f"11 turn-down sheet {tag}: nothing outside, contrast", not layout["outside"] and not layout["sideways"] and not layout["lowContrast"], layout)
        pg.fill("#pqReason", "Not until the keeper is found.")
        pg.click("#pqDecline .pq-btn.is-danger")
        pg.wait_for_timeout(300)
        r = pg.evaluate("""() => ({ status: state.quests[0].status, p: state.pendingChanges.find(p => p.changes[0].type === 'quest'), log: state.log[0]?.action,
          done: [...document.querySelectorAll('#modal .pq-done')].map(d => d.textContent) })""")
        check(f"7 Turn down changes nothing {tag}", r["status"] == "Active" and r["p"]["status"] == "declined", r)
        check(f"7 the reason is kept and shown {tag}", r["p"]["reason"] == "Not until the keeper is found." and any("Not until" in d for d in r["done"]), r)
        check(f"7 What changed says it was turned down {tag}", "turned down" in (r["log"] or ""), r["log"])

        if first:
            # 8
            pg.evaluate("() => { state.npcs[0].job = 'Retired'; }")
            pg.evaluate("() => PendingChanges.approve(state.pendingChanges.find(p => p.status === 'pending' && p.changes[0].field === 'job').id)")
            pg.wait_for_timeout(150)
            r = pg.evaluate("() => ({ sheet: document.querySelector('#pqStale')?.textContent.replace(/\\s+/g, ' '), job: state.npcs[0].job })")
            check("8 a stale change shows what it is now and asks again", r["sheet"] and "Now" in r["sheet"] and "Retired" in r["sheet"] and r["job"] == "Retired", r)
            layout = pg.evaluate(LAYOUT)
            check(f"11 stale sheet {tag}: nothing outside, contrast", not layout["outside"] and not layout["sideways"] and not layout["lowContrast"], layout)
            pg.click("#pqStale .pq-btn:not(.is-primary)")
            pg.wait_for_timeout(150)
            check("8 Leave it changes nothing", pg.evaluate("() => state.npcs[0].job") == "Retired" and pg.evaluate("() => !!document.querySelector('#modal .pq-page')"))
            pg.evaluate("() => PendingChanges.approve(state.pendingChanges.find(p => p.status === 'pending' && p.changes[0].field === 'job').id)")
            pg.wait_for_timeout(150)
            pg.click("#pqApproveAnyway")
            pg.wait_for_timeout(300)
            check("8 Approve anyway saves", pg.evaluate("() => state.npcs[0].job") == "Smuggler")

            # 9
            r = pg.evaluate("""async () => {
              const old = d => new Date(Date.now() - d * 864e5).toISOString();
              const base = { byName: 'Someone', request: '', reason: '', decidedBy: '', changes: [{ type: 'npc', id: 'n1', field: 'attitude', before: 'Friendly', after: 'Hostile', mode: 'set' }] };
              state.pendingChanges.push({ ...base, id: 'old-pending', at: old(31), status: 'pending', decidedAt: '' });
              state.pendingChanges.push({ ...base, id: 'old-done', at: old(20), status: 'approved', decidedAt: old(8) });
              state.pendingChanges.push({ ...base, id: 'fresh', at: old(29), status: 'pending', decidedAt: '' });
              const waiting = PendingChanges.waiting().map(p => p.id);
              App.selectPlayer(App.nonDmRoster()[0].name);
              await PendingChanges.add({ request: '', changes: [{ type: 'quest', id: 'q1', field: 'notes', value: 'A light was seen.' }] });
              const ids = state.pendingChanges.map(p => p.id);
              return { waiting, ids };
            }""")
            check("9 a request older than 30 days is hidden", "old-pending" not in r["waiting"] and "fresh" in r["waiting"], r)
            check("9 old ones are dropped on the next write", "old-pending" not in r["ids"] and "old-done" not in r["ids"] and "fresh" in r["ids"], r)

            # 10
            r = pg.evaluate("""() => {
              const base = Utils.clone(state);
              const a = Utils.clone(state), c = Utils.clone(state);
              const mk = id => ({ id, by: '', byName: 'X', at: new Date().toISOString(), request: '', status: 'pending', decidedBy: '', decidedAt: '', reason: '', changes: [] });
              a.pendingChanges = [...a.pendingChanges, mk('from-a')];
              c.pendingChanges = [...c.pendingChanges, mk('from-c')];
              const m = Store.mergeStates(base, a, c);
              return m.pendingChanges.map(p => p.id);
            }""")
            check("10 two devices' requests both survive a merge", "from-a" in r and "from-c" in r, r)

        check(f"11 no script errors {tag}", not errors, errors)
        b.close()


run(390, 844, True)
run(360, 740, False)
run(1280, 900, False)
print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
