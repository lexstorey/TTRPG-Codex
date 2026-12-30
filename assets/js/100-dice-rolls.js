/*
  100-dice-rolls.js — v44.5  Nat 1s and nat 20s, by who rolled them

  Alex: "when you count a nat 1, it asks you to pick who rolled it, so we can
  see who gets the most nat 1/20s." A session keeps its party totals (`ones`,
  `twenties`, which the chart reads) and adds `byPlayer`, roster id →
  {ones, twenties}. Whatever the totals hold beyond byPlayer is "not split by
  player" — every session logged before v44.5 is that, untouched.

  The backlog: `state.diceBacklog`, roster id → {ones, twenties}, the counts
  a person had before sessions were split. They add to that person's total.

  Forms.session (09), Actions.saveSession (10) and Render.admin (07) call in
  here; 70 still owns drafts and validation of the session form, so the
  totals stay in #sessOnes / #sessTwenties (read-only now, summed live).
*/
const DiceRolls = (() => {
  'use strict';
  const esc = v => Utils.esc(String(v ?? ''));
  const n = v => Math.max(0, Utils.int(v) || 0);
  const KINDS = [['ones', '1', 'Nat 1s'], ['twenties', '20', 'Nat 20s']];

  // The active crew, then anyone no longer active who still has a count.
  function people(ids = []) {
    const keep = new Set(ids.map(String));
    const all = App.rosterEntries();
    const list = all.filter(r => App.rosterIsActive(r) || keep.has(String(r.id)));
    return list.sort((a, b) => (a.role === 'dm') - (b.role === 'dm'))
      .map(r => ({ id: String(r.id), label: App.displayName(r.name) || r.name || 'Unknown', src: App.rosterPrimarySrc(r) }));
  }
  const face = p => p.src
    ? `<span class="coin-face" aria-hidden="true" style="background-image:url(&quot;${esc(Utils.safeImageUrl(p.src))}&quot;)"></span>`
    : `<span class="coin-face coin-face-empty" aria-hidden="true">${esc((p.label || '?').slice(0, 1).toUpperCase())}</span>`;
  const split = s => {
    const by = s && s.byPlayer && typeof s.byPlayer === 'object' ? s.byPlayer : {};
    const sum = k => Object.values(by).reduce((t, v) => t + n(v?.[k]), 0);
    return { by, rest: { ones: Math.max(0, n(s?.ones) - sum('ones')), twenties: Math.max(0, n(s?.twenties) - sum('twenties')) } };
  };

  // Everyone's totals across every session, plus their backlog.
  function tally() {
    const per = {}, rest = { ones: 0, twenties: 0 };
    const add = (id, v) => { const t = per[id] || (per[id] = { ones: 0, twenties: 0 }); t.ones += n(v?.ones); t.twenties += n(v?.twenties); };
    (state.sessions || []).forEach(s => {
      const { by, rest: r } = split(s);
      Object.entries(by).forEach(([id, v]) => add(String(id), v));
      rest.ones += r.ones; rest.twenties += r.twenties;
    });
    Object.entries(state.diceBacklog || {}).forEach(([id, v]) => add(String(id), v));
    const rows = people(Object.keys(per)).map(p => ({ ...p, ones: per[p.id]?.ones || 0, twenties: per[p.id]?.twenties || 0 }));
    return { rows, rest };
  }

  // ---- Admin: who rolled them --------------------------------------------
  function board() {
    const { rows, rest } = tally();
    if (!rows.length) return '';
    const top = k => Math.max(0, ...rows.map(r => r[k]));
    const tops = { ones: top('ones'), twenties: top('twenties') };
    const cell = (r, k, label) => {
      const lead = tops[k] > 0 && r[k] === tops[k];
      return `<span class="dice-person-n dice-n-${k}${lead ? ' is-top' : ''}"${lead ? ` title="Most ${label.toLowerCase()}"` : ''}>${r[k]}${lead ? '<span class="sr-only"> (most)</span>' : ''}</span>`;
    };
    // v44.12: a person opens the sessions their counts came from.
    const line = r => `<div class="dice-person" role="row"><span role="cell"><button type="button" class="dice-person-who dice-person-open" onclick="DiceRolls.openPerson('${esc(r.id)}')" aria-label="${esc(r.label)}: which sessions">${face(r)}<span class="dice-person-name">${esc(r.label)}</span></button></span>`
      + `<span role="cell">${cell(r, 'ones', 'Nat 1s')}</span><span role="cell">${cell(r, 'twenties', 'Nat 20s')}</span></div>`;
    const restRow = rest.ones || rest.twenties
      ? `<div class="dice-person is-rest" role="row"><span class="dice-person-who" role="cell"><span class="dice-person-name">Not split by player</span></span><span role="cell"><span class="dice-person-n">${rest.ones}</span></span><span role="cell"><span class="dice-person-n">${rest.twenties}</span></span></div>` : '';
    return `<div class="dice-people" role="table" aria-label="Nat 1s and nat 20s by player">
      <div class="dice-person dice-people-head" role="row"><span role="columnheader">Who rolled them</span><span role="columnheader"><i class="dice-dot dice-dot-1"></i>1s</span><span role="columnheader"><i class="dice-dot dice-dot-20"></i>20s</span></div>
      ${rows.map(line).join('')}${restRow}
    </div>
    <div class="dice-people-foot"><button type="button" class="button small secondary dice-backlog-btn" onclick="DiceRolls.openBacklog()">Earlier totals</button><span class="mobile-note">Counts from before sessions were split by player.</span></div>`;
  }

  // ---- one person's sessions (v44.12) ------------------------------------
  // Every session with a count split to them, newest first, and their earlier
  // totals. A row opens that session's form, which can edit or delete it.
  const when = d => { const t = Date.parse(d || ''); return Number.isFinite(t) ? new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'; };
  function personSessions(id) {
    return (state.sessions || [])
      .map(s => ({ s, v: split(s).by[id] }))
      .filter(x => x.v && (n(x.v.ones) || n(x.v.twenties)))
      .sort((a, b) => (Utils.n(b.s.number) - Utils.n(a.s.number)) || String(b.s.date || '').localeCompare(String(a.s.date || '')));
  }
  function openPerson(id) {
    const p = people([id]).find(x => x.id === String(id));
    if (!p) return;
    const list = personSessions(String(id));
    const back = (state.diceBacklog || {})[id];
    const counts = v => `<span class="dice-person-n dice-n-ones">${n(v?.ones)}</span><span class="dice-person-n dice-n-twenties">${n(v?.twenties)}</span>`;
    const rows = list.map(({ s, v }) => `<button type="button" class="dice-person dice-sess-row" onclick="Modal.close(); Forms.session('${esc(s.id)}')">`
      + `<span class="dice-sess-what"><span class="dice-person-name">Session ${esc(s.number)}</span><span class="dice-sess-date">${esc(when(s.date))}</span></span>${counts(v)}</button>`).join('');
    const backRow = back && (n(back.ones) || n(back.twenties))
      ? `<button type="button" class="dice-person dice-sess-row" onclick="Modal.close(); DiceRolls.openBacklog()"><span class="dice-sess-what"><span class="dice-person-name">Earlier totals</span><span class="dice-sess-date">From before sessions were split</span></span>${counts(back)}</button>` : '';
    Modal.open(p.label, `<div class="dice-person-sessions">
      ${rows || backRow ? `<div class="dice-people" role="list"><div class="dice-person dice-people-head"><span>Session</span><span><i class="dice-dot dice-dot-1"></i>1s</span><span><i class="dice-dot dice-dot-20"></i>20s</span></div>${rows}${backRow}</div>
      <p class="field-hint">Tap a session to change its counts or delete it.</p>`
      : '<p class="field-hint">No nat 1s or nat 20s counted for them yet.</p>'}
    </div>`);
  }

  // ---- the counters --------------------------------------------------------
  const stepper = (id, value, label) => `<span class="dice-step">
      <button type="button" class="dice-step-btn" aria-label="One fewer: ${esc(label)}" onclick="DiceRolls.step('${id}',-1)">−</button>
      <input id="${id}" class="dice-step-input" type="number" inputmode="numeric" min="0" value="${n(value)}" aria-label="${esc(label)}" oninput="DiceRolls.sum()">
      <button type="button" class="dice-step-btn" aria-label="One more: ${esc(label)}" onclick="DiceRolls.step('${id}',1)">+</button></span>`;
  const grid = (list, valueOf, restValue) => `<div class="dice-grid" role="group" aria-label="Who rolled them">
      <div class="dice-grid-row dice-grid-head" aria-hidden="true"><span></span><span><i class="dice-dot dice-dot-1"></i>Nat 1s</span><span><i class="dice-dot dice-dot-20"></i>Nat 20s</span></div>
      ${list.map(p => `<div class="dice-grid-row" data-person="${esc(p.id)}"><span class="dice-person-who"><span class="dice-person-name">${esc(p.label)}</span></span>`
        + KINDS.map(([k, f, l]) => stepper(`dr${f}-${p.id}`, valueOf(p.id, k), `${l}, ${p.label}`)).join('') + '</div>').join('')}
      ${restValue ? `<div class="dice-grid-row is-rest" data-person=""><span class="dice-person-who"><span class="dice-person-name">Not split by player</span></span>`
        + KINDS.map(([k, f, l]) => stepper(`dr${f}-none`, restValue[k], `${l}, not split by player`)).join('') + '</div>' : ''}
    </div>`;

  // Forms.session's counters. An old session opens with its totals under
  // "Not split by player"; the row is always there, for a roll nobody saw.
  function sessionGrid(sess) {
    const { by, rest } = split(sess || {});
    return grid(people(Object.keys(by)), (id, k) => by[id]?.[k], rest);
  }
  function step(id, d) {
    const input = document.getElementById(id);
    if (!input) return;
    input.value = String(Math.max(0, n(input.value) + d));
    App.haptic?.('tick');
    sum();
  }
  // Keep the session's read-only totals in step with the counters.
  function sum() {
    KINDS.forEach(([, f]) => {
      const total = [...document.querySelectorAll(`.dice-grid input[id^="dr${f}-"]`)].reduce((t, el) => t + n(el.value), 0);
      const out = document.getElementById(f === '1' ? 'sessOnes' : 'sessTwenties');
      if (out && document.querySelector('.dice-grid')) out.value = String(total);
    });
  }
  // Read the counters: byPlayer (zeros left out) and the totals.
  function readSession() {
    if (!document.querySelector('.dice-grid')) return null;
    const byPlayer = {}, totals = { ones: 0, twenties: 0 };
    document.querySelectorAll('.dice-grid-row[data-person]').forEach(row => {
      const id = row.dataset.person;
      const v = Object.fromEntries(KINDS.map(([k, f]) => [k, n(document.getElementById(`dr${f}-${id || 'none'}`)?.value)]));
      totals.ones += v.ones; totals.twenties += v.twenties;
      if (id && (v.ones || v.twenties)) byPlayer[id] = v;
    });
    return { byPlayer, ...totals };
  }

  // ---- which game it was (v48.26) ------------------------------------------
  // The number to offer for a game on `date`: the last logged game before it,
  // plus a game for every date planned in between that nobody logged. One more
  // than the highest number (what this used to be) went wrong for good after
  // the first night no one logged.
  const day = iso => { const t = new Date(iso); return Number.isNaN(t.getTime()) ? '' : [t.getFullYear(), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')].join('-'); };
  function nextNumber(date) {
    const all = state.sessions || [];
    const last = all.filter(s => date && s.date && s.date < date && n(s.number))
      .sort((a, b) => b.date.localeCompare(a.date) || n(b.number) - n(a.number))[0];
    if (!last) return Math.max(0, ...all.map(s => n(s.number))) + 1;
    const missed = new Set((state.gameDates || []).map(d => day(d.iso)).filter(d => d > last.date && d < date));
    return n(last.number) + missed.size + 1;
  }
  // A new game's number follows its date until someone types their own.
  function renumber(date) {
    const input = document.getElementById('sessNumber');
    if (!input || input.dataset.offered !== input.value) return;
    input.value = input.dataset.offered = String(nextNumber(date));
  }

  // ---- earlier totals ------------------------------------------------------
  function openBacklog() {
    const back = state.diceBacklog || {};
    Modal.open('Earlier totals', `<div class="dice-backlog">
      <p class="field-hint">Each person's nat 1s and nat 20s from before sessions were split by player, if you kept count. They add to that person's total.</p>
      ${grid(people(Object.keys(back)), (id, k) => back[id]?.[k], null)}
    </div><div class="form-actions"><button type="button" class="button primary" onclick="DiceRolls.saveBacklog()">Save</button></div>`);
  }
  async function saveBacklog() {
    const read = readSession();
    if (!read) return;
    state.diceBacklog = read.byPlayer;
    Modal.close();
    await Actions.commit('Saved earlier dice totals', { people: Object.keys(read.byPlayer).length });
  }

  return { people, tally, board, sessionGrid, step, sum, readSession, nextNumber, renumber, openBacklog, saveBacklog, personSessions, openPerson };
})();
