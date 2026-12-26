#!/usr/bin/env python3
"""
tools/v4700-check.py — v47.0, the Ask box phase 2: Codex+ finds the bridge
(132-ask-bridge.js, 115-settings.js, 61-settings.css).

A fake bridge answers at https://bridge.test (Playwright routes); nothing leaves
the machine.

  1  Settings › This device › Ask box: status "Not set up", the two fields, Save
  2  nothing is sent anywhere before an address is saved
  3  a plain http:// address is refused with a reason, and nothing is stored
  4  Save: stored on this device only, sent with the Bearer secret, "Ready · <model>"
  5  the status follows the bridge: busy, model missing, Ollama off, wrong secret,
     no answer, and an answer slower than 3 s
  6  the tab coming back re-checks
  7  ask(): posts the payload, returns the reply; 409 is "busy"
  8  the address and secret never reach campaign state
  9  Forget clears it; at 360px nothing in the section overflows
 10  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4700-check.py
"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
SECRET = "fake-secret-for-checks"
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


def main():
    bridge = {"mode": "ready", "hits": [], "delay": 0}

    def handle(route, request):
        bridge["hits"].append({"url": request.url, "method": request.method, "auth": request.headers.get("authorization"), "body": request.post_data})
        mode = bridge["mode"]
        if bridge["delay"]:
            time.sleep(bridge["delay"])
        if mode == "abort":
            return route.abort()
        if request.url.endswith("/ask"):
            if mode == "busy":
                return route.fulfill(status=409, json={"error": "busy"})
            return route.fulfill(status=200, json={"answer": "Mara is in Port Peril.", "used": [{"type": "npc", "id": "n1"}], "proposals": []})
        if mode == "secret" or request.headers.get("authorization") != f"Bearer {SECRET}":
            return route.fulfill(status=401, json={"error": "secret"})
        body = {"ready": {"ok": True, "busy": False, "ollama": "ready"},
                "busy": {"ok": False, "busy": True, "ollama": "ready"},
                "nomodel": {"ok": False, "busy": False, "ollama": "no-model"},
                "noollama": {"ok": False, "busy": False, "ollama": "off"}}[mode]
        route.fulfill(status=200, json={**body, "model": "qwen2.5:14b", "version": "1.1.0"})

    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        ctx.route("https://bridge.test/**", handle)
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="domcontentloaded")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof SettingsPages !== 'undefined' && typeof AskBridge !== 'undefined'", timeout=20000)
        pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.selectPlayer(App.dmRosterEntry().name); App.go('more'); SettingsPages.open('device'); }")
        pg.wait_for_timeout(500)
        status = lambda: pg.evaluate("() => { const s = document.getElementById('askStatus'); return s ? { state: s.dataset.state, text: s.textContent } : null; }")

        # 1
        r = pg.evaluate("""() => ({ label: [...document.querySelectorAll('.st-label')].some(l => l.textContent === 'Ask box'),
          url: !!document.getElementById('askUrl'), secret: document.getElementById('askSecret')?.type,
          buttons: [...document.querySelectorAll('.st-ask-fields:not(.st-ask-party) .st-btn')].map(b => b.textContent) })""")
        s = status()
        check("1 the Ask box section is on This device", r["label"] and r["url"] and r["secret"] == "password", json.dumps(r))
        check("1 it starts not set up", s and s["state"] == "unset" and "Not set up" in s["text"], s)
        check("1 only Save before an address is set", r["buttons"] == ["Save"], r["buttons"])

        # 2
        pg.wait_for_timeout(1800)
        check("2 nothing is sent before an address is saved", bridge["hits"] == [], bridge["hits"])

        # 3
        pg.fill("#askUrl", "http://192.168.1.20:8765")
        pg.fill("#askSecret", SECRET)
        pg.click(".st-ask .st-btn:has-text('Save')")
        pg.wait_for_timeout(200)
        err = pg.evaluate("() => { const e = document.getElementById('askError'); return e && !e.hidden ? e.textContent : ''; }")
        check("3 a plain http:// address is refused with a reason", "https://" in err, err)
        check("3 and nothing is stored", pg.evaluate("() => localStorage.getItem('codex-ask-bridge')") is None)

        # 4
        pg.fill("#askUrl", "bridge.test/")
        pg.fill("#askSecret", SECRET)
        pg.click(".st-ask .st-btn:has-text('Save')")
        pg.wait_for_function("() => document.getElementById('askStatus')?.dataset.state === 'ready'", timeout=5000)
        stored = json.loads(pg.evaluate("() => localStorage.getItem('codex-ask-bridge')") or "{}")
        check("4 stored on this device, https added and the slash dropped", stored == {"url": "https://bridge.test", "secret": SECRET}, stored)
        hit = bridge["hits"][-1] if bridge["hits"] else {}
        check("4 the health check carries the secret", hit.get("url") == "https://bridge.test/health" and hit.get("auth") == f"Bearer {SECRET}", hit)
        check("4 the status reads Ready · the model", status()["text"] == "Ready · qwen2.5:14b", status())
        r = pg.evaluate("() => [...document.querySelectorAll('.st-ask-fields:not(.st-ask-party) .st-btn')].map(b => b.textContent)")
        check("4 Check now and Forget appear", r == ["Save", "Check now", "Forget"], r)

        # 5
        def after(mode, delay=0):
            bridge["mode"], bridge["delay"] = mode, delay
            pg.evaluate("() => AskBridge.health()")
            pg.wait_for_timeout(100)
            return status()
        s = after("busy")
        check("5 busy: still ready, answering someone else", s["state"] == "busy" and "someone else" in s["text"], s)
        s = after("nomodel")
        check("5 the model not downloaded", s["state"] == "nomodel" and "isn’t downloaded" in s["text"], s)
        s = after("noollama")
        check("5 Ollama not running", s["state"] == "noollama" and "Ollama isn’t" in s["text"], s)
        s = after("secret")
        check("5 a refused secret says so", s["state"] == "secret" and "refused the secret" in s["text"], s)
        s = after("abort")
        check("5 no answer: not reachable", s["state"] == "off" and "Not reachable" in s["text"], s)
        bridge["mode"] = "ready"
        after("ready")
        t0 = time.time()
        s = after("ready", delay=4)
        took = time.time() - t0
        check("5 an answer slower than 3 s counts as not reachable", s["state"] == "off", f"{s} after {took:.1f}s")
        bridge["delay"] = 0
        pg.wait_for_timeout(1200)

        # 6
        bridge["mode"] = "ready"
        n = len(bridge["hits"])
        pg.evaluate("() => document.dispatchEvent(new Event('visibilitychange'))")
        pg.wait_for_timeout(500)
        check("6 the tab coming back re-checks", len(bridge["hits"]) > n and status()["state"] == "ready", status())

        # 7
        r = pg.evaluate("() => AskBridge.ask({ question: 'Where is Mara?', asker: 'Alex', entries: [{ type: 'npc', id: 'n1' }] })")
        sent = json.loads(bridge["hits"][-1]["body"] or "{}")
        check("7 ask() posts the payload with the secret", bridge["hits"][-1]["url"].endswith("/ask") and bridge["hits"][-1]["auth"] == f"Bearer {SECRET}" and sent.get("question") == "Where is Mara?", bridge["hits"][-1])
        check("7 and returns the reply", r.get("answer") == "Mara is in Port Peril.", r)
        bridge["mode"] = "busy"
        r = pg.evaluate("() => AskBridge.ask({ question: 'x', entries: [] }).then(() => 'resolved', e => e.code)")
        check("7 a busy bridge rejects with 'busy'", r == "busy", r)
        bridge["mode"] = "ready"

        # 8
        r = pg.evaluate(f"""() => {{
          const inState = JSON.stringify(state).includes('{SECRET}') || JSON.stringify(state).includes('bridge.test');
          const keys = Object.keys(localStorage).filter(k => k !== 'codex-ask-bridge' && (localStorage.getItem(k) || '').includes('{SECRET}'));
          return {{ inState, keys }};
        }}""")
        check("8 the address and secret never reach campaign state", not r["inState"] and r["keys"] == [], r)

        # 9
        pg.set_viewport_size({"width": 360, "height": 780})
        pg.evaluate("() => Render.more()")
        pg.wait_for_timeout(300)
        r = pg.evaluate("""() => { const card = document.querySelector('.st-ask'); if (!card) return null; const box = card.getBoundingClientRect();
          return [...card.querySelectorAll('input, .st-btn, .st-ask-hint, #askStatus')].filter(el => el.offsetParent).map(el => { const r = el.getBoundingClientRect(); return { id: el.id || el.className, out: r.left < box.left - 0.5 || r.right > box.right + 0.5 }; }).filter(x => x.out); }""")
        check("9 at 360px nothing in the section overflows", r == [], r)
        pg.click(".st-ask .st-btn:has-text('Forget')")
        pg.wait_for_timeout(200)
        check("9 Forget clears it", pg.evaluate("() => localStorage.getItem('codex-ask-bridge')") is None and status()["state"] == "unset", status())
        n = len(bridge["hits"])
        pg.evaluate("() => document.dispatchEvent(new Event('visibilitychange'))")
        pg.wait_for_timeout(400)
        check("9 and nothing is sent after that", len(bridge["hits"]) == n)
        pg.screenshot(path=os.environ.get("SHOT", "/tmp/v4700.png"), full_page=False)

        # 10
        real = [e for e in errors if "net::" not in e and "Failed to fetch" not in e]
        check("10 no script errors", not real, real[:3])
        b.close()

    print(f"\n{len(failures)} failed" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
