/* v49.7 — whose turn it is to write the log (Table › Logs).

   Dave's list, 2026-12-31: every player in a stack with their log count after
   the name; the DM marks the top one's log done (count up one, down to the
   bottom), drags anybody to another spot and can set a count. Alex: once
   everybody has had a turn, a roll-off sets the order of the next round, and
   the dice are on the table: the app never rolls, it only takes the numbers.
   Drawn as hanging planks with chalk tallies (design/logs, board C).

   state.logTurns = {
     orderIds: [roster id…]   the stack, top first
     doneIds:  [roster id…]   who has had their turn this round
     counts:   { roster id: logs written }
   }
   One record, never a list that grows. stack() is the only reader: a player
   who joins goes to the bottom, one who leaves the table drops out and keeps
   their count. Dragging is 44's Reorder, bound once to the screen. */
const LogTurns = (() => {
  const esc = v => Utils.esc(String(v ?? ''));
  const plural = n => `${n} log${n === 1 ? '' : 's'}`;
  const DIE = 20;
  let editing = '';

  const data = () => {
    const list = v => Array.isArray(v) ? v.map(String) : [], map = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    const d = map(state.logTurns);
    return { orderIds: list(d.orderIds), doneIds: list(d.doneIds), counts: map(d.counts) };
  };
  const count = v => Math.max(0, Math.min(9999, Utils.int(v) || 0));
  const nameOf = r => r.name || 'Someone';

  function stack() {
    const d = data(), players = App.activeRoster().filter(r => r && r.role !== 'dm');
    const at = new Map(d.orderIds.map((id, i) => [id, i])), done = new Set(d.doneIds);
    return players.map((r, i) => ({ r, id: String(r.id), i: at.has(String(r.id)) ? at.get(String(r.id)) : d.orderIds.length + i }))
      .sort((a, b) => a.i - b.i)
      .map(x => ({ id: x.id, r: x.r, name: nameOf(x.r), logs: count(d.counts[x.id]), done: done.has(x.id) }));
  }
  const isOver = list => list.length > 0 && list.every(x => x.done);

  // Everybody keeps the place they had: ids of people no longer at the table stay at the end.
  async function save(change, label, toast) {
    const list = stack(), old = data();
    const next = { orderIds: list.map(x => x.id), doneIds: old.doneIds.slice(), counts: { ...old.counts } };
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
    if (!App.isDM() || !top) return;
    const over = isOver(list);
    glide(() => save(next => {
      if (over) next.doneIds = [];   // nobody rolled off: this is the new round's first
      next.counts[top.id] = top.logs + 1;
      next.doneIds = [...next.doneIds.filter(id => id !== top.id), top.id];
      next.orderIds = [...next.orderIds.filter(id => id !== top.id), top.id];
    }, `Marked ${top.name}’s log done`, now => isOver(now) ? `${top.name}’s log is done. That’s everyone, so it’s time to roll off.` : `${top.name}’s log is done. ${now[0].name} is up next.`));
  }
  function move(ids, from, to) {
    if (!App.isDM() || from === to || !ids[from]) return;
    const who = stack().find(x => x.id === ids[from]);
    if (!who) return;
    const order = ids.slice();
    order.splice(Math.max(0, Math.min(order.length - 1, to)), 0, order.splice(from, 1)[0]);
    save(next => { next.orderIds = [...order.filter(id => next.orderIds.includes(id)), ...next.orderIds.filter(id => !order.includes(id))]; },
      `Moved ${who.name} in the log order`, now => `${who.name} is ${place(now.findIndex(x => x.id === who.id), now.length)}.`);
  }
  const place = (i, n) => i === 0 ? 'up next' : i === n - 1 ? 'at the bottom' : `number ${i + 1}`;

  // --- the roll-off ----------------------------------------------------------------
  // Everybody rolls a real d20 and somebody types them in. Equal rolls get another box
  // each, and only settle it between those two. Whoever volunteers goes in front of the
  // dice, in the order they offered. Nobody typed in for keeps their place.
  let rolls = null;     // roster id → [their roll, the one that broke a tie, …], while the page is open
  let offered = [];
  const pool = () => { const list = stack(); return isOver(list) ? list : list.filter(x => !x.done); };
  const same = (a, b, n) => { for (let i = 0; i < n; i++) if (!a[i] || a[i] !== b[i]) return false; return true; };
  const boxes = id => { const r = rolls.get(id); let n = 1; while ([...rolls].some(([k, q]) => k !== id && same(r, q, n))) n++; return n; };
  const higher = (a, b) => { const x = rolls.get(a), y = rolls.get(b); let i = 0; while (x[i] && x[i] === y[i]) i++; return (y[i] || 0) - (x[i] || 0); };
  function reading(ids) {
    const typed = ids.filter(id => rolls.get(id)[0]), tied = new Set(typed.filter(id => !rolls.get(id)[boxes(id) - 1]));
    const sorted = typed.sort(higher), queue = sorted.slice(), rest = ids.filter(id => !offered.includes(id));
    return { typed, tied, sorted, ready: (offered.length > 0 || typed.length > 1) && !tied.size, order: [...offered, ...rest.map(id => typed.includes(id) ? queue.shift() : id)] };
  }
  const nth = i => { const n = i + 1, t = n % 100; return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); };

  function roll() {
    const list = pool();
    if (!App.isDM() || list.length < 2) return;
    rolls = new Map(list.map(x => [x.id, []]));
    offered = [];
    Modal.open('Roll-off', `<div class="tb-page lt-roll">
      <div class="tb-page-head"><button type="button" class="tb-link" onclick="Modal.close()">‹ Logs</button><span>Roll-off</span><span></span></div>
      <p>Roll a d20 each and type what you got. Highest writes first.</p>
      <div>${list.map(x => `<div class="lt-roller" data-id="${esc(x.id)}" data-name="${esc(x.name)}">${TableScreens.face(x.r, x.name, 42)}
        <span class="lt-roller-who"><b>${esc(x.name)}</b><span class="lt-line"><small></small><button type="button" class="lt-offer" onclick="LogTurns.offer('${esc(x.id)}')"></button></span></span><span class="lt-dice"></span></div>`).join('')}</div>
      <button type="button" class="sh-save" id="ltOrder" onclick="LogTurns.settle()">Set the order</button></div>`);
    fill();
  }
  // Only what changed: a box being typed in is never replaced.
  function fill() {
    const els = [...document.querySelectorAll('#modal .lt-roller')], ids = els.map(el => el.dataset.id), now = reading(ids), told = now.ready || now.typed.length === ids.length;
    els.forEach(el => {
      const id = el.dataset.id, dice = el.querySelector('.lt-dice'), n = boxes(id), r = rolls.get(id), tied = now.tied.has(id), at = nth(now.order.indexOf(id));
      while (dice.children.length > n) dice.lastChild.remove();
      while (dice.children.length < n) {
        const i = dice.children.length;
        dice.insertAdjacentHTML('beforeend', `<span class="lt-die"><svg viewBox="0 0 56 62" aria-hidden="true"><path d="M28 2 53 16v30L28 60 3 46V16z"></path></svg><input inputmode="numeric" autocomplete="off" maxlength="2" enterkeyhint="next" data-i="${i}" value="${r[i] || ''}" aria-label="${esc(el.dataset.name)}’s ${i ? nth(i) + ' roll' : 'roll'}"></span>`);
      }
      [...dice.children].forEach((d, i) => { d.classList.toggle('is-set', !!r[i]); d.classList.toggle('is-tied', tied && i === n - 1); });
      const line = el.querySelector('small'), hand = el.querySelector('.lt-offer'), up = offered.includes(id);
      line.textContent = tied ? 'Tied, roll again' : told ? at : '';
      line.classList.toggle('is-tied', tied);
      hand.hidden = !!r[0];
      hand.textContent = up ? 'Volunteered' : 'Volunteer';
      hand.setAttribute('aria-pressed', up);
    });
    document.getElementById('ltOrder').disabled = !now.ready;
  }
  function type(input) {
    const id = input.closest('.lt-roller').dataset.id, i = Number(input.dataset.i), r = rolls.get(id);
    const n = Utils.int(String(input.value).replace(/\D/g, '')) || 0;
    if (n > DIE) { input.value = r[i] || ''; return; }   // no such number on the die: the digit doesn't take
    input.value = n || '';
    r[i] = n;
    if (n) offered = offered.filter(x => x !== id);
    fill();
  }
  function offer(id) {
    if (!rolls?.has(id) || rolls.get(id)[0]) return;
    offered = offered.includes(id) ? offered.filter(x => x !== id) : [...offered, id];
    fill();
  }
  function settle() {
    const now = App.isDM() && rolls && reading([...rolls.keys()]);
    if (!now || !now.ready) return;
    const names = new Map(stack().map(x => [x.id, x.name]));
    const told = [...offered.map(id => `${names.get(id)} volunteered`), ...now.sorted.map(id => `${names.get(id)} ${rolls.get(id)[0]}`)].join(', ');
    Modal.close();
    glide(() => save((next, list) => {
      const queue = now.order.filter(id => next.orderIds.includes(id)), slots = new Set(queue);
      next.orderIds = next.orderIds.map(id => slots.has(id) ? queue.shift() : id);
      if (isOver(list)) next.doneIds = [];
    }, `${now.sorted.length ? 'Rolled off for the logs' : 'Set the log order'}: ${told}`, after => `${after[0].name} writes next.`));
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
  const headline = (list = stack()) => !list.length ? '' : isOver(list) ? 'Time to roll off' : `${list.filter(x => !x.done).length} to go this round`;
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
    const list = stack(), dm = App.isDM(), over = isOver(list);
    if (!list.length) return '<div class="tb-list"><div class="tb-empty">No players at the table yet.</div></div>';
    const row = (x, i) => {
      const next = i === 0 && !over, gone = x.done && !over, tag = next ? 'Up next' : gone ? 'Done' : '';
      const who = `<span class="lt-name"><b>${esc(x.name)}</b><span class="lt-count">(${x.logs})</span>${tag ? `<span class="lt-tag">${tag}</span>` : ''}</span>${tally(x.logs)}`;
      return `<li class="lt-row" data-id="${esc(x.id)}"><div class="lt-plank${next ? ' is-next' : gone ? ' is-done' : ''}">${TableScreens.face(x.r, x.name, 40)}
        ${dm ? `<button type="button" class="lt-who" aria-label="${esc(x.name)}: ${plural(x.logs)}${tag ? `, ${tag.toLowerCase()}` : ''}. Change the count" onclick="LogTurns.edit('${esc(x.id)}')">${who}</button>` : `<span class="lt-who">${who}</span>`}
        ${dm && list.length > 1 ? Reorder.grip(x.name) : ''}</div></li>`;
    };
    const doneBtn = main => `<button type="button" class="tb-btn${main ? ' is-primary' : ''}" id="ltDone" onclick="LogTurns.mark()">${esc(list[0].name)}’s log is done</button>`;
    const rollBtn = main => pool().length > 1 ? `<button type="button" class="tb-btn${main ? ' is-primary' : ''}" id="ltRoll" onclick="LogTurns.roll()">${Components.icon('dices', { size: 18 })}${over ? 'Roll off for the next round' : 'Roll-off'}</button>` : '';
    return `<div class="tb-sec"><h3 class="tb-head">Who writes the next log</h3><span class="tb-hint">${headline(list)}</span></div>
      <ol class="lt-list">${list.map(row).join('')}</ol>
      ${dm ? `<div class="lt-acts">${over ? rollBtn(true) + doneBtn(false) : doneBtn(true) + rollBtn(false)}</div>` : ''}`;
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

  document.addEventListener('input', e => { if (rolls && e.target.matches?.('#modal .lt-roller input')) type(e.target); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches?.('#modal .lt-roller input')) return;
    e.preventDefault();
    const all = [...document.querySelectorAll('#modal .lt-roller input')], from = all.indexOf(e.target);
    // Everybody's first roll before anybody's second.
    ([...all.slice(from + 1), ...all.slice(0, from)].filter(x => !x.value).sort((x, y) => x.dataset.i - y.dataset.i)[0] || document.getElementById('ltOrder')).focus();
  });

  return { html, stack, mark, roll, offer, settle, edit, step, saveCount, headline };
})();
