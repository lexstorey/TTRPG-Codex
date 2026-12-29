/* v46.5 — the shared pop-ups from the boards (design/shared: Recovery,
   Confirm, Alerts, Log, Suggest, Deleted, Desktop; IMPLEMENTATION step 16).
   The sync sheet (Sync) is 110's, since v45.7.

   - The toast: Alex chose the parchment card (2026-10-26, the "Codex+
     toasts" canvas, board A, over shared/Main's dark strip). A disc (the
     person, or the kind), a bold first sentence and a quiet rest, Undo or
     another action, ✕, and a brass hairline for the time left. Kinds:
     saved (with Undo), info, warn, error; guessed from the words unless
     `opts.kind` says. `opts.person` puts that person's initial in the disc.

   - Confirm: 42's App.confirmSheet keeps its promise and answers; its markup
     is the board's card (icon disc, the question, Keep it first, the action
     outlined red). `cancelLabel` and `icon` are new, optional options.
   - Things to watch (App.openAlerts): Rules.warnings while Ship is on, the
     bastion turn while Holdings is, and ready crafting while Calendar is;
     each a row with its icon, a bold first clause, the rest, and its action.
   - Entries only this device has: 101's offer, drawn as the board's sheet.
   - What changed (App.openLog): Everyone · Mine; the last change you can
     undo, with Undo; then the log. A player sees only their own entries,
     as Past Log was the DM's.
   - Suggestion box: a new ticket is the board's form (A problem · An idea ·
     Better, what happened, how to make it happen, the device line); 15's
     field ids, so Actions.saveSuggestionTicket saves it unchanged.
   - A newer Codex+ is ready: shown when a new service worker takes over.
*/
const Popups = (() => {
  const esc = v => Utils.esc(String(v ?? ''));
  const icon = (name, size = 20) => Components.icon(name, { size });

  // --- The toast ------------------------------------------------------------------
  const TINTS = ['#c99a8b', '#8fb3a0', '#a99bc9', '#9fcbbf', '#d4b07a', '#9fb5cc'];
  const tint = key => { let h = 0; for (const c of String(key || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TINTS[h % TINTS.length]; };
  const KIND_ICON = { saved: 'check', info: 'info', warn: 'triangle-alert', error: 'x' };
  function guessKind(msg, action) {
    const m = String(msg || '');
    if (/^(couldn.t|could not|can.t|cannot|failed|unable)|didn.t work|went wrong|\berror\b/i.test(m)) return 'error';
    if (/\bfull\b|locally only|offline|wasn.t (saved|updated)|only available|not shared|pull (first|latest)/i.test(m)) return 'warn';
    if (action && /^undo$/i.test(action.actionLabel)) return 'saved';
    return 'info';
  }
  function splitToast(msg) {
    const m = String(msg || '').trim();
    const i = m.search(/[.!?]\s+\S/);
    if (i < 0) return [m.replace(/\.$/, ''), ''];
    return [m.slice(0, i), m.slice(i + 1).trim()];
  }
  App.toast = function(message, opts = {}) {
    const pendingUndo = App._commitUndoPending;
    App._commitUndoPending = null;
    const t = document.getElementById('toast');
    if (!t) return;
    let action = null;
    if (opts.actionLabel && typeof opts.onAction === 'function') action = opts;
    else if (pendingUndo) action = { actionLabel: 'Undo', onAction: App.quickUndo };
    const kind = ['saved', 'info', 'warn', 'error'].includes(opts.kind) ? opts.kind : guessKind(message, action);
    const [head, sub] = splitToast(message);
    const person = opts.person ? String(opts.person) : '';
    const r = person && App.rosterFor ? App.rosterFor(person) : null;
    const src = r ? App.rosterPrimarySrc(r) : '';
    const disc = person
      ? (src ? `<span class="tst-disc is-face" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></span>`
        : `<span class="tst-disc is-face" style="background:${tint(r ? r.id : person)}">${esc((App.displayName ? App.displayName(person) || person : person).slice(0, 1).toUpperCase())}</span>`)
      : `<span class="tst-disc">${icon(KIND_ICON[kind], 20)}</span>`;
    const ms = action || kind === 'error' ? 6000 : sub ? 4500 : 3000;
    t.className = `toast tst is-${kind} active`;
    t.innerHTML = `${disc}<span class="tst-text"><b>${esc(head)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`
      + (action ? `<button type="button" class="toast-action tst-act">${esc(action.actionLabel)}</button>` : '')
      + `<button type="button" class="tst-x" aria-label="Dismiss">${icon('x', 18)}</button><span class="tst-bar" aria-hidden="true" style="animation-duration:${ms}ms"></span>`;
    const hide = () => { t.classList.remove('active'); clearTimeout(App.toastTimer); };
    const act = t.querySelector('.tst-act');
    if (act) act.onclick = () => { hide(); action.onAction(); };
    t.querySelector('.tst-x').onclick = hide;
    clearTimeout(App.toastTimer);
    App.toastTimer = setTimeout(hide, ms);
  };

  // --- Confirm ------------------------------------------------------------------
  const baseConfirm = App.confirmSheet;
  App.confirmSheet = function(opts = {}) {
    const title = String(opts.title || 'Are you sure?');
    const body = String(opts.body || '');
    const note = String(opts.note || '');
    const yes = String(opts.confirmLabel || 'Delete');
    const no = String(opts.cancelLabel || 'Keep it');
    const ic = String(opts.icon || 'trash-2');
    const card = `<div class="pp-card pp-confirm">
      <span class="pp-disc is-danger">${icon(ic, 22)}</span>
      <h3 class="pp-title">${esc(title)}</h3>
      ${body ? `<p class="pp-body confirm-body">${esc(body)}</p>` : ''}
      ${note ? `<p class="pp-note">${esc(note)}</p>` : ''}
      <div class="pp-actions confirm-actions">
        <button type="button" class="pp-btn is-primary secondary" onclick="App._confirmSheetAnswer(false)">${esc(no)}</button>
        <button type="button" class="pp-btn is-danger danger" onclick="App._confirmSheetAnswer(true)">${esc(yes)}</button>
      </div></div>`;
    // 42 opens the Modal itself (its promise, its answers); hand it the
    // board's card in place of its markup for that one call.
    const open = Modal.open;
    Modal.open = function(t, html, ...rest) { Modal.open = open; return open.call(this, t, card, ...rest); };
    let p;
    try { p = baseConfirm.call(this, opts); } finally { Modal.open = open; }
    setTimeout(() => document.querySelector('#modal .pp-confirm .is-primary')?.focus(), 60);
    return p;
  };

  // --- Things to watch ------------------------------------------------------------
  // A warning reads as a bold first clause and the rest under it.
  function split(text) {
    const t = String(text || '').trim();
    const i = t.search(/:\s|\.\s/);
    if (i < 0) return [t.replace(/\.$/, ''), ''];
    const rest = t.slice(i + 2).trim();
    return [t.slice(0, i), rest.charAt(0).toUpperCase() + rest.slice(1)];
  }
  const ACTION = {
    Ship: ['Repair', "Modal.close(); AppNav.openChannel('ship', 'helm')"],
    Stores: ['Stores', "Modal.close(); AppNav.openChannel('ship', 'stores')"],
    Crew: ['Helm', "Modal.close(); AppNav.openChannel('ship', 'helm')"]
  };
  const LEVEL_ICON = { danger: 'triangle-alert', warn: 'triangle-alert', info: 'info' };
  function watchList() {
    const list = [];
    if (!App.moduleOn || App.moduleOn('ship')) {
      try {
        (Rules.warnings() || []).forEach(w => {
          const [head, sub] = split(w.text);
          // v46.15 (Alex): crew exhaustion opens its own editor, from the row or its button.
          const act = /^Crew exhaustion/i.test(w.text) && typeof ShipScreens !== 'undefined' && ShipScreens.exhaustion ? ['Change', 'Modal.close(); ShipScreens.exhaustion()'] : (ACTION[w.cat] || null);
          list.push({ level: w.type === 'danger' ? 'danger' : w.type === 'warn' ? 'warn' : 'info', icon: w.cat === 'Stores' ? 'package' : LEVEL_ICON[w.type] || 'info', head, sub, act });
        });
      } catch (e) { /* a ship with nothing set yet */ }
    }
    if ((!App.moduleOn || App.moduleOn('holdings')) && App.bastionTurnDueToday) {
      try {
        const t = App.bastionTurnDueToday();
        if (t && t.alreadyDue) list.push({ level: 'warn', icon: 'castle', head: 'The bastion turn is due', sub: `Day ${Utils.int(state.campaign.currentDay)} · missed turns become Maintain`, act: ['Take it', 'Modal.close(); Forms.bastionTurn()'] });
      } catch (e) { /* no bastions */ }
    }
    if ((!App.moduleOn || App.moduleOn('calendar')) && (!App.partOn || App.partOn('calendar', 'crafting'))) {
      (App.craftActive && App.craftDone ? App.craftActive().filter(p => App.craftDone(p)) : [])
        .forEach(p => list.push({ level: 'ok', icon: 'check', head: 'A crafting project is ready', sub: [p.name || p.item, p.crafter].filter(Boolean).join(' · '), act: Forms.claimCraft ? ['Claim', `Modal.close(); Forms.claimCraft('${esc(p.id)}')`] : null }));
    }
    return list;
  }
  App.watchList = watchList;
  App.openAlerts = function() {
    const list = App.watchList();
    const rows = list.map(w => `<div class="pp-watch is-${w.level}${w.act ? ' is-tappable' : ''}"${w.act ? ` role="button" tabindex="0" onclick="if(!event.target.closest('.pp-watch-act')){${esc(w.act[1])}}"` : ''}><span class="pp-disc is-${w.level}">${icon(w.icon, 18)}</span>
      <span class="pp-watch-text"><b>${esc(w.head)}</b>${w.sub ? `<small>${esc(w.sub)}</small>` : ''}</span>
      ${w.act ? `<button type="button" class="pp-watch-act" onclick="${esc(w.act[1])}">${esc(w.act[0])}</button>` : ''}</div>`).join('');
    Modal.open('Things to watch', `<div class="sh-sheet pp-sheet">
      <div class="sh-sheet-head"><h3>Things to watch</h3><span class="pp-count">${list.length}</span></div>
      <div class="pp-watches">${rows || '<p class="pp-body">Nothing to watch right now.</p>'}</div>
      <p class="pp-foot">Each one goes once the thing is dealt with. They come from Ship, Holdings and Calendar, whichever are on.</p>
    </div>`);
  };

  // --- Entries only this device has -----------------------------------------------------
  const RECOVER_ICON = { gods: 'sparkles', handouts: 'file-text', craftProjects: 'anvil', npcs: 'user-round', quests: 'scroll', locations: 'map-pin', ships: 'sailboat', orgs: 'flag', loot: 'treasure-chest', timeEvents: 'calendar-days' };
  if (typeof StateRecovery !== 'undefined' && StateRecovery.offer) {
    const baseOffer = StateRecovery.offer;
    StateRecovery.offer = function(...args) {
      const shown = baseOffer.apply(this, args);
      if (!shown) return shown;
      const m = this.pending();
      const n = Object.values(m).reduce((t, a) => t + a.length, 0);
      const rows = [...document.querySelectorAll('#modal .recovery-list > .row')].map((r, i) => {
        const key = Object.keys(m)[i];
        const head = r.querySelector('.row-title')?.innerHTML || '';
        const sub = r.querySelector('.row-sub')?.innerHTML || '';
        return `<div class="pp-rec"><span class="pp-disc">${icon(RECOVER_ICON[key] || 'file-text', 18)}</span><span class="pp-watch-text"><b>${head}</b><small>${sub}</small></span></div>`;
      }).join('');
      Modal.open('Entries only this device has', `<div class="sh-sheet pp-sheet">
        <div class="sh-sheet-head"><h3>Entries only this device has</h3></div>
        <p class="pp-body">This device has ${n} ${n === 1 ? 'entry' : 'entries'} the cloud copy hasn't got. They may have been deleted on another device, or lost from the cloud. Putting them back adds them for everyone; nothing already in the cloud changes.</p>
        <div class="pp-list">${rows}</div>
        <button type="button" class="pp-btn is-primary is-wide" id="recoverRestore" onclick="StateRecovery.restore()">Put them back</button>
        <div class="pp-actions"><button type="button" class="pp-btn" onclick="Modal.close()">Not now</button><button type="button" class="pp-btn is-danger" onclick="StateRecovery.forget()">Leave them out</button></div>
        <p class="pp-foot">Not now asks again next time. Leave them out forgets them on this device.</p>
      </div>`, '', { replace: true });
      return shown;
    };
  }

  // --- What changed ------------------------------------------------------------------
  let logWho = 'everyone';
  const me = () => String(state.settings.playerName || '');
  const ago = iso => {
    const t = Date.parse(iso || ''); if (!Number.isFinite(t)) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) { const m = Math.round(s / 60); return `${m} minute${m === 1 ? '' : 's'} ago`; }
    if (s < 86400) { const h = Math.round(s / 3600); return h === 1 ? 'an hour ago' : `${h} hours ago`; }
    if (s < 172800) return 'yesterday';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  const faceFor = name => {
    const r = App.rosterFor ? App.rosterFor(name) : null;
    const src = r ? App.rosterPrimarySrc(r) : '';
    return src ? `<span class="pp-face" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></span>` : `<span class="pp-face">${esc((name || '?').slice(0, 1).toUpperCase())}</span>`;
  };
  App.openLog = function(who) {
    const dm = App.isDM();
    if (who) logWho = who === 'mine' ? 'mine' : 'everyone';
    if (!dm) logWho = 'mine';
    const all = (state.log || []).slice(0, 50);
    const list = logWho === 'mine' ? all.filter(l => String(l.player) === me()) : all;
    const undoLabel = UndoHistory.canUndo() ? UndoHistory.peekLabel() : '';
    const top = undoLabel ? `<div class="pp-undo"><span class="pp-watch-text"><b>${esc(undoLabel)}</b><small>${esc([me(), 'your last change'].filter(Boolean).join(' · '))}</small></span><button type="button" class="pp-btn is-primary is-small" onclick="Modal.close(); Forms.undoLast()">Undo</button></div>` : '';
    const rows = list.map(l => `<div class="pp-log">${faceFor(l.player)}<span class="pp-watch-text"><b>${esc(l.action)}</b><small>${esc([l.player, ago(l.at)].filter(Boolean).join(' · '))}</small></span></div>`).join('');
    const chips = dm ? `<div class="pp-chips" role="group" aria-label="Whose changes"><button type="button" class="pp-chip${logWho === 'everyone' ? ' is-on' : ''}" aria-pressed="${logWho === 'everyone'}" onclick="App.openLog('everyone')">Everyone</button><button type="button" class="pp-chip${logWho === 'mine' ? ' is-on' : ''}" aria-pressed="${logWho === 'mine'}" onclick="App.openLog('mine')">Mine</button></div>` : '';
    const html = `<div class="sh-sheet pp-sheet pp-log-sheet">
      <div class="sh-sheet-head"><h3>What changed</h3>${dm && (state.log || []).length ? '<button type="button" class="pp-link" onclick="Actions.clearLog()">Clear the log</button>' : ''}</div>
      ${chips}${top}
      <div class="pp-list">${rows || '<p class="pp-body">Nothing logged yet.</p>'}</div>
      <p class="pp-foot">Undo takes back only your own last change, and leaves everyone else's saves alone.</p>
    </div>`;
    if (document.querySelector('#modal .pp-log-sheet')) Modal.open('What changed', html, '', { replace: true });
    else Modal.open('What changed', html);
  };

  // --- Suggestion box ----------------------------------------------------------------
  const KINDS = [['Bug', 'A problem', 'What happened', 'How to make it happen (optional)'], ['Feature request', 'An idea', 'What would you like', 'How it might work (optional)'], ['Improvement', 'Better', 'What could be better', 'How it could work (optional)']];
  const deviceLine = () => {
    const ua = navigator.userAgent || '';
    const os = /Android ([\d.]+)/.exec(ua) ? `Android ${/Android ([\d]+)/.exec(ua)[1]}` : /iPhone|iPad/.test(ua) ? `iOS ${((/OS ([\d_]+)/.exec(ua) || [])[1] || '').split('_')[0]}`.trim() : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
    const br = /Edg\/(\d+)/.exec(ua) ? `Edge ${/Edg\/(\d+)/.exec(ua)[1]}` : /Chrome\/(\d+)/.exec(ua) ? `Chrome ${/Chrome\/(\d+)/.exec(ua)[1]}` : /Firefox\/(\d+)/.exec(ua) ? `Firefox ${/Firefox\/(\d+)/.exec(ua)[1]}` : /Safari\//.test(ua) ? 'Safari' : '';
    return [os, br, APP_VERSION].filter(Boolean).join(' · ');
  };
  const baseTicket = Forms.suggestionTicket;
  Forms.suggestionTicket = function(id = '') {
    if (id) return baseTicket.call(this, id);
    const open = (state.suggestions || []).filter(t => !['Done', 'Closed', "Won't do", 'Rejected'].includes(t.status)).length;
    const kind = (k, i) => `<button type="button" class="pp-seg${i === 0 ? ' is-on' : ''}" role="radio" aria-checked="${i === 0}" data-kind="${esc(k[0])}" onclick="Popups.pickKind(this)">${esc(k[1])}</button>`;
    Modal.open('Suggestion box', `<div class="sh-sheet pp-sheet pp-suggest">
      <div class="sh-sheet-head"><h3>Suggestion box</h3>${open ? `<button type="button" class="pp-link" onclick="App.openSuggestionBox()">${open} open ›</button>` : ''}</div>
      <div class="pp-segs" role="radiogroup" aria-label="What kind">${KINDS.map(kind).join('')}</div>
      <input type="hidden" id="suggestionType" value="Bug"><input type="hidden" id="suggestionPriority" value="Medium">
      <label class="pp-label" for="suggestionDetails" id="ppWhatLabel">What happened</label>
      <textarea id="suggestionDetails" class="pp-input" rows="4"></textarea>
      <label class="pp-label" for="suggestionSteps" id="ppHowLabel">How to make it happen (optional)</label>
      <textarea id="suggestionSteps" class="pp-input" rows="3"></textarea>
      <input type="hidden" id="suggestionTitle" value=""><input type="hidden" id="suggestionDevice" value="${esc(deviceLine())}">
      <div class="pp-device">${icon('smartphone', 16)}<span>Sent with: ${esc(deviceLine())}</span></div>
      <button type="button" class="pp-btn is-primary is-wide" onclick="Popups.sendTicket()">Send it</button>
    </div>`);
  };
  function pickKind(btn) {
    document.querySelectorAll('#modal .pp-seg').forEach(b => { const on = b === btn; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
    const k = KINDS.find(x => x[0] === btn.dataset.kind) || KINDS[0];
    document.getElementById('suggestionType').value = k[0];
    document.getElementById('ppWhatLabel').textContent = k[2];
    document.getElementById('ppHowLabel').textContent = k[3];
  }
  function sendTicket() {
    const details = (document.getElementById('suggestionDetails')?.value || '').trim();
    if (!details) { App.toast('Say what happened first.'); document.getElementById('suggestionDetails')?.focus(); return; }
    // 15 wants a title: the first line, cut to 80 characters.
    const first = details.split(/\n/)[0];
    document.getElementById('suggestionTitle').value = first.length > 80 ? `${first.slice(0, 79)}…` : first;
    return Actions.saveSuggestionTicket('');
  }

  // --- A newer Codex+ is ready ------------------------------------------------------------
  function notice(kind, title, body, actions) {
    Modal.open(title, `<div class="pp-card pp-notice" data-notice="${esc(kind)}"><span class="pp-disc">${icon(kind === 'update' ? 'refresh-cw' : 'trash-2', 22)}</span>
      <h3 class="pp-title">${esc(title)}</h3><p class="pp-body">${body}</p><div class="pp-actions">${actions}</div></div>`);
  }
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker) {
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || Store._campaignDeleted) return;
        tellNewer();
      });
      // Never over a form somebody has open: it waits until that is closed.
      const tellNewer = () => {
        if (document.getElementById('modalBackdrop')?.classList.contains('active')) return void setTimeout(tellNewer, 3000);
        notice('update', 'A newer Codex+ is ready', 'Reload to get it. Anything you haven&rsquo;t saved stays in its form.',
          '<button type="button" class="pp-btn" onclick="Modal.close()">Later</button><button type="button" class="pp-btn is-primary" onclick="location.reload()">Reload</button>');
      };
    }
  } catch (e) { /* no service worker here */ }

  // A blocking notice (a deleted campaign) has no ✕, and Escape and the
  // backdrop leave it up: the only way on is its button.
  const blocking = () => !!document.querySelector('#modal .pp-blocking');
  const baseDismiss = Modal.dismiss.bind(Modal);
  Modal.dismiss = function(...a) { if (blocking()) return; return baseDismiss(...a); };

  return { pickKind, sendTicket, notice, split, watchList, splitToast, guessKind };
})();
