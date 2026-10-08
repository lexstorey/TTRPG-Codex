#!/usr/bin/env python3
"""
tools/sync-check.py — real two-device sync, against a SEPARATE test project.

Every other check in tools/ replaces the cloud with a stub, so the path that
matters most (save → conflict → three-way merge → realtime to the other
players) has never been tested. This drives two browsers, a DM and a player,
against a real Supabase project set up from tools/sync/schema.sql and
tools/sync/seed.sql.

It NEVER runs against production. Before it sends a single write it requires:

  1. SHACKLES_TEST_SUPABASE_URL and SHACKLES_TEST_SUPABASE_PUBLISHABLE_KEY set
     (unset → it skips, exit 0, so the rest of the suite still runs)
  2. the URL is not the production project, by URL and by project ref — the
     production values are read from assets/js/00-config.js, so they can't
     drift out of date here
  3. the key is not production's key, and is a publishable/anon key: a secret
     or service-role key bypasses row-level security, so it would test
     nothing the players actually hit
  4. the project holds the '__sync_test_sentinel' row from seed.sql, which
     production does not have and the app's key cannot create
  5. the campaign row it resets is 'sync-test', never the real campaign

Any refusal exits 2. `--guard-self-test` proves the refusals without touching
the network.

The app enforces its own half: on localhost it uses a test project only when
told to (window.__SHACKLES_TEST_CLOUD__), and refuses one that is production
(assets/js/00-config.js).

Run:  python3 -m http.server 8899   (from the app root)
      SHACKLES_TEST_SUPABASE_URL=https://<test-ref>.supabase.co \\
      SHACKLES_TEST_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \\
      python3 tools/sync-check.py
"""
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
URL_VAR = "SHACKLES_TEST_SUPABASE_URL"
KEY_VAR = "SHACKLES_TEST_SUPABASE_PUBLISHABLE_KEY"
TABLE = "shackles_campaign_state"
SENTINEL_ID = "__sync_test_sentinel"
SENTINEL = {"purpose": "shackles-sync-tests", "not_production": True}
TEST_SLUG = "sync-test"
FIXTURE = ROOT / "tools" / "sync" / "fixture-state.json"

failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


class Refused(Exception):
    pass


# ---------------------------------------------------------------- the guard

def production():
    """Production URL and key, read from the app's own config."""
    src = (ROOT / "assets" / "js" / "00-config.js").read_text()
    url = re.search(r"const PRODUCTION_CLOUD_URL = '([^']+)'", src)
    key = re.search(r"const PRODUCTION_CLOUD_KEY = '([^']+)'", src)
    legacy = re.search(r"const LEGACY_CAMPAIGN_SLUG = '([^']+)'",
                       (ROOT / "assets" / "js" / "00b-campaign.js").read_text())
    if not (url and key and legacy):
        # If the config moved, refuse rather than guess what production is.
        raise Refused("could not read the production project from 00-config.js")
    return url.group(1).rstrip("/"), key.group(1), legacy.group(1)


def project_ref(url):
    m = re.fullmatch(r"https://([a-z0-9]{20})\.supabase\.co/?", url.strip())
    return m.group(1) if m else None


def jwt_role(key):
    parts = key.split(".")
    if len(parts) != 3:
        return None
    try:
        pad = parts[1] + "=" * (-len(parts[1]) % 4)
        return json.loads(base64.urlsafe_b64decode(pad)).get("role")
    except Exception:
        return "unreadable"


def guard_static(url, key, slug=TEST_SLUG):
    """Every refusal that needs no network. Returns the cleaned URL."""
    prod_url, prod_key, legacy_slug = production()
    url = (url or "").strip().rstrip("/")
    key = (key or "").strip()
    ref, prod_ref = project_ref(url), project_ref(prod_url)
    if not ref:
        raise Refused(f"{URL_VAR} must look like https://<project-ref>.supabase.co")
    if url == prod_url or ref == prod_ref:
        raise Refused(f"{URL_VAR} is the production project ({prod_ref})")
    if key == prod_key:
        raise Refused(f"{KEY_VAR} is production's key")
    if key.startswith("sb_secret_"):
        raise Refused("that is a secret key; use the publishable key (it keeps row-level security on)")
    if not key.startswith("sb_publishable_"):
        role = jwt_role(key)
        if role != "anon":
            raise Refused(f"the key must be a publishable key or a legacy anon key (this one's role: {role})")
    if slug in (legacy_slug, "", "__registry", SENTINEL_ID):
        raise Refused(f"refusing to reset campaign row '{slug}'")
    return url


def rest(url, key, method, path, body=None, prefer=None):
    req = urllib.request.Request(f"{url}/rest/v1/{path}", method=method,
                                 data=None if body is None else json.dumps(body).encode())
    req.add_header("apikey", key)
    req.add_header("Authorization", f"Bearer {key}")
    req.add_header("Content-Type", "application/json")
    if prefer:
        req.add_header("Prefer", prefer)
    with urllib.request.urlopen(req, timeout=20) as res:
        raw = res.read()
        return json.loads(raw) if raw else None


def guard_sentinel(url, key):
    """The positive proof: only the test project has this row."""
    try:
        rows = rest(url, key, "GET", f"{TABLE}?id=eq.{SENTINEL_ID}&select=data")
    except urllib.error.URLError as e:
        raise Refused(f"could not read the sentinel row ({e}); is the host allowed and seed.sql run?")
    if not rows or rows[0].get("data") != SENTINEL:
        raise Refused(f"no '{SENTINEL_ID}' row with the expected content — run tools/sync/seed.sql "
                      "in the TEST project. (Production never has this row.)")


def guard_self_test():
    """Proves each refusal fires, offline. Nothing here touches the network."""
    prod_url, prod_key, legacy = production()
    fake_ref = "abcdefghijklmnopqrst"
    anon_jwt = "x." + base64.urlsafe_b64encode(b'{"role":"anon"}').decode().rstrip("=") + ".y"
    service_jwt = "x." + base64.urlsafe_b64encode(b'{"role":"service_role"}').decode().rstrip("=") + ".y"
    cases = [
        ("production URL", prod_url, "sb_publishable_test", TEST_SLUG, True),
        ("production URL with a trailing slash", prod_url + "/", "sb_publishable_test", TEST_SLUG, True),
        ("production key on a test URL", f"https://{fake_ref}.supabase.co", prod_key, TEST_SLUG, True),
        ("a secret key", f"https://{fake_ref}.supabase.co", "sb_secret_abc", TEST_SLUG, True),
        ("a service-role JWT", f"https://{fake_ref}.supabase.co", service_jwt, TEST_SLUG, True),
        ("not a supabase.co URL", "https://example.com", "sb_publishable_test", TEST_SLUG, True),
        ("an empty URL", "", "sb_publishable_test", TEST_SLUG, True),
        ("the real campaign's row", f"https://{fake_ref}.supabase.co", "sb_publishable_test", legacy, True),
        ("a test project, publishable key", f"https://{fake_ref}.supabase.co", "sb_publishable_test", TEST_SLUG, False),
        ("a test project, legacy anon JWT", f"https://{fake_ref}.supabase.co", anon_jwt, TEST_SLUG, False),
    ]
    print("Guard self-test (no network)")
    for name, url, key, slug, should_refuse in cases:
        try:
            guard_static(url, key, slug)
            refused = False
        except Refused:
            refused = True
        check(f"{'refuses' if should_refuse else 'accepts'} {name}", refused == should_refuse)


# ---------------------------------------------------------------- the run

def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def reset_row(url, key):
    rest(url, key, "POST", TABLE, {"id": TEST_SLUG, "data": json.loads(FIXTURE.read_text()),
                                   "updated_at": now_iso()},
         prefer="resolution=merge-duplicates,return=minimal")


def cloud_row(url, key):
    rows = rest(url, key, "GET", f"{TABLE}?id=eq.{TEST_SLUG}&select=data,updated_at")
    return rows[0] if rows else None


def wait_for(fn, timeout=15.0, every=0.4):
    end = time.time() + timeout
    last = None
    while time.time() < end:
        last = fn()
        if last:
            return last
        time.sleep(every)
    return last


def open_device(browser, url, key, who):
    ctx = browser.new_context(viewport={"width": 412, "height": 915})
    ctx.add_init_script(
        f"window.__SHACKLES_TEST_CLOUD__ = {json.dumps({'url': url, 'key': key})};"
        f"try {{ localStorage.setItem('shacklesCampaignV1', {json.dumps(TEST_SLUG)}); }} catch (e) {{}}")
    page = ctx.new_page()
    page.on("dialog", lambda d: d.dismiss())
    page.goto(BASE, wait_until="load")
    ok = page.wait_for_function("""() => typeof state !== 'undefined' && state
        && /cloud/i.test(document.querySelector('[data-sync-pill], .sync-pill, #syncPill')?.textContent || '')
        && Campaign.slug === 'sync-test' && DEFAULT_CLOUD_URL !== PRODUCTION_CLOUD_URL""", timeout=20000)
    page.evaluate("""(who) => {
        document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
        document.body.style.overflow = '';
        App.selectPlayer(who === 'dm' ? App.dmRosterEntry().name : App.playerNames()[0]);
        window.__applied = 0;
        const apply = Store.applyCloudRow.bind(Store);
        Store.applyCloudRow = (...a) => { window.__applied++; return apply(...a); };
    }""", who)
    return ctx, page


EDIT = """async ([id, field, value]) => {
  const r = state.npcs.find(n => n.id === id); r[field] = value;
  await Actions.commit('sync-check edit', { id, field });
}"""
HAS = """([id, field, value]) => (state.npcs.find(n => n.id === id) || {})[field] === value"""


def run(url, key):
    from playwright.sync_api import sync_playwright
    reset_row(url, key)
    row = cloud_row(url, key)
    check("the test row was reset from the fixture",
          row and [n["id"] for n in row["data"]["npcs"]] == ["sync-npc-a", "sync-npc-b"])

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx_a, dm = open_device(browser, url, key, "dm")
        ctx_b, player = open_device(browser, url, key, "player")
        check("both devices loaded the test campaign from the cloud",
              all(pg.evaluate("() => state.npcs.map(n => n.id).join()") == "sync-npc-a,sync-npc-b" for pg in (dm, player)))
        check("neither device is pointed at production",
              all(pg.evaluate("() => DEFAULT_CLOUD_URL !== PRODUCTION_CLOUD_URL") for pg in (dm, player)))

        print("\nOne device saves, the other sees it")
        dm.evaluate("() => { window.__applied = 0; }")
        dm.evaluate(EDIT, ["sync-npc-a", "job", "Quartermaster"])
        landed = wait_for(lambda: (cloud_row(url, key)["data"]["npcs"][0].get("job") == "Quartermaster"))
        check("the DM's edit reached the cloud row", bool(landed))
        seen = wait_for(lambda: player.evaluate(HAS, ["sync-npc-a", "job", "Quartermaster"]))
        check("the player's device received it over realtime", bool(seen))
        check("the DM's device ignored the echo of its own save",
              dm.evaluate("() => window.__applied") == 0, str(dm.evaluate("() => window.__applied")))

        print("\nTwo devices save at once, from the same starting point")
        dm.evaluate("() => { window.__go = new Promise(r => window.__start = r); }")
        player.evaluate("() => { window.__go = new Promise(r => window.__start = r); }")
        dm.evaluate("(a) => { window.__go.then(() => (" + EDIT + ")(a)); }", ["sync-npc-a", "race", "Elf"])
        player.evaluate("(a) => { window.__go.then(() => (" + EDIT + ")(a)); }", ["sync-npc-b", "race", "Dwarf"])
        dm.evaluate("() => window.__start()")
        player.evaluate("() => window.__start()")

        def both_in_cloud():
            npcs = {n["id"]: n for n in cloud_row(url, key)["data"]["npcs"]}
            return npcs["sync-npc-a"].get("race") == "Elf" and npcs["sync-npc-b"].get("race") == "Dwarf"
        check("the cloud kept both edits (the three-way merge)", bool(wait_for(both_in_cloud, 25)))
        for name, pg in (("DM", dm), ("player", player)):
            got = wait_for(lambda: pg.evaluate(HAS, ["sync-npc-a", "race", "Elf"]) and pg.evaluate(HAS, ["sync-npc-b", "race", "Dwarf"]), 20)
            check(f"the {name}'s device ended up with both", bool(got))
        check("and nobody lost the earlier edit",
              cloud_row(url, key)["data"]["npcs"][0].get("job") == "Quartermaster")

        ctx_a.close(); ctx_b.close(); browser.close()


def main():
    if "--guard-self-test" in sys.argv:
        guard_self_test()
    else:
        url, key = os.environ.get(URL_VAR, ""), os.environ.get(KEY_VAR, "")
        if not url and not key:
            print(f"SKIP — {URL_VAR} and {KEY_VAR} are not set (see tools/sync/schema.sql).")
            return 0
        try:
            url = guard_static(url, key)
            guard_sentinel(url, key)
        except Refused as e:
            print(f"REFUSED — {e}\nNothing was written.")
            return 2
        print(f"Test project {project_ref(url)} confirmed by its sentinel row.\n")
        run(url, key)
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
