#!/usr/bin/env python3
"""
tools/v47001-check.py — v47.0.1, the Ask box shared with the party
(132-ask-bridge.js).

A fake bridge answers at https://bridge.test. The party password is set for the
check through the cached registry (local-only mode), never the real one.

  1  a device with its own settings offers Share with the party; with no key yet
     it asks for the party password, and refuses a wrong one
  2  shared: state.campaign.askBridge holds only ciphertext — neither the address
     nor the secret appears anywhere in campaign state; it survives a reload
  3  another device (own settings and key cleared) sees "shared … type the party
     password once", a wrong password is refused, the right one unlocks it, and it
     then checks the bridge with the shared secret
  4  typing the party password at the gate is enough on its own
  5  a device's own settings win over the party's
  6  a new party password shares it again under the new one, and the old key no
     longer reads it
  7  Stop sharing removes it; a device using the party's copy loses the Ask box
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v47001-check.py
"""
import hashlib
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SECRET = "fake-secret-for-checks"
PARTY = "party-pass-for-checks"
NEWPARTY = "new-party-pass-for-checks"
sha = lambda t: hashlib.sha256(t.encode()).hexdigest()
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


def main():
    hits = []

    def handle(route, request):
        hits.append({"url": request.url, "auth": request.headers.get("authorization")})
        if request.headers.get("authorization") != f"Bearer {SECRET}":
            return route.fulfill(status=401, json={"error": "secret"})
        route.fulfill(status=200, json={"ok": True, "busy": False, "ollama": "ready", "model": "qwen2.5:14b"})

    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        ctx.route("https://bridge.test/**", handle)
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AskBridge !== 'undefined' && !!AskBridge.share", timeout=20000)
        pg.evaluate(f"""() => {{
          Campaign.cacheRegistry([{{ slug: Campaign.slug, name: 'The Shackles', accessHash: '{sha(PARTY)}', createdAt: '' }}]);
          document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
          App.selectPlayer(App.dmRosterEntry().name); App.go('more'); SettingsPages.open('device');
          localStorage.removeItem(Campaign.localKey('codex-ask-key'));
        }}""")
        pg.wait_for_timeout(400)
        party = lambda: pg.evaluate("() => { const e = document.getElementById('askParty'); return e ? e.textContent : ''; }")
        err = lambda: pg.evaluate("() => { const e = document.getElementById('askPartyError'); return e && !e.hidden ? e.textContent : ''; }")
        src = lambda: pg.evaluate("() => AskBridge.source()")
        state_text = lambda: pg.evaluate("() => JSON.stringify(state)")

        # 1
        pg.fill("#askUrl", "https://bridge.test")
        pg.fill("#askSecret", SECRET)
        pg.click(".st-ask .st-btn:has-text('Save')")
        pg.wait_for_function("() => document.getElementById('askStatus')?.dataset.state === 'ready'", timeout=5000)
        check("1 a device with its own settings offers Share with the party", "Share it" in party() and pg.locator("button:has-text('Share with the party')").count() == 1, party())
        check("1 with no key it asks for the party password", pg.locator("#askPartyPw").count() == 1)
        pg.fill("#askPartyPw", "wrong")
        pg.click("button:has-text('Share with the party')")
        pg.wait_for_timeout(300)
        check("1 a wrong party password is refused", "isn’t the party password" in err() and not pg.evaluate("() => !!state.campaign.askBridge"), err())
        pg.fill("#askPartyPw", PARTY)
        pg.click("button:has-text('Share with the party')")
        pg.wait_for_function("() => !!state.campaign.askBridge", timeout=10000)
        pg.wait_for_timeout(300)

        # 2
        blob = pg.evaluate("() => state.campaign.askBridge")
        text = state_text()
        check("2 the campaign holds a sealed copy", set(blob) >= {"v", "iv", "ct", "by", "at"} and len(blob["ct"]) > 40, blob)
        check("2 neither the secret nor the address is in campaign state", SECRET not in text and "bridge.test" not in text)
        check("2 the log says it was shared", pg.evaluate("() => (state.log || []).some(l => /Shared the Ask box/.test(l.action || l.label || l.text || JSON.stringify(l)))"))
        check("2 the section says it is shared", "Shared with the party by" in party(), party())
        pg.reload(wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AskBridge !== 'undefined'", timeout=20000)
        check("2 it survives a reload", pg.evaluate("() => state.campaign.askBridge && state.campaign.askBridge.ct") == blob["ct"])
        pg.evaluate("""() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
          App.selectPlayer(App.dmRosterEntry().name); App.go('more'); SettingsPages.open('device'); }""")
        pg.wait_for_timeout(500)

        # 3 another device: no own settings, no key
        pg.evaluate("() => { localStorage.removeItem('codex-ask-bridge'); localStorage.removeItem(Campaign.localKey('codex-ask-key')); return AskBridge.refreshShared(true); }")
        pg.wait_for_timeout(300)
        check("3 another device sees it shared and locked", pg.evaluate("() => AskBridge.shared()") == "locked" and "Type the party password once" in party(), party())
        check("3 and sends nothing while locked", src() == "" and pg.evaluate("() => AskBridge.status()") == "unset")
        pg.fill("#askPartyPw", "nope")
        pg.click("button:has-text('Use it here')")
        pg.wait_for_timeout(300)
        check("3 a wrong password is refused", "isn’t the party password" in err(), err())
        n = len(hits)
        pg.fill("#askPartyPw", PARTY)
        pg.click("button:has-text('Use it here')")
        pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=10000)
        check("3 the right one unlocks it and the bridge answers", src() == "party" and len(hits) > n and hits[-1]["auth"] == f"Bearer {SECRET}", hits[-1:])
        check("3 the decrypted copy is not written to this device", pg.evaluate("() => localStorage.getItem('codex-ask-bridge')") is None)

        # 4 the gate alone
        pg.evaluate("() => { localStorage.removeItem(Campaign.localKey('codex-ask-key')); return AskBridge.refreshShared(true); }")
        check("4 (locked again)", pg.evaluate("() => AskBridge.shared()") == "locked")
        pg.evaluate(f"""async () => {{ App.openAccessGate(); document.getElementById('accessPassword').value = '{PARTY}';
          await App.submitAccess(new Event('submit', {{ cancelable: true }})); }}""")
        pg.wait_for_function("() => AskBridge.shared() === 'ok'", timeout=10000)
        check("4 typing the party password at the gate unlocks it", src() == "party" and not pg.evaluate("() => document.getElementById('accessGate').classList.contains('active')"))
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.go('more'); SettingsPages.open('device'); }")
        pg.wait_for_timeout(300)

        # 5 own settings win
        pg.evaluate("() => { localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://other.test', secret: 'x' })); }")
        check("5 a device's own settings win over the party's", pg.evaluate("() => AskBridge.source()") == "device")
        pg.evaluate("() => localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: '" + SECRET + "' }))")

        # 6 a new party password
        pg.evaluate("() => SettingsPages.open('device')")
        old_key = pg.evaluate("() => localStorage.getItem(Campaign.localKey('codex-ask-key'))")
        old_ct = pg.evaluate("() => state.campaign.askBridge.ct")
        pg.evaluate("() => Forms.changePartyPassword()")
        pg.wait_for_selector("#stPw1", timeout=5000)
        pg.fill("#stPw1", NEWPARTY)
        pg.fill("#stPw2", NEWPARTY)
        pg.evaluate("() => SettingsPages.savePassword()")
        pg.wait_for_function(f"() => Campaign.accessHash() === '{sha(NEWPARTY)}' && state.campaign.askBridge && state.campaign.askBridge.ct !== '{old_ct}'", timeout=15000)
        new_key = pg.evaluate("() => localStorage.getItem(Campaign.localKey('codex-ask-key'))")
        check("6 a new party password shares it again under a new key", new_key and new_key != old_key)
        r = pg.evaluate(f"""async () => {{ localStorage.removeItem('codex-ask-bridge'); localStorage.setItem(Campaign.localKey('codex-ask-key'), '{old_key}');
          await AskBridge.refreshShared(true); return AskBridge.shared(); }}""")
        check("6 the old key can no longer read it", r == "stale", r)
        pg.evaluate(f"() => localStorage.setItem(Campaign.localKey('codex-ask-key'), '{new_key}')")
        r = pg.evaluate("async () => { await AskBridge.refreshShared(true); return [AskBridge.shared(), AskBridge.source()]; }")
        check("6 the new key reads it", r == ["ok", "party"], r)
        check("6 still nothing readable in campaign state", SECRET not in state_text() and "bridge.test" not in state_text())

        # 7 stop sharing (the DM may)
        pg.evaluate("() => { CampaignBar.close && CampaignBar.close(); App.go('more'); SettingsPages.open('device'); }")
        pg.wait_for_timeout(300)
        pg.evaluate("() => { App.confirmSheet = async () => true; return AskBridge.stopSharing(); }")
        pg.wait_for_timeout(500)
        check("7 Stop sharing removes it from the campaign", not pg.evaluate("() => !!state.campaign.askBridge"))
        check("7 a device that used the party's copy loses the Ask box", src() == "" and pg.evaluate("() => AskBridge.status()") == "unset", [src(), pg.evaluate("() => AskBridge.status()")])

        # 8
        real = [e for e in errors if "net::" not in e and "Failed to fetch" not in e]
        check("8 no script errors", not real, real[:3])
        b.close()

    print(f"\n{len(failures)} failed" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
