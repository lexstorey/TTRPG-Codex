#!/usr/bin/env python3
"""
tools/v4189-check.py — moving embedded photos into cloud storage.

Alex's campaign backup was 86.6 MB, of which 86.3 MB was base64 images sitting
inside the campaign state: 110 NPC portraits, 18 chart images, 14 roster photos,
55 place gallery shots, ship flags. Records were 253 KB. No browser holds that
offline, which is the "local storage is full" error, and every save pushed all
of it to Supabase.

This check seeds one embedded image in every field that can hold one, runs the
migration against a stubbed storage bucket, and confirms each is uploaded,
replaced with a link, and recorded so the normal sync treats it as done.

Run:  python3 -m http.server 8899   (from the app root)
      python3 tools/v4189-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []

# A 1x1 PNG, enough for the canvas to compress.
PNG = ("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8"
       "z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 412, "height": 915})
        errors = []
        ignore = lambda t: any(s in (t or "").lower() for s in ("jsdelivr", "supabase", "status of 403"))
        page.on("pageerror", lambda e: None if ignore(str(e)) else errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not ignore(m.text) else None)
        page.on("dialog", lambda d: d.dismiss())

        page.goto(BASE, wait_until="load")
        page.wait_for_timeout(2400)
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            App.selectPlayer(App.dmRosterEntry().name);
            devMode = true;
        """)
        page.wait_for_timeout(1100)
        ver = page.evaluate("APP_VERSION")
        check("version is v41.89 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (41, 89), ver)

        page.evaluate("(png) => { window.__png = png; }", PNG)
        page.evaluate("""(png) => {
          state.npcs = [{ id:'n1', name:'Mott', imageUrl: png }];
          state.pcs = [{ id:'p1', name:'Alistair', imageUrl: png }];
          state.ships = [{ id:'s1', name:'The Eternal', imageUrl: png, flagImageUrl: png }];
          state.locations = [{ id:'l1', name:'Port Peril', imageUrl: png, gallery:[{ id:'g1', imageUrl: png }] }];
          state.maps = [{ id:'m1', name:'Shark Island', imageUrl: png, levels:[{ id:'lv1', imageUrl: png }], pins:[] }];
          state.roster = [{ id:'r1', name:'Alana', role:'player', active:true, imageUrl: png, photos:[{ id:'ph1', imageUrl: png }] }];
          state.handouts = [{ id:'h1', name:'Letter', imageUrl: png }];
          state.orgs = [{ id:'o1', name:'Crown', imageUrl: png, memberNpcIds:[] }];
        }""", PNG)

        report = page.evaluate("() => App.embeddedImageReport()")
        check("it finds every embedded photo, in every field", report["count"] == 12, str(report["count"]))

        # Stand in for Supabase: record what would be uploaded.
        page.evaluate("""() => {
          window.__uploads = [];
          Cloud.isReady = () => true;
          Cloud.uploadBlob = async (path, blob, type) => { window.__uploads.push({ path, size: blob.size, type }); return true; };
          Cloud.publicImageUrl = path => 'https://example.test/storage/' + path;
          Store.saveCloud = async () => true;
        }""")
        out = page.evaluate("async () => await Cloud.migrateEmbeddedImages()")
        page.wait_for_timeout(300)
        check("every one is moved", out["done"] == 12 and out["failed"] == 0, str(out))

        after = page.evaluate("""() => {
          const flat = [];
          const add = (label, holder, field, pathField) => flat.push({ label,
            url: String(holder[field] || ''), path: holder[pathField + 'Path'] || '', from: holder[pathField + 'UploadedFrom'] || '' });
          add('npc', state.npcs[0], 'imageUrl', 'image');
          add('fallen pc', state.pcs[0], 'imageUrl', 'image');
          add('ship', state.ships[0], 'imageUrl', 'image');
          add('ship flag', state.ships[0], 'flagImageUrl', 'flagImage');
          add('place', state.locations[0], 'imageUrl', 'image');
          add('place gallery', state.locations[0].gallery[0], 'imageUrl', 'image');
          add('chart', state.maps[0], 'imageUrl', 'image');
          add('chart level', state.maps[0].levels[0], 'imageUrl', 'image');
          add('roster', state.roster[0], 'imageUrl', 'image');
          add('roster photo', state.roster[0].photos[0], 'imageUrl', 'image');
          add('handout', state.handouts[0], 'imageUrl', 'image');
          return flat;
        }""")
        bad = [f for f in after if not f["url"].startswith("https://example.test/storage/")]
        check("each field now holds a link, not base64", not bad, str([b["label"] for b in bad]))
        missing = [f["label"] for f in after if not f["path"] or not f["from"]]
        check("  with the storage path and hash recorded, so sync leaves it alone",
              not missing, str(missing))
        check("  including the ship's flag, which uses its own fields",
              next(f for f in after if f["label"] == "ship flag")["path"].startswith("campaigns") or "flags" in next(f for f in after if f["label"] == "ship flag")["path"],
              next(f for f in after if f["label"] == "ship flag")["path"])
        uploads = page.evaluate("() => window.__uploads")
        folders = sorted({u["path"].split("/")[-2] for u in uploads})
        check("photos go to the folders the app already uses",
              all(f in folders for f in ("npcs", "maps", "map-levels", "place-gallery", "flags", "roster")), str(folders))
        check("  every upload has its own path", len({u["path"] for u in uploads}) == len(uploads), str(len(uploads)))
        check("  and they are compressed on the way", all(u["type"] == "image/webp" for u in uploads), str(uploads[:1]))

        left = page.evaluate("() => App.embeddedImageReport()")
        check("nothing embedded is left", left["count"] == 0, str(left))
        again = page.evaluate("async () => await Cloud.migrateEmbeddedImages()")
        check("running it again does nothing", again["total"] == 0 and again["done"] == 0, str(again))

        print("\nA failed upload is safe")
        failed = page.evaluate("""async () => {
          state.npcs = [{ id:'n9', name:'Stubborn', imageUrl: window.__png }];
          Cloud.uploadBlob = async () => { throw new Error('bucket refused'); };
          const out = await Cloud.migrateEmbeddedImages();
          const rec = state.npcs[0];
          return { out, stillEmbedded: String(rec.imageUrl).startsWith('data:'), path: rec.imagePath || '' };
        }""")
        check("the picture is left untouched when the upload fails",
              failed["stillEmbedded"] is True and failed["out"]["failed"] == 1 and not failed["path"], str(failed))

        print("\nThe More screen")
        # v46.0: the developer tools live on Settings › This device (115), in
        # its Developer section (v46.0.1: drawn in the Settings screen).
        page.evaluate("() => { Modal.close(); App.go('more'); SettingsPages.device(); }")
        page.wait_for_timeout(500)
        more = page.evaluate("""() => {
          const label = [...document.querySelectorAll('#screen-more .st-label')].find(l => l.textContent === 'Developer');
          const dev = label ? label.nextElementSibling : null;
          const text = dev ? dev.textContent : '';
          return { has: !!dev, text,
                   rows: dev ? dev.querySelectorAll('.st-row').length : 0,
                   gone: ['Manual sync', 'Reset local data', 'DM password'].filter(k => text.includes(k)) };
        }""")
        check("the developer group is down to two rows", more["has"] and more["rows"] == 2, str(more["rows"]))
        check("  the old dev tools are gone", not more["gone"], str(more["gone"]))
        check("  and the photo tool is there", "Photos in the save" in more["text"], more["text"][:80])

        for scr in ("overview", "codex", "more", "maps"):
            page.evaluate(f"() => {{ Modal.close(); App.go('{scr}'); }}")
            page.wait_for_timeout(170)
        check("no JS errors", not errors, "; ".join(errors[:5]))
        browser.close()

    print(f"\n{'PASS' if not failures else 'FAIL'} — {len(failures)} failure(s)")
    for f in failures:
        print("   -", f)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
