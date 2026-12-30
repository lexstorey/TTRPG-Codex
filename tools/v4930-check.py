#!/usr/bin/env python3
"""tools/v4930-check.py — v49.3: nothing in a campaign can run on somebody else's phone (03, 04, 95, _headers).

  words     every name, note, id, key and address in a made-up campaign is written to try to run something, and
            every screen, sheet and form is opened, on a phone and a desktop: none of it may land as a tag, a
            handler or a script address
  values    the same for numbers, statuses, colours and what points to another entry
  clean     an ordinary campaign comes in exactly as it was, and a bad id is made harmless everywhere at once
  headers   the site served with its own _headers: every screen, a sign-in, a picture, the Ask box, the opening and
            a backup work, and nothing else may be loaded, called or shown inside another page
  files     only a picture goes up as a chart's picture; every build action is pinned to an exact copy

A new screen or sheet belongs in SHEETS below (or spacing-check's VIEWS, which this uses too).
Made-up data only, and never the production project. Needs a server at the repo root on 8899 (or BASE_URL);
`headers` starts its own. Parts can be named: v4930-check.py words clean."""
import http.server
import importlib.util
import json
import os
import re
import sys
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


views, lock_cloud = load("spacing_views", "spacing-check.py"), load("lock_cloud", "lock_cloud.py")
FIXTURE = json.load(open(os.path.join(HERE, "fixtures", "ask-test-campaign.json"), encoding="utf-8"))
FIXTURE = FIXTURE.get("data", FIXTURE)
FAILS = []


def check(name, ok, detail=""):
    if not ok:
        FAILS.append(name)
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:1200]), flush=True)


SHEETS = list({
    "npc": "App.openNpc(state.npcs[0].id)", "quest": "App.openQuest(state.quests[0].id)", "place": "App.openLocation(state.locations[0].id)",
    "ship": "App.openShip(state.ships[0].id)", "org": "App.openOrg(state.orgs[0].id)", "god": "App.openGod(state.gods[0].id)",
    "loot": "App.openLoot(state.loot[0].id)", "item": "App.openPlayerItem(state.playerItems[0].id)", "handout": "App.openHandout(state.handouts[0].id)",
    "player": "App.openPlayerCharacter(App.nonDmRoster()[0].id)", "past": "App.openPc(state.pcs[0].id)", "event": "App.openTimeEvent(state.timeEvents[0].id)",
    "connections": "App.openCodexConnections('npc', state.npcs[0].id)", "people here": "App.openPlaceList(state.npcs[0].location, 'npcs')",
    "npc form": "Forms.npc(state.npcs[0].id)", "quest form": "Forms.quest(state.quests[0].id)", "place form": "Forms.location(state.locations[0].id)",
    "ship form": "Forms.ship(state.ships[0].id)", "org form": "Forms.org(state.orgs[0].id)", "god form": "Forms.god(state.gods[0].id)",
    "loot form": "Forms.loot(state.loot[0].id)", "handout form": "Forms.handout(state.handouts[0].id)", "player form": "Forms.rosterMember(App.nonDmRoster()[0].id)",
    "event form": "Forms.timeEvent(state.timeEvents[0].id)", "officer form": "Forms.officer(state.officers[0].role)",
    "chart": "MapEditor.open(state.maps[0].id)", "chart markers": "MapPreview.tab = 'markers'; MapPreview.list()", "chart borders": "MapPreview.tab = 'territories'; MapPreview.list()",
    "chart people": "MapPreview.tab = 'people'; MapPreview.list()", "chart factions": "MapPreview.tab = 'factions'; MapPreview.list()",
    "chart marker": "MapPreview.pinInfo(state.maps[0].pins[0].id)", "chart border": "MapPreview.inspect(state.territories[0].id)",
    "chart closed": "MapEditor.close(); MapEditor.close(); MapEditor.close()",
    "battle": "App.go('actions')", "dm secrets": "AppNav.openGroup('dm'); DmScreen.tab('secrets')", "dm hooks": "DmScreen.tab('hooks')",
    "filters": "AppNav.pick('codex', 'npcs'); CodexFacets.toggle()", "who are you": "App.openPlayerGate()", "campaigns": "App.openCampaignPicker()",
    "tidy": "TidyNotes.open()", "asked for": "PendingChanges.page()", "dossier": "TableScreens.dossier(App.nonDmRoster()[0].id)",
    "dice": "DiceCount.openPerson(App.nonDmRoster()[0].id)", "thread": "App.openCodexStoryThread(encodeURIComponent(state.quests[0].location))",
}.items())

SPOIL = r"""([part, fixture]) => {
  window.__hits = {}; window.__x = n => { window.__hits['ran:' + n] = window.__view; };
  const paths = window.__paths = [], idx = {}, src = Utils.clone(state);
  for (const k of Object.keys(fixture)) if (!(k in src) || (Array.isArray(fixture[k]) ? fixture[k].length : true)) src[k] = fixture[k];
  Object.keys(src.campaign.features || {}).forEach(k => { src.campaign.features[k] = true; });
  const n = p => { const q = p.replace(/\[\d+\]/g, '[]'); if (!(q in idx)) { idx[q] = paths.length; paths.push(q); } return idx[q]; };
  const pay = i => `Q'"><img src=x onerror=__x(${i})>');__x(${i})//`;
  const pointer = k => /^(id|slug|key|ref|type|kind)$|Ids?$|Ref$|By$|^owner$/.test(k), word = k => /^(status|role|attitude|category|importance|relation|colour|color)$/.test(k);
  const skip = p => /^(settings|campaign\.(features|calendar|codexCategories)|log)/.test(p);
  const ids = new Map();
  if (part === 'words') (function find(v, p) {
    if (Array.isArray(v)) v.forEach((x, i) => find(x, p + `[${i}]`));
    else if (v && typeof v === 'object') for (const k in v) { if (k === 'id' && typeof v[k] === 'string' && v[k]) { if (!ids.has(v[k])) ids.set(v[k], v[k] + pay(n(p + '.id'))); } else find(v[k], p ? p + '.' + k : k); }
  })(src, '');
  const walk = (v, p, k) => {
    if (skip(p)) return v;
    if (Array.isArray(v)) return v.map((x, i) => walk(x, p + `[${i}]`, k));
    if (v && typeof v === 'object') {
      const o = {};
      for (const kk in v) o[ids.has(kk) ? ids.get(kk) : kk] = walk(v[kk], p ? p + '.' + kk : kk, kk);
      if (part === 'words' && /^(factionColours|diceBacklog|captainFavor|byPlayer|tags|counts|rolls)$/.test(k)) for (const kk of Object.keys(v)) o[kk + pay(n(p + '{key}'))] = v[kk];
      return o;
    }
    if (part === 'words') {
      if (typeof v !== 'string') return v;
      if (ids.has(v)) return ids.get(v);
      if (/url|link|href/i.test(k)) return `java\tscript:__x(${n(p)})`;
      return pointer(k) || word(k) || /^(updatedAt|at|image.*|date|time)$/.test(k) ? v : v + pay(n(p));
    }
    if (typeof v === 'number') return v + pay(n(p));
    return typeof v === 'string' && k !== 'id' && (pointer(k) || (word(k) && k !== 'role')) ? v + pay(n(p)) : v;
  };
  state = Store.mergeDefaults(walk(src, '', ''));
  Utils.invalidateDerivedCaches && Utils.invalidateDerivedCaches();
  return paths.length;
}"""
SCAN = r"""view => {
  const add = (t, i) => { const k = t + ':' + i; if (!window.__hits[k]) window.__hits[k] = view; };
  document.querySelectorAll('img[src="x"]').forEach(e => { const m = (e.getAttribute('onerror') || '').match(/__x\((\d+)\)/); if (m) add('tag', m[1]); });
  document.querySelectorAll('*').forEach(e => { for (const a of e.attributes) {
    if (/^on/i.test(a.name) && a.name !== 'onerror') for (const m of a.value.matchAll(/Q'(?:(?!Q').)*?__x(?:\(|%28)(\d+)/gs)) add('handler', m[1]);
    if (/^(href|src|action|formaction)$/i.test(a.name) && /^\s*j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/i.test(a.value)) { const m = a.value.match(/__x\((\d+)/); add('address', m ? m[1] : a.value.slice(0, 40)); }
  } });
}"""
READY = "() => typeof state !== 'undefined' && !!state && typeof AppNav !== 'undefined' && typeof DiceCount !== 'undefined'"


def tour(pg, each=None, wait=70):
    """Opens everything; returns how many opened and what didn't."""
    opened, stuck = 0, []
    for name, js in views.VIEWS + [("sheet: " + k, v) for k, v in SHEETS]:
        pg.evaluate("v => { window.__view = v; try { Modal.close(); } catch (e) {} try { CampaignBar.close(); } catch (e) {} }", name)
        try:
            pg.evaluate(f"() => {{ {js}; }}")
            opened += 1
        except Exception as e:
            stuck.append(name + ": " + str(e).split("\n")[0][:110])
        pg.wait_for_timeout(wait)
        if each:
            each(name)
    return opened, stuck


def spoiled(p, part):
    b = p.chromium.launch()
    for w in (390, 1280):
        pg = b.new_page(viewport={"width": w, "height": 844}, reduced_motion="reduce")
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function(READY, timeout=20000)
        pg.wait_for_timeout(400)
        pg.evaluate(views.SEED)
        n = pg.evaluate(SPOIL, [part, FIXTURE])
        opened, stuck = tour(pg, lambda name: pg.evaluate(SCAN, name))
        hits = pg.evaluate("() => Object.entries(window.__hits).map(([k, v]) => { const i = k.indexOf(':'); return [k.slice(0, i), window.__paths[+k.slice(i + 1)] || k.slice(i + 1), v]; })")
        check(f"{part}: at {w}px, {n} kinds of field on {opened} screens, and nothing runs", not hits, hits)
        check(f"{part}: at {w}px the screens still open", len(stuck) <= 3 and n > 60, stuck)
        pg.close()
    b.close()


def clean(p):
    b = p.chromium.launch()
    pg = b.new_page()
    pg.goto(BASE, wait_until="load")
    pg.wait_for_function(READY, timeout=20000)
    same = "s => { const before = JSON.stringify(s); return JSON.stringify(Utils.cleanState(s)) === before; }"
    check("clean: an ordinary campaign is only read", pg.evaluate(same, FIXTURE))
    odd = {"npcs": [{"id": "npc-Zoë_1.b:2|c", "name": "O'Brien & <Sons>", "notes": "\"It's 5 > 3\"", "day": "12"}], "userPrefs": {"Ann O'Neil": {"a": 1}},
           "playerCoins": {"Ann O'Neil": {"gold": 3}}, "documents": [{"url": "docs.google.com/x"}, {"url": "https://a.b/c?d='e'"}, {"url": "mailto:a@b.c"}],
           "maps": [{"imageUrl": "data:image/png;base64,AA"}, {"imageUrl": "blob:http://x/1"}, {"imageUrl": "assets/img/a.webp"}]}
    check("clean: names, notes, web links and pictures are left alone, quotes and all", pg.evaluate(same, odd))
    got = pg.evaluate("""() => { const bad = "n1');alert(1)//<b>"; const s = Utils.cleanState(JSON.parse(JSON.stringify({
        npcs: [{ id: bad, name: "It's fine", hp: '<i>', day: 4 }], quests: [{ id: 'q', giverRef: { type: 'npc', id: bad }, notes: `ask [[codex:npc:${bad}]], it's late` }],
        orgs: [{ id: 'o', memberNpcIds: ['n2', bad] }], ties: [{ id: `tie:npc:${bad}|npc:z`, a: 'npc:' + bad, b: 'npc:z', tags: {} }], factionColours: { ['npc:' + bad]: '#fff', ["x'y"]: '#000' },
        documents: [{ id: 'd', url: ' java\\tscript:alert(1)' }, { id: 'e', url: 'data:text/html,<script>1</script>' }] })));
      return { s, id: s.npcs[0].id, text: JSON.stringify(s) }; }""")
    s, i = got["s"], got["id"]
    check("clean: a bad id is made harmless", not re.search(r"[<>\"'&`\\]", i) and i.startswith("n1"), i)
    check("clean: and what pointed to it still does", s["quests"][0]["giverRef"]["id"] == i and s["orgs"][0]["memberNpcIds"] == ["n2", i] and s["ties"][0]["a"] == "npc:" + i
          and s["ties"][0]["id"] == f"tie:npc:{i}|npc:z" and s["factionColours"].get("npc:" + i) == "#fff" and f"[[codex:npc:{i}]], it's late" in s["quests"][0]["notes"], s)
    check("clean: a number that isn't one is 0, a real one stays", s["npcs"][0]["hp"] == 0 and s["npcs"][0]["day"] == 4 and s["npcs"][0]["name"] == "It's fine", s["npcs"][0])
    check("clean: a script for an address is dropped", [d["url"] for d in s["documents"]] == ["", ""], s["documents"])
    ms = pg.evaluate("s => { const t = performance.now(); for (let i = 0; i < 20; i++) Utils.cleanState(s); return (performance.now() - t) / 20; }", FIXTURE)
    check("clean: it costs next to nothing (under 20 ms)", ms < 20, ms)
    where = pg.evaluate("""() => { const s = Utils.clone(state); s.npcs = [{ id: "z'z", name: 'Zed', status: 'Alive', attitude: 'Friendly', secret: false, visible: true, notes: '' }];
      const out = { load: Store.mergeDefaults(Utils.clone(s)).npcs[0].id }; Store.applyCloudRow({ id: Campaign.slug, data: s, updated_at: new Date().toISOString() }, { silent: true, source: 'pull' }); out.cloud = state.npcs.map(n => n.id); return out; }""")
    check("clean: it happens to a copy from the cloud and one from the phone", where["load"] == "z_27z" and "z_27z" in where["cloud"] and "z'z" not in where["cloud"], where)
    b.close()


# --- the site with its own headers -------------------------------------------------------------------------------
def rules():
    """_headers as Cloudflare Pages reads it: every rule whose path matches adds its lines."""
    out, path = [], None
    for line in open(os.path.join(ROOT, "_headers"), encoding="utf-8"):
        if not line.strip() or line.startswith("#"):
            continue
        if line[0].isspace():
            k, v = line.strip().split(":", 1)
            out.append((path, k.strip(), v.strip()))
        else:
            path = line.strip()
    return out


def serve(cloud_url):
    got = rules()
    live = re.search(r"PRODUCTION_CLOUD_URL = '([^']+)'", open(os.path.join(ROOT, "assets/js/00-config.js"), encoding="utf-8").read()).group(1)
    host, mine = live.split("//")[1], cloud_url.split("//")[1]

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=ROOT, **k)

        def end_headers(self):
            at = self.path.split("?")[0]
            for path, k, v in got:
                if path == at or (path.endswith("*") and at.startswith(path[:-1])):
                    self.send_header(k, v.replace(host, mine))
            super().end_headers()

        def log_message(self, *a):
            pass
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, live


def headers(p):
    cloud = lock_cloud.Cloud()
    data = json.loads(json.dumps(FIXTURE))
    cloud.seed("the-eternal", "Salt Table", "party-word", data=data)
    server, live = serve(cloud.url)
    base = f"http://localhost:{server.server_port}/index.html"
    csp = next((v for path, k, v in rules() if k == "Content-Security-Policy" and path == "/*"), "")
    word = dict((d.split()[0], d.split()[1:]) for d in csp.split(";") if d.strip())
    check("headers: the policy names this app's own cloud, over the web and live", live in word.get("connect-src", []) and live.replace("https", "wss") in word["connect-src"] and live in word["img-src"], csp)
    check("headers: no outside scripts, no pages inside pages, and no wildcards", word["script-src"] == ["'self'", "'unsafe-inline'"] and word["frame-ancestors"] == ["'none'"] and word["object-src"] == ["'none'"]
          and not re.search(r"(?:^|\s)(?:\*|https:|http:)(?:\s|;|$)", csp), csp)
    check("headers: no line is too long for Cloudflare Pages", max(len(x) for x in open(os.path.join(ROOT, "_headers"), encoding="utf-8")) < 2000)

    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce", accept_downloads=True)
    ctx.add_init_script(cloud.script)
    ctx.add_init_script("window.__stopped = []; document.addEventListener('securitypolicyviolation', e => window.__stopped.push([window.__view || 'start', e.effectiveDirective, e.blockedURI, e.sourceFile, e.lineNumber]));")
    ctx.route(cloud.url + "/**", cloud.handle)
    ctx.route("https://pc.fixture.ts.net/**", lambda r: r.fulfill(json={"ok": True, "busy": False, "ollama": "ready", "model": "m"}) if r.request.url.endswith("/health") else r.fulfill(json={"answer": "Yes.", "used": [], "proposals": []}))
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    until = lambda js, ms=12000: next((True for _ in range(ms // 100) if pg.evaluate(js) or pg.wait_for_timeout(100)), False)
    pg.add_init_script("try { localStorage.setItem('shacklesCampaignV1', 'the-eternal'); localStorage.setItem('codex-ask-bridge', JSON.stringify({ url: 'https://pc.fixture.ts.net', secret: 's' })); } catch (e) {}")
    pg.goto(base + "?splash=1", wait_until="domcontentloaded")
    check("headers: the opening plays", pg.locator("#codexSplash").count() == 1 or until("() => !!document.getElementById('codexSplash')", 2000))
    pg.wait_for_selector("#accessGate.active", timeout=20000)
    until("() => !document.getElementById('codexSplash')")
    pg.fill("#accessPassword", "party-word")
    pg.click("#accessForm button[type=submit]")
    check("headers: a sign-in goes through", until("() => !document.getElementById('accessGate').classList.contains('active') && typeof state !== 'undefined' && !!state && state.npcs.length > 5"))
    pg.evaluate("() => { document.querySelectorAll('.player-gate').forEach(g => g.classList.remove('active')); App.selectPlayer(App.nonDmRoster()[0].name); }")
    check("headers: the PC answers at its Tailscale address", until("() => AskBridge.status() === 'ready'"), pg.evaluate("() => AskBridge.status()"))
    pg.evaluate("() => { const d = state.roster.find(r => r.role === 'dm'); if (d) App.selectPlayer(d.name); }")
    pg.evaluate("() => { const d = Utils.clone(DefaultState); for (const k in d) if (Array.isArray(d[k]) && !(state[k] || []).length) state[k] = d[k]; Utils.invalidateDerivedCaches(); }")
    pg.evaluate(views.SEED)
    opened, stuck = tour(pg, wait=60)
    ctx.route(cloud.url + "/storage/v1/object/public/**", lambda r: r.fulfill(content_type="image/svg+xml", body="<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/>"))
    # A picture, from choosing it to seeing it come back from the cloud.
    png = pg.evaluate("() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(5, 5, 20, 20); return c.toDataURL('image/png').split(',')[1]; }")
    pg.evaluate("() => { window.__view = 'picture'; Modal.close(); }")
    up = pg.evaluate("""async b64 => { const f = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'a.png', { type: 'image/png' });
      const path = await Cloud.uploadRawImage(f, 'maps', 'm-check', 'v1'); const img = new Image(); const seen = new Promise(r => { img.onload = () => r(true); img.onerror = () => r(false); });
      img.src = Cloud.publicImageUrl(path); const local = new Image(); const near = new Promise(r => { local.onload = () => r(true); local.onerror = () => r(false); }); local.src = URL.createObjectURL(f);
      return { path, cloud: await seen, local: await near }; }""", png)
    check("headers: a picture goes up, comes back from the cloud, and shows from the phone", up["cloud"] and up["local"], up)
    pg.evaluate("() => { window.__view = 'backup'; }")
    try:
        with pg.expect_download(timeout=15000) as d:
            pg.evaluate("() => { Actions.exportBackup(); }")
        check("headers: a backup downloads", json.load(open(d.value.path())).get("kind") == "backup")
    except Exception as e:
        check("headers: a backup downloads", False, str(e)[:200])
    stopped = pg.evaluate("() => window.__stopped")
    check(f"headers: {opened} screens, and the browser stopped nothing the app does", not stopped and len(stuck) <= 3, [stopped[:8], stuck])
    check("headers: no page errors", not [e for e in errors if "Transition was" not in e], errors[:5])
    # What the app never does.
    ctx.route("https://elsewhere.invalid/**", lambda r: r.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/javascript", body="window.__outside = 1"))
    out = pg.evaluate("""async png => { window.__stopped = []; const load = (tag, set) => new Promise(r => { const e = document.createElement(tag); set(e); e.onload = () => r('loaded'); e.onerror = () => r('stopped'); document.body.append(e); setTimeout(() => r('nothing'), 1500); });
      const call = await fetch('https://elsewhere.invalid/x').then(() => 'loaded', () => 'stopped');
      return { call, script: await load('script', e => { e.src = 'https://elsewhere.invalid/x.js'; }), picture: await load('img', e => { e.src = 'https://elsewhere.invalid/x.png'; }), ran: !!window.__outside, why: [...new Set(window.__stopped.map(x => x[1]))] }; }""", png)
    check("headers: nothing can be sent to, or loaded from, anywhere else", [out["call"], out["script"], out["picture"], out["ran"]] == ["stopped"] * 3 + [False] and {"connect-src", "script-src-elem", "img-src"} <= set(out["why"]), out)
    outer = ctx.new_page()
    outer.goto(f"http://127.0.0.1:{server.server_port}/favicon.svg")
    host = b.new_page()
    host.route("http://frame.test/", lambda r: r.fulfill(content_type="text/html", body=f"<iframe src='{base}'></iframe>"))
    host.goto("http://frame.test/")
    host.wait_for_timeout(1200)
    shown = [f for f in host.frames if f != host.main_frame and f.url.startswith("http://localhost")]
    check("headers: another site can't show it inside its own page", not shown, [f.url for f in host.frames])
    b.close()
    server.shutdown()


def files(p):
    loose = []
    for f in sorted(os.listdir(os.path.join(ROOT, ".github/workflows"))):
        for line in open(os.path.join(ROOT, ".github/workflows", f), encoding="utf-8"):
            m = re.search(r"uses:\s*(\S+)", line)
            if m and not re.search(r"@[0-9a-f]{40}$", m.group(1)):
                loose.append(f"{f}: {m.group(1)}")
    check("files: every build action is pinned to an exact copy", not loose, loose)
    cloud = lock_cloud.Cloud()
    cloud.seed("the-eternal", "Salt Table", "party-word", data=json.loads(json.dumps(FIXTURE)))
    b = p.chromium.launch()
    ctx = b.new_context(service_workers="block")
    ctx.add_init_script(cloud.script + " localStorage.setItem('shacklesCampaignV1', 'the-eternal');")
    ctx.route(cloud.url + "/**", cloud.handle)
    pg = ctx.new_page()
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_selector("#accessGate.active", timeout=20000)
    pg.fill("#accessPassword", "party-word")
    pg.click("#accessForm button[type=submit]")
    pg.wait_for_function("() => !document.getElementById('accessGate').classList.contains('active') && Cloud.isReady()", timeout=12000)
    got = pg.evaluate("""async () => { const out = {}; for (const [name, type] of [['a.svg', 'image/svg+xml'], ['a.html', 'text/html'], ['a.png', ''], ['a.exe', 'image/png'], ['b.jpeg', 'image/jpeg']])
      out[name + ' ' + type] = await Cloud.uploadRawImage(new File([new Uint8Array(8)], name, { type }), 'maps', 'm1', 'v').then(p => p.split('/').pop(), e => 'refused: ' + e.message); return out; }""")
    vals = list(got.values())
    check("files: a chart's picture must be a picture, and says so in plain words", all(v.startswith("refused: That file isn’t a picture") for v in vals[:3]), got)
    check("files: and it is named for what it is", vals[3] == "m1-hd-v.png" and vals[4] == "m1-hd-v.jpg", got)
    b.close()


PARTS = {"words": lambda p: spoiled(p, "words"), "values": lambda p: spoiled(p, "values"), "clean": clean, "headers": headers, "files": files}
if __name__ == "__main__":
    with sync_playwright() as p:
        for part in sys.argv[1:] or PARTS:
            PARTS[part](p)
    print("\nPASS" if not FAILS else f"\n{len(FAILS)} FAILED")
    sys.exit(1 if FAILS else 0)
