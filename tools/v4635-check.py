#!/usr/bin/env python3
"""
tools/v4635-check.py — v46.35 (deleted people offered back with dead pictures).

On 29 November the DM deleted six people (their pictures went from Storage
with them). On 11 December a device of the DM's with an older copy offered
them back as "entries only this device has", they were put back, and every
picture was a broken link. The campaign's log already says they were deleted.

  1  the DM's device does not offer an entry the cloud's log says was deleted
     after its last edit (by name, title or id)
  2  an entry edited after that delete, or never deleted, is still offered
  3  a pending list saved before this release is filtered the same way
  4  a device with no merge base (its save failed days ago) no longer wins
     every clash: on 11 December Guy's phone put the campaign back to 4
     December (coins, two completed quests, the battle stage). Newer stamps
     win, an unstamped clash goes to the cloud, entries only it has are kept

Synthetic records only; the cloud is stubbed. Run:
  python3 -m http.server 8899   (app root)
  python3 tools/v4635-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


READY = "() => typeof state !== 'undefined' && !!state && typeof StateRecovery !== 'undefined'"
GATE = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); devMode = false;
  Store.saveCloud = async () => true; }"""

SEED = """async () => {
  const old = '2026-11-20T09:00:00.000Z';
  state.npcs = (state.npcs || []).filter(n => !/^t-/.test(n.id)).concat([
    { id: 't-brak', name: 'Brak the breaker', updatedAt: old },
    { id: 't-silk', name: 'Silk Knife', updatedAt: old },
    { id: 't-pip', name: 'Pip and Squeek', updatedAt: old },
    { id: 't-keep', name: 'Lost but wanted', updatedAt: old },
  ]);
  state.quests = (state.quests || []).filter(q => q.id !== 't-q').concat([{ id: 't-q', title: 'The arena', updatedAt: old }]);
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed');
  state.meta.localAhead = false; Store.saveLocal(); }"""

# The cloud: all five gone. Its log deletes Brak by name, Silk Knife by id,
# the quest by title, and Pip by name but BEFORE Pip's last edit.
CLOUD = """() => { const d = JSON.parse(JSON.stringify(Store.cloudPayload()));
  d.npcs = d.npcs.filter(n => !/^t-/.test(n.id)); d.quests = d.quests.filter(q => q.id !== 't-q');
  const at = '2026-11-29T00:20:00.000Z';
  d.log = [
    { id: 'l1', at, action: 'Deleted NPC', player: 'Dave', details: { name: 'Brak the breaker' } },
    { id: 'l2', at, action: 'Deleted NPC', player: 'Dave', details: { name: 't-silk' } },
    { id: 'l3', at, action: 'Deleted quest', player: 'Dave', details: { title: 'The arena' } },
    { id: 'l4', at: '2026-11-01T00:00:00.000Z', action: 'Deleted NPC', player: 'Dave', details: { name: 'Pip and Squeek' } },
  ].concat(d.log || []);
  return d; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_context(viewport={"width": 390, "height": 844}).new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(GATE)
        pg.evaluate("() => localStorage.removeItem(Campaign.localKey('shacklesRecoveryV1'))")
        pg.evaluate(SEED)
        pg.wait_for_timeout(300)
        cloud = pg.evaluate(CLOUD)
        pg.reload(wait_until="load")
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(GATE)
        pg.evaluate("d => Store.applyCloudRow({ data: d, updated_at: new Date().toISOString() }, { silent: true })", cloud)
        pg.wait_for_timeout(1200)
        m = pg.evaluate("() => syncState.modalOpen ? document.querySelector('#modal').innerText : ''")
        check("1 the DM is still asked about entries that were lost", "Lost but wanted" in m, m[:200])
        check("1 a person deleted by name is not offered", "Brak the breaker" not in m)
        check("1 a person deleted by id is not offered", "Silk Knife" not in m)
        check("1 a quest deleted by title is not offered", "The arena" not in m)
        check("2 an entry edited after its delete is still offered", "Pip and Squeek" in m)
        pend = pg.evaluate("() => Object.values(StateRecovery.pending()).flat().map(r => r.id).sort()")
        check("1 what is kept to offer again is the same", pend == ["t-keep", "t-pip"], str(pend))
        pg.evaluate("() => Modal.close()")

        # 3 — a list saved by v46.34 (unfiltered) is filtered against the log too.
        pg.evaluate("""d => { state.log = d.log.concat(state.log || []);
          localStorage.setItem(Campaign.localKey('shacklesRecoveryV1'), JSON.stringify({ npcs: [
            { id: 't-brak', name: 'Brak the breaker', updatedAt: '2026-11-20T09:00:00.000Z' },
            { id: 't-keep', name: 'Lost but wanted', updatedAt: '2026-11-20T09:00:00.000Z' } ] })); }""", cloud)
        pend = pg.evaluate("() => Object.values(StateRecovery.pending()).flat().map(r => r.id)")
        check("3 an older saved list drops what the log deleted", pend == ["t-keep"], str(pend))
        # 4 — the Guy case, through the real applyCloudRow path.
        r = pg.evaluate("""() => {
          const old = '2026-12-04T13:14:00.000Z', newer = '2026-12-06T20:15:00.000Z';
          state.playerCoins = { Alana: { gold: 0, silver: 0, inspiration: 0, updatedAt: '2026-11-20T14:52:55.000Z' },
                                Guy: { gold: 1, silver: 2, inspiration: 1, updatedAt: old } };
          state.quests = (state.quests || []).filter(q => !/^g-/.test(q.id)).concat([
            { id: 'g-q', title: 'Kill the cows', status: 'Active', updatedAt: '2026-09-01T00:00:00.000Z' },
            { id: 'g-mine', title: 'Edited here', status: 'Active', notes: 'mine', updatedAt: '2026-12-11T08:00:00.000Z' }]);
          state.npcs = (state.npcs || []).concat([{ id: 'g-new', name: 'Only on this phone', updatedAt: old }]);
          state.battle = Object.assign({}, state.battle || {}, { stage: 'sailing', at: '2026-11-25T21:16:00.000Z' });
          state.day = 140;
          const theirs = JSON.parse(JSON.stringify(Store.cloudPayload()));
          theirs.playerCoins.Alana = { gold: 0, silver: 9, inspiration: 1, updatedAt: '2026-12-04T13:15:11.000Z' };
          theirs.quests.find(q => q.id === 'g-q').status = 'Completed'; theirs.quests.find(q => q.id === 'g-q').updatedAt = newer;
          const mine = theirs.quests.find(q => q.id === 'g-mine'); mine.notes = 'older cloud'; mine.updatedAt = '2026-12-01T00:00:00.000Z';
          theirs.npcs = theirs.npcs.filter(n => n.id !== 'g-new');
          theirs.battle.stage = 'combat'; theirs.battle.at = '2026-12-04T13:17:37.000Z';
          theirs.day = 147;
          Store._syncBase = null; state.meta.localAhead = true;
          Store.saveCloud = async () => true;
          Store.applyCloudRow({ data: theirs, updated_at: '2026-12-11T08:17:00.000Z' }, { silent: true });
          const q = id => state.quests.find(x => x.id === id);
          return { alana: state.playerCoins.Alana.silver, guy: state.playerCoins.Guy.silver, cows: q('g-q').status,
                   mine: q('g-mine').notes, kept: !!state.npcs.find(n => n.id === 'g-new'), stage: state.battle.stage, day: state.day };
        }""")
        check("4 newer coins from another device survive", r["alana"] == 9, str(r))
        check("4 coins only this device changed stay", r["guy"] == 2, str(r))
        check("4 a quest completed elsewhere stays completed", r["cows"] == "Completed", str(r))
        check("4 the battle stage set elsewhere stays", r["stage"] == "combat", str(r))
        check("4 an unstamped plain value goes to the cloud", r["day"] == 147, str(r))
        check("4 a record edited here more recently keeps this device's edit", r["mine"] == "mine", str(r))
        check("4 an entry only this device has is kept", r["kept"] is True, str(r))

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
