#!/usr/bin/env python3
"""v48.17: the Codex as one text file (Settings › Backups and sync).

Every open entry is in it with its fields, notes and ties; nothing secret is, whoever asks, and a
player told a secret gets the same file as one who wasn't. Borrows v4814's page.

    python3 tools/v4817-check.py [whole|secrets|page|asked|newer]    every part when none is named
"""
import importlib.util
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("v4814", HERE / "v4814-check.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
load, ask, check, FAILS, BASE = base.load, base.ask, base.check, base.FAILS, base.BASE

LINES = "name => CodexExport.text().split('\\n').filter(l => l.startsWith('- **' + name + '**'))"


def whole(b):
    pg, errors = load(b)
    text, names = pg.evaluate("() => [CodexExport.text(), CodexExport.names()]")
    line = lambda n: (pg.evaluate(LINES, n) or [""])[0]
    missing = pg.evaluate("""() => { const t = CodexExport.text(); return ['npc','location','ship','org','god','quest','event','playerItem','loot','handout','pc','player']
      .flatMap(k => CodexEntries.records(k).filter(r => r.secret !== true && r.role !== 'dm' && !t.includes('- **' + CodexEntries.name(k, r) + '**')).map(r => k + ' ' + CodexEntries.name(k, r))); }""")
    check("every open entry is in it", missing == [], missing)
    counts = [(int(n), len(re.findall(r"^- ", part, re.M))) for n, part in re.findall(r"^## .*?\((\d+)\)\n(.*?)(?=^## |\Z)", text, re.M | re.S)]
    check("the counts in the headings are right", len(counts) > 8 and all(a == c for a, c in counts), counts)
    rec = pg.evaluate("() => { const n = state.npcs.find(x => x.id === 'npc-mira'); return [n.job, n.status, n.attitude, n.location, n.notes]; }")
    check("a person's fields and notes", all(str(v) in line("Mira Saltwind") for v in rec if v), [rec, line("Mira Saltwind")])
    check("a ship's captain and crew", "Captain: " in line("The Patient Gull") and "Kit Saltwind" in line("The Patient Gull"), line("The Patient Gull"))
    ties = [l for l in text.split("\n") if l.startswith("- ") and " & " in l and "**" not in l]
    check("ties say who is what", any(l.endswith(": Mira Saltwind is the parent") for l in ties if "Kit Saltwind" in l), ties)
    check("and carry their line", any("Sorrel cut the Wager's anchor." in l for l in ties), ties)
    long = "The tide comes in twice. " * 60 + "And that is the end."
    pg.evaluate("t => { state.npcs.find(x => x.id === 'npc-mira').notes = t; Utils.invalidateDerivedCaches?.(); }", long)
    check("long notes aren't cut", "And that is the end." in line("Mira Saltwind"))
    pg.evaluate("""() => { state.npcs.find(x => x.id === 'npc-mira').notes = 'Works with [[codex:npc:npc-brin]].\\nTwo lines.'; }""")
    check("a link is a name, and one entry is one line", "Works with Brin Saltwind. Two lines." in line("Mira Saltwind"), line("Mira Saltwind"))
    check("the names file has people, places and quests", all(n in names for n in ("- Mira Saltwind", "- Saltmere", "- The drowned bell")), names[:600])
    check("and no notes, attitudes or items", "Notes:" not in names and "Suspicious" not in names and "Lantern of warding" not in names)
    check("and is the shorter by far", len(names) * 2 < len(text), [len(names), len(text)])
    before = pg.evaluate("() => JSON.stringify(state)")
    pg.evaluate("() => { CodexExport.text(); CodexExport.names(); }")
    check("making it changes nothing", before == pg.evaluate("() => JSON.stringify(state)"))
    # A campaign with next to nothing in it.
    bare = pg.evaluate("""() => { ['npcs','locations','ships','orgs','gods','quests','timeEvents','playerItems','loot','handouts','pcs','ties','tieTags'].forEach(k => { state[k] = []; });
      Utils.invalidateDerivedCaches?.(); return [CodexExport.text(), CodexExport.names()]; }""")
    check("an empty Codex has no empty headings", "(0)" not in bare[0] and "## People" not in bare[0] + bare[1] and "undefined" not in bare[0] + bare[1], bare)
    check("no errors (whole)", errors == [], errors)
    pg.context.close()


SEED = """() => {
  const npc = state.npcs.find(n => n.id === 'npc-widow') || state.npcs.find(n => n.secret);
  npc.notes = 'SENTINEL-notes'; npc.aliases = ['SENTINEL-alias']; npc.secretKnownBy = ['bea'];
  state.locations.push({ id: 'loc-hid', name: 'SENTINEL-place', secret: true, secretKnownBy: ['bea'], summary: 'SENTINEL-summary' });
  state.loot.push({ id: 'l-hid', name: 'SENTINEL-loot', secret: true });
  state.playerItems.push({ id: 'p-hid', name: 'SENTINEL-item', owner: 'bea', secret: true });
  state.handouts.push({ id: 'h-hid', name: 'SENTINEL-handout', secret: true, visible: true, notes: 'x' });
  state.gods.push({ id: 'g-hid', name: 'SENTINEL-god', secret: true, domains: [] });
  state.plotHooks = [{ id: 'hook', title: 'SENTINEL-hook', text: 'SENTINEL-hooktext' }];
  (state.tieTags = state.tieTags || []).push({ id: 't-hid', label: 'SENTINEL-word', other: '', group: 'work' });
  state.ties.push({ id: 'tie:npc:npc-brin|npc:npc-mira|dm', a: { type: 'npc', id: 'npc-brin' }, b: { type: 'npc', id: 'npc-mira' }, tags: { 't-hid': '=' }, feel: {}, line: 'SENTINEL-line', secret: true, day: 1, by: 'alex', at: '2026-01-01' });
  state.ties.push({ id: 'tie:x', a: { type: 'npc', id: 'npc-brin' }, b: { type: 'npc', id: npc.id }, tags: { friend: '=' }, feel: {}, line: 'SENTINEL-tosecret', secret: false, day: 1, by: 'alex', at: '2026-01-01' });
  const mira = state.npcs.find(n => n.id === 'npc-mira'); mira.dmNote = 'SENTINEL-field'; mira.secretKnownBy = ['SENTINEL-known'];
  mira.notes = 'Met [[codex:npc:' + npc.id + ']] once.';
  const org = state.orgs.find(o => !o.secret); org.memberNpcIds = [...(org.memberNpcIds || []), npc.id]; org.leaderNpcId = npc.id;
  const ship = state.ships.find(s => !s.secret); ship.captainNpcId = npc.id; ship.captainPlayerId = '';
  const quest = state.quests.find(q => !q.secret); quest.giverRef = { type: 'npc', id: npc.id }; quest.giver = npc.name;
  const god = state.gods.find(g => !g.secret); if (god) god.followerNpcIds = [npc.id];
  const dm = state.roster.find(r => r.role === 'dm'); dm.dmPassword = 'SENTINEL-password'; dm.character = 'SENTINEL-dm'; App._dmUnlocked.add(String(dm.id));
  Utils.invalidateDerivedCaches?.();
  return npc.name;
}"""


def secrets(b):
    files = {}
    for who in ("Bea", "Cal", "Alex"):   # told, not told, the DM
        pg, errors = load(b, who)
        hidden = pg.evaluate("() => [...state.npcs, ...state.quests, ...state.orgs, ...state.timeEvents].filter(r => r.secret).map(r => r.name || r.title)")
        name = pg.evaluate(SEED)
        files[who] = pg.evaluate("() => [CodexExport.text(), CodexExport.names()]")
        both = "\n".join(files[who])
        check(f"nothing marked secret is in it ({who})", "SENTINEL" not in both, re.findall(r".{0,60}SENTINEL.{0,30}", both)[:4])
        heads = set(re.findall(r"^- \*\*(.+?)\*\*", files[who][0], re.M))
        check(f"no hidden entry has a line ({who})", len(hidden) >= 4 and not heads & set(hidden), sorted(heads & set(hidden)))
        check(f"a hidden person isn't named by an open entry's links, captain, leader or giver ({who})", name not in both, [l for l in both.split("\n") if name in l][:4])
        typed = pg.evaluate("() => (JSON.stringify([state.quests, state.npcs, state.locations, state.timeEvents, state.orgs]).match(/someone/gi) || []).length")
        check(f"no gap says 'someone' ({who})", len(re.findall("someone", both, re.I)) <= typed and "met someone" not in both.lower(), [l for l in both.split("\n") if "someone" in l.lower()][:3])
        # What the app itself prints: a public note that says a hidden name, as it was typed.
        said = pg.evaluate("""n => { const p = state.npcs.find(x => x.id === 'npc-pell'); p.notes = 'Sells lamp oil to ' + n + '.'; Utils.invalidateDerivedCaches?.();
          return CodexExport.text().includes('Sells lamp oil to ' + n + '.'); }""", name)
        check(f"a public note goes in as typed ({who})", said)
        still = pg.evaluate("() => [App.isDM(), App.currentRosterEntry()?.id || '']")
        check(f"and they are still themselves afterwards ({who})", still[0] == (who == "Alex") and still[1] == who.lower(), still)
        check(f"no errors ({who})", errors == [], errors)
        pg.context.close()
    check("the same file for a player told a secret, one who wasn't, and the DM", files["Bea"] == files["Cal"] == files["Alex"])


def page(b):
    for width in (360, 1280):
        pg, errors = load(b, "Bea", width)
        pg.evaluate("() => { App.go('more'); SettingsPages.open('backups'); }")
        pg.wait_for_timeout(300)
        for title, file in (("Download the Codex", "codex-export.md"), ("Download the names", "codex-names.md")):
            btn = pg.locator(".st-page button", has_text=title)
            with pg.expect_download() as d:
                btn.click()
            got = Path(d.value.path()).read_text(encoding="utf-8")
            check(f"{title} gives {file} ({width})", d.value.suggested_filename == file and got == pg.evaluate("k => CodexExport[k]()", "text" if "export" in file else "names"), d.value.suggested_filename)
        box = pg.evaluate("""() => { const p = document.querySelector('.st-page'); return [document.documentElement.scrollWidth <= innerWidth, [...p.querySelectorAll('.st-row-title, .st-row-sub')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)]; }""")
        check(f"nothing cut off ({width})", box == [True, []], box)
        check(f"no errors ({width})", errors == [], errors)
        if len(sys.argv) > 2 and sys.argv[2] == "--shot":
            pg.screenshot(path=f"{sys.argv[3]}/export-{width}.png", full_page=True)
        pg.context.close()


def asked(b):
    """The last two questions of Alex's sixth round."""
    pg, errors = load(b, "Bea")
    got = ask(pg, "Make us famous", "I don't know.", [])   # gold is read since v48.18
    check("'I don't know' to a request says what it can't do", got["cards"] == [] and got["answer"].startswith("The Ask box couldn’t"), got)
    got = ask(pg, "Who is the king?", "I don't know.", [])
    check("and to a question stays as it is", got["answer"] == "I don't know.", got)
    a, z = [ask(pg, f"Make {n} furious with us", "I don't know.", []) for n in ("the Grey Widow", "the Pale Rider")]
    check("a secret name reads as one that isn't there", a == z, [a, z])
    today = "q => AskContext.gather(q, []).entries.find(e => e.type === 'today')"
    t = pg.evaluate(today, "What happens next session?")
    check("next session: no date set, and what's coming", t.get("Next session") == "no date set. What happens in it is not known" and t.get("Coming up", "").startswith("Market day in Saltmere (campaign day 14), Mirabel's audit is due (campaign day 17)"), t)
    check("nothing hidden is coming", "Choir" not in json.dumps(t), t)
    pg.evaluate("() => { state.gameDates = [{ id: 'g', iso: new Date(Date.now() + 3 * 864e5).toISOString() }]; }")
    t = pg.evaluate(today, "When do we play next?")
    want = pg.evaluate("() => TableScreens.longDate(state.gameDates[0].iso)")
    check("with a date set, it's that", t["Next session"].startswith(want), t)
    pg.evaluate("() => { state.timeEvents = []; }")
    check("an empty calendar says so", pg.evaluate(today, "What's coming up?")["Coming up"] == "nothing in the calendar")
    t = pg.evaluate(today, "Who runs the Brass Lantern?")
    check("other questions don't carry it", "Next session" not in t and "Coming up" not in t, t)
    check("no errors (asked)", errors == [], errors)
    pg.context.close()


def newer(b):
    """A tab left open looks for a newer version, and never over an open form."""
    ctx = b.new_context(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
    pg = ctx.new_page()
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => !!navigator.serviceWorker.controller", timeout=30000)
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof Popups !== 'undefined' && !!state && !!navigator.serviceWorker.controller", timeout=20000)
    pg.wait_for_timeout(500)
    looks = pg.evaluate("""async () => { let n = 0; ServiceWorkerRegistration.prototype.update = async () => { n++; };
      const back = () => document.dispatchEvent(new Event('visibilitychange')), now = Date.now, out = [];
      back(); out.push(n); Date.now = () => now() + 16 * 60e3; back(); out.push(n); back(); out.push(n); Date.now = now; return out; }""")
    check("coming back to the tab looks for a newer one, every quarter hour at most", looks == [0, 1, 1], looks)
    pg.evaluate("() => { document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active')); Modal.open('A form', '<input id=\"mine\" value=\"half typed\">'); navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); }")
    pg.wait_for_timeout(300)
    check("an open form is left alone", pg.evaluate("() => document.getElementById('mine')?.value === 'half typed' && !document.querySelector('[data-notice=update]')"))
    pg.evaluate("() => Modal.close()")
    pg.wait_for_selector("[data-notice=update]", timeout=8000)
    check("and it says so once the form is closed", True)
    ctx.close()


PARTS = {"whole": whole, "secrets": secrets, "page": page, "asked": asked, "newer": newer}

if __name__ == "__main__":
    want = [a for a in sys.argv[1:] if a in PARTS] or list(PARTS)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for w in want:
            print(f"-- {w}", flush=True)
            PARTS[w](browser)
        browser.close()
    print("\n" + (f"{len(FAILS)} failed" if FAILS else "all passed"))
    sys.exit(1 if FAILS else 0)
