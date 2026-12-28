#!/usr/bin/env python3
"""
tools/v4806-check.py — v48.6, the newer screens follow the font weight rule (00-tokens.css):
400 running text, tags and unchosen options · 600 names, values, buttons, labels and the chosen
option · 700 headings · 800 the loudest number.

  0  the 26 files (48, 50, 51, 54-68, 70-77) hold no hard-coded weight, only the --fw- tokens
  1  a sample of rows, tags, buttons, labels, choices and headings draws at its role's weight, as
     computed by the browser, at 390 and 1280; each must be on screen, so a renamed class fails
  2  in every sampled row the name is the heaviest thing: nothing beside it is as heavy
  3  no script errors

Run:  python3 -m http.server 8899   (app root)
      python3 tools/v4806-check.py
"""
import glob
import os
import re
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
CSS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "css")
FILES = [48, 50, 51, *range(54, 69), *range(70, 78)]
BODY, EMPH, HEAD, DISPLAY = 400, 600, 700, 800
fails = 0


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("  ok   " if ok else " FAIL  ") + name + ("" if ok else f"  {detail}"))


SEED = """async () => {
  document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); document.body.style.overflow = '';
  Store.saveCloud = async () => true;
  Object.keys(state.campaign.features).forEach(k => { state.campaign.features[k] = true; });
  App.selectPlayer(App.dmRosterEntry().name); App.markDmUnlocked && App.markDmUnlocked(App.dmRosterEntry());
  const lord = (id, name, how, more = {}) => ({ id, name, council: true, pirateLord: true, councilAllegiance: how, status: 'Alive', attitude: 'Friendly', job: 'Captain', location: 'Quent Town', notes: '', ...more });
  state.npcs = [lord('w1', 'Tessa Vane', 'allied'), lord('w2', 'Arron Pike', 'opposed'), lord('w3', 'Merrow Shaw', 'hostile', { status: 'Dead' })];
  state.councilHeadNpcId = 'w1';
  state.locations = [{ id: 'l1', name: 'Quent Town', type: 'Settlement', summary: 'A port.' }];
  state.quests = [{ id: 'q1', title: 'Find the ledger', status: 'Active', location: 'Quent Town', giver: 'Tessa Vane', giverRef: { type: 'npc', id: 'w1' }, notes: 'Ask [[npc:w2]].' }];
  state.timeEvents = [{ id: 'e1', name: 'Harbour fair', title: 'Harbour fair', day: state.campaign.currentDay + 2, visibility: 'dm', notes: '' }];
  state.fleetSheet.squadrons = [{ id: 's1', name: 'Eagles', shipType: 'heavy', shipCount: 3, armament: 'heavy', hp: 40, dv: '15', av: '+7' }];
  state.pendingChanges = [];
  localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://bridge.test', secret: 's' }));
  await Actions.commit('Seeded'); Render.all(); await AskBridge.health();
}"""
CLOSE = "() => { try { Modal.close(); } catch (e) {} try { CampaignBar.close(); } catch (e) {} try { AskBox.close(); } catch (e) {} }"
WEIGH = """sel => [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; })
  .map(e => [+getComputedStyle(e).fontWeight, (e.innerText || e.value || e.placeholder || '').trim().slice(0, 30)])"""
# a row is right when its name is the only text at the row's heaviest weight
ROW = """([row, name]) => [...document.querySelectorAll(row)].filter(r => r.getBoundingClientRect().height > 1 && r.querySelector(name)).slice(0, 6).map(r => {
  const n = r.querySelector(name), top = +getComputedStyle(n).fontWeight, over = [];
  const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) { const e = t.parentElement; if (!t.textContent.trim() || n.contains(e) || !e.getClientRects().length || e.closest('[class*=face], [class*=avatar]')) continue;
    if (+getComputedStyle(e).fontWeight >= top) over.push(t.textContent.trim().slice(0, 24)); }
  return [n.textContent.trim().slice(0, 24), top, over]; })"""

# (view, how to open it, [(role, selector, weight, only at this width)], [(row, name)])
VIEWS = [
    ("Codex all", "() => { App.go('codex'); App.setCodexOverviewType('all'); }", [
        ("section heading", ".ch-head h2", HEAD, 0), ("name in a row", ".ch-row .ch-text b", EMPH, 0), ("line under it", ".ch-row .ch-text small", BODY, 0),
        ("tag", ".ch-tag", BODY, 0), ("link", ".ch-link", EMPH, 0), ("lit tab", ".nv-slot.is-on .nv-label", EMPH, 390), ("other tabs", ".nv-slot:not(.is-on) .nv-label", BODY, 390),
        ("lit channel", ".dk-channel.is-on .dk-channel-name", EMPH, 1280), ("other channels", ".dk-channel:not(.is-on) .dk-channel-name", BODY, 1280), ("page title", "#deskHead .dk-title", HEAD, 1280)],
        [(".ch-threads .ch-row, .ch-coming .ch-row", ".ch-text b")]),
    ("NPC list", "() => App.setCodexOverviewType('npc')", [("tag beside a name", ".lrow-end .row-tag-column", BODY, 0)], []),
    ("People at a place", "() => App.openPlaceList('Quent Town', 'npcs')", [("name", ".place-list-name", EMPH, 0), ("tag beside a name", ".place-list-tag", BODY, 0)], [(".place-list-row", ".place-list-name")]),
    ("Council", "() => CouncilPage.open()", [("allegiance pill", ".cn-pill", BODY, 390), ("group heading", ".cn-group-head", HEAD, 390), ("name", ".cn-row b", EMPH, 390)], []),
    ("A lord", "() => CouncilPage.member('w3')", [("tag", ".cn-chip-tag", BODY, 390), ("button", "#modal button.cn-btn", EMPH, 0), ("chosen side", ".cn-seg.is-on", EMPH, 0), ("other sides", ".cn-seg:not(.is-on)", BODY, 0), ("form label", ".cn-field legend", EMPH, 0)], []),
    ("Settings, this device", "() => { App.go('more'); SettingsPages.open('device'); }", [
        ("chosen option", ".st-part.is-on", EMPH, 0), ("other options", ".st-part[role]:not(.is-on)", BODY, 0), ("button among them", ".st-part:not([role])", EMPH, 0),
        ("group heading", ".st-label", HEAD, 0), ("row name", ".st-row-title", EMPH, 0)], []),
    ("Settings, campaign setup", "() => SettingsPages.open('setup')", [("tag", ".st-tag", BODY, 0), ("chosen part", ".st-part.is-on", EMPH, 0)], []),
    ("Ship", "() => AppNav.pick('ship', 'helm')", [("figure's label", ".sh-tile-label", BODY, 0), ("figure", ".sh-tile-value b", EMPH, 0), ("part name", ".sh-part-name", EMPH, 0),
        ("strip title", ".gs-title", HEAD, 390), ("lit strip tab", ".gs-tab.is-on", EMPH, 390), ("other strip tabs", ".gs-tab:not(.is-on)", BODY, 390)], []),
    ("Stores", "() => AppNav.pick('ship', 'stores')", [("chosen pill", ".sh-pills button.is-on", EMPH, 0), ("other pills", ".sh-pills button:not(.is-on)", BODY, 0)], []),
    ("Squadron editor", "() => { AppNav.pick('ship', 'fleet'); FleetScreen.open('s1'); }", [("form label", ".fl-editor .fl-field", EMPH, 0), ("what's typed", ".fl-editor .fl-field input", BODY, 0),
        ("chosen size", ".fl-seg button.is-on", EMPH, 0), ("other sizes", ".fl-seg button:not(.is-on)", BODY, 0), ("Save", ".fl-ed-save", EMPH, 0)], []),
    ("Calendar", "() => AppNav.pick('calendar', 'calendar')", [("tag", ".cl-tag", BODY, 390), ("month", ".cl-month-name", HEAD, 0)], []),
    ("Things to watch", "() => App.openAlerts()", [("title", "#modal .pp-title, #modal .sh-sheet-head h3", HEAD, 0), ("name", ".pp-watch-text b", EMPH, 0), ("line under it", ".pp-watch-text small", BODY, 0)], []),
    ("Ask box", "() => AskBox.show()", [("label", "#askSheet .ak-label", EMPH, 0), ("button", "#askSheet .ak-ask", EMPH, 0), ("status", "#askSheet .ak-status", BODY, 0), ("title", "#askSheet .ak-title", HEAD, 0)], []),
]


def source():
    left = []
    for n in FILES:
        path = glob.glob(os.path.join(CSS, f"{n}-*.css"))[0]
        src = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group()), open(path, encoding="utf-8").read(), flags=re.S)
        for m in re.finditer(r"font-weight\s*:(?!\s*(?:var\(--fw-|inherit))[^;}]+|(?<![-\w])font\s*:[^;}]*\b(?:[1-9]00|bold|bolder)\b[^;}]*", src):
            left.append(f"{os.path.basename(path)}:{src.count(chr(10), 0, m.start()) + 1} {m.group()}")
    check(f"0 {len(FILES)} files, no hard-coded weight", not left, f"{len(left)} left: {left[:4]}")


def run(b, width, height):
    pg = b.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    reply = {"answer": "She is a pirate lord.", "used": [], "proposals": [{"type": "npc", "id": "w1", "field": "attitude", "value": "Helpful", "why": "She helped."}]}
    pg.route("https://bridge.test/**", lambda r, q: r.fulfill(status=200, json={"ok": True, "busy": False, "asking": "", "usual": 9, "ollama": "ready", "model": "m"} if q.url.endswith("/health") else reply))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskBox !== 'undefined' && !!state")
    pg.evaluate(SEED)

    def weigh(view, samples, rows):
        for role, sel, want, only in samples:
            if only and only != width:
                continue
            got = pg.evaluate(WEIGH, sel)
            check(f"1 {view}: {role} {want} @{width}", bool(got) and all(w == want for w, _ in got), [g for g in got if g[0] != want][:3] or f"nothing drawn for {sel}")
        for row, name in rows:
            got = pg.evaluate(ROW, [row, name])
            check(f"2 {view}: the name is the one heavier thing in its row @{width}", bool(got) and not any(o for _, _, o in got), got[:3])

    for view, js, samples, rows in VIEWS:
        pg.evaluate(CLOSE)
        pg.evaluate(js)
        pg.wait_for_timeout(450)
        weigh(view, samples, rows)
    pg.click("#askQ")
    pg.keyboard.type("Is Tessa Vane with us?")
    pg.click("#askGo")
    pg.wait_for_selector("#askSheet .ak-send")
    pg.wait_for_timeout(200)
    weigh("An answer", [("Make the change", "#askSheet .ak-send", EMPH, 0), ("new value", "#askSheet .ak-new", EMPH, 0)], [])
    check(f"3 no script errors @{width}", not errors, errors[:3])
    pg.close()


source()
with sync_playwright() as p:
    browser = p.chromium.launch()
    for size in ((390, 844), (1280, 900)):
        run(browser, *size)
    browser.close()
print("All passed" if not fails else f"{fails} failed")
sys.exit(1 if fails else 0)
