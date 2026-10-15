#!/usr/bin/env python3
"""
tools/v4258-check.py — cleanup, offline completeness, and the production guard.

  · the Supabase library is vendored and pinned, not the floating @2 from a CDN,
    and its file matches its PROVENANCE hash
  · every file index.html loads is in sw.js SHELL_ASSETS, and nothing extra
  · the dead notes files are gone; CLAUDE.md, README.md and SETUP.md remain
  · tags end on one edge for every attitude, at phone widths, and none is
    clipped (was 5px off for "Indifferent" at 412px; at 360px three tags were
    cut off mid-word)
  · on localhost the app is local-only unless asked; a test project that is
    really production is refused; sync-check.py's own guard refuses it too

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4258-check.py
"""
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    index = (ROOT / "index.html").read_text()
    sw = (ROOT / "sw.js").read_text()

    print("The Supabase library is pinned and local")
    check("index.html loads nothing from a CDN", "cdn.jsdelivr.net" not in index and "unpkg.com" not in index)
    check("it loads the vendored copy", 'src="assets/vendor/supabase/supabase.js?v=' in index)
    prov = json.loads((ROOT / "assets/vendor/supabase/PROVENANCE.json").read_text())
    for f in prov["files"]:
        got = hashlib.sha256((ROOT / "assets/vendor/supabase" / f["file"]).read_bytes()).hexdigest()
        check(f"  {f['file']} matches its recorded hash", got == f["sha256"])
    check("  pinned to an exact version", re.fullmatch(r"\d+\.\d+\.\d+", prov["version"]) is not None, prov["version"])

    print("\nThe offline cache matches what the page loads")
    loaded = set(re.findall(r'(?:src|href)="(assets/[^"?]+)\?v=', index))
    cached = set(re.findall(r'`(assets/[^`?]+)\?v=\$\{VERSION\}`', sw))
    check("every loaded file is precached", not (loaded - cached), str(sorted(loaded - cached)))
    check("  and nothing is precached that isn't loaded", not (cached - loaded), str(sorted(cached - loaded)))
    ver = re.search(r"const APP_VERSION = '([^']+)'", (ROOT / "assets/js/00-config.js").read_text()).group(1)
    check("one version across index.html, sw.js and 00-config.js",
          set(re.findall(r"\?v=(web-v[\d.]+)", index)) == {ver} and f"const VERSION = '{ver}'" in sw, ver)

    print("\nThe root is tidy")
    mds = sorted(p.name for p in ROOT.glob("*.md"))
    check("only CLAUDE.md, README.md and SETUP.md remain", mds == ["CLAUDE.md", "README.md", "SETUP.md"], str(mds))

    print("\nThe production guard")
    st = subprocess.run([sys.executable, str(ROOT / "tools/sync-check.py"), "--guard-self-test"],
                        capture_output=True, text=True)
    check("sync-check.py refuses production, secret keys and the real campaign (offline self-test)",
          st.returncode == 0 and "FAIL" not in st.stdout, st.stdout.strip().splitlines()[-1] if st.stdout else st.stderr[-200:])
    env = {**os.environ, "SHACKLES_TEST_SUPABASE_URL": "https://zoaoavxefcuwrmvlipyc.supabase.co",
           "SHACKLES_TEST_SUPABASE_PUBLISHABLE_KEY": "sb_publishable_anything"}
    st = subprocess.run([sys.executable, str(ROOT / "tools/sync-check.py")], capture_output=True, text=True, env=env)
    check("  pointed at production it exits 2 before writing", st.returncode == 2 and "REFUSED" in st.stdout, st.stdout.strip()[:120])

    with sync_playwright() as p:
        browser = p.chromium.launch()
        prod = "https://zoaoavxefcuwrmvlipyc.supabase.co"
        for label, script, want in (
            ("plain localhost is local-only", None, ""),
            ("a test project that is production is refused", {"url": prod + "/", "key": "x"}, ""),
        ):
            ctx = browser.new_context()
            if script:
                ctx.add_init_script(f"window.__SHACKLES_TEST_CLOUD__ = {json.dumps(script)};")
            page = ctx.new_page()
            page.goto(BASE, wait_until="load")
            page.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=15000)
            got = page.evaluate("() => ({ url: DEFAULT_CLOUD_URL, setting: state.settings.cloudUrl, lib: !!window.supabase?.createClient })")
            check(label, got["url"] == want and got["setting"] == want, str(got))
            ctx.close()
        check("  the library itself is loaded (so this is the guard, not a missing library)", got["lib"] is True)

        print("\nTags end on one edge, every attitude, on a phone")
        for width in (412, 390, 360):
            page = browser.new_page(viewport={"width": width, "height": 900})
            page.goto(BASE, wait_until="load")
            page.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=15000)
            rights = page.evaluate("""() => {
              document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
              document.body.style.overflow = '';
              App.selectPlayer(App.dmRosterEntry().name);
              const png = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
              const att = ['Romantic','Friendly','Enemy','Indifferent','Hostile','Suspicious','Unknown','Helpful'];
              state.npcs = att.concat(att).map((a, i) => ({ id:'t'+i, name:'NPC '+i, job:'Cleric of Besmara',
                location:'The Eternal', status:'Alive', imageUrl: png, attitude: a, pinned: i < 2 }));
              Utils.invalidateDerivedCaches?.(); App.go('codex'); App.setCodexOverviewType('npc');
              return new Promise(r => setTimeout(() => r([...document.querySelectorAll('#screen-codex .lrow.codex-entry-row')]
                .slice(0, 8).map(x => { const t = x.querySelector('.row-tag-column');
                  return [t.textContent.trim(), Math.round(t.getBoundingClientRect().right),
                          Math.round(x.querySelector('.lrow-title').getBoundingClientRect().width),
                          t.scrollWidth > t.clientWidth + 1]; })), 700)); }""")
            edges = [r[1] for r in rights]
            check(f"{width}px: every tag ends within 2px", max(edges) - min(edges) <= 2, str([r[:2] for r in rights]))
            # v42.57 kept wider names at 360px by clipping "Unknown", "Indifferent"
            # and "Suspicious" mid-word. Whole tags win; names truncate sooner —
            # the trade v42.56 made deliberately. Floors measured on v42.58 with
            # a photo and a pin: 121px at 412, 100 at 390, 71 at 360.
            check(f"  no tag is clipped", not any(r[3] for r in rights), str([r[0] for r in rights if r[3]]))
            # v44.5: portraits went from 44 to 56px at Alex's request, which
            # costs every name exactly 12px (measured: 107/86/57 from 119/98/69).
            floor = {412: 103, 390: 83, 360: 53}[width]
            check(f"  every name keeps {floor}px or more", min(r[2] for r in rights) >= floor, str([r[2] for r in rights]))
            page.close()
        browser.close()

    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
