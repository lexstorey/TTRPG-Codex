#!/usr/bin/env python3
"""
tools/v4411-check.py — v44.11 (entries vanishing a second after a refresh).

  1  a device whose offline copy was frozen (a refused save left the mirror)
     and has entries the cloud copy lacks (gods, handouts, crafting) offers
     them back after the first cloud copy lands — an ordinary device whose
     copy merely predates someone else's delete is not asked —
     and "Put them back" restores them for everyone; "Not now" offers again
     next visit, "Leave them out" does not
  2  Undo takes back only its own change: another player's entry saved
     after it survives the undo
  3  the undo stack lives in sessionStorage; an old localStorage stack is
     moved out on load
  4  a refused local save drops the frozen copy and writes the new one
  5  a cloud save that fails marks the device ahead, in the saved copy too

Synthetic records only; the cloud is stubbed. Run:
  python3 -m http.server 8899   (app root)
  python3 tools/v4411-check.py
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


GATE = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); devMode = false;
  Store.saveCloud = async () => true; }"""

PLAYER = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.nonDmRoster()[0].name); devMode = false;
  Store.saveCloud = async () => true; }"""

SEED = """async () => {
  state.gods = [{ id: 'g1', name: 'Dagon', favour: 'Wrathful' }, { id: 'g2', name: 'Lamashtu', favour: 'Unknown' }];
  state.handouts = [{ id: 'h1', name: 'Letter' }, { id: 'h2', name: 'Map scrap' }];
  state.crafting = [{ id: 'c1', name: 'Cloak of the manta ray', progress: 3 }];
  Utils.invalidateDerivedCaches?.(); await Actions.commit('Test seed'); }"""

# The cloud's copy: the same campaign without the gods, one handout and the crafting.
CLOUD = """() => { const d = JSON.parse(JSON.stringify(Store.cloudPayload()));
  d.gods = []; d.handouts = d.handouts.filter(h => h.id === 'h1'); d.crafting = [];
  return d; }"""


def boot(pg, seed=True):
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof StateRecovery !== 'undefined'", timeout=20000)
    pg.wait_for_timeout(600)
    pg.evaluate(GATE)
    if seed:
        pg.evaluate(SEED)
        pg.wait_for_timeout(300)


def apply_cloud(pg, data):
    pg.evaluate("d => Store.applyCloudRow({ data: d, updated_at: new Date().toISOString() }, { silent: true })", data)
    pg.wait_for_timeout(900)


def modal(pg):
    return pg.evaluate("() => { const m = document.querySelector('#modal'); return m && syncState.modalOpen ? { title: (document.querySelector('#modalTitle')?.textContent || '').trim(), text: m.innerText } : null; }")


def gods_shown(pg):
    pg.evaluate("() => { App.go('codex'); App.setCodexOverviewType('other'); App.setCodexSubcategory?.('gods'); }")
    pg.wait_for_timeout(400)
    return pg.evaluate("() => [...document.querySelectorAll('#screen-codex .lrow-list .lrow .lrow-title')].map(x => x.textContent.trim())")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))

        # 1a — a player's ordinary device whose copy predates someone else's
        # delete is not asked: that is a delete, not a loss.
        boot(pg)
        cloud = pg.evaluate(CLOUD)
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof StateRecovery !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(PLAYER)
        apply_cloud(pg, cloud)
        check("1 a player's ordinary device is not asked about entries deleted elsewhere", modal(pg) is None and pg.evaluate("() => state.gods.length") == 0)

        # 1a' — the DM is asked even on an ordinary device. (1a's merge left
        # this device marked ahead, which would merge the gods back instead.)
        pg.evaluate(GATE)
        pg.evaluate(SEED)
        pg.wait_for_timeout(300)
        pg.evaluate("() => { state.meta.localAhead = false; Store.saveLocal(); }")
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof StateRecovery !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(GATE)
        apply_cloud(pg, cloud)
        m = modal(pg)
        check("1 the DM is asked even on an ordinary device", bool(m) and "Dagon" in m["text"], str(m)[:300])
        pg.click("#modal button:has-text('Leave them out')")
        pg.wait_for_timeout(300)

        # 1b — a frozen copy (a refused save left the mirror) is asked.
        pg.evaluate(SEED)
        pg.wait_for_timeout(300)
        pg.evaluate("async () => { await Store.saveMirrorDb({ ...state }); }")
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof StateRecovery !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(GATE)
        check("1 the reloaded device opens with its own copy", pg.evaluate("() => state.gods.length") == 2)
        apply_cloud(pg, cloud)
        m = modal(pg)
        check("1 the cloud copy replaces it", pg.evaluate("() => state.gods.length") == 0)
        check("1 the entries the cloud lacks are offered back", bool(m) and m["title"] == "Entries only this device has", str(m and m["title"]))
        txt = (m or {}).get("text", "")
        check("1 the offer names them by kind", all(s in txt for s in ["Gods · 2", "Dagon", "Lamashtu", "Handouts · 1", "Map scrap", "Crafting projects · 1"]), txt[:300])
        check("1 it does not offer what the cloud has", "Letter" not in txt)
        pg.click("#modal button:has-text('Not now')")
        pg.wait_for_timeout(300)
        check("1 Not now keeps them for the next visit", pg.evaluate("() => Object.values(StateRecovery.pending()).flat().length") == 4)
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof StateRecovery !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(GATE)
        apply_cloud(pg, pg.evaluate("() => Store.cloudPayload()"))
        m = modal(pg)
        check("1 the next visit offers them again", bool(m) and "Dagon" in m["text"])
        pg.click("#recoverRestore")
        pg.wait_for_timeout(600)
        check("1 Put them back restores them", pg.evaluate("() => [state.gods.length, state.handouts.length, state.crafting.length]") == [2, 2, 1])
        check("1 the restore is one change", pg.evaluate("() => UndoHistory.peekLabel()") == "Put back 4 entries from this device")
        shown = gods_shown(pg)
        check("1 the gods show in the Codex", "Dagon" in shown and "Lamashtu" in shown, str(shown))
        apply_cloud(pg, pg.evaluate("() => Store.cloudPayload()"))
        check("1 nothing is offered once they are back", modal(pg) is None)

        # Leave them out.
        pg.evaluate("() => { localStorage.setItem(Campaign.localKey('shacklesRecoveryV1'), JSON.stringify({ gods: [{ id: 'gx', name: 'Norgorber' }] })); StateRecovery.offered = false; }")
        apply_cloud(pg, pg.evaluate("() => Store.cloudPayload()"))
        check("1 a kept entry is offered", "Norgorber" in ((modal(pg) or {}).get("text", "")))
        pg.click("#modal button:has-text('Leave them out')")
        pg.wait_for_timeout(300)
        check("1 Leave them out forgets it", pg.evaluate("() => localStorage.getItem(Campaign.localKey('shacklesRecoveryV1'))") is None
              and pg.evaluate("() => state.gods.some(g => g.id === 'gx')") is False)

        # 2 — Undo takes back only its own change.
        pg.evaluate("""async () => { state.gods.push({ id: 'g3', name: 'Besmara', favour: 'Patron' }); await Actions.commit('Added god'); }""")
        remote = pg.evaluate("() => { const d = JSON.parse(JSON.stringify(Store.cloudPayload())); d.handouts.push({ id: 'h9', name: 'Ransom note' }); return d; }")
        apply_cloud(pg, remote)
        pg.evaluate("async () => { await UndoHistory.undo(); }")
        pg.wait_for_timeout(300)
        r = pg.evaluate("() => ({ gods: state.gods.map(g => g.id), handouts: state.handouts.map(h => h.id) })")
        check("2 Undo removes the god it added", "g3" not in r["gods"] and "g1" in r["gods"], str(r))
        check("2 another player's handout saved since survives the undo", "h9" in r["handouts"], str(r))

        # 3 — the stack is in sessionStorage.
        key = pg.evaluate("() => Campaign.localKey(UNDO_KEY)")
        check("3 the undo stack is in sessionStorage", pg.evaluate("k => !!sessionStorage.getItem(k)", key))
        check("3 and not in localStorage", pg.evaluate("k => localStorage.getItem(k)", key) is None)
        pg.evaluate("k => localStorage.setItem(k, JSON.stringify([{ label: 'old', snapshot: {} }]))", key)
        pg.reload(wait_until="load")
        pg.wait_for_function("() => typeof StateRecovery !== 'undefined' && !!state", timeout=20000)
        pg.wait_for_timeout(600)
        check("3 an old localStorage stack is moved out on load", pg.evaluate("k => localStorage.getItem(k)", key) is None)
        check("3 a reload in the tab keeps the stack", pg.evaluate("() => UndoHistory.canUndo()"))
        pg.evaluate(GATE)

        # 4 — a refused local save does not leave the frozen copy.
        res = pg.evaluate("""() => { const k = Campaign.localKey(STORAGE_KEY), orig = Storage.prototype.setItem; let refused = 0;
          Storage.prototype.setItem = function (key, v) { if (this === localStorage && key === k && localStorage.getItem(k) !== null) { refused++; throw new DOMException('full', 'QuotaExceededError'); } return orig.call(this, key, v); };
          state.campaign.currentDay = 777; const ok = Store.saveLocal(); Storage.prototype.setItem = orig;
          return { ok, refused, day: JSON.parse(localStorage.getItem(k) || '{}').campaign?.currentDay }; }""")
        check("4 a refused write drops the old copy and saves the new one", res["refused"] == 1 and res["ok"] is True and res["day"] == 777, str(res))

        # 5 — a failed cloud save marks the device ahead.
        res = pg.evaluate("""async () => { const keepReady = cloudReady, keepClient = supabaseClient, keepSync = Cloud.syncImagesToStorage, keepSave = Store.saveCloud;
          delete Store.saveCloud; Store.saveCloud = Object.getPrototypeOf(Store).saveCloud || keepSave;
          cloudReady = true; Cloud.syncImagesToStorage = async () => {};
          supabaseClient = { from() { return { update() { throw new Error('network down'); }, upsert() { throw new Error('network down'); } }; } };
          state.meta.cloudUpdatedAt = state.meta.cloudUpdatedAt || '2026-10-16T00:00:00.000Z'; state.meta.localAhead = false;
          const saved = await Store._saveCloudNow({ changeSummary: 'test' });
          const stored = JSON.parse(localStorage.getItem(Campaign.localKey(STORAGE_KEY)) || '{}');
          cloudReady = keepReady; supabaseClient = keepClient; Cloud.syncImagesToStorage = keepSync; Store.saveCloud = keepSave;
          return { saved, ahead: state.meta.localAhead, storedAhead: stored.meta?.localAhead }; }""")
        check("5 a failed cloud save marks the device ahead", res["saved"] is False and res["ahead"] is True and res["storedAhead"] is True, str(res))

        check("no JS errors", not errors, "; ".join(errors[:3]))
        b.close()

    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
