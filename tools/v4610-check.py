#!/usr/bin/env python3
"""
tools/v4610-check.py — v46.10 (Alex, on the live site: New campaign, step 3
of 3, Create did nothing).

Live, Create writes the campaign registry to the cloud. When that write was
refused or never answered, the only feedback was a toast drawn under the
full-screen flow (z 90 under 285), so nothing seemed to happen.

The checks point the app at a made-up test project and answer every request
to it in the browser (page.route), so nothing leaves the machine:

  1  a refused registry write: the flow stays, the reason shows above the
     button (role=alert, with the cloud's message), Create works again
  2  an unanswered write: "Creating Test…" and disabled while waiting, then
     the timeout reason after 15 seconds
  3  an accepted write: the flow closes and the new campaign is selected
  4  a toast while the flow is open is drawn above it
  5  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4610-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
FAKE = "https://v4610-fixture.invalid"
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def run(p, mode):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{FAKE}', key: 'sb_publishable_v4610_fixture' }};")
    writes = []

    def handle(route):
        req = route.request
        if req.method in ("POST", "PATCH") and "shackles_campaign_state" in req.url:
            body = req.post_data or ""
            if "__registry" in body:
                writes.append(body)
                if mode == "refuse":
                    return route.fulfill(status=403, content_type="application/json",
                                         body=json.dumps({"code": "42501", "message": "new row violates row-level security policy", "details": None, "hint": None}))
                if mode == "hang":
                    return  # never answered
                return route.fulfill(status=201, content_type="application/json", body="[]")
        if req.method == "GET":
            return route.fulfill(status=200, content_type="application/json", body="[]")
        return route.fulfill(status=201, content_type="application/json", body="[]")

    ctx.route(f"{FAKE}/**", handle)
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE)
    pg.wait_for_function("() => typeof NewCampaign !== 'undefined' && typeof App.saveCampaignRegistry === 'function'")
    pg.wait_for_timeout(600)
    check(f"[{mode}] the app is pointed at the fixture project", pg.evaluate("() => DEFAULT_CLOUD_URL") == FAKE)
    pg.evaluate("() => NewCampaign.open()")
    pg.wait_for_timeout(200)
    pg.fill("#ncName", "Test")
    pg.click("#ncNext")
    pg.fill("#ncPw", "test")
    pg.click("#ncNext")
    pg.evaluate("() => [...document.querySelectorAll('#newCampaignFlow [role=switch]')].forEach(s => { if (s.getAttribute('aria-checked') === 'true') s.click(); })")
    pg.wait_for_timeout(150)
    check(f"[{mode}] step 3 of 3 with every module off", "3 of 3" in pg.inner_text("#newCampaignFlow .nc-count"))
    pg.click("#ncNext")
    return b, pg, errs, writes


def main():
    with sync_playwright() as p:
        # 1 refused
        b, pg, errs, writes = run(p, "refuse")
        pg.wait_for_selector("#newCampaignFlow .nc-error", timeout=5000)
        err = pg.inner_text("#newCampaignFlow .nc-error")
        check("1 refused: the flow stays open", pg.evaluate("() => !document.getElementById('newCampaignFlow').hidden"))
        check("1 refused: the reason shows above the button", "nothing was created" in err and "row-level security" in err, err)
        check("1 refused: it is an alert", pg.get_attribute("#newCampaignFlow .nc-error", "role") == "alert")
        check("1 refused: the registry write was tried", len(writes) == 1, str(len(writes)))
        btn = pg.locator("#ncNext")
        check("1 refused: Create Test works again", btn.is_enabled() and btn.inner_text().strip() == "Create Test", btn.inner_text())
        check("1 refused: the campaign was not selected", pg.evaluate("() => Campaign.slug") != "test")
        # 4 a toast over the flow
        pg.evaluate("() => App.toast('Over the flow.')")
        pg.wait_for_timeout(200)
        top = pg.evaluate("() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && t.contains(e); }")
        check("4 a toast while the flow is open is drawn above it", top)
        check("5 no script errors (refused)", not errs, "; ".join(errs[:3]))
        b.close()

        # 2 unanswered
        b, pg, errs, writes = run(p, "hang")
        pg.wait_for_timeout(400)
        btn = pg.locator("#ncNext")
        check("2 waiting: the button says Creating Test… and is disabled", (not btn.is_enabled()) and btn.inner_text().strip() == "Creating Test…", btn.inner_text())
        pg.wait_for_selector("#newCampaignFlow .nc-error", timeout=20000)
        err = pg.inner_text("#newCampaignFlow .nc-error")
        check("2 unanswered: the timeout reason shows", "didn’t answer in 15 seconds" in err, err)
        check("2 unanswered: Create works again", pg.locator("#ncNext").is_enabled())
        check("5 no script errors (unanswered)", not errs, "; ".join(errs[:3]))
        pg.context.unroute_all(behavior="ignoreErrors")
        b.close()

        # 3 accepted
        b, pg, errs, writes = run(p, "accept")
        pg.wait_for_function("() => localStorage.getItem(CAMPAIGN_SELECTION_KEY) === 'test'", timeout=10000)
        check("3 accepted: the new campaign is selected", True)
        reg = json.loads(writes[0]) if writes else {}
        rows = (reg.get("data") or {}).get("campaigns") or [] if isinstance(reg, dict) else []
        check("3 accepted: the registry write holds the new campaign", any(r.get("slug") == "test" and r.get("name") == "Test" for r in rows))
        check("5 no script errors (accepted)", not [e for e in errs if "reload" not in e], "; ".join(errs[:3]))
        b.close()

    print()
    if failures:
        print(f"{len(failures)} FAILED")
        sys.exit(1)
    print("all passed")


if __name__ == "__main__":
    main()
