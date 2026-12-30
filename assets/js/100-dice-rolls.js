/*
  100-dice-rolls.js — v44.5, rebuilt in v49.1  Nat 1s and nat 20s: the sums

  Alex: "when you count a nat 1, it asks you to pick who rolled it, so we can
  see who gets the most nat 1/20s." A game (`state.sessions`) keeps its totals
  (`ones`, `twenties`) and `byPlayer`, roster id → {ones, twenties}. Whatever
  the totals hold beyond byPlayer is "nobody saw who"; for the games logged
  before v44.5 that is all of it. `state.diceBacklog`, roster id → counts, is
  what a person had before the ledger, and adds to their total.

  Nothing here draws. 144 (DiceCount) is the counting page, one person's page
  and the ledger on Table (120).

  Taps (v49.1). A roll is counted by tapping, on more than one phone at once,
  so a count is never written as a number: each tap is a line on the game,
  `taps: [{id, at, w, k, n}]` (when in seconds, who or '' for nobody, 'ones' or
  'twenties', how many), and the counts move by it. Two copies of a game merge
  by adding the taps the other hasn't got (`mergeCounts`, called for every
  Store.mergeStates by 144), so nobody's tap replaces another's, and one that
  was already saved is never added twice. Taps older than KEEP are dropped.
*/
const DiceRolls = (() => {
  'use strict';
  const n = v => Math.max(0, Utils.int(v) || 0);
  const KINDS = ['twenties', 'ones'];
  const DAY = 86400, KEEP = 30 * DAY, LATE = 28 * DAY;
  const now = () => Math.floor(Date.now() / 1000);

  // The people at the table, then anyone who has left and still has a count.
  function people(ids = []) {
    const keep = new Set(ids.map(String));
    return App.rosterEntries().filter(r => App.rosterIsActive(r) || keep.has(String(r.id)))
      .sort((a, b) => (a.role === 'dm') - (b.role === 'dm'))
      .map(r => ({ id: String(r.id), label: r.name || 'Unknown', r }));
  }
  const split = s => {
    const by = s && s.byPlayer && typeof s.byPlayer === 'object' ? s.byPlayer : {};
    const sum = k => Object.values(by).reduce((t, v) => t + n(v?.[k]), 0);
    return { by, rest: { ones: Math.max(0, n(s?.ones) - sum('ones')), twenties: Math.max(0, n(s?.twenties) - sum('twenties')) } };
  };

  // A game started by a tap that was then taken back. It isn't a game yet.
  const empty = s => String(s?.id || '').startsWith('game-') && !n(s.ones) && !n(s.twenties);
  const games = () => (state.sessions || []).filter(s => !empty(s))
    .sort((a, b) => (Utils.n(a.number) - Utils.n(b.number)) || String(a.date || '').localeCompare(String(b.date || '')));

  // Everyone's totals across every game, plus what they had before the ledger.
  // `unsplit` is how many games never said who rolled what.
  function tally(without = '') {
    const per = {}, rest = { ones: 0, twenties: 0 };
    let unsplit = 0;
    const add = (id, v) => { const t = per[id] || (per[id] = { ones: 0, twenties: 0 }); t.ones += n(v?.ones); t.twenties += n(v?.twenties); };
    games().filter(s => !without || String(s.id) !== without).forEach(s => {
      const { by, rest: r } = split(s);
      Object.entries(by).forEach(([id, v]) => add(String(id), v));
      rest.ones += r.ones; rest.twenties += r.twenties;
      if (!Object.keys(by).length && (r.ones || r.twenties)) unsplit++;
    });
    Object.entries(state.diceBacklog || {}).forEach(([id, v]) => add(String(id), v));
    const rows = people(Object.keys(per)).map(p => ({ ...p, ones: per[p.id]?.ones || 0, twenties: per[p.id]?.twenties || 0 }));
    return { rows, rest, unsplit };
  }
  const totals = () => games().reduce((t, s) => ({ ones: t.ones + n(s.ones), twenties: t.twenties + n(s.twenties) }), { ones: 0, twenties: 0 });

  // Every game with a count of theirs, newest first.
  function personSessions(id) {
    return games().map(s => ({ s, v: split(s).by[id] }))
      .filter(x => x.v && (n(x.v.ones) || n(x.v.twenties)))
      .sort((a, b) => (Utils.n(b.s.number) - Utils.n(a.s.number)) || String(b.s.date || '').localeCompare(String(a.s.date || '')));
  }

  // ---- which game it is ----------------------------------------------------
  const day = when => { const t = new Date(when); return Number.isNaN(t.getTime()) ? '' : [t.getFullYear(), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')].join('-'); };
  // The evening we're in: past midnight is still last night's game.
  const tonight = () => { const t = new Date(); if (t.getHours() < 6) t.setDate(t.getDate() - 1); return day(t); };
  const planned = () => (state.gameDates || []).map(d => day(d?.iso)).filter(Boolean);
  // The number for a game on `date` (v48.26): the last logged game before it,
  // plus a game for every date planned in between that nobody logged. One more
  // than the highest number went wrong for good after the first night no one logged.
  function nextNumber(date) {
    const all = games();
    const last = all.filter(s => date && s.date && s.date < date && n(s.number))
      .sort((a, b) => b.date.localeCompare(a.date) || n(b.number) - n(a.number))[0];
    if (!last) return Math.max(0, ...all.map(s => n(s.number))) + 1;
    return n(last.number) + new Set(planned().filter(d => d > last.date && d < date)).size + 1;
  }
  const onDate = date => (state.sessions || []).find(s => date && s.date === date) || null;
  // Every device names a new game after its date, so two that start it at the
  // same moment have started the same one. Never the name of one that was deleted,
  // or a device that was away would take the new one for the old (101).
  function fresh(date) {
    const gone = StateRecovery.goneIds(state.log), taken = id => gone.has(id) || (state.sessions || []).some(s => String(s.id) === id);
    let id = `game-${date}`;
    for (let i = 2; taken(id); i++) id = `game-${date}-${i}`;
    return { id, number: nextNumber(date), date };
  }
  // The game the ledger offers to count: tonight's, or the last one planned if
  // nobody has counted it and it was within the week.
  function offer() {
    const date = tonight(), has = onDate(date);
    const as = (s, last) => ({ id: String(s.id), number: s.number, date: s.date, last: !!last });
    if (has) return as(has);
    const dates = planned();
    if (!dates.includes(date)) {
      const missed = dates.filter(d => d < date).sort().pop();
      if (missed && !onDate(missed) && Date.parse(date) - Date.parse(missed) <= 7 * DAY * 1000) return as(fresh(missed), true);
    }
    return as(fresh(date));
  }

  // ---- the taps ------------------------------------------------------------
  const tap = (who, kind, by) => ({ id: Math.random().toString(36).slice(2, 10), at: now(), w: String(who || ''), k: kind, n: by });
  // Move a game's counts by one tap. Never below nothing.
  function count(row, t) {
    const { by, rest } = split(row);
    if (!KINDS.includes(t.k)) return;
    if (t.w) {
      const v = { ones: n(by[t.w]?.ones), twenties: n(by[t.w]?.twenties) };
      v[t.k] = Math.max(0, v[t.k] + Utils.int(t.n));
      row.byPlayer = { ...by, [t.w]: v };
      if (!v.ones && !v.twenties) delete row.byPlayer[t.w];
    } else rest[t.k] = Math.max(0, rest[t.k] + Utils.int(t.n));
    const sum = k => Object.values(row.byPlayer || {}).reduce((s, v) => s + n(v?.[k]), 0);
    KINDS.forEach(k => { row[k] = sum(k) + rest[k]; });
  }
  const taps = row => (Array.isArray(row?.taps) ? row.taps : []);
  // Put a tap on a game (made if it isn't there). Twice is once.
  function put(game, t) {
    if (!Array.isArray(state.sessions)) state.sessions = [];
    let row = state.sessions.find(s => String(s.id) === String(game.id));
    if (!row) { row = { id: game.id, number: n(game.number), date: game.date || '', ones: 0, twenties: 0, byPlayer: {} }; state.sessions.push(row); }
    if (taps(row).some(x => x.id === t.id)) return row;
    row.taps = [...taps(row), t];
    count(row, t);
    row.updatedAt = new Date().toISOString();
    return row;
  }
  // `row` is what the merge made of a game both sides have; its counts are the
  // other side's, plus the taps from here it hasn't got. `base` is the last copy
  // both had, {} if that had no such game, or null when this device lost track:
  // then only recent taps are added, because an older one may have been saved and
  // since dropped from the list.
  function mergeCounts(row, base, local, remote) {
    const seen = new Set([...taps(remote), ...taps(base)].map(t => t.id));
    const mine = taps(local).filter(t => t?.id && !seen.has(t.id) && (base || now() - t.at < LATE));
    const out = { ...row, ones: n(remote.ones), twenties: n(remote.twenties) };
    if (remote.byPlayer) out.byPlayer = Utils.clone(remote.byPlayer); else delete out.byPlayer;
    out.taps = Utils.clone([...taps(remote), ...mine]);
    if (!out.taps.length) delete out.taps;
    mine.forEach(t => count(out, t));
    return out;
  }
  // Old taps are in everyone's counts by now, and a game nobody rolled in is no game.
  function tidy() {
    const old = now() - KEEP;
    state.sessions = (state.sessions || []).filter(s => !(empty(s) && Date.parse(s.updatedAt || 0) / 1000 < old));
    state.sessions.forEach(s => { if (!s.taps) return; s.taps = taps(s).filter(t => t.at > old); if (!s.taps.length) delete s.taps; });
  }

  return { people, split, empty, games, tally, totals, personSessions, tonight, nextNumber, onDate, fresh, offer, tap, put, mergeCounts, tidy };
})();
