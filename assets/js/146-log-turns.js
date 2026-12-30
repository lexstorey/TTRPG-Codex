/* v49.7 — whose turn it is to write the log (Table › Logs).

   Dave's list, 2026-12-31: every player in a stack with their log count after
   the name; the DM marks the top one's log done (count up one, down to the
   bottom), drags anybody to another spot and can set a count. Alex: once
   everybody has had a turn, a roll-off sets the order of the next round.

   state.logTurns = {
     orderIds: [roster id…]   the stack, top first
     doneIds:  [roster id…]   who has had their turn this round
     counts:   { roster id: logs written }
     rolls:    { roster id: d20 }   the roll-off that set the order
   }
   One record, never a list that grows. stack() is the only reader: a player
   who joins goes to the bottom, one who leaves the table drops out and keeps
   their count. Dragging is 44's Reorder, bound once to the screen. */
const LogTurns = (() => {
  const esc = v => Utils.esc(String(v ?? ''));
  const plural = n => `${n} log${n === 1 ? '' : 's'}`;
  const DIE = 20, TUMBLE = 900, HOLD = 550;
  let rolling = null;   // roster id → what they rolled, while the dice are still tumbling
  let editing = '';

  const data = () => {
    const list = v => Array.isArray(v) ? v.map(String) : [], map = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    const d = map(state.logTurns);
    return { orderIds: list(d.orderIds), doneIds: list(d.doneIds), counts: map(d.counts), rolls: map(d.rolls) };
  };
  const count = v => Math.max(0, Math.min(9999, Utils.int(v) || 0));
  const nameOf = r => r.name || 'Someone';

  function stack() {
    const d = data(), players = App.activeRoster().filter(r => r && r.role !== 'dm');
    const at = new Map(d.orderIds.map((id, i) => [id, i])), done = new Set(d.doneIds);
    return players.map((r, i) => ({ r, id: String(r.id), i: at.has(String(r.id)) ? at.get(String(r.id)) : d.orderIds.length + i }))
      .sort((a, b) => a.i - b.i)
      .map(x => ({ id: x.id, r: x.r, name: nameOf(x.r), logs: count(d.counts[x.id]), done: done.has(x.id), roll: count(d.rolls[x.id]) }));
  }
  const isOver = list => list.length > 0 && list.every(x => x.done);

  // Everybody keeps the place they had: ids of people no longer at the table stay at the end.
  async function save(change, label, toast) {
    const list = stack(), old = data();
    const next = { orderIds: list.map(x => x.id), doneIds: old.doneIds.slice(), counts: { ...old.counts }, rolls: { ...old.rolls } };
    change(next, list);
    next.orderIds.push(...old.orderIds.filter(id => !next.orderIds.includes(id)));
    state.logTurns = next;
    const saved = Actions.commit(label);
    if (toast) App.toast(toast(stack()), { kind: 'saved' });
    return saved;
  }

  // --- the DM's four actions -----------------------------------------------------
  function mark() {
    const list = stack(), top = list[0];
    if (!App.isDM() || rolling || !top) return;
    const over = isOver(list);
    glide(() => save(next => {
      if (over) { next.doneIds = []; next.rolls = {}; }   // nobody rolled off: this is the new round's first
      next.counts[top.id] = top.logs + 1;
      next.doneIds = [...next.doneIds.filter(id => id !== top.id), top.id];
      delete next.rolls[top.id];
      next.orderIds = [...next.orderIds.filter(id => id !== top.id), top.id];
    }, `Marked ${top.name}’s log done`, now => isOver(now) ? `${top.name}’s log is done. That’s everyone, so it’s time to roll off.` : `${top.name}’s log is done. ${now[0].name} is up next.`));
  }
  function move(ids, from, to) {
    if (!App.isDM() || rolling || from === to || !ids[from]) return;
    const who = stack().find(x => x.id === ids[from]);
    if (!who) return;
    const order = ids.slice();
    order.splice(Math.max(0, Math.min(order.length - 1, to)), 0, order.splice(from, 1)[0]);
    save(next => { next.orderIds = [...order.filter(id => next.orderIds.includes(id)), ...next.orderIds.filter(id => !order.includes(id))]; },
      `Moved ${who.name} in the log order`, now => `${who.name} is ${place(now.findIndex(x => x.id === who.id), now.length)}.`);
  }
  const place = (i, n) => i === 0 ? 'up next' : i === n - 1 ? 'at the bottom' : `number ${i + 1}`;

  function roll() {
    const list = stack(), over = isOver(list), pool = list.filter(x => over || !x.done);
    if (!App.isDM() || rolling || pool.length < 2) return;
    // A tie is rolled again on the spot, so nobody has to.
    const got = new Map(), used = new Set();
    for (const x of pool) {
      let n = d20();
      while (used.has(n) && used.size < DIE) n = d20();
      used.add(n); got.set(x.id, n);
    }
    const settle = () => {
      rolling = null;
      glide(() => save(next => {
        const rolled = next.orderIds.filter(id => got.has(id)).sort((a, b) => got.get(b) - got.get(a));
        next.orderIds = [...rolled, ...next.orderIds.filter(id => !got.has(id))];
        if (over) next.doneIds = [];
        next.rolls = Object.fromEntries(got);
      }, 'Rolled off for the logs', now => `${now[0].name} rolled ${now[0].roll} and writes next.`));
    };
    if (still()) return settle();
    rolling = got;
    repaint();
    const face = (id, n) => { const el = document.querySelector(`#screen-admin .lt-row[data-id="${CSS.escape(id)}"] .lt-die`); if (el) el.textContent = n; };
    const tick = setInterval(() => got.forEach((_, id) => face(id, d20())), 70);
    setTimeout(() => {
      clearInterval(tick);
      got.forEach((n, id) => face(id, n));
      document.querySelectorAll('#screen-admin .lt-die').forEach(el => el.classList.add('is-landed'));
      if (App.haptic) App.haptic('tick');
      setTimeout(settle, HOLD);
    }, TUMBLE);
  }
  function d20() {
    const a = new Uint32Array(1), top = Math.floor(2 ** 32 / DIE) * DIE;
    do crypto.getRandomValues(a); while (a[0] >= top);
    return a[0] % DIE + 1;
  }

  function edit(id) {
    const x = stack().find(p => p.id === String(id));
    if (!App.isDM() || !x) return;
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
    if (!f || !x || !App.isDM()) return;
    const n = count(String(f.value).trim());
    Modal.close();
    if (n === x.logs) return;
    return save(next => { next.counts[x.id] = n; }, `Set ${x.name}’s log count to ${n}`, () => `${x.name} has ${plural(n)}.`);
  }

  // --- the page ------------------------------------------------------------------
  // Beside the heading on a phone; in the page header on a desktop.
  const headline = (list = stack()) => !list.length ? '' : isOver(list) ? 'Round finished' : `${list.filter(x => !x.done).length} to go this round`;
  function html() {
    const list = stack(), dm = App.isDM(), over = isOver(list), left = list.filter(x => !x.done).length;
    if (!list.length) return '<div class="tb-list"><div class="tb-empty">No players at the table yet.</div></div>';
    const row = (x, i) => {
      const die = rolling ? (rolling.has(x.id) ? d20() : 0) : (!x.done && x.roll);
      const line = over ? '' : i === 0 ? 'Up next' : x.done ? `${Components.icon('check', { size: 14 })}Done this round` : '';
      const logs = dm ? `<button type="button" class="lt-count" aria-label="${esc(x.name)}: ${plural(x.logs)}. Change it" onclick="LogTurns.edit('${esc(x.id)}')">${plural(x.logs)}</button>` : `<span class="lt-count">${plural(x.logs)}</span>`;
      return `<li class="lt-row${i === 0 && !over ? ' is-next' : ''}${x.done && !over ? ' is-done' : ''}" data-id="${esc(x.id)}">${TableScreens.face(x.r, x.name, 40)}
        <span class="lt-who"><span class="lt-name"><b>${esc(x.name)}</b>${logs}</span>${line ? `<small>${line}</small>` : ''}</span>
        ${die ? `<span class="lt-die"${rolling ? ' aria-hidden="true"' : ` role="img" aria-label="Rolled ${die}"`}>${die}</span>` : ''}
        ${dm && list.length > 1 ? Reorder.grip(x.name) : ''}</li>`;
    };
    const canRoll = (over ? list.length : left) > 1, off = rolling ? ' disabled' : '';
    const doneBtn = main => `<button type="button" class="tb-btn${main ? ' is-primary' : ''}" id="ltDone" onclick="LogTurns.mark()"${off}>${esc(list[0].name)}’s log is done</button>`;
    const rollBtn = main => canRoll ? `<button type="button" class="tb-btn${main ? ' is-primary' : ''}" id="ltRoll" onclick="LogTurns.roll()"${off}>${Components.icon('dices', { size: 18 })}${over ? 'Roll off for the next round' : 'Roll off'}</button>` : '';
    return `<div class="tb-sec"><h3 class="tb-head">Who writes the next log</h3><span class="tb-hint">${headline(list)}</span></div>
      <ol class="tb-list lt-list">${list.map(row).join('')}</ol>
      ${dm ? `<div class="lt-acts">${over ? rollBtn(true) + doneBtn(false) : doneBtn(true) + rollBtn(false)}</div>` : ''}`;
  }

  // --- motion --------------------------------------------------------------------
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const rows = () => [...document.querySelectorAll('#screen-admin .lt-row')];
  const showing = () => typeof activeScreen !== 'undefined' && activeScreen === 'admin' && App.tableView() === 'logs';
  const repaint = () => { if (showing()) TableScreens.render(); };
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

  return { html, stack, mark, roll, edit, step, saveCount, headline };
})();
