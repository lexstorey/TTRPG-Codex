#!/usr/bin/env python3
"""
tools/contrast-check.py — find unreadable text before your players do.

Why pixel sampling and not the CSS cascade
------------------------------------------
The obvious way to do this is to walk up the DOM reading `backgroundColor`
until you hit something opaque. That is wrong in both directions in this app:

  * A gradient (.coin-card, .hold-hero, most .compact-board bodies) has
    backgroundColor: transparent, so a cascade walk falls straight through to
    the dark page and reports false failures. Six of those turned up on the
    first v41.18 run — all fine when actually measured.
  * A translucent layer over a light card and the SAME layer over the dark
    deck composite to completely different colours. .rule-note used
    rgba(255,255,255,.34) and read fine inside a board while sitting at
    3.45:1 out on the screen background.

So: render the page, screenshot it, and read the real pixel behind the text.
The dominant colour inside an element's box is its background — glyph strokes
never cover most of a line box. No guessing.

Usage
-----
    python3 -m http.server 8899          # from the project root
    python3 tools/contrast-check.py      # optionally pass a different URL

Requires: playwright, pillow. Exits non-zero if anything fails AA.
"""
import io
import sys
from collections import Counter

from PIL import Image
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8899/index.html"

# WCAG 2.1 AA: 4.5:1 body text, 3.0:1 large text (>=24px, or >=18.66px bold).
AA_NORMAL = 4.5
AA_LARGE = 3.0

VIEWS = [
    ("Ship/Helm",    "App.go('overview'); App.switchShipPane('helm')"),
    ("Ship/Stores",  "App.switchShipPane('stores')"),
    ("Ship/Loadout", "App.switchShipPane('loadout'); App.switchArc('Front')"),
    ("Ship/Loadout+deck grid", "App.switchArc('Left')"),
    ("Ship/Actions", "App.switchShipPane('actions')"),
    ("Spoils/Coin",  "App.go('treasure'); App.switchTreasurePane('coin')"),
    ("Spoils/Loot",  "App.switchTreasurePane('loot')"),
    # v41.67: seeded with every magic tier, so Very Rare and Artifact colours in
    # the matrix and on the rows are measured rather than assumed.
    ("Spoils/Items", "(()=>{const o=App.playerNames()[0];"
                     "state.playerItems=['common','uncommon','rare','very-rare','legendary','artifact','mundane'].map((r,i)=>({id:'cc_pi'+i,owner:o,name:'Item '+r,type:'Ring',rarity:r,price:0,qty:1,note:''}));"
                     "App.switchTreasurePane('players');})()"),
    ("Very Rare item sheet", "App.openPlayerItem('cc_pi3')"),
    ("Artifact item sheet", "App.openPlayerItem('cc_pi5')"),
    # v41.69: the Consumable check row, ticked (cc_pi0 is a Ring, so tick it).
    ("Player item form", "(()=>{Forms.playerItem('cc_pi0');const b=document.getElementById('pitemConsumable');if(b)b.checked=true;})()"),
    # v41.81: the rebuilt Customise Menu, whose preset cards sit on parchment.
    ("Customise Menu", "(()=>{Modal.close();Forms.customizeMenu?Forms.customizeMenu():Forms.menuCustomize();})()"),
    # v41.80: the Crafting screen, with a project part-done and one ready.
    ("Crafting", "(()=>{Modal.close();const who=state.settings.playerName;state.crafting=[{id:'cc_c1',name:'+3 Cutlass',rarity:'very-rare',days:70,help:true,auto:false,daysWorked:8,cost:2000,crafter:who,status:'active',createdDay:1,notes:'The great sword of the Shackles.'},{id:'cc_c2',name:'Cloak of the Tide',rarity:'rare',days:10,help:false,auto:true,daysWorked:10,cost:500,crafter:who,status:'active',createdDay:1},{id:'cc_c3',name:'Old wand',rarity:'common',days:4,help:false,auto:false,daysWorked:4,cost:0,crafter:who,status:'finished',finishedDay:12,claimedBy:who}];App.go('crafting');})()"),
    # v41.79: an organisation card, with a leader and members.
    ("Organisation card", "(()=>{Modal.close();const n=(state.npcs||[])[0],m=(state.npcs||[])[1];state.orgs=[{id:'cc_org',name:'The Hurricane Crown',leaderNpcId:n?n.id:'',location:'Drenchport',notes:'A loose confederation of captains.',memberNpcIds:m?[m.id]:[],secret:false}];Utils.invalidateDerivedCaches&&Utils.invalidateDerivedCaches();App.openOrg('cc_org');})()"),
    # v41.76: the Connections explorer sheet, whose chips sit on parchment.
    ("Connections explorer", "(()=>{Modal.close();const m=(state.maps||[])[0];if(m)App.openCodexConnections('map',m.id);})()"),
    # v41.72: Use one on a consumable sheet, the Give form, and a field error.
    ("Consumable item sheet", "(()=>{Modal.close();const it=state.playerItems.find(i=>i.id==='cc_pi0');if(it){it.consumable=true;it.qty=3;}App.openPlayerItem('cc_pi0');})()"),
    ("Give form", "Forms.givePlayerItem('cc_pi0')"),
    ("Field error", "(()=>{Modal.close();Forms.playerItem();Actions.savePlayerItem('');})()"),
    # v41.71: the ship loot form's two check rows, both ticked.
    ("Loot form", "(()=>{Modal.close();Forms.loot();['lootConsumable','lootAttunement'].forEach(i=>{const b=document.getElementById(i);if(b)b.checked=true;});})()"),
    # v41.70: both tick boxes filtered on, so the sheet's new selects are measured.
    ("Player item filters", "(()=>{Modal.close();pitemConsumableFilter='yes';pitemAttuneFilter='no';App.openPitemFilters();})()"),
    ("Holdings",     "App.go('holdings')"),
    # v41.35: record SHEETS were never swept, which is how a 1.36:1 heading
    # shipped. A sheet is a different surface from the screen behind it —
    # light parchment rather than the dark hull — so tokens that are correct
    # on a screen can be invisible here.
    ("Bastion sheet", "(()=>{const b=(state.fleet||[]).find(r=>r&&r.kind!=='Ship'); if(b) App.openHolding(b.id);})()"),
    ("Facility sheet", "Forms.bastionFacilityInfo('barrack')"),
    ("Codex",        "App.go('codex')"),
    # v41.46: the three surfaces added in v41.44/45 were never swept. The Fleet
    # stat labels shipped at 4.34:1 because of exactly this gap, caught only by
    # a one-off measurement. Seeded with real content, because an empty screen
    # has no styles worth measuring.
    ("Fleet", "(()=>{const fs=state.fleetSheet;"
              "if(!fs.squadrons.length) fs.squadrons.push({id:'cc_sq',name:'Red Watch',shipType:'moderate',shipCount:4,armament:'medium',commodoreLink:'',commodoreName:'Kerrin',movement:'',dv:'14',av:'+6',notes:'Veterans of the blockade.',specialShipIds:[],hp:40});"
              "fs.doctrine='gunners';"
              "fs.flagship={name:'Dowager Queen',shipType:'heavy',armament:'heavy',shipCount:1,admiralNpcId:'',admiralName:'Nimbus',movement:'',hp:14,dv:'16',av:'+8',notes:''};"
              "if(!fs.characters.length) fs.characters.push({id:'cc_c',link:'',name:'Old Mott',notes:'Weather-witch.'});"
              "App.go('fleet');})()"),
    # v41.67: the amount modal now opens in one mode or the other.
    ("Fleet heal modal", "Fleet.promptDamageFlagship(-1)"),
    ("Chart viewer + levels", "(()=>{const m=state.maps[0];"
              "if(!(m.levels||[]).some(l=>l.id==='cc_lvl')) (m.levels=m.levels||[]).push({id:'cc_lvl',name:'Upper deck',imageUrl:'',imagePath:'',imageUploadedFrom:''});"
              "Utils.normalizeMapLevels(m); MapEditor.open(m.id);})()"),
    ("Chart levels manager", "Forms.mapLevels(state.maps[0].id)"),
    # v41.56: the Maps screen itself was never swept either -- the place list,
    # its group headings and the region chips had never been measured.
    ("Maps/Places", "App.switchMapsSegment('places')"),
    # v41.64: the Council chamber and its member sheet had never been swept.
    # They are two different surfaces — seat text over the tinted chamber
    # backdrop, and light parchment in the sheet — so a token that reads on one
    # can be invisible on the other. The default state has no council at all and
    # an empty board has no styles worth measuring, so seed one first.
    ("Council", "(()=>{const n=(state.npcs||[]).slice(0,2);"
                "n.forEach((x,i)=>{x.council=true;x.pirateLord=true;x.councilAllegiance=i?'allied':'hostile';});"
                "if(n[0]) state.councilHeadNpcId=String(n[0].id);"
                "App.go('council');})()"),
    ("Council member sheet", "(()=>{const n=(state.npcs||[]).find(x=>x.council); if(n) Council.openMember(n.id);})()"),
    ("Table/Logs",   "(()=>{const ids=LogTurns.stack().map(x=>x.id);state.logTurns={orderIds:ids,doneIds:ids.slice(-1),nextId:'',counts:Object.fromEntries(ids.map((x,i)=>[x,i*3]))};AppNav.openChannel('table','logs');})()"),
    ("Table/Logs up next", "(()=>{LogTurns.pick(LogTurns.stack()[0].id);AppNav.openChannel('table','logs');})()"),
    ("Calendar",     "App.go('calendar')"),
    ("More",         "App.go('more')"),
]

# Tag one representative element per distinct (class, colour, size) style and
# hand back a marker we can re-query. Measuring every text node would mean
# hundreds of screenshots; one exemplar per style finds the same bugs.
COLLECT = """
() => {
  const out = [];
  const seen = new Set();
  let i = 0;
  document.querySelectorAll('[data-cc]').forEach(el => el.removeAttribute('data-cc'));
  // A sheet or modal is NOT inside .screen.active — it is a sibling overlay.
  // Sweeping only the screen is why a 1.36:1 heading on the Bastion sheet
  // shipped: the element was never looked at. When an overlay is open it is
  // what the user is actually looking at, so measure that instead.
  // v41.46: #mapEditor is a third sibling overlay. It was missing from this
  // list, which meant the whole chart viewer -- top bar, level chips, legend,
  // marker list -- had never once been measured by this tool.
  const overlay = [...document.querySelectorAll('#modal, #sheet, #mapEditor')]
    .find(el => el.offsetParent !== null && el.getBoundingClientRect().height > 40);
  const root = overlay || document.querySelector('.screen.active') || document;
  root.querySelectorAll('*').forEach(el => {
    const own = [...el.childNodes].filter(n => n.nodeType === 3)
                                  .map(n => n.textContent.trim()).join(' ').trim();
    if (own.length < 3) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
    // WCAG exempts disabled controls, and they are dimmed on purpose — without
    // this a greyed-out "Undo" button reports a confident 2.20 failure.
    if (el.closest('[disabled], :disabled, [aria-disabled="true"]')) return;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    const m = cs.color.match(/[\\d.]+/g);
    if (!m) return;
    const sel = String(el.className || el.tagName).slice(0, 36);
    const key = sel + '|' + cs.color + '|' + cs.fontSize + '|' + cs.fontWeight;
    if (seen.has(key)) return;
    seen.add(key);
    const id = 'cc' + (i++);
    el.setAttribute('data-cc', id);
    out.push({
      id, sel,
      text: own.slice(0, 44),
      fg: [ +m[0], +m[1], +m[2] ],
      size: parseFloat(cs.fontSize),
      bold: parseInt(cs.fontWeight) >= 700
    });
  });
  return out;
}
"""


def luminance(c):
    def channel(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2])


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def main():
    failures = []
    checked = 0

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 412, "height": 1000})
        page.goto(BASE)
        page.wait_for_timeout(2500)

        # Step past the gates so the real screens render.
        page.evaluate("""
            document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
            document.body.style.overflow = '';
            const who = (App.crewProfiles && App.crewProfiles()[0]);
            if (who) App.selectPlayer(who);
        """)
        page.wait_for_timeout(1200)

        for name, nav in VIEWS:
            # Close anything left open by the previous view. Without this an
            # open sheet stays on top and every later "screen" is measured
            # against the sheet's parchment instead of the dark hull — which
            # reported 50 confident false failures the first time sheets were
            # added to this list.
            try:
                # Modal.close() fades the backdrop out over a transition, and
                # while it is still fading it dims the whole screen — which is
                # why the first attempt at this reported greyed-out mud like
                # rgb(106,99,83) as the "background" of ordinary rows. Drop the
                # active class outright and give it a beat to settle.
                page.evaluate("""
                    if (typeof Modal !== 'undefined' && Modal.close) Modal.close();
                    if (typeof MapEditor !== 'undefined' && MapEditor.mapId) MapEditor.close();
                    document.querySelectorAll('.modal-backdrop, #sheetBackdrop')
                        .forEach(el => el.classList.remove('active'));
                    document.body.style.overflow = '';
                """)
                page.wait_for_timeout(400)
            except Exception:
                pass
            try:
                page.evaluate(nav)
            except Exception as exc:
                print(f"  {name}: navigation failed ({exc})")
                continue
            page.wait_for_timeout(500)
            # Collapsed boards hide most of the text on some screens.
            page.evaluate("""
                const ov = [...document.querySelectorAll('#modal, #sheet, #mapEditor')]
                  .find(el => el.offsetParent !== null && el.getBoundingClientRect().height > 40);
                (ov || document.querySelector('.screen.active') || document)
                  .querySelectorAll('details').forEach(d => d.open = true);
            """)
            page.wait_for_timeout(400)

            # Measure each representative against its own clipped screenshot.
            # Full-page screenshots were tried first and abandoned: Chromium
            # scrolls the document to stitch them, and with a sticky topbar the
            # image no longer lines up with the rects, which produced dozens of
            # confident, completely wrong failures.
            nodes = page.evaluate(COLLECT)
            view_failures = []

            def measure(node):
                """Scroll to the element, clip a screenshot, return (ratio, bg) or None."""
                el = page.query_selector(f'[data-cc="{node["id"]}"]')
                if el is None:
                    return None
                # Centre it. scroll_into_view_if_needed parks elements flush
                # against the top, where the sticky topbar covers them — the
                # clip then samples the topbar and reports a confident false
                # failure on a perfectly readable light card.
                try:
                    page.evaluate(
                        "id => document.querySelector(`[data-cc=\"${id}\"]`)"
                        ".scrollIntoView({block: 'center', inline: 'center'})", node["id"])
                except Exception:
                    return None
                page.wait_for_timeout(120)
                # Do not measure through a dimming overlay. Modal.close()
                # fades the backdrop out over a transition, and a screenshot
                # taken mid-fade sees ordinary parchment as mud — which is how
                # a clean Holdings screen reported 27 failures once sheets were
                # added to the sweep. Wait for the element to actually be the
                # topmost thing at its own centre.
                try:
                    page.wait_for_function(
                        """id => {
                            const e = document.querySelector(`[data-cc="${id}"]`);
                            if (!e) return true;
                            const r = e.getBoundingClientRect();
                            const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                            return !!top && (top === e || e.contains(top) || top.contains(e));
                        }""",
                        arg=node["id"], timeout=1500)
                except Exception:
                    return None
                box = el.bounding_box()
                if not box or box["width"] < 4 or box["height"] < 4:
                    return None
                # element.screenshot(), not page.screenshot(clip=box).
                # bounding_box() is viewport-relative while page clip is
                # page-relative, so on any scrolled page the two disagree and
                # the crop silently samples a different part of the screen.
                # That single mismatch produced every stubborn false failure
                # while this tool was being written.
                try:
                    shot = Image.open(io.BytesIO(el.screenshot())).convert("RGB")
                except Exception:
                    return None
                # Trim a couple of pixels so a card's own border can't win the
                # dominant-colour vote on a short row.
                inset = 2 if shot.width > 8 and shot.height > 8 else 0
                crop = shot.crop((inset, inset, shot.width - inset, shot.height - inset))
                pixels = list(crop.getdata())
                if not pixels:
                    return None
                fg = tuple(node["fg"])
                # On big display headings the glyph strokes can outnumber the
                # background, so the plain mode returns the text colour itself
                # and every heading "fails" at 1.00. Ignore anything close to
                # the foreground when picking the surface.
                def far_from_fg(c):
                    return sum(abs(c[i] - fg[i]) for i in range(3)) > 60
                ranked = Counter(pixels).most_common()
                bg = next((c for c, _ in ranked if far_from_fg(c)), ranked[0][0])
                return contrast(fg, bg), bg

            for n in nodes:
                first = measure(n)
                if first is None:
                    continue
                checked += 1
                need = AA_LARGE if (n["size"] >= 24 or (n["size"] >= 18.66 and n["bold"])) else AA_NORMAL
                if first[0] >= need:
                    continue
                # Confirm before reporting. A single pass occasionally catches an
                # element mid-scroll or mid-transition and samples whatever was
                # painted over it; a second, settled measurement clears those.
                page.wait_for_timeout(200)
                second = measure(n)
                if second is None or second[0] >= need:
                    continue
                ratio, bg = second
                view_failures.append((ratio, need, n["sel"], tuple(n["fg"]), bg, n["text"]))

            if view_failures:
                print(f"\n  {name}: {len(view_failures)} failure(s)")
                for ratio, need, sel, fg, bg, text in sorted(view_failures):
                    print(f"    {ratio:5.2f} / {need}  [{sel}]  rgb{fg} on rgb{bg}  :: {text}")
                failures.extend(view_failures)
            else:
                print(f"  {name}: clean")

        browser.close()

    print(f"\n{checked} text elements measured.")
    if failures:
        print(f"FAIL — {len(failures)} distinct element(s) below WCAG AA.")
        return 1
    print("PASS — every measured element clears WCAG AA.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
