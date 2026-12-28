#!/usr/bin/env python3
"""web-v48.7: the DM's hidden tie and the players' one stand side by side (137, 138, 139).

A pair had one row, so a player's new tie for two people the DM had secretly tied replaced the
DM's, and nobody was told. Now there are two rows at most, and:
  1  a player adding, changing or removing theirs never touches the DM's, whichever way it was
     saved (before v48.7 the DM's used the pair's own id); one Undo takes back only theirs
  2  nothing a player sees or is told differs when there is a hidden tie: every screen, message
     and answer is compared with the same campaign without one
  3  two devices: hiding wins over an edit made meanwhile and keeps it; showing one joins the
     other; the copy saved the old way still merges
  4  the DM: one row and one face a person, a way across, and the switch puts the two together,
     to look at first; straight back is as it was; no words are lost past 80 letters
  5  the notes tidy-up never writes to a hidden tie or counts it as saying a sentence
  6  the DM's screens fit at 360, 390 and 1280: no cut words, pale text or small buttons
Everyone is made up. Parts: model blind merge dm tidy 360 390 1280"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
read = lambda f: open(os.path.join(HERE, f), encoding="utf-8").read()
base = {"__file__": __file__}
src = read("v4803-check.py")
exec(src[:src.index("def logic(p)")], base)          # its people and its start()
start = base["start"]
LAYOUT = read("v4804-check.py").split('LAYOUT = """', 1)[1].split('"""', 1)[0].replace("\\\\", "\\")
SHOTS = os.environ.get("SHOTS", "")
fails = 0

# The DM's own ties, over the v4803 fixture: Pell secretly pays Mira (nothing open between them), and
# Brin, whom everyone knows as Mira's friend, is hunting her.
HELP = """() => {
  window.hide = (id, tags, line, feel = { a: '', b: '' }, old = false) => { const f = Ties.empty(N(id), N('n1'));
    state.ties = [...state.ties, { ...f, id: f.id + (old ? '' : '|dm'), tags, feel, line, secret: true, day: 3, by: 'dm-x', at: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', updatedBy: 'The DM' }]; };
  window.dmTag = () => { state.tieTags = [...state.tieTags, { id: 't-puppet--puppeteer', label: 'Puppet', other: 'Puppeteer', group: 'friends', tone: 'foe', by: 'dm-x', at: '2026-01-01T00:00:00.000Z' }]; };
  window.settle = () => { Utils.invalidateDerivedCaches?.(); UndoHistory.baseline = UndoHistory.snapshot(); UndoHistory.stack = []; Render.all(); };
  window.raw = id => state.ties.filter(t => [t.a.id, t.b.id].includes(id) && [t.a.id, t.b.id].includes('n1'));
  window.brief = t => t && [t.id.endsWith('|dm'), t.secret, t.tags, [t.feel.a, t.feel.b].filter(Boolean).join(), t.line, t.day, t.by];
  window.both = id => raw(id).map(brief).sort((x, y) => x[0] - y[0]);
  window.press = (sel, i = 0) => { const el = document.querySelectorAll(sel)[i]; if (!el) throw new Error('no ' + sel); el.click(); };
  window.txt = sel => [...document.querySelectorAll(sel)].map(e => e.innerText.replace(/\\s+/g, ' ').trim());
  window.type = v => { const i = document.getElementById('tieLine'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }; }"""
HIDDEN = {"tags": {"creditor": "b"}, "line": "Pays her to look away."}


def check(name, ok, detail=""):
    global fails
    fails += not ok
    print(("ok    " if ok else "FAIL  ") + name + ("" if ok else "  " + json.dumps(detail, ensure_ascii=False, default=str)[:900]))


def begin(p, w=390, h=844):
    b, pg, errors = start(p, w, h)
    pg.evaluate(HELP)
    return b, pg, errors


def done(b, errors, name):
    bad = [e for e in errors if "Transition was" not in e]
    check(f"  no script errors [{name}]", not bad, bad)
    b.close()


def model(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    dm_row = [True, True, HIDDEN["tags"], "", HIDDEN["line"], 3, "dm-x"]
    for old in (False, True):
        how = "saved the old way" if old else "with a row of its own"
        r = ev("""async old => { __dm(); state.ties = state.ties.filter(t => !raw('pell').includes(t)); hide('pell', { creditor: 'b' }, 'Pays her to look away.', undefined, old); settle(); __as(0); const out = {};
          state.campaign.currentDay = 41; Ties.add('npc', 'n1'); Ties.choose('npc:pell'); out.sheet = [txt('#modal .tie-top h3')[0], txt('#modal .tie-opt.is-on'), document.getElementById('tieLine').value, !!document.querySelector('#modal .tie-drop, #modal .tie-dm, #modal [data-k=twin]')];
          Ties.toggle('friend'); type('Drink together.'); await Ties.save(); out.added = both('pell'); out.log = state.log[0].action; out.undo = UndoHistory.stack.length;
          Modal.close(); Ties.edit('npc:n1', 'npc:pell'); type('Drink together on Fridays.'); await Ties.save(); out.edited = both('pell');
          Modal.close(); await Actions.undoLast(); await __wait(60); out.undoEdit = both('pell'); await Actions.undoLast(); await __wait(60); out.undoAdd = both('pell');
          await Ties.apply({ source: N('pell'), target: N('n1'), word: 'rival', feel: 'Hostile' }); out.asked = both('pell');
          Ties.edit('npc:n1', 'npc:pell'); out.head = txt('#modal .tie-top h3')[0]; await Ties.remove(); out.removed = both('pell'); Modal.close();
          await CodexRelations.change(N('pell'), 'friend', N('n1'), 'add'); out.old = both('pell').length; await CodexRelations.change(N('pell'), 'friend', N('n1'), 'remove'); out.oldGone = both('pell');
          Ties.forget('npc', 'pell'); out.forgot = raw('pell').length; state.campaign.currentDay = 1; return out; }""", old)
        own = [False, False, {"friend": "="}, "", "Drink together.", 41]
        check(f"1 a player adds one over it ({how}): the DM's is as it was", len(r["added"]) == 2 and r["added"][1] == dm_row and r["added"][0][:6] == own and r["added"][0][6] != "dm-x", r["added"])
        check("1 the sheet was an empty one, and the log says Added", r["sheet"] == ["New tie", [], "", False] and r["log"].startswith("Added the tie") and r["undo"] == 1, r)
        check("1 changing theirs and taking it back", len(r["edited"]) == 2 and r["edited"][0][4] == "Drink together on Fridays." and r["edited"][1] == dm_row and r["undoEdit"] == r["added"] and r["undoAdd"] == [dm_row], r)
        check("1 so does one asked for in the Ask box", len(r["asked"]) == 2 and r["asked"][1] == dm_row and r["asked"][0][2] == {"rival": "="}, r["asked"])
        check("1 removing theirs leaves it", r["removed"] == [dm_row] and r["old"] == 2 and r["oldGone"] == [dm_row], r)
        check("1 deleting the person takes both", r["forgot"] == 0, r["forgot"])
    done(b, errors, "model")


# Everything a player can look at or ask about these people, as text. Ids and times that differ from one
# run to the next are left out; what is between Mira and the others is not.
LOOK = """async () => { const out = {}, calm = s => String(s).replace(/\\d{4}-\\d\\d-\\d\\dT[\\d:.]+Z/g, 'T').replace(/data-draft="\\d+"/g, '').replace(/data-run="\\d+"/g, '')
    .replace(/("tone":"\\w*"),"by":"[^"]*","at":"T"(,"updatedAt":"T","updatedBy":"[^"]*")?/g, '$1');   // who first made a word is stored, never shown
  const said = [], toast = App.toast; App.toast = (...a) => said.push(a[0]);
  for (const id of ['n1', 'pell', 'brin']) for (const v of ['list', 'picture']) { localStorage.setItem('codex-ties-view', v); Modal.close(); App.openNpc(id); out[id + v] = calm(document.getElementById('modal').innerHTML); }
  localStorage.setItem('codex-ties-view', 'list'); Modal.close();
  Ties.page('npc', 'n1'); out.page = calm(document.getElementById('modal').innerHTML); Modal.close();
  Ties.add('npc', 'n1'); out.pick = calm(document.getElementById('modal').innerHTML); Modal.close();
  for (const id of ['pell', 'brin']) for (const dm of [false, true]) { Ties.edit('npc:n1', 'npc:' + id, dm); out['edit' + id + dm] = calm(document.getElementById('modal').innerHTML); Ties.show('tags'); out['tags' + id + dm] = calm(document.getElementById('modal').innerHTML); Modal._history.length = 0; document.querySelector('#modal .tie-sheet').dataset.view = 'x'; Ties.back(); Modal.close(); }
  Forms.npc('n1'); out.editor = calm(document.querySelector('[data-ties-in-editor]')?.textContent); Modal.close();
  out.data = calm(JSON.stringify([Ties.list(), Ties.facts(), Ties.usedCustoms(), Ties.openWords(), Ties.sentences(N('n1')), Ties.sentences(N('pell')), TiesPicture.people(N('n1')), CodexRelations.facts().filter(f => f.definition.tie)]));
  out.reads = [Ties.between(N('n1'), N('pell')), Ties.between(N('n1'), N('pell'), true), Ties.between(N('n1'), N('brin'), true)];
  out.connections = calm(JSON.stringify(['n1', 'pell', 'brin'].map(id => Utils.codexConnectionData(N(id)).categories.map(c => [c.key, c.items.map(i => i.type + i.id)]))));
  out.safe = calm(JSON.stringify(AskContext.safeView().filter(e => ['n1', 'pell', 'brin'].includes(e.id)))); out.changeable = calm(JSON.stringify(PendingChanges.changeable('npc')));
  const ask = (id, field, more = {}) => { const why = []; const c = PendingChanges.prepare({ type: 'npc', id, field, value: 'npc:n1', ...more }, why); return [c, c && PendingChanges.changeHtml(c), why]; };
  out.asked = calm(JSON.stringify([ask('pell', 'relation:creditor'), ask('pell', 'relation:debtor'), ask('pell', 'feels:Hostile', { line: 'New.' }), ask('brin', 'relation:enemy'), ask('brin', 'feels:Enemy'), ask('brin', 'relation:friend'), ask('brin', 'relation:puppet'), ask('brin', 'relation:puppet', { other: 'Puppeteer', group: 'good' })]));
  out.contra = [['pell', 'creditor'], ['pell', 'debtor'], ['brin', 'enemy'], ['brin', 'puppet']].map(([id, w]) => CodexRelations.contradiction(N(id), w, N('n1')));
  out.words = calm(JSON.stringify([Ties.resolve('puppet'), Ties.resolve('Puppeteer'), Ties.makeTag({ label: 'Puppet', other: 'Puppeteer', group: 'good' }), Ties.options().map(o => o.word)]));
  out.search = calm(JSON.stringify(['away', 'puppet', 'reward', 'enemy', 'Pell', 'boat'].map(q => Utils.codexSearchRecords(Utils.codexOverviewRecords(), q).map(x => [x.name, x.match]))));
  const mira = state.npcs.find(x => x.id === 'n1'); const was = mira.notes; mira.notes = 'Owes Pell money. Enemy of Brin. Friend of Brin.'; Utils.invalidateDerivedCaches(); TidyNotes.forget();
  const plan = TidyNotes.plan(TidyNotes.read(N('n1'))); out.tidy = calm(JSON.stringify([plan.units, plan.ties.map(t => [t.ref, t.tie, t.need, t.said]), plan.left])); out.todo = JSON.stringify(TidyNotes.todo().map(x => x.ref)); mira.notes = was; Utils.invalidateDerivedCaches(); TidyNotes.forget();
  out.said = said; App.toast = toast; Modal.close(); return out; }"""
# What a player does, and all it says while they do it.
DO = """async () => { const out = [], said = [], toast = App.toast; App.toast = (...a) => said.push(a[0]); const mine = () => out.push(Ties.list().filter(t => t.id.includes('n1')).map(t => [t.tags, t.feel, t.line, t.day]));
  await Ties.apply({ source: N('pell'), target: N('n1'), word: 'creditor', line: 'Lent her a boat.' }); out.push(state.log[0].action); mine();
  Ties.edit('npc:n1', 'npc:brin'); Ties.show('new'); Ties.making('label', 'Puppet'); Ties.making('other', 'Puppeteer'); Ties.make(); out.push(txt('#modal .tie-err')); Ties.making('group', 'good'); Ties.make(); out.push(txt('#modal .tie-feel')); await Ties.save(); out.push(state.log[0].action); mine(); Modal.close();
  out.push(state.tieTags.map(t => [t.id, t.group, t.tone])); await CodexRelations.change(N('pell'), 'friend', N('n1'), 'add'); await CodexRelations.change(N('pell'), 'friend', N('n1'), 'add'); await CodexRelations.change(N('pell'), 'friend', N('n1'), 'remove'); out.push(state.log[0].action); mine();
  Ties.edit('npc:n1', 'npc:pell'); await Ties.remove(); out.push(state.log[0].action); mine(); Modal.close(); out.push(said); App.toast = toast; return out; }"""


def blind(p):
    runs = []
    for hidden in (False, True):
        b, pg, errors = begin(p)
        pg.evaluate("""async hidden => { __dm(); if (hidden) { dmTag(); hide('pell', { creditor: 'b' }, 'Pays her to look away.'); hide('brin', { enemy: '=', 't-puppet--puppeteer': 'a' }, 'Wants the reward.', { a: 'Enemy', b: '' }, true); } settle(); __as(0); }""", hidden)
        look = pg.evaluate(LOOK)
        did = pg.evaluate(DO)
        after = pg.evaluate(LOOK)
        left = pg.evaluate("() => { __dm(); return [both('pell').filter(t => t[0]), both('brin').filter(t => t[0])]; }")
        runs.append((look, did, after, left))
        done(b, errors, "blind, " + ("with" if hidden else "without") + " a hidden tie")
    (look0, did0, after0, _), (look1, did1, after1, left) = runs
    for name, x, y in (("before they touch it", look0, look1), ("after they have", after0, after1)):
        odd = [k for k in x if x[k] != y[k]]
        where = next((i for i, (c, d) in enumerate(zip(str(x[odd[0]]), str(y[odd[0]]))) if c != d), 0) if odd else 0
        check(f"2 {len(x)} things a player can see or ask are the same, {name}", not odd, [odd, str(x[odd[0]])[max(0, where - 80):where + 200], str(y[odd[0]])[max(0, where - 80):where + 200]] if odd else "")
    check("2 looking says nothing about it", not any(w in json.dumps(look1) + json.dumps(after1) for w in ("look away", "reward", "DM only", "|dm")), "")
    check("2 and it was really looking: the sheets, the picture, the answers", "Brin" in look1["n1picture"] and "tie-pic" in look1["n1picture"] and "Friend" in look1["n1list"] and '"Ties"' in look1["safe"] and "relation:creditor" in look1["asked"], [k for k in look1])
    check("2 the same words are said at every step of adding, tagging, changing and removing", did0 == did1, [[i, x, y] for i, (x, y) in enumerate(zip(did0, did1)) if x != y])
    check("2 and the DM still has both, word for word", [t[:5] for t in left[0]] == [[True, True, {"creditor": "b"}, "", "Pays her to look away."]] and [t[:5] for t in left[1]] == [[True, True, {"enemy": "=", "t-puppet--puppeteer": "a"}, "Enemy", "Wants the reward."]], left)


def merge(p):
    b, pg, errors = begin(p)
    r = pg.evaluate("""() => { const id = 'tie:npc:n1|npc:pell', at = d => `2026-02-0${d}T00:00:00.000Z`, out = {};
      const t = (dm, tags, line, when, more = {}) => ({ id: id + (dm ? '|dm' : ''), a: N('n1'), b: N('pell'), tags, feel: { a: '', b: '' }, line, secret: dm, day: 1, by: 'x', at: at(1), updatedAt: at(when), ...more });
      const old = x => ({ ...x, id });
      const S = ties => ({ ...Utils.clone(state), ties }), go = (B, L, R) => { const s = [B && S(B), S(L), S(R)], keep = JSON.stringify(s); const m = Store.mergeStates(...s).ties; if (JSON.stringify(s) !== keep) throw new Error('the copies were changed'); return m.map(x => [x.id === id + '|dm' && x.secret === true ? 'dm' : x.id === id && x.secret !== true ? 'open' : '?', x.tags, x.line]).sort((x, y) => (x[0] < y[0] ? -1 : 1)); };
      const both = (name, B, L, R) => { out[name] = [go(B, L, R), go(B, R, L)]; };
      const open = t(false, { friend: '=' }, 'Drink.', 1), dm = t(true, { creditor: 'b' }, 'Pays.', 1);
      both('add', [dm], [t(true, { creditor: 'b', enemy: '=' }, 'Pays.', 2)], [dm, t(false, { friend: '=' }, 'Drink.', 3)]);
      both('hide', [open], [t(true, { friend: '=' }, 'Drink.', 2)], [t(false, { friend: '=', rival: '=' }, 'Drink on Fridays.', 3)]);
      both('hideold', [open], [old(t(true, { friend: '=' }, 'Drink.', 2))], [t(false, { friend: '=' }, 'Drink on Fridays.', 3)]);
      both('hidesame', [open], [t(true, { friend: '=' }, 'Drink.', 2)], [open]);
      both('show', [dm], [t(false, { creditor: 'b' }, 'Pays.', 2)], [t(true, { creditor: 'b', enemy: '=' }, 'Pays.', 3)]);
      both('showadd', [dm], [t(false, { creditor: 'b' }, 'Pays.', 2)], [dm, t(false, { friend: '=' }, 'Drink.', 3)]);
      both('oldbase', [old(dm)], [old(dm), t(false, { friend: '=' }, 'Drink.', 2)].slice(1).concat(dm), [old(t(true, { creditor: 'b' }, 'Pays well.', 3))]);
      both('nobase', null, [dm], [{ ...open, at: at(2) }]);   // v48.9: made at different moments, as two ties are
      both('twice', [], [dm], [old(t(true, { enemy: '=' }, 'Hunts her.', 2))]);
      both('remove', [open, dm], [dm], [open, dm]);
      return out; }""")
    want = {
        "add": ("a hidden one is changed while a player adds theirs", [["dm", {"creditor": "b", "enemy": "="}, "Pays."], ["open", {"friend": "="}, "Drink."]]),
        "hide": ("hiding one wins over an edit made meanwhile, which it keeps", [["dm", {"friend": "=", "rival": "="}, "Drink on Fridays."]]),
        "hideold": ("also from a device on the version before", [["dm", {"friend": "="}, "Drink on Fridays."]]),
        "hidesame": ("and when nothing else changed", [["dm", {"friend": "="}, "Drink."]]),
        "show": ("showing one keeps what was changed on it", [["open", {"creditor": "b", "enemy": "="}, "Pays."]]),
        "showadd": ("showing one a player has just made too gives one with both", None),
        "oldbase": ("the copy saved the old way is the same tie", [["dm", {"creditor": "b"}, "Pays well."], ["open", {"friend": "="}, "Drink."]]),
        "nobase": ("with nothing to compare with, neither goes over the other", [["dm", {"creditor": "b"}, "Pays."], ["open", {"friend": "="}, "Drink."]]),
        "twice": ("two hidden ones made at once are one, with both", None),
        "remove": ("removing the open one leaves the other", [["dm", {"creditor": "b"}, "Pays."]]),
    }
    for k, (name, rows) in want.items():
        got = r[k]
        if rows:
            ok = all(g == rows for g in got)
        elif k == "showadd":
            ok = all(len(g) == 1 and g[0][0] == "open" and g[0][1] == {"creditor": "b", "friend": "="} for g in got)
        else:
            ok = all(len(g) == 1 and g[0][0] == "dm" and g[0][1] == {"creditor": "b", "enemy": "="} for g in got)
        check(f"3 {name}, whichever device merges", ok, got)
    done(b, errors, "merge")


def dm(p):
    b, pg, errors = begin(p)
    ev = pg.evaluate
    seed = "async () => { __dm(); state.ties = state.ties.filter(t => !raw('brin').includes(t)); await __tie(N('brin'), 'Friend', N('n1'), 'Grew up on the same boat.'); hide('brin', { enemy: '=' }, 'Wants the reward.', { a: 'Enemy', b: '' }); settle(); Modal.close(); }"
    ev(seed)
    r = ev("""() => { const out = {}; App.openNpc('n1'); const rows = () => [...document.querySelectorAll('#modal .tie-row')].filter(e => /Brin/.test(e.innerText)).map(e => e.innerText.replace(/\\s+/g, ' ').trim());
      out.rows = rows(); const pic = TiesPicture.people(N('n1')).filter(p => p.key === 'npc:brin'); out.pic = pic.map(p => [p.chips.map(c => c[0]), p.own?.chips.map(c => c[0]), p.own?.line]); out.facts = Ties.facts().filter(f => [f.source.id, f.target.id].includes('brin') && [f.source.id, f.target.id].includes('n1')).map(f => f.role).sort();
      Ties.page('npc', 'n1'); out.page = rows(); Modal.close(); localStorage.setItem('codex-ties-view', 'picture'); App.openNpc('n1'); press("#modal [data-k='p-npc:brin']"); out.card = txt('#modal .tp-card')[0]; out.faces = document.querySelectorAll("#modal [data-k='p-npc:brin']").length; localStorage.setItem('codex-ties-view', 'list'); Modal.close(); return out; }""")
    line = "Brin Saltwind Friend Grew up on the same boat. DM only Enemy Wants the reward."
    check("4 one row a person, the hidden words under the others and marked", len(r["rows"]) == 1 and r["rows"][0].startswith("B " + line) and r["page"] == r["rows"], r)
    check("4 one face in the picture, saying both", r["pic"] == [[["Friend"], ["Enemy"], "Wants the reward."]] and r["faces"] == 1 and r["card"].startswith(line), r)
    check("4 the old lists count each word once", r["facts"] == ["enemy", "friend"], r["facts"])
    r = ev("""async () => { const out = {}; const state_ = () => [txt('#modal .tie-opt.is-on'), document.getElementById('tieLine').value, document.querySelector('#modal .tie-switch').getAttribute('aria-checked'), txt('#modal [data-k=twin]')[0] || '', txt('#modal .tie-dm small')[0]];
      App.openNpc('n1'); press('#modal .tie-row-main', [...document.querySelectorAll('#modal .tie-row-main')].findIndex(e => /Brin/.test(e.innerText))); out.open = state_(); const saved = JSON.stringify(state.ties);
      press('#modal [data-k=twin]'); out.over = state_(); press('#modal [data-k=twin]'); out.back = state_();
      press('#modal .tie-switch'); out.joined = state_(); press('#modal .tie-switch'); out.undone = state_();
      type('Another line.'); press('#modal [data-k=twin]'); out.busy = [txt('#modal .tie-err')[0], document.getElementById('tieLine').value]; out.untouched = JSON.stringify(state.ties) === saved; Modal.close(); return out; }""")
    op = [["Friend"], "Grew up on the same boat.", "false", "Only the DM sees Enemy ›", "Kept from players and the Ask box."]
    ov = [["Enemy"], "Wants the reward.", "true", "Players see Friend ›", "Kept from players and the Ask box."]
    check("4 a way across from each to the other", r["open"] == op and r["over"] == ov and r["back"] == op, r)
    check("4 the switch puts the two together to look at, and straight back is as it was", sorted(r["joined"][0]) == ["Enemy", "Friend"] and r["joined"][1:] == ["Grew up on the same boat. Wants the reward.", "true", "", "Put together with the DM’s own tie."] and r["undone"] == op, r)
    check("4 a change isn't dropped by crossing over, and nothing is saved until Save", r["busy"] == ["Save this one first, or cancel it.", "Another line."] and r["untouched"], r)
    r = ev("""async () => { const out = {}; Ties.edit('npc:n1', 'npc:brin'); Ties.secret(); await Ties.save(); out.hid = both('brin'); out.log = state.log[0].action; await Actions.undoLast(); await __wait(80); out.undo = both('brin');
      Ties.edit('npc:n1', 'npc:brin', true); Ties.secret(); await Ties.save(); out.shown = both('brin'); await Actions.undoLast(); await __wait(80);
      Ties.edit('npc:n1', 'npc:brin', true); await Ties.remove(); out.gone = both('brin'); await Actions.undoLast(); await __wait(80);
      raw('brin').find(t => t.secret).line = 'Wants the reward the Duke has put on her head, and has told him so.'; settle();
      Ties.edit('npc:n1', 'npc:brin'); Ties.secret(); await Ties.save(); out.long = [txt('#modal .tie-err')[0], document.getElementById('tieLine').value, txt('#tieCount')[0], both('brin').length]; type('Grew up together. Wants the Duke’s reward.'); await Ties.save(); out.short = both('brin'); Modal.close(); return out; }""")
    check("4 hidden: one tie, the DM's, with everything; one Undo and both are back", len(r["hid"]) == 1 and r["hid"][0][:5] == [True, True, {"friend": "=", "enemy": "="}, "Enemy", "Grew up on the same boat. Wants the reward."] and r["log"] == "Changed a tie only the DM sees" and [x[0] for x in r["undo"]] == [False, True], r)
    check("4 shown: one tie, everyone's, with everything", len(r["shown"]) == 1 and r["shown"][0][:3] == [False, False, {"friend": "=", "enemy": "="}], r["shown"])
    check("4 removing the DM's leaves the players'", len(r["gone"]) == 1 and r["gone"][0][:3] == [False, False, {"friend": "="}], r["gone"])
    check("4 a line too long for both waits to be shortened, whole", r["long"][0].startswith("Shorten the line first") and r["long"][1].endswith("told him so.") and r["long"][1].startswith("Grew up on the same boat.") and r["long"][3] == 2 and len(r["short"]) == 1 and r["short"][0][4] == "Grew up together. Wants the Duke’s reward.", r)
    ev(seed)
    r = ev("""async () => { const out = {}; __as(0); Ties.edit('npc:n1', 'npc:low'); Ties.toggle('friend'); type('Mine.'); const f = Ties.empty(N('n1'), N('low')); state.ties = [...state.ties, { ...f, tags: { rival: '=' }, line: 'Theirs.', day: 1, by: 'y', at: '', updatedAt: '' }];
      await Ties.save(); out.wait = [txt('#modal .tie-err')[0], txt('#modal .tie-opt.is-on').sort(), document.getElementById('tieLine').value, raw('low').length, raw('low')[0].line]; await Ties.save(); out.saved = raw('low').map(t => [t.tags, t.line]); Modal.close();
      __dm(); Ties.edit('npc:n1', 'npc:sib'); Ties.toggle('enemy'); Ties.secret(); await Ties.save(); out.fresh = both('sib').map(x => x.slice(0, 3)); Ties.edit('npc:n1', 'npc:sib'); out.opens = txt('#modal .tie-opt.is-on'); Ties.secret(); await Ties.save(); out.bare = both('sib').map(x => x.slice(0, 3)); Modal.close(); return out; }""")
    check("4 a tie made by someone else meanwhile isn't gone over: the two are put together first", r["wait"][0].startswith("They were given a tie a moment ago") and r["wait"][1:] == [["Friend", "Rival"], "Mine. Theirs.", 1, "Theirs."] and r["saved"] == [[{"friend": "=", "rival": "="}, "Mine. Theirs."]], r)
    check("4 a new hidden one, opened from the picker, and shown with nothing beside it", r["fresh"] == [[True, True, {"enemy": "="}]] and r["opens"] == ["Enemy"] and r["bare"] == [[False, False, {"enemy": "="}]], r)
    r = ev("""async () => { __dm(); state.ties = state.ties.filter(t => !raw('low').includes(t)); const me = P(0); await __tie(N('low'), '', me, '', 'Friendly'); const f = Ties.empty(N('low'), me); state.ties = [...state.ties, { ...f, id: f.id + '|dm', tags: {}, feel: { a: f.a.type === 'npc' ? 'Hostile' : '', b: f.b.type === 'npc' ? 'Hostile' : '' }, line: '', secret: true, day: 1, by: '', at: '', updatedAt: '' }]; settle();
      App.openNpc('low'); const out = [txt('#modal .tie-felt-one'), [...document.querySelectorAll('#modal .tie-felt-one')].map(e => e.getAttribute('onclick'))]; Modal.close(); return out; }""")
    check("4 a hidden feeling is marked in the feelings, and opens its own tie", len(r[0]) == 2 and "DM only" not in r[0][0] and "Friendly" in r[0][0] and "Hostile DM only" in r[0][1] and r[1][1].endswith(",true)") and not r[1][0].endswith(",true)"), r)
    done(b, errors, "dm")


def tidy(p):
    b, pg, errors = begin(p)
    r = pg.evaluate("""async () => { const out = {}; for (const who of ['player', 'dm']) { __dm(); state.ties = state.ties.filter(t => !raw('pell').includes(t)); hide('pell', { rival: '=' }, 'Works for the Watch.'); const m = state.npcs.find(x => x.id === 'n1');
        m.notes = 'Rival of Pell. Loves the sea.'; settle(); TidyNotes.forget(); if (who === 'player') __as(0); TidyNotes.open('npc', 'n1'); const u = TidyNotes.plan(TidyNotes.read(N('n1'))).units.map(x => x.state); const head = txt('#modal .tn-card h4')[1]; await TidyNotes.move(); await __wait(60);
        out[who] = [u, head, both('pell').map(x => x.slice(0, 5)), m.notes]; await Actions.undoLast(); await __wait(60); out[who].push(both('pell').map(x => x.slice(0, 5)), state.npcs.find(x => x.id === 'n1').notes); Modal.close(); }
      __dm(); TidyNotes.open('npc', 'n1'); press('#modal .tn-row'); press('#modal .tie-switch'); out.word = document.getElementById('tieLine').value; await Ties.save(); await TidyNotes.move(); await __wait(60); out.hidden = both('pell').map(x => x.slice(0, 5)); Modal.close(); return out; }""")
    hid = [True, True, {"rival": "="}, "", "Works for the Watch."]
    for who in ("player", "dm"):
        check(f"5 a sentence only a hidden tie says is still there to move ({who})", r[who] == [["add", "plain"], "Becomes a tie", [[False, False, {"rival": "="}, "", ""], hid], "Loves the sea.", [hid], "Rival of Pell. Loves the sea."], r[who])
    check("5 the DM can send it to their own tie instead, on its sheet", r["word"] == "Works for the Watch." and r["hidden"] == [hid], r)
    done(b, errors, "tidy")


def look(width):
    def run(p):
        b, pg, errors = begin(p, width, 900 if width > 1000 else 844)
        ev = pg.evaluate
        shot = lambda name: SHOTS and pg.screenshot(path=os.path.join(SHOTS, f"v4807-{width}-{name}.png"))
        ev("""() => { __dm(); dmTag(); hide('brin', { enemy: '=', 't-puppet--puppeteer': 'a' }, 'Wants the reward the Duke has put on her, and means to have it.', { a: 'Enemy', b: '' }); hide('pell', { creditor: 'b' }, 'Pays her to look away.'); hide('kit', { rival: '=' }, ''); settle(); }""")
        views = {"list": "() => { localStorage.setItem('codex-ties-view', 'list'); Modal.close(); App.openNpc('n1'); document.querySelector('#modal .tie-block').scrollIntoView({ block: 'start' }); }",
                 "picture": "() => { localStorage.setItem('codex-ties-view', 'picture'); Modal.close(); App.openNpc('n1'); const f = document.querySelector(\"#modal .is-narrow [data-k='p-npc:brin']\"); f?.click(); (document.querySelector('#modal .tp-card') || document.querySelector('#modal .tie-block')).scrollIntoView({ block: 'end' }); }",
                 "page": "() => { Modal.close(); Ties.page('npc', 'n1'); }",
                 "sheet": "() => { Modal.close(); Ties.edit('npc:n1', 'npc:kit'); }",
                 "across": "() => { Modal.close(); Ties.edit('npc:n1', 'npc:brin'); }",
                 "joined": "() => { document.querySelector('#modal .tie-switch').click(); document.querySelector('#modal .tie-switch').scrollIntoView({ block: 'center' }); }"}
        measure = LAYOUT.replace("#modal .tie-sheet", "#modal :is(.tie-sheet, .tie-page, .tie-block)")
        for name, go in views.items():
            ev(go)
            pg.wait_for_timeout(150)
            r = ev(measure)
            wide = ev("() => document.getElementById('modal').scrollWidth > document.getElementById('modal').clientWidth + 1")
            check(f"6 {width}px, {name}: nothing cut, pale, small or too heavy", not any(r.values()) and not wide, [r, wide])
            shot(name)
        r = ev("""() => { Modal.close(); Ties.edit('npc:n1', 'npc:brin'); const h = document.querySelector('#modal [data-k=twin]').getBoundingClientRect(), n = document.querySelector('#modal [data-k=feel-a]').getBoundingClientRect(); return [h.height, n.height, h.left, n.left, h.width, n.width]; }""")
        check(f"6 {width}px: the way across is a row like the ones under it", abs(r[0] - r[1]) < (8 if width < 390 else 1) and abs(r[2] - r[3]) < 1 and abs(r[4] - r[5]) < 1, r)
        done(b, errors, str(width))
    return run


PARTS = {"model": model, "blind": blind, "merge": merge, "dm": dm, "tidy": tidy, "360": look(360), "390": look(390), "1280": look(1280)}
with sync_playwright() as play:
    for part in sys.argv[1:] or PARTS:
        PARTS[part](play)
print(f"{fails} FAIL")
sys.exit(1 if fails else 0)
