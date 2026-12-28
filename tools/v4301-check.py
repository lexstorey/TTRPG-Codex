#!/usr/bin/env python3
"""
tools/v4301-check.py — v43.1.  Treasure in the Codex's own style

  · the coin cards are flat chart cards: label 600 (not uppercase), steps
    500 with an outline, no gradient
  · tapping a figure opens the Codex-style sheet: Now, one "Set to" field,
    steps that change the field (not the record), a line saying what will
    change, and one Save — not the Stores dialog (Add/Remove, Apply Change,
    Set Exact)
  · a bad entry is refused with a message, nothing saved
  · on a desktop the coin strip and Who holds what stop at 640px

Synthetic records only. Run:  python3 -m http.server 8899   (app root)
                              python3 tools/v4301-check.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active'));
  document.body.style.overflow = ''; App.selectPlayer(App.dmRosterEntry().name); Store.saveCloud = async () => true;
  state.playerItems = [{ id: 'pi', name: 'Cutlass', owner: App.playerNames()[0] || 'Ash', rarity: 'uncommon', qty: 1 }];
  Utils.getResource('shipGold').qty = 9970; Utils.getResource('plunder').qty = 5; App.openCodexTreasure(); window.scrollTo(0, 0); }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("dialog", lambda d: d.dismiss())
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED); pg.wait_for_timeout(500)
        ver = pg.evaluate("APP_VERSION")
        check("version is v43.1 or later", tuple(int(x) for x in ver.replace("web-v", "").split(".")) >= (43, 1), ver)

        print("\nThe cards")
        c = pg.evaluate("""() => { const card = document.querySelector('.treasure-coins .coin-card'), cs = e => getComputedStyle(e);
          return { bg: cs(card).backgroundImage, label: [cs(card.querySelector('.coin-label')).fontWeight, cs(card.querySelector('.coin-label')).textTransform],
            step: [cs(card.querySelector('.coin-step')).fontWeight, cs(card.querySelector('.coin-step')).backgroundColor] }; }""")
        check("flat card, no gradient", c["bg"] == "none", c["bg"])
        check("label 400, not uppercase (v48.6)", c["label"] == ["400", "none"], str(c["label"]))
        check("steps are 400-weight outlines (v48.6)", c["step"] == ["400", "rgba(0, 0, 0, 0)"], str(c["step"]))

        print("\nThe adjust sheet (v46.15: gold and plunder use the Stores sheet; steps add up)")
        pg.click(".treasure-coins .coin-card:nth-child(1) .coin-value"); pg.wait_for_timeout(500)
        s = pg.evaluate("""() => ({ title: document.querySelector('#shAdjustSheet h3')?.textContent, now: document.querySelector('#shAdjustSheet .sh-trio b')?.textContent,
          steps: [...document.querySelectorAll('#shAdjustSheet .sh-presets button')].map(x => x.textContent.trim()),
          old: !!document.querySelector('#modal .delta-mode-toggle, #modal #resourceDelta, #modal #coinSet') })""")
        check("Ship gold opens the adjust sheet: Now 9,970", s["now"] == "9,970" and not s["old"], str(s))
        check("  steps +10 +100 +1,000 Other", s["steps"][:4] == ["+10", "+100", "+1,000", "Other"], str(s))
        pg.click("#shAdjustSheet .sh-presets button:has-text('+1,000')"); pg.click("#shAdjustSheet .sh-presets button:has-text('+100') >> nth=0"); pg.wait_for_timeout(200)
        d = pg.evaluate("() => [[...document.querySelectorAll('#shAdjustSheet .sh-trio b')].map(b => b.textContent), Utils.getResource('shipGold').qty]")
        check("steps add up and change nothing until Save", d == [["9,970", "+1,100", "11,070"], 9970], str(d))
        pg.click("#shAdjustSheet .sh-seg button:has-text('Set to')"); pg.fill("#shAdjustAmount", "10870"); pg.click("#shAdjustSave"); pg.wait_for_timeout(800)
        check("Set to 10,870 stores it and updates the card", pg.evaluate("() => [Utils.getResource('shipGold').qty, document.querySelector('.treasure-coins .coin-value').textContent.trim()]") == [10870, "10,870gp"])
        pg.click(".treasure-coins .coin-card:nth-child(2) .coin-value"); pg.wait_for_timeout(400)
        pg.click("#shAdjustSheet .sh-seg button:has-text('Use')"); pg.click("#shAdjustSheet .sh-presets button:has-text('5')"); pg.click("#shAdjustSheet .sh-presets button:has-text('5')"); pg.click("#shAdjustSave"); pg.wait_for_timeout(800)
        check("Plunder can go into debt from the steps (no minus key needed)", pg.evaluate("() => Utils.getResource('plunder').qty") == -5)
        pg.close()

        print("\nDesktop")
        pg = b.new_page(viewport={"width": 1400, "height": 900})
        pg.on("pageerror", lambda e: errors.append(str(e)[:150]))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state", timeout=20000)
        pg.evaluate(SEED); pg.wait_for_timeout(500)
        w = pg.evaluate("() => [Math.round(document.querySelector('.treasure-coins').getBoundingClientRect().width), Math.round(document.querySelector('.codex-inventory-table').getBoundingClientRect().width), Math.round(document.querySelector('.pitem-matrix .pm-row:nth-child(2) .pm-num').getBoundingClientRect().width)]")
        check("coin strip and table stop at 640px; tier columns 48px", w[0] <= 640 and w[1] <= 640 and 46 <= w[2] <= 50, str(w))
        pg.close()

        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{'FAILED: ' + str(len(failures)) if failures else 'all passed'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
