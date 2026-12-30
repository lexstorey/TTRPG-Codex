#!/usr/bin/env python3
"""tools/v4900-check.py — v49.0: the cloud checks the party password (04b, 05, 13, 26, 108, 115, 116, 132).

A made-up cloud with the lock on it (tools/lock_cloud.py), and several browsers as people's devices:
  gate      a new phone: the campaigns' names, a wrong password, too many, the right one, the party's own
            names, straight in next time, in with no wifi, and nothing secret left on the phone
  seat      the DM's password at the gate and at the DM's seat; the party's doesn't take it; changing it
  change    a new party password: the others are asked again, and what they changed meanwhile is saved
  keep      signing out, staying signed in or not, a full phone, and a sign-in the cloud has tidied away
  campaign  starting one, from inside and from outside; renaming, deleting and putting back
  ask       the shared Ask box still opens with the party password, and after it changes

Made-up people only, and never the production project. Run a server at the repo root on 8899 (or set
BASE_URL). LOCK_CLOUD=path/to/module.py runs it against another Cloud with the same face."""
import importlib.util
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
spec = importlib.util.spec_from_file_location("lock_cloud", os.environ.get("LOCK_CLOUD") or os.path.join(HERE, "lock_cloud.py"))
lock_cloud = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lock_cloud)
FAILS = []


def check(name, ok, detail=""):
    if not ok:
        FAILS.append(name)
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:700]), flush=True)


PARTY, SEAT = "three salty gulls", "seat of ines"


def table(**more):
    pl = lambda i, n, r, c: {"id": i, "name": n, "role": r, "character": c, "active": True, "familyLinks": [], "romanceLinks": []}
    npc = lambda i, n, j: {"id": i, "name": n, "job": j, "attitude": "Indifferent", "status": "Alive", "location": "", "notes": "", "secret": False, "visible": True}
    return {"campaign": {"currentDay": 3, "name": "Salt"}, "npcs": [npc("mira", "Mira Saltwind", "Harbourmaster")], "quests": [],
            "roster": [pl("dm1", "Ines", "dm", ""), pl("p1", "Bea", "player", "Wren Halloway"), pl("p2", "Colm", "player", "Sorrel Finch")], "log": [], **more}


class Table:
    """One cloud and the devices around it."""

    def __init__(self, p):
        self.cloud, self.b, self.errors, self.ctxs = lock_cloud.Cloud(), p.chromium.launch(), [], []
        self.cloud.seed("the-eternal", "First Table", "first-party", data=table())
        self.cloud.seed("salt", "Salt Table", PARTY, SEAT, table())

    def device(self, campaign="salt", name=None, w=390, h=844):
        ctx = self.b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce", device_scale_factor=2 if SHOTS else 1, service_workers="block")
        ctx.add_init_script(self.cloud.script)
        ctx.sent = []
        ctx.on("request", lambda r: ctx.sent.append((r.method, r.url, r.post_data if "image" not in (r.headers.get("content-type") or "") else "")) if r.url.startswith(self.cloud.url) else None)
        ctx.route(self.cloud.url + "/**", self.cloud.handle)
        self.ctxs.append(ctx)
        pg = self.open(ctx, campaign)
        if name:
            self.enter(pg, PARTY if campaign == "salt" else "first-party")
            pg.evaluate("n => App.selectPlayer(n)", name)
        return pg

    def open(self, ctx, campaign=None):
        pg = ctx.new_page()
        pg.set_default_timeout(12000)
        pg.on("pageerror", lambda e: self.errors.append(str(e)))
        if campaign:
            pg.add_init_script(f"if (!localStorage.getItem('shacklesCampaignV1') && !sessionStorage.getItem('picked')) {{ sessionStorage.setItem('picked', 1); localStorage.setItem('shacklesCampaignV1', '{campaign}'); }}")
        self.load(pg)
        return pg

    @staticmethod
    def load(pg):
        pg.goto(BASE, wait_until="domcontentloaded") if pg.url == "about:blank" else pg.reload(wait_until="domcontentloaded")
        Table.settle(pg)

    @staticmethod
    def settle(pg):
        pg.wait_for_function("() => typeof AskTreasure !== 'undefined' && typeof state !== 'undefined' && !!(document.querySelector('.player-gate.active') || App._running)", timeout=20000)
        pg.wait_for_timeout(250)

    @staticmethod
    def enter(pg, pw):
        pg.wait_for_selector("#accessGate.active")
        pg.fill("#accessPassword", pw)
        pg.click("#accessForm button[type=submit]")
        pg.wait_for_function("() => !document.getElementById('accessGate').classList.contains('active') || !document.getElementById('accessError').hidden")
        pg.wait_for_timeout(200)

    def end(self, part):
        bad = [e for e in self.errors if "Transition was" not in e]
        check(f"{part}: no page errors", not bad, bad)
        self.b.close()


asked = lambda pg: pg.locator("#accessGate.active").count() == 1
error = lambda pg: pg.locator("#accessError").inner_text() if pg.locator("#accessError:visible").count() else ""
names = lambda pg: pg.locator("#playerChoiceGrid .gate-player-name").all_inner_texts()


def shot(pg, name):
    if SHOTS:
        pg.wait_for_timeout(350)
        pg.screenshot(path=os.path.join(SHOTS, name + ".png"))


def gate(p):
    t = Table(p)
    pg = t.device(campaign=None)
    pg.wait_for_selector("#campaignGate.active .campaign-choice >> nth=1")
    check("gate: a new phone sees the campaigns' names, from the cloud", sorted(pg.locator(".gate-camp-name").all_inner_texts()) == ["First Table", "Salt Table"], pg.locator(".gate-camp-name").all_inner_texts())
    pg.locator(".campaign-choice", has_text="Salt Table").click()
    pg.wait_for_selector("#accessGate.active")
    t.settle(pg)
    shot(pg, "gate")
    check("gate: nothing but the names was asked for before a password", all("/rpc/codex_campaigns" in u for _, u, _ in t.ctxs[0].sent), t.ctxs[0].sent)
    t.enter(pg, "three salty geese")
    check("gate: a wrong password says so, and stays", asked(pg) and error(pg) == "That’s not the right password.", error(pg))
    check("gate: the field is marked and empty again", pg.evaluate("() => { const i = document.getElementById('accessPassword'); return i.getAttribute('aria-invalid') === 'true' && i.value === '' && document.activeElement === i; }"))
    shot(pg, "gate-wrong")
    for k in range(9):
        t.enter(pg, f"guess {k}")
    t.enter(pg, PARTY)
    check("gate: after ten wrong ones even the right one waits, and it says how long", asked(pg) and error(pg).startswith("Too many wrong tries from here. Try again in 1") and "minutes" in error(pg), error(pg))
    shot(pg, "gate-wait")
    t.cloud.forget_tries()
    t.cloud.down = True
    t.enter(pg, PARTY)
    check("gate: with no connection it says that, and keeps what was typed", "couldn’t be reached" in error(pg) and pg.input_value("#accessPassword") == PARTY, error(pg))
    t.cloud.down = False
    pg.fill("#accessPassword", PARTY + " ")
    pg.click("#accessForm button[type=submit]")
    pg.wait_for_selector("#playerGate.active")
    pg.wait_for_timeout(500)
    check("gate: the right one opens, a space pasted on the end and all, and asks who's playing with this party's names", names(pg) == ["Wren Halloway", "Sorrel Finch"], names(pg))
    shot(pg, "who")
    pg.locator(".gate-player", has_text="Wren Halloway").click()
    pg.wait_for_timeout(400)
    check("gate: this campaign's people are there", pg.evaluate("() => state.npcs.map(n => n.name)") == ["Mira Saltwind"] and pg.evaluate("() => App.isDM()") is False)
    left = pg.evaluate("""async () => {
      const all = JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]);
      const db = await new Promise(r => { const o = indexedDB.open('codex-lock', 1); o.onsuccess = () => { try { const q = o.result.transaction('kept').objectStore('kept').getAll(); q.onsuccess = () => r(JSON.stringify(q.result)); } catch (e) { r(''); } }; o.onerror = () => r(''); });
      return all + db; }""")
    sha = pg.evaluate("p => App.sha256(p)", PARTY)
    check("gate: the password isn't kept on the phone, plain or scrambled", PARTY not in left and sha not in left and "accessHash" not in left)
    sent = [(u, b) for _, u, b in t.ctxs[0].sent if PARTY in str(b) or PARTY in u]
    check("gate: it went only to the lock", sent and all(u.endswith("/rpc/codex_join") for u, _ in sent), [u for u, _ in sent])
    t.load(pg)
    check("gate: next time it opens straight away", not asked(pg) and pg.evaluate("() => App._running && state.settings.playerName") == "Bea")
    t.cloud.down = True
    t.load(pg)
    pg.wait_for_timeout(600)
    check("gate: and with no wifi", not asked(pg) and pg.evaluate("() => state.npcs.length") == 1)
    pg.evaluate("() => Store.checkCloudUpdate({ source: 'poll' })")
    check("gate: a bad connection never signs anybody out", not asked(pg) and pg.evaluate("() => PartyLock.inside()") is True)
    pg.evaluate("async () => { state.npcs[0].job = 'Harbour boss'; await Actions.commit('Edited Mira'); }")
    t.cloud.down = False
    pg.evaluate("() => Store.pullCloud({ silent: true })")
    pg.wait_for_function("() => state.meta.localAhead === false")
    check("gate: what was changed with no wifi is saved after", t.cloud.row("salt")["npcs"][0]["job"] == "Harbour boss")
    other = t.device(name="Colm")
    check("gate: and another phone gets it", other.evaluate("() => state.npcs[0].job") == "Harbour boss" and t.cloud.members("salt") == ["player", "player"])
    back = t.open(t.ctxs[0])
    check("gate: a second tab is in too", not asked(back))
    t.end("gate")


def seat(p):
    t = Table(p)
    ines = t.device()
    t.enter(ines, SEAT)
    ines.wait_for_function("() => App._running && App.isDM()")
    check("seat: the DM's password at the gate gives the DM's seat in one go", ines.evaluate("() => [state.settings.playerName, App.isDM(), document.querySelectorAll('.player-gate.active').length]") == ["Ines", True, 0], ines.evaluate("() => [state.settings.playerName, App.isDM(), document.querySelectorAll('.player-gate.active').length]"))
    check("seat: the campaign itself never holds it", SEAT not in json.dumps(t.cloud.row("salt")) and "dmPassword" not in ines.evaluate("() => JSON.stringify(state)"))
    bea = t.device(name="Bea")
    bea.evaluate("() => App.selectPlayer('Ines')")
    bea.wait_for_selector("#dmLockGate.active")
    type_dm = lambda pw: (bea.fill("#dmLockPassword", pw), bea.click("#dmLockForm button[type=submit]"), bea.wait_for_timeout(700))
    type_dm(PARTY)
    check("seat: the party's password doesn't take it", bea.locator("#dmLockGate.active").count() == 1 and bea.locator("#dmLockError").inner_text() == "That’s not the DM password." and bea.evaluate("() => App.isDM()") is False)
    shot(bea, "seat")
    type_dm(SEAT)
    check("seat: the DM's does", bea.locator("#dmLockGate.active").count() == 0 and bea.evaluate("() => App.isDM()") is True)
    t.load(bea)
    check("seat: and is remembered", bea.evaluate("() => App.isDM()") is True and bea.locator(".player-gate.active").count() == 0)
    ines.evaluate("() => Forms.dmPassword()")
    ines.fill("#dmPwNew", "abc"), ines.fill("#dmPwConfirm", "abc")
    ines.evaluate("() => Actions.saveDmPassword()")
    check("seat: too short is refused", "at least 4" in ines.locator("#toast").text_content())
    ines.fill("#dmPwNew", "another seat"), ines.fill("#dmPwConfirm", "another seat")
    ines.evaluate("() => Actions.saveDmPassword()")
    check("seat: a new one saves, and this device keeps the seat", "saved" in ines.locator("#toast").text_content() and ines.evaluate("() => App.isDM()") is True, ines.locator("#toast").text_content())
    t.load(bea)
    bea.wait_for_timeout(600)
    bea.evaluate("() => { App.ensurePlayerSelected(); }")
    check("seat: the other device has to type the new one", bea.evaluate("() => App.isDM()") is False and bea.locator("#dmLockGate.active").count() == 1)
    colm = t.device(name="Colm")
    colm.evaluate("() => App.toggleDevMode()")
    colm.evaluate("() => Forms.dmPassword()")
    check("seat: developer mode on a player's phone can't change it", "Only a device that has typed" in colm.locator("#toast").text_content(), colm.locator("#toast").text_content())
    ines.evaluate("() => Actions.clearDmPassword()")
    ines.wait_for_timeout(400)
    check("seat: removed, anybody can take it again", ines.evaluate("() => PartyLock.seat().dmLocked") is False)
    t.end("seat")


def change(p):
    t = Table(p)
    ines, bea = t.device(), None
    t.enter(ines, SEAT)
    ines.wait_for_function("() => App._running && App.isDM()")
    bea = t.device(name="Bea")
    bea.wait_for_timeout(500)
    ines.evaluate("() => { App.go('more'); SettingsPages.open('setup'); Forms.changePartyPassword(); }")
    ines.fill("#stPw0", "not it"), ines.fill("#stPw1", "short"), ines.fill("#stPw2", "short")
    check("change: eight characters at least", ines.locator("#stPwSave").is_disabled() and "8 characters" in ines.locator("#stPwMatch").inner_text())
    new = "lantern otter quay"
    ines.fill("#stPw1", new), ines.fill("#stPw2", new)
    shot(ines, "change")
    ines.click("#stPwSave")
    ines.wait_for_selector("#stPwError:visible")
    check("change: the one in use has to be right", ines.locator("#stPwError").inner_text() == "That’s not the password in use now.")
    shot(ines, "change-wrong")
    ines.fill("#stPw0", PARTY)
    ines.click("#stPwSave")
    ines.wait_for_function("() => /is changed/.test(document.getElementById('toast').textContent)")
    check("change: it changes, and this device stays in", ines.evaluate("async () => { await PartyLock.list(); return PartyLock.inside(); }") is True and t.cloud.members("salt") == ["dm"], t.cloud.members("salt"))
    bea.evaluate("async () => { state.npcs[0].notes = 'Bea wrote this.'; await Actions.commit('Edited Mira Saltwind'); }")
    bea.wait_for_selector("#accessGate.active")
    check("change: the others are asked again, and told why", "has changed" in bea.locator("#accessGate .gate-help").inner_text() and "kept" in bea.locator("#accessGate .gate-help").inner_text())
    shot(bea, "asked-again")
    check("change: what Bea wrote is on the phone, not in the cloud yet", bea.evaluate("() => state.npcs[0].notes") == "Bea wrote this." and t.cloud.row("salt")["npcs"][0]["notes"] == "")
    ines.evaluate("async () => { state.npcs[0].job = 'Retired'; await Actions.commit('Edited Mira Saltwind'); }")
    t.enter(bea, PARTY)
    check("change: the old password is no use", asked(bea) and error(bea) == "That’s not the right password.")
    t.enter(bea, new)
    bea.wait_for_function("() => state.meta.localAhead === false && state.npcs[0].job === 'Retired'")
    for _ in range(20):
        if t.cloud.row("salt")["npcs"][0]["notes"]:
            break
        bea.wait_for_timeout(200)
    row = t.cloud.row("salt")["npcs"][0]
    check("change: the new one lets Bea in, and both people's work is kept", row["notes"] == "Bea wrote this." and row["job"] == "Retired", row)
    check("change: Bea is still Bea, on the same screen, with no gate left up", bea.evaluate("() => state.settings.playerName") == "Bea" and bea.locator(".player-gate.active").count() == 0)
    shut = t.device()
    t.enter(shut, new)
    shut.evaluate("() => App.selectPlayer('Colm')")
    ines.evaluate("async n => PartyLock.setPartyPassword('salt', n, 'yet another word')", new)
    t.load(shut)
    shut.wait_for_selector("#accessGate.active")
    check("change: a phone that was closed is asked when it opens", asked(shut))
    t.end("change")


def keep(p):
    t = Table(p)
    pg = t.device(name="Bea")
    pg.evaluate("() => { const k = 'x'.repeat(200000); try { for (let i = 0; i < 60; i++) localStorage.setItem('fill' + i, k); } catch (e) {} try { for (let i = 0; i < 9000; i++) localStorage.setItem('bit' + i, 'y'.repeat(600)); } catch (e) {} try { for (let i = 0; i < 5000; i++) localStorage.setItem('b' + i, 'z'); } catch (e) {} }")
    full = pg.evaluate("() => { try { localStorage.setItem('one-more', 'x'.repeat(300)); return false; } catch (e) { return true; } }")
    pg.evaluate("async () => { await PartyLock.leave(); }")
    t.load(pg)
    t.enter(pg, PARTY)
    pg.wait_for_timeout(400)
    t.load(pg)
    pg.wait_for_timeout(500)
    check("keep: a phone with no room left still stays signed in", full and not asked(pg), [full, asked(pg)])
    pg.evaluate("() => localStorage.clear()")
    pg = t.device(name="Bea")
    pg.wait_for_timeout(700)
    t.cloud.forget_users()
    pg.evaluate("() => Store.pullCloud({ silent: true })")
    pg.wait_for_selector("#accessGate.active")
    t.enter(pg, PARTY)
    pg.wait_for_timeout(500)
    check("keep: when the cloud has tidied a sign-in away, the password makes a new one", not asked(pg) and t.cloud.members("salt") == ["player"], [error(pg), t.cloud.members("salt")])
    pg.evaluate("() => { App.go('more'); SettingsPages.open('device'); }")
    check("keep: the switch says what it does", "asks again when the tab closes" in pg.locator("#screen-more").inner_text())
    ctx = t.ctxs[-1]
    pg.evaluate("() => SettingsPages.setKeepSignedIn(false)")
    pg.wait_for_timeout(500)
    t.load(pg)
    check("keep: off, this tab stays in", not asked(pg))
    new = t.open(ctx)
    check("keep: and a new one asks", asked(new))
    new.close()
    pg.evaluate("() => SettingsPages.setKeepSignedIn(true)")
    pg.wait_for_timeout(500)
    new = t.open(ctx)
    check("keep: on again, it doesn't", not asked(new))
    new.close()
    pg.evaluate("() => { App.go('more'); SettingsPages.open('you'); }")
    pg.evaluate("() => { SettingsPages.signOut ? SettingsPages.signOut() : document.querySelector('#screen-more [onclick*=signOut]').click(); }")
    pg.wait_for_selector("#modal .button.danger, #modal .pp-card button")
    with pg.expect_navigation():
        pg.locator("#modal button", has_text="Sign out").click()
    t.settle(pg)
    check("keep: signed out, the cloud has forgotten this phone too", t.cloud.members("salt") == [] and pg.locator("#campaignGate.active").count() == 1, t.cloud.members("salt"))
    pg.locator(".campaign-choice", has_text="Salt Table").click()
    pg.wait_for_selector("#accessGate.active")
    check("keep: and it asks for the password", asked(pg))
    t.end("keep")


def campaign(p):
    t = Table(p)
    pg = t.device(campaign=None)
    make = lambda pg, name, pw, dm="": pg.evaluate("""async ([name, pw, dm]) => { NewCampaign.open(); NewCampaign.field('name', name); await NewCampaign.next(); NewCampaign.field('pw', pw);
      if (dm) { NewCampaign.set('dmOn', true); NewCampaign.field('dmPw', dm); } await NewCampaign.next(); NewCampaign.set('calendar', false); NewCampaign.next(); }""", [name, pw, dm])
    make(pg, "Outside Job", "long enough")
    pg.wait_for_selector(".nc-error")
    check("campaign: a stranger can't start one, and it says how to", "already in one" in pg.locator(".nc-error").inner_text(), pg.locator(".nc-error").inner_text())
    shot(pg, "new-outside")
    ines = t.device()
    t.enter(ines, SEAT)
    ines.wait_for_function("() => App._running && App.isDM()")
    ines.evaluate("() => { NewCampaign.open(); NewCampaign.field('name', 'Reef Table'); NewCampaign.next(); NewCampaign.field('pw', 'short'); }")
    check("campaign: eight characters at least", ines.locator("#ncNext").is_disabled())
    ines.evaluate("() => NewCampaign.close()")
    with ines.expect_navigation():
        make(ines, "Reef Table", "coral and rope", "reef seat")
    t.settle(ines)
    ines.wait_for_function("() => App._running && Campaign.slug === 'reef-table' && !!state.campaign.setupCard")
    for _ in range(25):
        if t.cloud.row("reef-table"):
            break
        ines.wait_for_timeout(200)
    row = t.cloud.row("reef-table") or {}
    check("campaign: a new one opens empty, with its maker in the DM's seat", row.get("npcs") == [] and [r["name"] for r in row.get("roster", [])] == ["Ines"] and ines.evaluate("() => App.isDM()") is True, [row.get("npcs"), row.get("roster")])
    check("campaign: neither password is in it, nor waiting on the device", "coral and rope" not in json.dumps(row) and "reef seat" not in json.dumps(row) and "reef seat" not in ines.evaluate("() => JSON.stringify({ ...localStorage })"))
    bea = t.device(campaign="reef-table")
    t.enter(bea, "coral and rope")
    bea.wait_for_timeout(500)
    check("campaign: its party gets in with its password", bea.evaluate("() => PartyLock.seat()") == {"role": "player", "dmLocked": True})
    ines.evaluate("() => { Forms.renameCampaign(); document.getElementById('campaignNewName').value = 'Reef and Rope'; return App.renameCampaign(); }")
    check("campaign: renamed for everyone", bea.evaluate("async () => { await PartyLock.list(); return Campaign.displayName(); }") == "Reef and Rope")
    bea.evaluate("() => App.toggleDevMode()")
    no = bea.evaluate("async () => { try { await CampaignVault.deleteCampaign('reef-table'); return ''; } catch (e) { return e.message; } }")
    check("campaign: a player's device can't delete it, whatever it says it is", "typed the DM password" in no and bool(t.cloud.row("reef-table").get("roster")), no)
    ines.evaluate("async () => { await CampaignVault.deleteCampaign('reef-table'); }")
    check("campaign: the DM's can: off the list, its row a marker", t.cloud.row("reef-table").get("__deleted") is True and ines.evaluate("() => Campaign.registry().map(r => r.slug)") == ["the-eternal", "salt"], ines.evaluate("() => Campaign.registry()"))
    bea.evaluate("() => Store.pullCloud({ silent: true })")
    bea.wait_for_selector('[data-notice="deleted"]')
    check("campaign: a device that had it open is told", True)
    ines.evaluate("() => { if (!devMode) App.toggleDevMode(); }")
    check("campaign: it's under Deleted, with its days", ines.evaluate("async () => (await CampaignVault.listDeleted()).map(t => [t.slug, t.name, CampaignVault.daysLeft(t)])") == [["reef-table", "Reef and Rope", 30]])
    ines.evaluate("async () => { await CampaignVault.restore('reef-table'); }")
    check("campaign: and comes back whole", [r["name"] for r in t.cloud.row("reef-table").get("roster", [])] == ["Ines"] and ines.evaluate("() => Campaign.registry().some(r => r.slug === 'reef-table')"))
    t.end("campaign")


def ask(p):
    t = Table(p)
    ines = t.device()
    t.enter(ines, PARTY)
    ines.evaluate("() => App.selectPlayer('Colm')")
    ines.evaluate("() => { localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://pc-fixture.invalid', secret: 'made-up-secret' })); }")
    check("ask: the box is shared under the party password", ines.evaluate("async () => { await AskBridge.refreshShared(true); return AskBridge.share(); }") is True)
    for _ in range(20):
        if (t.cloud.row("salt").get("campaign") or {}).get("askBridge"):
            break
        ines.wait_for_timeout(150)
    check("ask: sealed, in the campaign", "pc-fixture" not in json.dumps(t.cloud.row("salt")) and bool(t.cloud.row("salt")["campaign"].get("askBridge")))
    bea = t.device(name="Bea")
    bea.wait_for_function("() => AskBridge.shared() === 'ok'")
    check("ask: a phone that types the password at the gate can use it", bea.evaluate("() => AskBridge.configured()") is True)
    # The PC (bridge 3.1) says it has no key for this campaign; a phone that is in brings one.
    pc = {"keys": [], "got": []}
    def bridge(route):
        head = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type"}
        if route.request.method == "OPTIONS":
            return route.fulfill(status=204, headers=head)
        out = {"ok": True, "model": "m", "ollama": "ready", "backup_keys": pc["keys"]}
        if route.request.url.endswith("/backup-key"):
            sent = json.loads(route.request.post_data)
            pc["got"].append(sent)
            pc["keys"] = [sent["campaign"]]
            out = {"ok": True}
        return route.fulfill(status=200, headers=head, content_type="application/json", body=json.dumps(out))
    t.ctxs[-1].route("https://pc-fixture.invalid/**", bridge)
    bea.evaluate("async () => { await AskBridge.health(); }")
    for _ in range(20):
        if pc["got"]:
            break
        bea.wait_for_timeout(100)
    bea.evaluate("async () => { await AskBridge.health(); }")
    bea.wait_for_timeout(300)
    check("ask: the PC gets a key for its backups, once", len(pc["got"]) == 1 and pc["got"][0]["campaign"] == "salt" and len(pc["got"][0]["key"]) == 64, pc)
    dm = t.device()
    t.enter(dm, SEAT)
    dm.wait_for_function("() => AskBridge.shared() === 'locked'")
    wrong = dm.evaluate("pw => AskBridge.unlockWith(pw)", "nonsense word")
    seat_ = dm.evaluate("pw => AskBridge.unlockWith(pw)", SEAT)
    right = dm.evaluate("pw => AskBridge.unlockWith(pw)", PARTY)
    check("ask: the DM's phone types the party's once", wrong == "That isn’t the party password." and "DM’s password" in seat_ and right == "" and dm.evaluate("() => AskBridge.shared()") == "ok", [wrong, seat_, right])
    check("ask: and is still in the DM's seat", dm.evaluate("() => App.isDM()") is True)
    ines.evaluate("() => { App.toggleDevMode(); App.go('more'); SettingsPages.open('setup'); Forms.changePartyPassword(); }")
    for k, v in (("#stPw0", PARTY), ("#stPw1", "lantern otter quay"), ("#stPw2", "lantern otter quay")):
        ines.fill(k, v)
    ines.click("#stPwSave")
    ines.wait_for_function("() => /Shared the Ask box again/.test(JSON.stringify(state.log))")
    bea.evaluate("() => Store.pullCloud({ silent: true })")
    t.enter(bea, "lantern otter quay")
    bea.wait_for_function("() => AskBridge.shared() === 'ok'")
    check("ask: a new party password seals it again, and typing that opens it", bea.evaluate("() => AskBridge.configured()") is True)
    t.end("ask")


PARTS = {"gate": gate, "seat": seat, "change": change, "keep": keep, "campaign": campaign, "ask": ask}
if __name__ == "__main__":
    with sync_playwright() as p:
        for name in sys.argv[1:] or PARTS:
            PARTS[name](p)
    print(f"\n{len(FAILS)} failed" if FAILS else "\nall passed")
    sys.exit(bool(FAILS))
