#!/usr/bin/env python3
"""
tools/v4605-check.py — v46.5 the shared pop-ups (design/shared Recovery,
Confirm, Alerts, Log, Suggest, Deleted, Desktop; IMPLEMENTATION step 16).

  1  Are you sure: the board's card (icon, question, Keep it first, the
     action in red); Keep it answers no, the action answers yes, the
     backdrop answers no
  2  Things to watch: a row per warning with a bold first clause, the rest
     and an action; the bastion turn when it is due; the count
  3  Entries only this device has: a row per kind with its names, Put them
     back · Not now · Leave them out
  4  What changed: Everyone · Mine for the DM, your last change with Undo,
     who and when on each row; a player sees only their own
  5  Suggestion box: A problem · An idea · Better changes the type and the
     labels; Send it saves a ticket with the device line
  6  This campaign was deleted blocks: Escape and the backdrop leave it up
  7  the toast (Alex's pick, board A of the toasts canvas): a parchment card
     with a disc, a bold first sentence and a quiet rest; a commit carries
     Undo; the kind follows the words; ✕ dismisses; the person's initial when
     you choose who you are; bottom-left on a desktop
  8  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4605-check.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


SEED = """async () => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true; Object.keys(state.campaign.features).forEach(k => state.campaign.features[k] = true);
  App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  const h = Rules.shipSystem('hull'); if (h) h.hp = Math.floor(h.maxHp * .4);
  state.bastionNextTurnDay = state.campaign.currentDay; state.log = []; state.suggestions = [];
  await Actions.commit('Moved the party');
  const other = App.activeNonDmRoster()[0].name; state.log.push({ id: 'lx', at: new Date(Date.now() - 600000).toISOString(), player: other, action: 'Saved Port Peril', details: {} });
  return { dm: state.settings.playerName, other }; }"""


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof Popups !== 'undefined'", timeout=20000)
        pg.wait_for_timeout(600)
        who = pg.evaluate(SEED); pg.wait_for_timeout(400)

        # 1
        pg.evaluate("() => { window.__ans = 'pending'; App.confirmSheet({ title: 'Delete Port Peril?', body: 'They keep the name.', confirmLabel: 'Delete Port Peril' }).then(v => window.__ans = v); }"); pg.wait_for_timeout(400)
        c = pg.evaluate("() => ({ title: document.querySelector('#modal .pp-confirm .pp-title')?.textContent, disc: !!document.querySelector('#modal .pp-confirm .pp-disc svg'), btns: [...document.querySelectorAll('#modal .pp-confirm .pp-actions button')].map(b => [b.textContent, b.classList.contains('is-danger')]), focus: document.activeElement?.textContent })")
        check("1 the card: icon, question, Keep it first, the action in red", c["title"] == "Delete Port Peril?" and c["disc"] and c["btns"] == [["Keep it", False], ["Delete Port Peril", True]], json.dumps(c))
        check("1 Keep it has the focus", c["focus"] == "Keep it", str(c["focus"]))
        pg.click("#modal .pp-confirm .pp-btn.is-primary"); pg.wait_for_timeout(300)
        check("1 Keep it answers no", pg.evaluate("() => window.__ans") is False)
        pg.evaluate("() => { window.__ans = 'pending'; App.confirmSheet({ title: 'Sure?', confirmLabel: 'Do it' }).then(v => window.__ans = v); }"); pg.wait_for_timeout(300)
        pg.click("#modal .pp-confirm .pp-btn.is-danger"); pg.wait_for_timeout(300)
        check("1 the action answers yes", pg.evaluate("() => window.__ans") is True)
        pg.evaluate("() => { window.__ans = 'pending'; App.confirmSheet({ title: 'Sure?' }).then(v => window.__ans = v); }"); pg.wait_for_timeout(300)
        pg.mouse.click(195, 820); pg.wait_for_timeout(300)
        check("1 the backdrop answers no", pg.evaluate("() => window.__ans") is False)
        if pg.evaluate("() => document.getElementById('modalBackdrop').classList.contains('active')"): pg.evaluate("() => Modal.close()")
        box = pg.evaluate("() => { App.confirmSheet({ title: 'Sure?' }); const r = document.getElementById('modal').getBoundingClientRect(); return [r.top, r.bottom]; }"); pg.wait_for_timeout(300)
        box = pg.evaluate("() => { const r = document.getElementById('modal').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }")
        check("1 the card sits in the middle on a phone", box[0] > 100 and box[1] < 744, json.dumps(box))
        pg.evaluate("() => App._confirmSheetAnswer(false)"); pg.wait_for_timeout(200)

        # 2
        pg.evaluate("() => App.openAlerts()"); pg.wait_for_timeout(400)
        a = pg.evaluate("() => ({ head: document.querySelector('#modal .sh-sheet-head h3')?.textContent, count: document.querySelector('#modal .pp-count')?.textContent, rows: [...document.querySelectorAll('#modal .pp-watch')].map(r => [r.querySelector('b').textContent, r.querySelector('small')?.textContent || '', r.querySelector('.pp-watch-act')?.textContent || '']) })")
        hull = next((r for r in a["rows"] if r[0].startswith("Hull below half")), None)
        check("2 Things to watch, with its count", a["head"] == "Things to watch" and a["count"] == str(len(a["rows"])), json.dumps(a))
        check("2 a warning: bold first clause, the rest, its action", bool(hull) and hull[1].startswith("The ship is Broken") and hull[2] == "Repair", json.dumps(hull))
        check("2 the bastion turn when it is due, with Take it", ["The bastion turn is due", "Take it"] == next(([r[0], r[2]] for r in a["rows"] if r[0] == "The bastion turn is due"), None), json.dumps(a["rows"]))
        pg.evaluate("() => Modal.close()")

        # 3
        pg.evaluate("() => { StateRecovery.pending = () => ({ gods: [{ id: 'g1', name: 'Besmara' }, { id: 'g2', name: 'Gozreh' }], handouts: [{ id: 'h1', title: 'The Wormwood articles' }] }); StateRecovery.offer(); }"); pg.wait_for_timeout(400)
        r = pg.evaluate("() => ({ rows: [...document.querySelectorAll('#modal .pp-rec')].map(e => e.innerText.replace(/\\s+/g, ' ').trim()), btns: [...document.querySelectorAll('#modal .pp-sheet .pp-btn')].map(b => b.textContent), restore: !!document.getElementById('recoverRestore') })")
        check("3 a row per kind with its names", r["rows"][:1] == ["Gods · 2 Besmara, Gozreh"] and len(r["rows"]) == 2, json.dumps(r))
        check("3 Put them back · Not now · Leave them out", r["btns"] == ["Put them back", "Not now", "Leave them out"] and r["restore"], json.dumps(r["btns"]))
        pg.evaluate("() => Modal.close()")

        # 4
        pg.evaluate("() => App.openLog()"); pg.wait_for_timeout(400)
        lg = pg.evaluate("() => ({ chips: [...document.querySelectorAll('#modal .pp-chip')].map(c => c.textContent), undo: document.querySelector('#modal .pp-undo b')?.textContent, rows: [...document.querySelectorAll('#modal .pp-log')].map(e => [e.querySelector('b').textContent, e.querySelector('small').textContent]) })")
        check("4 Everyone · Mine for the DM", lg["chips"] == ["Everyone", "Mine"], json.dumps(lg["chips"]))
        check("4 your last change with Undo", lg["undo"] == "Moved the party", str(lg["undo"]))
        check("4 who and when on each row", any(x[0] == "Saved Port Peril" and x[1] == f"{who['other']} · 10 minutes ago" for x in lg["rows"]) and any(x[0] == "Moved the party" for x in lg["rows"]), json.dumps(lg["rows"]))
        pg.click("#modal .pp-chip:has-text('Mine')"); pg.wait_for_timeout(300)
        mine = pg.evaluate("() => [...document.querySelectorAll('#modal .pp-log b')].map(e => e.textContent)")
        check("4 Mine shows only yours", mine == ["Moved the party"], json.dumps(mine))
        pg.evaluate("(n) => { Modal.close(); App.selectPlayer(n); App.openLog('everyone'); }", who["other"]); pg.wait_for_timeout(300)
        pl = pg.evaluate("() => ({ chips: document.querySelectorAll('#modal .pp-chip').length, rows: [...document.querySelectorAll('#modal .pp-log b')].map(e => e.textContent) })")
        check("4 a player sees only their own", pl == {"chips": 0, "rows": ["Saved Port Peril"]}, json.dumps(pl))
        pg.evaluate("(n) => { Modal.close(); App.selectPlayer(n); }", who["dm"])

        # 5
        pg.evaluate("() => Forms.suggestionTicket()"); pg.wait_for_timeout(400)
        pg.click("#modal .pp-seg:has-text('An idea')"); pg.wait_for_timeout(150)
        s1 = pg.evaluate("() => [document.getElementById('suggestionType').value, document.getElementById('ppWhatLabel').textContent]")
        check("5 An idea changes the type and the labels", s1 == ["Feature request", "What would you like"], json.dumps(s1))
        pg.fill("#suggestionDetails", "A way to sort quests by place\nand more"); pg.click("#modal .pp-btn:has-text('Send it')"); pg.wait_for_timeout(600)
        t = pg.evaluate("() => (state.suggestions || []).map(t => ({ type: t.type, title: t.title, device: t.device }))")
        check("5 Send it saves the ticket, titled by its first line, with the device", len(t) == 1 and t[0]["type"] == "Feature request" and t[0]["title"] == "A way to sort quests by place" and "web-v" in (t[0]["device"] or ""), json.dumps(t))
        pg.evaluate("() => Modal.close()")

        # 6
        pg.evaluate("() => { Store._campaignDeleted = false; Store.applyCloudRow({ data: { __deleted: true } }); }"); pg.wait_for_timeout(400)
        pg.keyboard.press("Escape"); pg.mouse.click(5, 830); pg.wait_for_timeout(300)
        d = pg.evaluate("() => ({ up: !!document.querySelector('#modal .pp-blocking') && document.getElementById('modalBackdrop').classList.contains('active'), btn: document.querySelector('#modal .pp-blocking .pp-btn')?.textContent })")
        check("6 a deleted campaign blocks: Escape and the backdrop leave it up", d == {"up": True, "btn": "Choose another campaign"}, json.dumps(d))

        pg.evaluate("() => { Store._campaignDeleted = false; document.querySelectorAll('#modal .pp-blocking').forEach(e => e.remove()); Modal.close(); }")

        # 7
        T = """() => { const t = document.getElementById('toast'); const r = t.getBoundingClientRect(); return { on: t.classList.contains('active'), kind: [...t.classList].find(c => c.startsWith('is-')), disc: t.querySelector('.tst-disc')?.textContent.trim() || (t.querySelector('.tst-disc svg') ? 'icon' : ''),
          head: t.querySelector('.tst-text b')?.textContent, sub: t.querySelector('.tst-text small')?.textContent || '', act: t.querySelector('.tst-act')?.textContent || '', bar: !!t.querySelector('.tst-bar'), left: Math.round(r.left), bottom: Math.round(innerHeight - r.bottom), bg: getComputedStyle(t).backgroundColor }; }"""
        pg.evaluate("(n) => App.selectPlayer(n)", who["other"]); pg.wait_for_timeout(300)
        t1 = pg.evaluate(T)
        check("7 who you are: their initial, a bold line and a quiet one", t1["on"] and t1["disc"] == who["other"][0].upper() and t1["head"] == f"You're playing as {who['other']}" and t1["sub"] == "This device remembers you for a week.", json.dumps(t1))
        check("7 a parchment card above the bottom bar, with the time hairline", t1["bg"] == "rgb(244, 236, 216)" and t1["bar"] and t1["left"] == 12 and t1["bottom"] >= 80, json.dumps(t1))
        pg.evaluate("() => Actions.commit('Moved the party')"); pg.wait_for_timeout(300)
        t2 = pg.evaluate(T)
        check("7 a change carries Undo, as saved", t2["kind"] == "is-saved" and t2["act"] == "Undo" and t2["head"] == "Moved the party", json.dumps(t2))
        pg.evaluate("() => App.toast(\"This device's offline copy is full, so it wasn't updated. Your change is still being saved to the cloud.\")"); pg.wait_for_timeout(200)
        check("7 the kind follows the words (warn)", pg.evaluate(T)["kind"] == "is-warn")
        pg.evaluate("() => App.toast(\"Couldn't save. Check the connection and try again.\")"); pg.wait_for_timeout(200)
        check("7 the kind follows the words (error)", pg.evaluate(T)["kind"] == "is-error")
        pg.click("#toast .tst-x"); pg.wait_for_timeout(200)
        check("7 ✕ dismisses", not pg.evaluate(T)["on"])
        pg.set_viewport_size({"width": 1280, "height": 800}); pg.wait_for_timeout(300)
        pg.evaluate("() => App.toast('Left them out. The cloud copy is unchanged.')"); pg.wait_for_timeout(200)
        t3 = pg.evaluate(T)
        check("7 bottom-left of the page on a desktop", t3["left"] == 344 and t3["bottom"] == 24, json.dumps(t3))

        check("8 no JS errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
