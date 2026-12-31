/* v49.7 — whose turn it is to write the log (Table › Logs).

   Dave's list, 2026-12-31: every player in a stack with their log count after
   the name; the top one's log marked done (count up one, down to the bottom),
   anybody dragged to another spot, a count set by hand. Alex: anybody at the
   table can do all of it, not just the DM.
   Alex: before each log, whoever hasn't written one this round rolls off, with
   real dice at the table. The page only tells everybody it's time, and somebody
   taps who writes (or who volunteered). The last one left has to. Nobody
   types a roll in, and the app never makes one up.
   Drawn as hanging planks with chalk tallies (design/logs, board C).
   v50.1, Alex: it wasn't clear what comes after whoever is up. The stack is in
   the order it will happen, with a small sign where each part starts: the
   writer, who rolls off after them, and who sits out until the new round.
   Dragged past that last sign, somebody sits out, or is back in.

   state.logTurns = {
     orderIds: [roster id…]   the stack, top first
     doneIds:  [roster id…]   who has had their turn this round
     nextId:   roster id      who is writing the next one; '' is time to roll off
     counts:   { roster id: logs written }
   }
   One record, never a list that grows. stack() is the only reader: a player
   who joins goes to the bottom, one who leaves the table drops out and keeps
   their count. Dragging is 44's Reorder, bound once to the screen. */
const LogTurns = (() => {
  const esc = v => Utils.esc(String(v ?? ''));
  const plural = n => `${n} log${n === 1 ? '' : 's'}`;
  let editing = '';

  const data = () => {
    const list = v => Array.isArray(v) ? v.map(String) : [], map = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    const d = map(state.logTurns);
    return { orderIds: list(d.orderIds), doneIds: list(d.doneIds), counts: map(d.counts), nextId: d.nextId ? String(d.nextId) : '' };
  };
  const count = v => Math.max(0, Math.min(9999, Utils.int(v) || 0));
  const nameOf = r => r.name || 'Someone';

  function stack() {
    const d = data(), players = App.activeRoster().filter(r => r && r.role !== 'dm');
    const at = new Map(d.orderIds.map((id, i) => [id, i])), done = new Set(d.doneIds);
    const list = players.map((r, i) => ({ r, id: String(r.id), i: at.has(String(r.id)) ? at.get(String(r.id)) : d.orderIds.length + i }))
      .sort((a, b) => a.i - b.i)
      .map(x => ({ id: x.id, r: x.r, name: nameOf(x.r), logs: count(d.counts[x.id]), done: done.has(x.id) }));
    if (isOver(list)) return list;
    const up = writer(list), part = x => x === up ? 0 : x.done ? 2 : 1;
    return list.sort((a, b) => part(a) - part(b));   // each part keeps its own order
  }
  const isOver = list => list.length > 0 && list.every(x => x.done);
  // Who still has to write one this round: everybody, once the last round is finished.
  const left = list => isOver(list) ? list : list.filter(x => !x.done);
  // Whoever was picked; or the last one left, who has no say in it; or nobody, and it's time to roll off.
  const writer = list => list.find(x => x.id === data().nextId) || (left(list).length === 1 ? left(list)[0] : null);

  // Everybody keeps the place they had: ids of people no longer at the table stay at the end.
  async function save(change, label, toast) {
    const list = stack(), old = data();
    const next = { orderIds: list.map(x => x.id), doneIds: old.doneIds.slice(), nextId: old.nextId, counts: { ...old.counts } };
    change(next, list);
    next.orderIds.push(...old.orderIds.filter(id => !next.orderIds.includes(id)));
    state.logTurns = next;
    const saved = Actions.commit(label);
    if (toast) App.toast(toast(stack()), { kind: 'saved' });
    return saved;
  }

  // --- what anybody can do -------------------------------------------------------
  const toTop = (next, list, id) => {
    if (isOver(list)) next.doneIds = [];   // the first one picked starts the new round
    next.orderIds = [id, ...next.orderIds.filter(x => x !== id)];
    next.nextId = id;
  };
  function pick(id) {
    const x = stack().find(p => p.id === String(id));
    if (!x) return;
    glide(() => save((next, list) => toTop(next, list, x.id), `${x.name} writes the next log`, () => `${x.name} writes the next log.`));
  }
  function mark() {
    const list = stack(), who = writer(list);
    if (!who) return;
    const after = (isOver(list) ? list : left(list)).filter(x => x.id !== who.id).length;
    glide(() => save(next => {
      if (isOver(list)) next.doneIds = [];
      next.counts[who.id] = who.logs + 1;
      next.doneIds = [...next.doneIds.filter(id => id !== who.id), who.id];
      next.orderIds = [...next.orderIds.filter(id => id !== who.id), who.id];
      next.nextId = '';
    }, `Marked ${who.name}’s log done${after === 1 || list.length < 2 ? '' : ', time for a roll-off'}`, now => {
      const last = writer(now);
      return `${who.name}’s log is done. ${last ? (last.id === who.id ? '' : `${last.name} is the last one left, so ${last.name} is up next.`) : 'Time for a roll-off.'}`.trim();
    }));
  }
  // Dragged to the top is picked; dragging the writer down leaves it to whoever is now on top. Anywhere else,
  // whoever they land on says which part they're in: still to go this round, or sitting out until the new one.
  function move(ids, from, to) {
    if (from === to || !ids[from]) return;
    const list = stack(), who = list.find(x => x.id === ids[from]), had = writer(list);
    if (!who) return;
    const order = ids.slice();
    order.splice(Math.max(0, Math.min(order.length - 1, to)), 0, order.splice(from, 1)[0]);
    const live = order.filter(id => list.some(x => x.id === id)), top = live[0];
    const onto = list.find(x => x.id === ids[to]), sits = isOver(list) || !onto || top === who.id || (who === had && !onto.done) ? who.done : onto.done;
    save(next => {
      next.doneIds = next.doneIds.filter(id => id !== who.id).concat(sits ? who.id : []);
      next.orderIds = [...live, ...next.orderIds.filter(id => !live.includes(id))];
      if (top === who.id || (had && had.id === who.id)) toTop(next, list, top);
    }, sits === who.done ? `Moved ${who.name} in the log order` : sits ? `${who.name} sits out until the new log round` : `${who.name} is back in this log round`,
    now => top === who.id ? `${who.name} writes the next log.` : sits !== who.done ? `${who.name} ${sits ? 'sits out until the new round' : 'is back in this round'}.` : `${who.name} is ${place(now.findIndex(x => x.id === who.id), now.length)}.`);
  }
  const place = (i, n) => i === n - 1 ? 'at the bottom' : `number ${i + 1}`;

  function edit(id) {
    const x = stack().find(p => p.id === String(id));
    if (!x) return;
    editing = x.id;
    Modal.open('Log count', `<div class="sh-sheet"><div class="sh-sheet-head"><h3>${esc(x.name)}’s logs</h3></div>
      <div class="lt-step"><button type="button" aria-label="One fewer" onclick="LogTurns.step(-1)">−</button>
        <input id="ltCount" inputmode="numeric" autocomplete="off" maxlength="4" aria-label="Logs ${esc(x.name)} has written" value="${x.logs}" onkeydown="if (event.key === 'Enter') { event.preventDefault(); LogTurns.saveCount(); }">
        <button type="button" aria-label="One more" onclick="LogTurns.step(1)">+</button></div>
      <button type="button" class="sh-save" onclick="LogTurns.saveCount()">Save</button></div>`);
  }
  function step(by) { const f = document.getElementById('ltCount'); if (f) f.value = count(count(f.value) + by); }
  function saveCount() {
    const f = document.getElementById('ltCount'), x = stack().find(p => p.id === editing);
    if (!f || !x) return;
    const n = count(String(f.value).trim());
    Modal.close();
    if (n === x.logs) return;
    return save(next => { next.counts[x.id] = n; }, `Set ${x.name}’s log count to ${n}`, () => `${x.name} has ${plural(n)}.`);
  }

  // --- the page ------------------------------------------------------------------
  // Beside the heading on a phone; in the page header on a desktop.
  const headline = (list = stack()) => !list.length ? '' : isOver(list) ? 'New round' : `${left(list).length} to go this round`;
  // Chalk on wood: four strokes and a bar across, a little uneven like a hand's. Past sixty the number says it alone.
  function tally(n) {
    if (!n || n > 60) return '';
    let d = '', x = 2;
    for (let i = 0; i < n; i++) {
      const w = i * 7 % 3 - 1;
      if (i % 5 < 4) { d += `M${x} ${3 + w}L${x + w} ${17 - w}`; x += 5; } else { d += `M${x - 22} 14L${x} 6`; x += 8; }
    }
    return `<svg width="${x}" height="20" viewBox="0 0 ${x} 20" preserveAspectRatio="xMinYMid meet" aria-hidden="true"><path d="${d}"></path></svg>`;
  }
  function html() {
    const list = stack(), over = isOver(list), up = writer(list), still = left(list);
    if (!list.length) return '<div class="tb-list"><div class="tb-empty">No players at the table yet.</div></div>';
    const row = x => {
      const next = x === up, gone = x.done && !over && !next, tag = next ? 'Up next' : gone ? 'Done' : '';
      const who = `<span class="lt-name"><b>${esc(x.name)}</b><span class="lt-count">(${x.logs})</span>${tag ? `<span class="lt-tag">${tag}</span>` : ''}</span>${tally(x.logs)}`;
      return `<li class="lt-row" data-id="${esc(x.id)}"><div class="lt-plank${next ? ' is-next' : gone ? ' is-done' : ''}">${TableScreens.face(x.r, x.name, 40)}
        <button type="button" class="lt-who" aria-label="${esc(x.name)}: ${plural(x.logs)}${tag ? `, ${tag.toLowerCase()}` : ''}. Change the count" onclick="LogTurns.edit('${esc(x.id)}')">${who}</button>
        ${!up && still.includes(x) ? `<button type="button" class="lt-pick" aria-label="${esc(x.name)} writes the next log" onclick="LogTurns.pick('${esc(x.id)}')">Up next</button>` : ''}
        ${list.length > 1 ? Reorder.grip(x.name) : ''}</div></li>`;
    };
    // Each sign is about the people under it. ("Then a new round" over Alana read as if she'd go first.)
    const after = still.filter(x => x !== up), n = after.length, out = over ? null : list.find(x => x.done && x !== up);
    const sign = x => up && x === after[0] ? (n === 1 ? 'Then the last one left, no roll-off' : `Then a roll-off between these ${['two', 'three', 'four', 'five', 'six'][n - 2] || n}`) : x === out ? 'Sitting out until the new round' : '';
    const item = x => (sign(x) ? `<li class="lt-mark">${Components.icon(x === out ? 'hourglass' : 'dices', { size: 18 })}<span>${sign(x)}</span></li>` : '') + row(x);
    return `<div class="tb-sec"><h3 class="tb-head">Who writes the next log</h3><span class="tb-hint">${headline(list)}</span></div>
      <div class="lt-hang">${up ? '' : `<div class="lt-sign" role="status">${Components.icon('dices', { size: 28 })}<span><b>Time for a roll-off</b><small>Lowest roll, or whoever volunteers</small></span></div>`}
      <ol class="lt-list">${list.map(item).join('')}</ol></div>
      ${up ? `<div class="lt-acts"><button type="button" class="tb-btn is-primary" id="ltDone" onclick="LogTurns.mark()">${esc(up.name)}’s log is done</button></div>` : ''}`;
  }

  // --- motion --------------------------------------------------------------------
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const rows = () => [...document.querySelectorAll('#screen-admin .lt-row')];
  const showing = () => typeof activeScreen !== 'undefined' && activeScreen === 'admin' && App.tableView() === 'logs';
  // Whoever changed place slides there from where they were.
  function glide(change) {
    const was = new Map(rows().map(el => [el.dataset.id, el.getBoundingClientRect().top]));
    const out = change();
    if (showing() && !still()) rows().forEach(el => {
      const from = was.get(el.dataset.id), by = from === undefined ? 0 : from - el.getBoundingClientRect().top;
      if (Math.abs(by) > 1 && el.animate) el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3, .7, .3, 1)' });
    });
    return out;
  }

  // --- dragging --------------------------------------------------------------------
  // The order the finger picked up from, in case somebody else's save lands mid-drag.
  let held = [];
  const screen = document.getElementById('screen-admin');
  if (screen) {
    screen.addEventListener('pointerdown', () => { held = rows().map(el => el.dataset.id); }, true);
    Reorder.attach(screen, { item: '.lt-row', grip: '.lt-row .reorder-grip', onDrop: (from, to) => move(held, from, to) });
    screen.addEventListener('keydown', e => {
      const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0, el = by && e.target.closest?.('.lt-row .reorder-grip')?.closest('.lt-row');
      if (!el) return;
      e.preventDefault();
      const ids = rows().map(x => x.dataset.id), from = ids.indexOf(el.dataset.id), to = from + by, id = el.dataset.id;
      if (to < 0 || to >= ids.length) return;
      move(ids, from, to);
      document.querySelector(`#screen-admin .lt-row[data-id="${CSS.escape(id)}"] .reorder-grip`)?.focus();
    });
  }

  return { html, stack, pick, mark, edit, step, saveCount, headline };
})();
