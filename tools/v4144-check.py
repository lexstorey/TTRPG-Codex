#!/usr/bin/env python3
"""
tools/v4144-check.js's Python twin — tools/v4144-check.py

Boots the real app in headless Chromium and exercises v41.44 chart levels
end to end. This exists because the two things most likely to be wrong here
cannot be seen in source:

  1. The override chain. Forms.map, Forms.mapPin, Actions.saveMap,
     Actions.saveMapPin and MapEditor._dropAt are all redefined by later
     files (23-bastions.js, 36-chart-links.js). 38-map-levels.js wraps the
     winners — but "it loads last" is a claim, not a fact, until a browser
     agrees.
  2. Base-level deletion, which promotes the next level's image bytes into
     the chart's own image slot. That is real IndexedDB work.

    python3 -m http.server 8899
    python3 tools/v4144-check.py

Exits non-zero on the first failure.
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8899/index.html"

results = []
errors = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{(' — ' + str(detail)) if detail else ''}")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 412, "height": 900})
        # The container blocks cdn.jsdelivr.net, so the Supabase SDK <script>
        # 403s on every boot — on v41.43 too. That is the sandbox, not the app,
        # so it is filtered out here rather than masking real errors.
        def note_console(m):
            if m.type != "error":
                return
            if "jsdelivr" in str(m.location):
                return
            errors.append(f"console.error: {m.text}")

        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", note_console)
        page.goto(BASE)
        page.wait_for_timeout(2500)

        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            const crew = (App.crewProfiles && App.crewProfiles()) || [];
            // Deleting a level is DM/dev-only by design, so this run has to be
            // the DM or the destructive half of the suite tests nothing.
            const dm = (state.roster || []).find(r => r && r.role === 'dm');
            const who = (dm && dm.name) || crew[0];
            if (who) App.selectPlayer(who);
        """)
        page.wait_for_timeout(1200)

        # --- boot cleanliness ------------------------------------------------
        check("app boots with no JS errors", not errors, "; ".join(errors[:3]))
        check("running as DM (needed for the delete half of this suite)",
              page.evaluate("() => App.isDM()"))

        # --- the module actually loaded and won the override race ------------
        wrapped = page.evaluate("""() => ({
            forms: typeof Forms.mapLevels === 'function' && typeof Forms.mapLevel === 'function',
            actions: ['saveMapLevel','setPrimaryMapLevel','deleteMapLevel','deleteMapLevelConfirm']
                       .every(k => typeof Actions[k] === 'function'),
            utils: ['mapLevelList','mapPrimaryLevel','normalizeMapLevels','pinLevelId','mapLevelSrc']
                       .every(k => typeof Utils[k] === 'function'),
            setLevel: typeof MapEditor.setLevel === 'function'
        })""")
        check("38-map-levels.js loaded (Forms)", wrapped["forms"])
        check("38-map-levels.js loaded (Actions)", wrapped["actions"])
        check("Utils level helpers present", wrapped["utils"])
        check("MapEditor.setLevel present", wrapped["setLevel"])

        # --- every existing chart got a base level ---------------------------
        base = page.evaluate("""() => {
            const maps = state.maps || [];
            return {
                count: maps.length,
                allHaveBase: maps.every(m => (m.levels || []).some(l => String(l.id) === String(m.id))),
                allHavePrimary: maps.every(m => (m.levels || []).some(l => String(l.id) === String(m.primaryLevelId))),
                seedName: (state.maps.find(m => m.id === 'isles-of-the-shackles') || {}).name || ''
            };
        }""")
        check("every chart has a base level", base["allHaveBase"], f"{base['count']} charts")
        check("every chart has a valid default level", base["allHavePrimary"])

        # The bundled seed artwork is only fetched into IndexedDB when the Maps
        # screen is opened (see App.go in 05-app-shell.js), so open it before
        # asserting anything about cover images.
        page.evaluate("App.go('maps')")
        page.wait_for_timeout(1500)

        # --- cover image still resolves for a single-level chart -------------
        cover = page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            return { src: (ImageCache.resolve('maps', m) || '').slice(0, 12), levels: (m.levels||[]).length };
        }""")
        check("single-level chart still resolves its cover image",
              bool(cover["src"]), f"levels={cover['levels']}")

        # --- add a second level (synthetic 2:1 PNG, different shape) ---------
        page.evaluate("""async () => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            const make = async (w, h, colour) => {
                const c = document.createElement('canvas');
                c.width = w; c.height = h;
                const g = c.getContext('2d');
                g.fillStyle = colour; g.fillRect(0, 0, w, h);
                return await new Promise(r => c.toBlob(r, 'image/png'));
            };
            const blob = await make(400, 200, '#3b2c1d');
            const level = { id: 'lvl_test_upper', name: 'Upper', imageUrl: '', imagePath: '', imageUploadedFrom: '' };
            await ImageCache.set(ImageCache.cacheKey('mapLevels', level.id), blob, await ImageCache.hashBlob(blob));
            m.levels = m.levels || [];
            m.levels.push(level);
            Utils.normalizeMapLevels(m);
        }""")
        page.wait_for_timeout(300)

        two = page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            return { levels: Utils.mapLevelList(m).map(l => l.name),
                     upperSrc: !!Utils.mapLevelSrc(m, Utils.mapLevel(m, 'lvl_test_upper')) };
        }""")
        check("second level added and its image resolves",
              two["upperSrc"] and two["levels"] == ["Main", "Upper"], two["levels"])

        # --- the viewer offers the levels and switches --------------------
        # v44.1: the chart viewer (98-map-chart.js) lists levels in a menu
        # under the chart name instead of a chip bar; same assertions.
        page.evaluate("MapEditor.open('isles-of-the-shackles')")
        page.wait_for_timeout(1800)
        bar = page.evaluate("""() => {
            (() => { const m = document.getElementById('mpMenu'); if (m.hidden || m.dataset.kind !== 'levels') document.getElementById('mpLevelPick').click(); })();
            const chips = [...document.querySelectorAll('#mpMenu.mpc-menu-levels button')].filter(b => !/Manage levels/.test(b.textContent));
            const out = {
                n: chips.length,
                active: chips.filter(c => c.getAttribute('aria-current') === 'true').map(c => c.textContent.trim()),
                tick: chips.some(c => c.textContent.includes('\\u2713'))
            };
            document.getElementById('mpMenu').hidden = true;
            return out;
        }""")
        check("level menu lists one entry per level", bar["n"] == 2, f"{bar['n']} entries")
        check("exactly one entry is marked current", len(bar["active"]) == 1, bar["active"])
        check("current level carries a tick glyph, not colour alone", bar["tick"])

        page.evaluate("MapEditor.setLevel('lvl_test_upper')")
        page.wait_for_timeout(1500)
        after = page.evaluate("""() => ({
            level: MapEditor.level().name,
            pinsOnStage: document.querySelectorAll('#mpMap .mp-feature').length,
            imgOk: (() => { const i = document.querySelector('#mpMap img.leaflet-image-layer'); return !!i && i.naturalWidth > 1; })(),
            loadingGone: !!MapPreview.map
        })""")
        check("setLevel switches the active level", after["level"] == "Upper", after["level"])
        check("markers are scoped to the level on screen (Upper has none)",
              after["pinsOnStage"] == 0, after["pinsOnStage"])
        check("the new level's image decoded", after["imgOk"])
        check("loading overlay cleared after the switch", after["loadingGone"])

        # --- a marker dropped on Upper stays on Upper ------------------------
        page.evaluate("""() => {
            MapPreview.setEditing(true, 'markers');
            MapPreview.dropAt(MapPreview.map.getCenter());
        }""")
        page.wait_for_timeout(400)
        page.evaluate("if (typeof Modal !== 'undefined' && Modal.close) Modal.close(); MapPreview.setEditing(false);")
        page.wait_for_timeout(300)
        drop = page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            return {
                upper: Utils.pinsOnMapLevel(m, 'lvl_test_upper').length,
                base: Utils.pinsOnMapLevel(m, m.id).length
            };
        }""")
        check("_dropAt stamps the active level onto the new marker",
              drop["upper"] == 1, f"upper={drop['upper']} base={drop['base']}")
        check("the base level's original marker is untouched", drop["base"] == 1, drop["base"])

        # --- switching back shows the base marker again ----------------------
        page.evaluate("MapEditor.setLevel('isles-of-the-shackles')")
        page.wait_for_timeout(1500)
        backd = page.evaluate("() => document.querySelectorAll('#mpMap .mp-feature').length")
        check("switching back shows the base level's markers", backd == 1, backd)

        # --- default level drives the cover image everywhere else ------------
        page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            m.primaryLevelId = 'lvl_test_upper';
        }""")
        follow = page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            const cover = ImageCache.resolve('maps', m);
            const upper = Utils.mapLevelSrc(m, Utils.mapLevel(m, 'lvl_test_upper'));
            return { same: !!cover && cover === upper };
        }""")
        check("cover image follows the default level", follow["same"])

        # --- base-level deletion promotes the heir's bytes -------------------
        page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            m.primaryLevelId = m.id;
            window.__origConfirm = window.confirm;
            window.confirm = () => true;
        }""")
        page.evaluate("MapEditor.close()")
        page.wait_for_timeout(400)
        page.evaluate("""async () => {
            await Actions.deleteMapLevel('isles-of-the-shackles', 'isles-of-the-shackles');
        }""")
        page.wait_for_timeout(900)
        page.evaluate("if (typeof Modal !== 'undefined' && Modal.close) Modal.close(); window.confirm = window.__origConfirm;")
        promoted = page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            const list = Utils.mapLevelList(m);
            return {
                names: list.map(l => l.name),
                count: list.length,
                stillHasImage: !!Utils.mapLevelSrc(m, list[0]),
                pins: (m.pins || []).length,
                primaryValid: list.some(l => String(l.id) === String(m.primaryLevelId))
            };
        }""")
        check("deleting the base level leaves exactly one level",
              promoted["count"] == 1, promoted["names"])
        check("the promoted level keeps its name", promoted["names"] == ["Upper"], promoted["names"])
        check("the chart still has a usable image after promotion", promoted["stillHasImage"])
        check("the deleted level's markers went with it, the heir's survived",
              promoted["pins"] == 1, promoted["pins"])
        check("default level is still valid after promotion", promoted["primaryValid"])

        # --- contrast of the level chips on the dark hull --------------------
        page.evaluate("""async () => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            const c = document.createElement('canvas');
            c.width = 600; c.height = 400;
            const g = c.getContext('2d'); g.fillStyle = '#5a4327'; g.fillRect(0,0,600,400);
            const blob = await new Promise(r => c.toBlob(r, 'image/png'));
            const level = { id: 'lvl_test_two', name: 'Cellar', imageUrl: '', imagePath: '', imageUploadedFrom: '' };
            await ImageCache.set(ImageCache.cacheKey('mapLevels', level.id), blob, await ImageCache.hashBlob(blob));
            m.levels.push(level);
            Utils.normalizeMapLevels(m);
        }""")
        page.evaluate("MapEditor.open('isles-of-the-shackles')")
        page.wait_for_timeout(1800)
        chips = page.evaluate("""() => { (() => { const m = document.getElementById('mpMenu'); if (m.hidden || m.dataset.kind !== 'levels') document.getElementById('mpLevelPick').click(); })(); return [...document.querySelectorAll('#mpMenu.mpc-menu-levels button')].filter(b => !/Manage levels/.test(b.textContent)).map(c => {
            const cs = getComputedStyle(c);
            return { text: c.textContent.trim().slice(0, 14), fg: cs.color, bg: cs.backgroundColor,
                     size: parseFloat(cs.fontSize), weight: cs.fontWeight,
                     h: Math.round(c.getBoundingClientRect().height) };
        }); }""")
        check("both levels are offered in the viewer", len(chips) == 2, len(chips))
        check("level entries are at least 34px tall (touch target)",
              all(c["h"] >= 34 for c in chips), [c["h"] for c in chips])

        # measure contrast against the real pixel behind each chip
        ratios = page.evaluate("""() => {
            const lum = ([r,g,b]) => {
                const f = v => { v/=255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); };
                return .2126*f(r) + .7152*f(g) + .0722*f(b);
            };
            const parse = s => s.match(/[\\d.]+/g).slice(0,3).map(Number);
            return [...document.querySelectorAll('#mpMenu.mpc-menu-levels button')].filter(b => !/Manage levels/.test(b.textContent)).map(c => {
                const cs = getComputedStyle(c);
                let bg = parse(cs.backgroundColor);
                let alpha = Number((cs.backgroundColor.match(/[\\d.]+/g) || [])[3] ?? 1);
                if (alpha < 1) {
                    // composite over the level bar behind it
                    const behind = parse(getComputedStyle(c.parentElement).backgroundColor.includes('rgba(0, 0, 0, 0)')
                        ? 'rgb(36,26,16)' : getComputedStyle(c.parentElement).backgroundColor);
                    bg = bg.map((v,i) => v*alpha + behind[i]*(1-alpha));
                }
                const fg = parse(cs.color);
                const L1 = lum(fg), L2 = lum(bg);
                return { text: c.textContent.trim().slice(0,10),
                         ratio: Math.round(((Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05))*100)/100,
                         size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) };
            });
        }""")
        for c in ratios:
            large = c["size"] >= 24 or (c["size"] >= 18.66 and c["weight"] >= 700)
            need = 3.0 if large else 4.5
            check(f"level entry contrast \u201c{c['text']}\u201d",
                  c["ratio"] >= need, f"{c['ratio']}:1 (needs {need}:1)")

        # --- the two modals: do they render, and are they readable? ----------
        # Both live on light parchment inside a modal, a different surface from
        # the dark hull the chips sit on. Mixing the two token sets fails AA,
        # so both are measured rather than assumed.
        page.evaluate("document.getElementById('mpMenu').hidden = true; MapEditor.close()")
        page.wait_for_timeout(400)
        page.evaluate("Forms.map('isles-of-the-shackles')")
        page.wait_for_timeout(500)
        check("chart settings form gains a Manage levels row",
              page.evaluate("() => !!document.querySelector('.map-levels-row button')"))

        page.evaluate("Forms.mapLevels('isles-of-the-shackles')")
        page.wait_for_timeout(500)
        manager = page.evaluate("""() => ({
            rows: document.querySelectorAll('.map-level-row').length,
            defaultChips: document.querySelectorAll('.map-level-default-chip').length,
            defaultSpelledOut: [...document.querySelectorAll('.map-level-default-chip')]
                .some(c => /default/i.test(c.textContent)),
            thumbs: document.querySelectorAll('.map-level-thumb').length
        })""")
        check("level manager lists every level", manager["rows"] == 2, manager["rows"])
        check("exactly one level is marked default", manager["defaultChips"] == 1)
        check("the default level is spelled out in words, not colour alone",
              manager["defaultSpelledOut"])
        check("every level row shows a thumbnail slot", manager["thumbs"] == 2)

        parchment = page.evaluate("""() => {
            const lum = ([r,g,b]) => {
                const f = v => { v/=255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); };
                return .2126*f(r) + .7152*f(g) + .0722*f(b);
            };
            const parse = s => (s.match(/[\\d.]+/g) || [0,0,0]).slice(0,3).map(Number);
            const opaqueBehind = el => {
                let n = el;
                while (n && n !== document.documentElement) {
                    const cs = getComputedStyle(n);
                    const a = Number((cs.backgroundColor.match(/[\\d.]+/g) || [])[3] ?? 1);
                    if (a === 1 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') return parse(cs.backgroundColor);
                    n = n.parentElement;
                }
                return [239, 228, 195];
            };
            const out = [];
            document.querySelectorAll('#modal .map-level-row *, #modal .map-levels-row *').forEach(el => {
                const own = [...el.childNodes].filter(n => n.nodeType === 3)
                    .map(n => n.textContent.trim()).join(' ').trim();
                if (own.length < 3) return;
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden') return;
                const fg = parse(cs.color), bg = opaqueBehind(el);
                const L1 = lum(fg), L2 = lum(bg);
                out.push({ text: own.slice(0, 22),
                           ratio: Math.round(((Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05))*100)/100,
                           size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) });
            });
            return out;
        }""")
        check("level manager has text to measure", len(parchment) > 0, len(parchment))
        for t in parchment:
            large = t["size"] >= 24 or (t["size"] >= 18.66 and t["weight"] >= 700)
            need = 3.0 if large else 4.5
            check(f"manager text contrast \u201c{t['text']}\u201d",
                  t["ratio"] >= need, f"{t['ratio']}:1 (needs {need}:1)")

        page.evaluate("if (typeof Modal !== 'undefined' && Modal.close) Modal.close()")
        page.wait_for_timeout(400)

        # --- the marker editor gains a level picker on a multi-level chart ---
        page.evaluate("MapEditor.open('isles-of-the-shackles')")
        page.wait_for_timeout(1500)
        picker = page.evaluate("""() => {
            const m = state.maps.find(x => x.id === 'isles-of-the-shackles');
            const pin = (m.pins || [])[0];
            if (!pin) return { ok: false, why: 'no marker to edit' };
            Forms.mapPin(m.id, pin.id);
            const sel = document.getElementById('pinLevel');
            return { ok: !!sel, options: sel ? [...sel.options].map(o => o.text) : [] };
        }""")
        page.wait_for_timeout(300)
        check("marker editor offers a level picker on a multi-level chart",
              picker["ok"], picker.get("options") or picker.get("why"))
        page.evaluate("if (typeof Modal !== 'undefined' && Modal.close) Modal.close()")
        page.wait_for_timeout(300)

        # --- no errors accumulated across the whole run ----------------------
        check("no JS errors across the whole run", not errors, "; ".join(errors[:4]))

        browser.close()

    bad = [r for r in results if not r[1]]
    print(f"\n{len(results)} checks, {len(bad)} failed.")
    if bad:
        print("FAIL")
        return 1
    print("PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
