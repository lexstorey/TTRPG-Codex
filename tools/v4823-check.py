#!/usr/bin/env python3
"""tools/v4823-check.py — v48.23: what was given away or sold stays gone (101).

In the test campaign the ship's compass went to a player from the Ask box; the next time the DM's other
copy opened it offered the ship's old one back as an entry only that device had, and then there were two.
Every change now writes on its log line which ids it took out (`gone`) and which of those it put back.
  offer   two browsers, one made-up cloud: things sold, given, taken, returned and used up are not
          offered back by a copy from before; something really lost still is, and so is something
          whose removal was undone
  lost    a device whose saves failed merges with nothing to compare with: what was given or removed on
          either side doesn't come back, a sale isn't half kept, and what only one side has is kept
  log     Undo keeps every line; a line holds ids only, never a tie's; lines written before this release count by name

Made-up things only, never the production project: the cloud is answered here (v4809's). Run a server at
the repo root on 8899 (or set BASE_URL). Parts: offer lost log"""
import importlib.util
import os
import sys

from playwright.sync_api import sync_playwright

spec = importlib.util.spec_from_file_location("v4809", os.path.join(os.path.dirname(os.path.abspath(__file__)), "v4809-check.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
check, Cloud, FAKE, SEED = base.check, base.Cloud, base.FAKE, base.SEED

ITEMS = """() => {
  const at = '2026-12-01T09:00:00.000Z', it = (id, name, more) => ({ id, name, type: 'Other', rarity: 'mundane', price: 10, qty: 1, note: '', updatedAt: at, ...more });
  state.loot = [it('l-compass', 'Brass compass'), it('l-brandy', 'Cask of brandy', { qty: 2 }), it('l-rope', 'Silk rope'), it('l-bell', 'Cracked bell'), it('l-lamp', 'Storm lamp'), it('l-map', 'Torn map'), it('l-coin', 'Odd coin')];
  state.playerItems = [it('p-cloak', 'Grey cloak', { owner: 'Bea' }), it('p-ring', 'Iron ring', { owner: 'Colm' })];
  state.resources.find(r => r.id === 'shipGold').qty = 100;
}"""
SETTLE = "async () => { for (let i = 0; i < 60 && (syncState.saving || Store.hasLocalChanges()); i++) await __wait(50); }"
NAMES = "() => ({ loot: state.loot.map(x => x.id).sort(), held: state.playerItems.map(x => x.name + ' · ' + x.owner).sort(), gold: state.resources.find(r => r.id === 'shipGold').qty })"


class Device:
    def __init__(self, b, cloud, errors, who):
        self.who = who
        self.ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        self.ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4823_fixture' }};")
        self.refuse = False
        self.ctx.route(f"{FAKE}/**", lambda r: r.abort() if self.refuse and r.request.method in ("PATCH", "POST") else cloud.handle(r))
        self.pg = self.ctx.new_page()
        self.pg.set_default_timeout(8000)
        self.pg.on("pageerror", lambda e: errors.append(str(e)))
        self.open()

    def open(self):
        pg = self.pg
        pg.goto(base.BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof TidyNotes !== 'undefined' && !!state", timeout=20000)
        pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); document.body.style.overflow = ''; }")
        pg.evaluate(base.HELP)
        pg.evaluate(base.JOIN)
        pg.evaluate(f"() => {{ if (state.roster.some(r => r.name === '{self.who}')) __as('{self.who}'); App.startApp(); }}")
        pg.wait_for_function("() => cloudReady", timeout=10000)
        pg.wait_for_timeout(500)

    def do(self, js, arg=None):
        return self.pg.evaluate(js, arg)


def table(p):
    cloud, b, errors = Cloud(), p.chromium.launch(), []
    dm = Device(b, cloud, errors, "Ines")
    dm.do(SEED)
    dm.do(ITEMS)
    dm.do("async () => { __dm(); await Store.saveCloud({ force: true, changeSummary: 'Set up' }); fresh(); }")
    bea = Device(b, cloud, errors, "Bea")
    bea.do("async () => { await Store.pullCloud({ silent: true }); __as('Bea'); Store.saveLocal(); fresh(); }")
    return cloud, b, errors, dm, bea


GIVE = """async () => {
  const say = async q => { const r = AskTreasure.read(q, AskBox._marks(q)); if (!r || !r.changes || !r.changes.length) return 'not read: ' + q; return (await AskTreasure.apply(r.changes[0], q)) === true ? '' : 'not made: ' + q; };
  const out = [await say('Give Wren the brass compass'), await say('We sold 2 casks of brandy for 80 gold')];
  Forms.takeLoot('l-rope'); document.getElementById('takeOwner').value = 'Bea'; await Actions.confirmTakeLoot('l-rope');
  await Actions.confirmRemoveLoot('l-bell');
  await Actions.returnPlayerItem('p-ring');
  await Actions.confirmRemoveLoot('l-lamp'); await UndoHistory.undo();
  return out.filter(Boolean);
}"""


def offer(p):
    cloud, b, errors, dm, bea = table(p)
    # The DM's copy stays as it was: closed, while Bea's device makes the changes.
    dm.pg.goto("about:blank")
    r = bea.do(GIVE)
    bea.do(SETTLE)
    check("offer: Bea's changes were made", r == [], r)
    have = bea.do(NAMES)
    check("offer: and are what was asked", have["held"] == ["Brass compass · Bea", "Grey cloak · Bea", "Silk rope · Bea"] and "l-lamp" in have["loot"] and have["gold"] == 180, have)
    # Something goes from the cloud with no change saying so (the fault 101 exists for), and so does the lamp.
    row = next(r for r in cloud.rows.values() if r["data"].get("loot"))
    row["data"]["loot"] = [x for x in row["data"]["loot"] if x["id"] not in ("l-map", "l-lamp")]
    dm.open()
    dm.pg.wait_for_timeout(1300)
    m = dm.do("() => ({ text: syncState.modalOpen ? document.getElementById('modal').innerText : '', ids: Object.values(StateRecovery.pending()).flat().map(r => r.id).sort() })")
    check("offer: only what was really lost is offered, the undone one too", m["ids"] == ["l-lamp", "l-map"], m)
    check("offer: and the dialog says the same", "Torn map" in m["text"] and not any(w in m["text"] for w in ("compass", "brandy", "rope", "bell", "ring")), m["text"][:400])
    dm.pg.click("#recoverRestore")
    dm.pg.wait_for_timeout(300)
    dm.do(SETTLE)
    r = dm.do(NAMES)
    check("offer: Put them back gives one of each", r["held"] == have["held"] and sum(x == "l-map" for x in r["loot"]) == 1 and not {"l-compass", "l-brandy", "l-rope", "l-bell"} & set(r["loot"]), r)
    check("offer: no page errors", not [e for e in errors if "Transition was" not in e], errors)
    b.close()


def lost(p):
    cloud, b, errors, dm, bea = table(p)
    # Bea's saves fail; she sells the brandy and finds a shell. The DM removes the bell meanwhile.
    bea.refuse = True
    bea.do("async () => { document.body.insertAdjacentHTML('beforeend', '<input id=sellAmount value=80><input id=sellQty value=2>'); await Actions.confirmSellLoot('l-brandy'); state.loot.push({ id: 'l-shell', name: 'Pink shell', type: 'Other', rarity: 'mundane', price: 1, qty: 1, note: '', updatedAt: new Date().toISOString() }); await Actions.commit('Added loot', { name: 'Pink shell' }); Forms.takeLoot('l-rope'); document.getElementById('takeOwner').value = 'Bea'; await Actions.confirmTakeLoot('l-rope'); }")
    bea.pg.wait_for_timeout(300)
    check("lost: Bea's save failed", any(x["id"] == "l-brandy" for r in cloud.rows.values() for x in r["data"].get("loot", [])))
    bea.pg.goto("about:blank")
    dm.do("async () => { await Actions.confirmRemoveLoot('l-bell'); state.loot.push({ id: 'l-hook', name: 'Boat hook', type: 'Other', rarity: 'mundane', price: 1, qty: 1, note: '', updatedAt: new Date().toISOString() }); await Actions.commit('Added loot', { name: 'Boat hook' }); }")
    dm.do(SETTLE)
    bea.refuse = False
    bea.open()
    bea.pg.wait_for_timeout(500)
    r = bea.do(NAMES)
    check("lost: what Bea took is hers, once", "l-rope" not in r["loot"] and "Silk rope · Bea" in r["held"], r)
    check("lost: the sale that never reached the cloud is not half kept", ("l-brandy" in r["loot"]) == (r["gold"] == 100), r)
    check("lost: what the DM removed stays gone", "l-bell" not in r["loot"], r)
    check("lost: what only one side has is kept", {"l-shell", "l-hook", "l-compass"} <= set(r["loot"]), r)
    # Only an id that was taken out after its last edit goes.
    r = bea.do("""() => {
      const at = '2026-12-05T00:00:00.000Z', row = (id, updatedAt) => ({ id, name: id, updatedAt });
      const log = [{ id: 'g', at, action: 'Sold loot', gone: ['a', 'b', 'c'], details: {} }, { id: 'h', at: '2026-12-06T00:00:00.000Z', action: 'Undid: Sold loot', back: ['c'], details: {} }];
      const L = { loot: [row('a', '2026-12-01T00:00:00.000Z'), row('b', '2026-12-07T00:00:00.000Z'), row('c', '2026-12-01T00:00:00.000Z'), row('d', '')], log: [] }, R = { loot: [row('z', '')], log };
      const ids = s => s.loot.map(x => x.id).sort().join(' ');
      return [ids(Store.mergeStates(null, L, R)), ids(Store.mergeStates(null, R, L)), L.loot.length];
    }""")
    check("lost: an edit since, or an Undo, keeps it", r == ["b c d z", "b c d z", 4], r)
    check("lost: no page errors", not [e for e in errors if "Transition was" not in e], errors)
    b.close()


def log(p):
    cloud, b, errors, dm, bea = table(p)
    r = dm.do("""async () => {
      const last = () => { const { gone = [], back = [], details } = state.log[0]; return { gone, back, details: Object.keys(details) }; }, out = {};
      await Actions.confirmRemoveLoot('l-map');
      await Actions.confirmRemoveLoot('l-coin'); out.removed = last();
      await UndoHistory.undo(); out.kept = state.log.slice(0, 3).map(e => e.action).join() === 'Undid: Removed loot,Removed loot,Removed loot'; out.undone = last();
      state.campaign.currentDay++; await Actions.commit('Passed a day', {}); out.other = last();
      Ties.edit('npc:mira', 'npc:rook'); Ties.toggle('rival'); Ties.secret(); await Ties.save();
      state.ties = []; await Actions.commit('Took a tie off', {}); out.tie = last();
      return out;
    }""")
    check("log: a removal is written by id, out of sight", r["removed"] == {"gone": ["l-coin"], "back": [], "details": ["name"]}, r["removed"])
    check("log: Undo writes that it came back", r["undone"]["back"] == ["l-coin"] and r["undone"]["gone"] == [], r["undone"])
    check("log: and leaves the lines before it alone", r["kept"], r)
    check("log: any other change adds nothing", r["other"]["gone"] == [] and r["other"]["back"] == [], r["other"])
    check("log: a tie's id is never written", r["tie"]["gone"] == [], r["tie"])
    r = dm.do("""() => {
      const old = '2026-12-01T00:00:00.000Z', at = '2026-12-02T00:00:00.000Z', row = (id, name) => ({ id, name, updatedAt: old });
      const from = { loot: [row('a', 'Compass'), row('b', 'Brandy'), row('c', 'Lamp'), row('e', 'Kept')], playerItems: [row('d', 'Ring')] };
      const say = (action, name) => ({ id: action, at, action, details: { name } });
      return Object.values(StateRecovery.missing(from, { loot: [], playerItems: [], log: [say('Player took loot', 'Compass'), say('Sold loot', 'Brandy'), say('Removed loot', 'Lamp'), say('Returned item to ship loot', 'Ring'), say('Edited loot', 'Kept')] })).flat().map(r => r.id);
    }""")
    check("log: lines from before count by name", r == ["e"], r)
    check("log: no page errors", not [e for e in errors if "Transition was" not in e], errors)
    b.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for part in sys.argv[1:] or ["offer", "lost", "log"]:
            globals()[part](p)
    print("PASS" if not base.fails else f"FAIL — {base.fails}")
    sys.exit(1 if base.fails else 0)
