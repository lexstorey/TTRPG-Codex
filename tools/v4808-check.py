#!/usr/bin/env python3
"""
tools/v4808-check.py — v48.8, the Ask box reaches phones that were already signed in
(132-ask-bridge.js, 134-ask-box.js, 76-ask-box.css).

A fake bridge answers at https://bridge.test; the party password is the check's own. Two
devices are two browser contexts, and the campaign goes from one to the other as a cloud
row does (Store.applyCloudRow), in local-only mode.

  flow     the PC set it up: its box says only this device has it, and takes you to the
           password field, or shares at once when the device knows the key; a phone with
           no key shows the button the moment the campaign arrives, with one step in it;
           a wrong password says so and keeps what was typed; the right one answers a
           question; it is remembered over a reload; nothing readable is in the campaign
  stale    the party password changed: the phone offers the box and takes the new one; a
           copy sealed under an older one says who to ask
  restore  a restored backup keeps this campaign's shared copy, and never brings another's
  360 390 1280   the step and the line on the PC: inside the box, readable, tappable

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4808-check.py [part ...]        SHOTS=<folder> saves pictures
"""
import hashlib
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SHOTS = os.environ.get("SHOTS", "")
SECRET = "fake-secret-for-checks"
PARTY, NEWPARTY = "party-pass-for-checks", "new-party-pass-for-checks"
sha = lambda t: hashlib.sha256(t.encode()).hexdigest()
failures = []


def check(name, ok, detail=""):
    print(f"{'ok   ' if ok else 'FAIL '} {name}{(' — ' + str(detail)[:400]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


def bridge(route, request):
    if request.headers.get("authorization") != f"Bearer {SECRET}":
        return route.fulfill(status=401, json={"error": "secret"})
    if request.url.endswith("/ask"):
        return route.fulfill(status=200, json={"answer": "The harbourmaster.", "used": [], "proposals": []})
    route.fulfill(status=200, json={"ok": True, "busy": False, "ollama": "ready", "model": "qwen2.5:14b"})


class Device:
    def __init__(self, b, name, width, height, errors, password=PARTY):
        self.ctx = b.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
        self.ctx.route("https://bridge.test/**", bridge)
        self.pg = self.ctx.new_page()
        self.pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
        self.password = password
        self.boot()

    def boot(self):
        self.pg.goto(BASE, wait_until="domcontentloaded")
        self.pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof AskBox !== 'undefined' && typeof AskBridge !== 'undefined'", timeout=20000)
        self.lock(self.password)
        self.js("""() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'));
          App.selectPlayer(App.nonDmRoster()[0].name); App.go('codex'); Render.all(); }""")
        self.pg.wait_for_timeout(250)

    def lock(self, password):
        self.password = password
        self.js(f"() => Campaign.cacheRegistry([{{ slug: Campaign.slug, name: 'The Shackles', accessHash: '{sha(password)}', createdAt: '' }}])")

    def js(self, src, arg=None):
        return self.pg.evaluate(src, arg)

    def button(self):
        """The way in, wherever this width draws it: its words, or '' when there is none."""
        return self.js("""() => { const seen = e => e && !e.hidden && e.getClientRects().length;
          const b = [document.getElementById('cbAsk'), document.querySelector('#deskNav .dk-ask')].find(seen);
          return b ? (b.getAttribute('aria-label') || b.textContent).trim() : ''; }""")

    def tap(self):
        self.pg.locator("#cbAsk:visible, #deskNav .dk-ask:visible").first.click()
        self.pg.wait_for_function("() => AskBox.isOpen()")

    def view(self):
        return self.js("() => AskBox.view()")

    def text(self):
        return self.js("() => document.getElementById('askSheet').innerText")

    def cloud(self):
        return self.js("() => JSON.parse(JSON.stringify(state))")

    def pull(self, data):
        self.js("""data => Store.applyCloudRow({ id: Campaign.slug, data, updated_at: new Date().toISOString() }, { silent: true, source: 'pull' })""", data)
        self.pg.wait_for_timeout(400)

    def setup(self):
        self.js("s => { localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: s })); }", SECRET)
        self.boot()
        self.pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=8000)

    def shot(self, name):
        if SHOTS:
            self.pg.screenshot(path=os.path.join(SHOTS, f"v4808-{name}.png"))


def shared_from(pc):
    pc.js("async pw => { await AskBridge.unlockWith(pw); await AskBridge.share(); }", PARTY)
    pc.pg.wait_for_function("() => AskBridge.shared() === 'ok'")
    return pc.cloud()


def flow(b, errors):
    phone = Device(b, "phone", 390, 844, errors)
    check("flow nothing shared: a phone has no Ask button", phone.button() == "", phone.button())
    pc = Device(b, "pc", 1280, 860, errors)
    pc.setup()
    pc.tap()
    check("flow the PC says only it has the Ask box", "Only this device has the Ask box." in pc.text(), pc.text())
    pc.pg.click(".ak-only-go")
    pc.pg.wait_for_function("() => document.activeElement && document.activeElement.id === 'askPartyPw'", timeout=3000)
    check("flow with no key it goes to the password field in Settings", pc.js("() => SettingsPages.current()") == "device" and not pc.js("() => AskBox.isOpen()"))
    pc.pg.fill("#askPartyPw", PARTY)
    pc.pg.click("button:has-text('Share with the party')")
    pc.pg.wait_for_function("() => !!state.campaign.askBridge", timeout=8000)
    pc.pg.wait_for_timeout(300)
    check("flow Settings says each device is asked once", "asks each device for the party password once" in pc.js("() => document.getElementById('askParty').textContent"))
    pc.tap()
    check("flow shared: the line on the PC is gone", "Only this device" not in pc.text())
    data = pc.cloud()
    check("flow nothing readable is in the campaign", SECRET not in json.dumps(data) and "bridge.test" not in json.dumps(data) and PARTY not in json.dumps(data))
    # one tap when the device knows the key
    pc.js("async () => { App.confirmSheet = async () => true; await AskBridge.stopSharing(); }")
    pc.pg.wait_for_function("() => !!document.querySelector('.ak-only-go')", timeout=3000)
    pc.pg.click(".ak-only-go")
    pc.pg.wait_for_function("() => !!state.campaign.askBridge && !document.querySelector('.ak-only-go')", timeout=5000)
    check("flow a device that knows the password shares in one tap", pc.js("() => AskBox.isOpen() && AskBridge.shared()") == "ok")
    data = pc.cloud()

    phone.pull(data)
    check("flow the phone shows it as soon as the campaign arrives", "needs the party password" in phone.button(), phone.button())
    phone.tap()
    check("flow and it holds one step", phone.view() == "locked" and phone.pg.locator("#askSheet input").count() == 1 and "Type the password once" in phone.text(), phone.text())
    check("flow the field is ready to type in", phone.js("() => document.activeElement.id") == "askPw")
    phone.pg.keyboard.type("nope")
    phone.js("() => Render.all()")
    phone.js("() => AskBridge.refreshShared(true)")
    phone.pg.wait_for_timeout(200)
    check("flow a repaint keeps what was typed", phone.pg.input_value("#askPw") == "nope")
    phone.pg.keyboard.press("Enter")
    phone.pg.wait_for_selector("#askPwError", timeout=5000)
    check("flow a wrong password says so, and stays to be fixed", "isn’t the party password" in phone.text() and phone.pg.input_value("#askPw") == "nope" and phone.js("() => document.activeElement.id") == "askPw", phone.text())
    phone.pg.fill("#askPw", PARTY)
    phone.pg.click(".ak-pw .ak-ask")
    phone.pg.wait_for_function("() => AskBox.view() === 'compose' && AskBridge.status() === 'ready'", timeout=8000)
    check("flow the right one opens the box", "Your question" in phone.text() and "Only this device" not in phone.text() and phone.button().startswith("Ask the Codex") and "password" not in phone.button(), phone.button())
    phone.pg.click("#askQ")
    phone.pg.keyboard.type("Who runs the docks")
    phone.pg.click("#askGo")
    phone.pg.wait_for_function("() => AskBox.view() === 'answer'", timeout=8000)
    check("flow and it answers", "The harbourmaster." in phone.text())
    phone.pg.evaluate("() => Store.saveLocal && Store.saveLocal()")
    phone.boot()
    phone.pg.wait_for_function("() => AskBridge.status() === 'ready'", timeout=8000)
    check("flow the phone remembers it", phone.js("() => AskBridge.source()") == "party" and phone.button() == "Ask the Codex", phone.button())
    check("flow the address and secret are not kept on the phone", SECRET not in phone.js("() => JSON.stringify(localStorage)") and phone.js("() => localStorage.getItem('codex-ask-bridge')") is None)
    data["campaign"].pop("askBridge")
    phone.pull(data)
    check("flow stop sharing takes the button away", phone.button() == "", phone.button())


def stale(b, errors):
    pc = Device(b, "pc", 1280, 860, errors)
    pc.setup()
    old = shared_from(pc)
    phone = Device(b, "phone", 390, 844, errors)
    phone.pull(old)
    phone.js("pw => AskBridge.unlockWith(pw)", PARTY)
    # the party password changes: first seen before the PC shares again
    pc.lock(NEWPARTY)
    phone.lock(NEWPARTY)
    phone.js("() => { localStorage.removeItem(Campaign.localKey('codex-ask-key')); return AskBridge.refreshShared(true); }")
    phone.tap()
    phone.pg.fill("#askPw", NEWPARTY)
    phone.pg.click(".ak-pw .ak-ask")
    phone.pg.wait_for_selector("#askPwError", timeout=5000)
    check("stale a copy sealed under the old password says who to ask", "shared under an older one" in phone.text() and "to share it again" in phone.text() and "isn’t the party password" not in phone.text(), phone.text())
    # the PC knows the new password, and its box says so
    pc.js("pw => AskBridge.unlockWith(pw)", NEWPARTY)
    pc.pg.wait_for_function("() => AskBridge.shared() === 'stale'")
    pc.tap()
    check("stale the PC is told nobody else can use it", "nobody else can use this" in pc.text(), pc.text())
    pc.pg.click(".ak-only-go")
    pc.pg.wait_for_function("() => AskBridge.shared() === 'ok'", timeout=5000)
    phone.js("() => localStorage.setItem(Campaign.localKey('codex-ask-key'), btoa('x'.repeat(32)))")
    phone.pull(pc.cloud())
    check("stale the phone offers the box, and says the password changed", phone.view() == "locked" and "party password has changed" in phone.text(), phone.text())
    phone.pg.fill("#askPw", NEWPARTY)
    phone.pg.keyboard.press("Enter")
    phone.pg.wait_for_function("() => AskBox.view() === 'compose' && AskBridge.status() === 'ready'", timeout=8000)
    check("stale the new one works", phone.js("() => AskBridge.source()") == "party")
    phone.pg.keyboard.press("Escape")
    check("stale Escape closes it", not phone.js("() => AskBox.isOpen()"))


def restore(b, errors):
    pc = Device(b, "pc", 1280, 860, errors)
    pc.setup()
    plain = pc.cloud()
    data = shared_from(pc)
    ct = data["campaign"]["askBridge"]["ct"]
    get = "() => (state.campaign.askBridge || {}).ct || ''"
    plain["npcs"] = [{"id": "n-r", "name": "Restored Person"}]
    pc.js("d => Actions.restoreBackupData(d)", plain)
    pc.pg.wait_for_function("() => (state.npcs || []).some(n => n.id === 'n-r')", timeout=8000)
    check("restore an older backup keeps the shared Ask box", pc.js(get) == ct, pc.js(get))
    other = json.loads(json.dumps(plain))
    other["campaign"]["askBridge"] = {"v": 1, "iv": "AAAA", "ct": "someone-elses", "by": "x", "at": ""}
    pc.js("d => Actions.restoreBackupData(d)", other)
    pc.pg.wait_for_timeout(400)
    check("restore a backup with another copy doesn't replace it", pc.js(get) == ct, pc.js(get))
    phone = Device(b, "phone", 390, 844, errors)
    phone.js("d => Actions.restoreBackupData(d)", other)
    phone.pg.wait_for_timeout(400)
    check("restore a campaign with none doesn't get another's", phone.js(get) == "" and phone.button() == "", phone.js(get))
    check("restore the backup handed in is untouched", other["campaign"]["askBridge"]["ct"] == "someone-elses")


LAYOUT = """() => { const box = document.getElementById('askSheet'), r = box.getBoundingClientRect(), out = [];
  const lum = c => { const m = c.match(/[\\d.]+/g).map(Number), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    return [.2126, .7152, .0722].reduce((a, k, i) => a + k * f(m[i]), 0); };
  const bg = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor, a = b.match(/[\\d.]+/g); if (a && (a.length < 4 || Number(a[3]) > .5)) return b; } return 'rgb(251,247,236)'; };
  if (box.scrollWidth > box.clientWidth + 1) out.push('scrolls sideways');
  box.querySelectorAll('.ak-pw *, .ak-only, .ak-only *').forEach(e => { const b = e.getBoundingClientRect(); if (!b.width) return;
    if (b.left < r.left + 8 || b.right > r.right - 8) out.push('outside: ' + (e.id || e.className));
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) { const a = lum(getComputedStyle(e).color), c = lum(bg(e)), k = (Math.max(a, c) + .05) / (Math.min(a, c) + .05); if (k < 4.5) out.push(`contrast ${k.toFixed(1)}: ${e.textContent.trim().slice(0, 30)}`); }
    if (e.matches('button, input') && b.height < 44) out.push(`${Math.round(b.height)}px high: ${e.id || e.className}`); });
  return out; }"""


def size(b, errors, width):
    pc = Device(b, "pc", width, 860, errors)
    pc.setup()
    pc.tap()
    check(f"{width} the line on the device that set it up", pc.pg.locator(".ak-only").count() == 1 and not pc.js(LAYOUT), pc.js(LAYOUT))
    pc.pg.wait_for_timeout(150)
    pc.shot(f"{width}-only")
    data = shared_from(pc)
    phone = Device(b, "phone", width, 844, errors)
    phone.pull(data)
    phone.shot(f"{width}-button")
    phone.tap()
    phone.pg.wait_for_timeout(150)
    phone.shot(f"{width}-step")
    check(f"{width} the password step fits and reads", not phone.js(LAYOUT), phone.js(LAYOUT))
    phone.pg.fill("#askPw", "nope")
    phone.pg.click(".ak-pw .ak-ask")
    phone.pg.wait_for_selector("#askPwError", timeout=5000)
    check(f"{width} so does a wrong password", not phone.js(LAYOUT), phone.js(LAYOUT))
    phone.pg.click(".ak-eye")
    check(f"{width} the eye shows what was typed", phone.js("() => document.getElementById('askPw').type") == "text")
    phone.shot(f"{width}-wrong")


def main():
    parts = {"flow": flow, "stale": stale, "restore": restore}
    want = sys.argv[1:] or [*parts, "360", "390", "1280"]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name in want:
            errors = []
            parts[name](b, errors) if name in parts else size(b, errors, int(name))
            real = [e for e in errors if "net::" not in e and "Failed to fetch" not in e]
            check(f"{name} no script errors", not real, real[:3])
        b.close()
    print(f"{len(failures)} FAIL")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
