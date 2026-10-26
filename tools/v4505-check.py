#!/usr/bin/env python3
"""
tools/v4505-check.py — v45.5 (design/structure step 9: deleting a campaign,
its 30-day cloud backup, and importing a backup as a new campaign).

The cloud is replaced by an in-memory backend (CampaignVault.backend), so
nothing here touches a real project.

  1  the first campaign can't be deleted; a player can't start a delete
  2  three steps: the exact name (Next stays off until it matches, case and
     all), the alphabet, then "Are you sure you want to delete all campaign
     files for [name]?"; Cancel at any step changes nothing
  3  Delete: the backup row holds the whole campaign; the campaign's row
     becomes the deleted marker; it leaves the campaign list; this device's
     own copies of it are removed
  4  if the backup can't be read back, nothing else happens
  5  a device that still has the campaign open sees the marker, says so,
     and never saves again
  6  dev mode lists the deleted campaign with its days left and restores it
     exactly; outside dev mode the list and Restore are refused
  7  a backup older than 30 days is removed with its pictures when the list
     is opened
  8  Import as a new campaign: the campaign is registered, the file waits on
     this device, and the first time the campaign opens it is filled from
     the file, then the file is dropped

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4505-check.py
"""
import json
import os
import sys
import tempfile

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


FAKE = """() => { const rows = new Map(), files = new Map(); let registry = Campaign.registry().concat([{ slug: 'ptolus', name: 'Ptolus', accessHash: '', createdAt: '' }]);
  Campaign.cacheRegistry(registry);
  const clone = v => JSON.parse(JSON.stringify(v));
  window.__v = { rows, files, reg: () => registry, deleteAllowed: false, breakTrash: false };
  CampaignVault.backend = { available: () => true,
    async getRow(id) { if (__v.breakTrash && id.startsWith('__trash:')) return null; return rows.has(id) ? { id, data: clone(rows.get(id)) } : null; },
    async putRow(id, data) { rows.set(id, clone(data)); },
    async listRows(p) { return [...rows].filter(([k]) => k.startsWith(p)).map(([id, data]) => ({ id, data: clone(data) })); },
    async deleteRow(id) { if (!__v.deleteAllowed) throw new Error('no delete policy'); rows.delete(id); },
    async removeFolder(f) { let n = 0; for (const k of [...files.keys()]) if (k.startsWith(f + '/')) { files.delete(k); n++; } return n; },
    async getRegistry() { return clone(registry); }, async saveRegistry(r) { registry = clone(r); Campaign.cacheRegistry(r); } };
  rows.set('ptolus', { campaign: { name: 'Ptolus' }, npcs: [{ id: 'n1', name: 'Mother Darkness' }], quests: [{ id: 'q1', title: 'Below the city' }] });
  files.set('ptolus/npcs/n1.webp', 1); files.set('ptolus/maps/m1.webp', 1); files.set('the-eternal/npcs/x.webp', 1);
  Campaign.__forgot = 0; Campaign.forget = () => { Campaign.__forgot++; }; }"""


def nxt(pg):
    return pg.evaluate("() => document.getElementById('vaultNext')?.disabled")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844})
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof CampaignVault !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(500)
        pg.evaluate("""async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
          App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true; }""")
        pg.evaluate(FAKE)

        # 1
        check("1 the first campaign can't be deleted", pg.evaluate("() => CampaignVault.canDelete()") is False)
        pg.evaluate("() => Forms.campaignAdmin()"); pg.wait_for_timeout(200)
        check("1 settings say so", "The first campaign can" in pg.inner_text("#screen-more"))
        pg.evaluate("() => Modal.close()")
        pg.evaluate("() => { Campaign.slug = 'ptolus'; }")
        pg.evaluate("() => { App.selectPlayer(App.nonDmRoster()[0].name); Forms.deleteCampaign(); }"); pg.wait_for_timeout(200)
        check("1 a player can't start a delete", pg.locator("#vaultName").count() == 0)
        pg.evaluate("() => { App.selectPlayer(App.dmRosterEntry().name); Modal.close(); }")

        # 2
        before_rows = pg.evaluate("() => JSON.stringify([...__v.rows])"); before_reg = pg.evaluate("() => JSON.stringify(__v.reg())")
        pg.evaluate("() => Forms.deleteCampaign()"); pg.wait_for_timeout(200)
        check("2 step 1 asks for the name, Next off", "type the campaign's name" in pg.inner_text("#modal").lower() and nxt(pg) is True)
        pg.fill("#vaultName", "ptolus"); check("2 the wrong case keeps Next off", nxt(pg) is True)
        pg.fill("#vaultName", "Ptolus"); check("2 the exact name turns Next on", nxt(pg) is False)
        pg.click("#vaultNext"); pg.wait_for_timeout(200)
        check("2 step 2 asks for the alphabet", "abcdefghijklmnopqrstuvwxyz" in pg.inner_text("#modal").lower() and nxt(pg) is True)
        pg.fill("#vaultAlphabet", "abcdefghijklmnopqrstuvwxy"); check("2 a short alphabet keeps Next off", nxt(pg) is True)
        pg.fill("#vaultAlphabet", "abcdefghijklmnopqrstuvwxyz"); check("2 the whole alphabet turns Next on", nxt(pg) is False)
        pg.click("#vaultNext"); pg.wait_for_timeout(200)
        t3 = pg.inner_text("#modal")
        check("2 step 3: are you sure … for Ptolus?", "Are you sure you want to delete all campaign files for Ptolus?" in t3, t3[:200])
        pg.click("#modal button.secondary"); pg.wait_for_timeout(200)
        check("2 Cancel changes nothing", pg.evaluate("() => JSON.stringify([...__v.rows])") == before_rows and pg.evaluate("() => JSON.stringify(__v.reg())") == before_reg)

        # 4 — backup can't be confirmed
        pg.evaluate("() => { __v.breakTrash = true; }")
        err = pg.evaluate("async () => { try { await CampaignVault.deleteCampaign('ptolus'); return 'no error'; } catch (e) { return e.message; } }")
        pg.evaluate("() => { __v.breakTrash = false; __v.rows.delete('__trash:ptolus'); }")
        check("4 an unconfirmed backup stops the delete", "couldn" in err and pg.evaluate("() => !__v.rows.get('ptolus').__deleted") and pg.evaluate("() => JSON.stringify(__v.reg())") == before_reg, err)

        # 3 — the real delete through the UI
        pg.evaluate("() => { localStorage.setItem('shacklesWebStateV15::ptolus', '{}'); localStorage.setItem('shacklesSomethingV1::ptolus', '1'); localStorage.setItem('keepMe', '1'); }")
        pg.evaluate("() => Forms.deleteCampaign()"); pg.fill("#vaultName", "Ptolus"); pg.click("#vaultNext"); pg.wait_for_timeout(150)
        pg.fill("#vaultAlphabet", "abcdefghijklmnopqrstuvwxyz"); pg.click("#vaultNext"); pg.wait_for_timeout(150)
        pg.click("#vaultNext"); pg.wait_for_timeout(1600)
        r = pg.evaluate("""() => ({ trash: __v.rows.get('__trash:ptolus'), live: __v.rows.get('ptolus'), reg: __v.reg().map(x => x.slug),
          local: [localStorage.getItem('shacklesWebStateV15::ptolus'), localStorage.getItem('shacklesSomethingV1::ptolus'), localStorage.getItem('keepMe')], forgot: Campaign.__forgot })""")
        check("3 the backup holds the whole campaign", r["trash"]["state"] == {"campaign": {"name": "Ptolus"}, "npcs": [{"id": "n1", "name": "Mother Darkness"}], "quests": [{"id": "q1", "title": "Below the city"}]} and r["trash"]["entry"]["name"] == "Ptolus", json.dumps(r["trash"])[:200])
        check("3 the campaign row becomes the deleted marker", r["live"].get("__deleted") is True and "npcs" not in r["live"], json.dumps(r["live"]))
        check("3 it leaves the campaign list", "ptolus" not in r["reg"], json.dumps(r["reg"]))
        check("3 this device's copies are removed (and nothing else)", r["local"] == [None, None, "1"], json.dumps(r["local"]))
        check("3 the app goes back to choosing a campaign", r["forgot"] == 1)
        check("3 pictures are kept for the 30 days", pg.evaluate("() => __v.files.has('ptolus/npcs/n1.webp')"))

        # 5 — another device
        pg.evaluate("() => { Store._campaignDeleted = false; Modal.close(); }")
        o = pg.evaluate("async () => { const a = Store.applyCloudRow({ data: { __deleted: true } }); const s = await Store._saveCloudNow({}); return [a, s, Store.isCampaignDeleted(), document.getElementById('modalTitle')?.textContent]; }")
        check("5 a device with it open stops and never saves", o[0] is False and o[1] is False and o[2] is True and o[3] == "This campaign was deleted", json.dumps(o))
        pg.evaluate("() => { Store._campaignDeleted = false; Modal.close(); }")

        # 6 — restore
        pg.evaluate("() => { devMode = false; }")
        refused = pg.evaluate("async () => { try { await CampaignVault.restore('ptolus'); return 'restored'; } catch (e) { return e.message; } }")
        check("6 Restore needs dev mode", "dev mode" in refused, refused)
        pg.evaluate("() => { devMode = true; Forms.switchCampaign(); }"); pg.wait_for_timeout(200)
        check("6 Switch campaign shows Deleted campaigns in dev mode", "Deleted campaigns" in pg.inner_text("#modal"))
        pg.evaluate("() => Forms.deletedCampaigns()"); pg.wait_for_timeout(500)
        lst = pg.inner_text("#modal")
        check("6 the list shows Ptolus with 30 days left", "Ptolus" in lst and "30 days left" in lst, lst[:200])
        pg.click("#modal .vault-row button"); pg.wait_for_timeout(500)
        r = pg.evaluate("() => ({ live: __v.rows.get('ptolus'), reg: __v.reg().map(x => x.slug), trash: __v.rows.get('__trash:ptolus') })")
        check("6 restored exactly", r["live"] == {"campaign": {"name": "Ptolus"}, "npcs": [{"id": "n1", "name": "Mother Darkness"}], "quests": [{"id": "q1", "title": "Below the city"}]} and "ptolus" in r["reg"], json.dumps(r)[:200])
        check("6 the backup is spent (no second copy kept)", r["trash"].get("restored") is True and "state" not in r["trash"])

        # 7 — expiry
        pg.evaluate("""() => { const old = new Date(Date.now() - 31 * 86400000).toISOString();
          __v.rows.set('__trash:old-game', { kind: 'trash', slug: 'old-game', entry: { slug: 'old-game', name: 'Old game' }, deletedAt: old, state: { npcs: [] } });
          __v.files.set('old-game/npcs/a.webp', 1); __v.files.set('old-game/maps/b.webp', 1); }""")
        names = pg.evaluate("async () => (await CampaignVault.listDeleted()).map(t => t.slug)")
        r = pg.evaluate("() => ({ files: [...__v.files.keys()].filter(k => k.startsWith('old-game/')), row: __v.rows.get('__trash:old-game'), other: __v.files.has('the-eternal/npcs/x.webp') })")
        check("7 an expired backup isn't listed", "old-game" not in names, json.dumps(names))
        check("7 its pictures are removed, other campaigns' are not", r["files"] == [] and r["other"] is True, json.dumps(r))
        check("7 its row is emptied when the table can't delete", r["row"] == {"kind": "trash", "slug": "old-game", "purged": True, "purgedAt": r["row"].get("purgedAt")}, json.dumps(r["row"]))
        pg.evaluate("() => { __v.deleteAllowed = true; __v.rows.set('__trash:older', { kind: 'trash', slug: 'older', deletedAt: new Date(Date.now() - 40 * 86400000).toISOString(), state: {} }); }")
        pg.evaluate("async () => CampaignVault.listDeleted()")
        check("7 and deleted when it can", pg.evaluate("() => !__v.rows.has('__trash:older')"))
        pg.evaluate("() => { devMode = false; Campaign.slug = 'the-eternal'; }")

        # 8 — import as a new campaign
        backup = {"app": "the-eternal", "kind": "backup", "data": {"campaign": {"name": "Imported", "currentDay": 5}, "ship": {"name": "Sea Wolf"},
                  "npcs": [{"id": "x1", "name": "Imported Imp"}], "quests": [{"id": "x2", "title": "Imported quest", "status": "Active"}]}}
        f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False); json.dump(backup, f); f.close()
        pg.evaluate("() => Forms.importCampaign()"); pg.wait_for_timeout(200)
        pg.set_input_files("#importCampaignFile", f.name)
        pg.fill("#newCampaignName", "Rise of the Runelords"); pg.fill("#newCampaignSlug", "runelords")
        pg.fill("#newCampaignPw", "secret1"); pg.fill("#newCampaignPw2", "secret1")
        pg.click("#modal button.primary"); pg.wait_for_timeout(1200)
        r = pg.evaluate("async () => ({ reg: Campaign.registry().map(x => x.slug), pending: !!(await CampaignVault.pending.get('runelords')) })")
        check("8 the new campaign is registered and its file waits here", "runelords" in r["reg"] and r["pending"], json.dumps(r))
        # open it on this device: select, reload, pass the password gate
        pg.evaluate("() => { localStorage.setItem('shacklesCampaignV1', 'runelords'); }")
        sel_key = pg.evaluate("() => (typeof CAMPAIGN_SELECTION_KEY !== 'undefined') ? CAMPAIGN_SELECTION_KEY : ''")
        pg.evaluate(f"() => localStorage.setItem('{sel_key}', 'runelords')")
        pg.reload(wait_until="load"); pg.wait_for_timeout(1500)
        if pg.locator("#accessPassword").is_visible():
            pg.fill("#accessPassword", "secret1"); pg.press("#accessPassword", "Enter")
        pg.wait_for_function("() => (state.npcs || []).some(n => n.name === 'Imported Imp')", timeout=15000)
        r = pg.evaluate("async () => ({ slug: Campaign.slug, npcs: state.npcs.map(n => n.name), quests: state.quests.map(q => q.title), pending: !!(await CampaignVault.pending.get('runelords')) })")
        check("8 opening it fills it from the file", r["slug"] == "runelords" and r["npcs"] == ["Imported Imp"] and r["quests"] == ["Imported quest"], json.dumps(r))
        check("8 the file is dropped after use", r["pending"] is False)
        os.unlink(f.name)
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
