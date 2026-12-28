/*
  06-modal-board.js
  Modal helpers and collapsible board-state helpers.
*/

const Modal = {
  _lastFocus: null,
  _history: [],
  _current: null,
  _restoring: false,
  _backFn: null,

  // v36.5: pressing Enter in a single-line field submits the form by clicking
  // its primary action. Bound once (the #modal element persists across opens).
  /* ==========================================================
     Keeping a focused field visible when the keyboard opens
     ==========================================================
     This used to be `scrollIntoView({block:'center'})` on a flat 180ms timer.
     Two things went wrong on a phone:

       * 180ms is usually BEFORE the keyboard has finished animating, so
         "centre" was computed against the full-height viewport and the
         viewport then shrank underneath it; and
       * `center` scrolls even when the field was already perfectly placed, so
         every tap jumped the sheet regardless.

     Between them a field could end up above the modal header entirely — you
     could see the Save button and the help text, but not the box you were
     typing into.

     Now: wait until visualViewport actually reports the smaller height, then
     scroll only if the field is outside the visible band, and only by the
     minimum needed. When pushing a field up, the movement is clamped so its
     TOP can never go above the header — a field taller than the remaining
     band shows its start rather than its end.
  */
  keepFocusVisible(control) {
    if (!control) return;
    if (control.closest('.codex-editor')) return; // The pilot has one scroll/viewport owner.
    const PAD = 14;

    const scrollerFor = el => {
      let n = el.parentElement;
      while (n && n !== document.body) {
        const oy = getComputedStyle(n).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
        n = n.parentElement;
      }
      return null;
    };

    const adjust = () => {
      const scroller = scrollerFor(control);
      if (!scroller || document.activeElement !== control) return;
      const vv = window.visualViewport;
      // offsetTop matters on Android: the visual viewport is a window onto a
      // layout viewport that does NOT shrink when the keyboard opens.
      const bandTop = vv ? vv.offsetTop : 0;
      const bandBottom = bandTop + (vv ? vv.height : window.innerHeight);
      const head = control.closest('#modal')?.querySelector('.modal-head');
      const guard = head ? Math.max(bandTop, head.getBoundingClientRect().bottom) : bandTop;
      const r = control.getBoundingClientRect();

      let delta = 0;
      if (r.bottom > bandBottom - PAD) {
        delta = Math.min(r.bottom - (bandBottom - PAD), r.top - (guard + PAD));
      } else if (r.top < guard + PAD) {
        delta = r.top - (guard + PAD);
      }
      if (Math.abs(delta) < 2) return;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      scroller.scrollBy({ top: delta, behavior: reduce ? 'auto' : 'smooth' });
    };

    // Corrective, not one-shot. The browser does its own scrolling when a
    // field takes focus, the keyboard animates over a few hundred ms, and the
    // modal's max-height changes underneath all of it as --app-vvh updates.
    // Rather than try to win that race once, re-check while the field still
    // has focus and pull it back if anything has pushed it out of view. Each
    // pass is a no-op when the field is already placed, so the cost of the
    // extra passes is nothing.
    const vv = window.visualViewport;
    const timers = [];
    const stop = () => {
      timers.forEach(clearTimeout);
      if (vv) vv.removeEventListener('resize', adjust);
      control.removeEventListener('blur', stop);
    };
    adjust();
    [120, 320, 620].forEach(ms => timers.push(setTimeout(() => {
      if (document.activeElement === control) adjust(); else stop();
    }, ms)));
    if (vv) vv.addEventListener('resize', adjust);
    control.addEventListener('blur', stop, { once: true });
  },

  bindEnterSubmit() {
    const modal = document.getElementById('modal');
    if (!modal || modal.dataset.enterBound) return;
    modal.dataset.enterBound = '1';
    modal.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (modal.classList.contains('codex-editor')) return;
      const t = e.target;
      if (!t || (t.tagName !== 'INPUT' && t.tagName !== 'SELECT')) return;
      if (t.type === 'checkbox' || t.type === 'radio' || t.type === 'file') return;
      const btn = modal.querySelector('.form-actions .button:not(.secondary):not(.danger):not(:disabled)');
      if (btn) { e.preventDefault(); btn.click(); }
    });
  },

  // v39.30: capture the live DOM, not just the original HTML string. This
  // lets Back restore the exact prior view: scroll position, expanded details,
  // selected tabs, form values, nested scrollers, and focus.
  _snapshotCurrent() {
    const modal = document.getElementById('modal');
    const entry = Modal._current;
    if (!modal || !entry) return;
    const body = modal.querySelector('[data-modal-body]');
    if (!body) return;

    const all = Array.from(body.querySelectorAll('*'));
    const active = document.activeElement;
    const focusIndex = active && body.contains(active) ? all.indexOf(active) : -1;
    const controls = Array.from(body.querySelectorAll('input, textarea, select')).map((el, index) => {
      const rec = { index, tag: el.tagName, type: el.type || '', value: el.value };
      if ('checked' in el) rec.checked = !!el.checked;
      if (el.tagName === 'SELECT' && el.multiple) rec.selected = Array.from(el.options).map(o => !!o.selected);
      return rec;
    }).filter(rec => rec.type !== 'file');
    const scrolls = all.map((el, index) => ({ index, top: el.scrollTop || 0, left: el.scrollLeft || 0 }))
      .filter(rec => rec.top || rec.left);

    // innerHTML reflects live classes/aria attributes and native <details open>,
    // so active tabs and expanded accordions come back exactly as displayed.
    entry.body = body.innerHTML;
    entry.uiState = {
      modalTop: modal.scrollTop || 0,
      modalLeft: modal.scrollLeft || 0,
      controls,
      scrolls,
      focusIndex,
      dirty: !!syncState.hasUnsavedEdit
    };
  },

  _restoreUiState(root, state, scrollOnly=false) {
    if (!root || !state) return;
    const controls = Array.from(root.querySelectorAll('input, textarea, select'));
    (scrollOnly ? [] : state.controls || []).forEach(rec => {
      const el = controls[rec.index];
      if (!el || el.type === 'file') return;
      if (el.tagName === 'SELECT' && el.multiple && Array.isArray(rec.selected)) {
        Array.from(el.options).forEach((o, i) => { o.selected = !!rec.selected[i]; });
      } else {
        try { el.value = rec.value ?? ''; } catch (e) { /* read-only control */ }
      }
      if (Object.prototype.hasOwnProperty.call(rec, 'checked')) el.checked = !!rec.checked;
    });
    if (!scrollOnly && typeof CodexRich !== 'undefined') CodexRich.refresh();
    const all = Array.from(root.querySelectorAll('*'));
    (state.scrolls || []).forEach(rec => {
      const el = all[rec.index];
      if (!el) return;
      el.scrollTop = rec.top || 0;
      el.scrollLeft = rec.left || 0;
    });
  },

  // v39.29: all modals now participate in one lightweight history stack.
  // This covers sheets, image viewers, forms, NPCs opened from Places, and
  // similar nested flows without every feature needing bespoke Back wiring.
  open(title, body, footer='', opts={}) {
    opts = opts || {};
    const modal = document.getElementById('modal');
    const wasOpen = !!syncState.modalOpen;
    const restoreEntry = opts.__restoreEntry || null;
    const cleanOpts = { ...opts };
    delete cleanOpts.__restoreEntry;
    const next = {
      title: String(title || ''),
      body: String(body || ''),
      footer: String(footer || ''),
      opts: cleanOpts,
      uiState: restoreEntry?.uiState || null
    };

    let moved = false;
    if (wasOpen && Modal._current && !Modal._restoring && !opts.replace) {
      Modal._snapshotCurrent();
      const same = Modal._current.title === next.title
        && Modal._current.body === next.body
        && Modal._current.footer === next.footer;
      moved = Modal._current.title !== next.title;
      if (!same) {
        Modal._history.push(Modal._current);
        if (Modal._history.length > 20) Modal._history.shift();
      }
    }

    if (!wasOpen) {
      Modal._lastFocus = document.activeElement;
      Modal._history.length = 0;
    }

    Modal._current = next;
    Modal._backFn = typeof opts.onBack === 'function' ? opts.onBack : null;
    const canBack = !!Modal._backFn || Modal._history.length > 0;
    const backButton = canBack
      ? `<button class="modal-back" type="button" aria-label="Back to previous dialog" onclick="Modal.back()"><span aria-hidden="true">←</span><span>Back</span></button>`
      : '<span class="modal-back-spacer" aria-hidden="true"></span>';

    modal.innerHTML = `
      <div class="modal-head">
        ${backButton}
        <h2 id="modalTitle">${Utils.esc(next.title)}</h2>
        <button class="x" type="button" aria-label="Close all dialogs" onclick="Modal.close()">✕</button>
      </div>
      <div data-modal-body>${next.body}</div>${next.footer}`;
    // Another dialog starts at its top; it used to keep how far down the last one was.
    if (moved) modal.scrollTop = 0;

    if (typeof CodexEditor !== 'undefined') CodexEditor.mount(modal, next.opts.editor);

    syncState.modalOpen = true;
    syncState.hasUnsavedEdit = false;

    modal.querySelectorAll('input, textarea, select').forEach(control => {
      control.addEventListener('input', Modal.markDirty, { once:false });
      control.addEventListener('change', Modal.markDirty, { once:false });
      control.addEventListener('focus', () => Modal.keepFocusVisible(control), { passive: true });
    });
    Modal.bindEnterSubmit();

    document.getElementById('modalBackdrop').classList.add('active');
    if (window.App && App.linkLabels) App.linkLabels(modal);
    if (window.App && App.tuneNumberInputs) App.tuneNumberInputs(modal);
    if (window.App && App.applyGayModeView) App.applyGayModeView(modal);
    if (window.App && App.bindProfileGalleryDrag) App.bindProfileGalleryDrag(modal);
    if (typeof FreeSuggest !== 'undefined' && FreeSuggest.bind) FreeSuggest.bind(modal);
    if (typeof Board !== 'undefined' && Board.bind) Board.bind();

    document.removeEventListener('keydown', Modal._onKeydown, true);
    document.addEventListener('keydown', Modal._onKeydown, true);
    const restoreState = Modal._restoring ? next.uiState : null;
    setTimeout(() => {
      if (Modal._current !== next) return;
      const bodyRoot = modal.querySelector('[data-modal-body]');
      if (restoreState) Modal._restoreUiState(bodyRoot, restoreState);
      const bodyElements = bodyRoot ? Array.from(bodyRoot.querySelectorAll('*')) : [];
      const priorFocus = restoreState && restoreState.focusIndex >= 0 ? bodyElements[restoreState.focusIndex] : null;
      const target = priorFocus || (next.opts.editor ? modal.querySelector('h2') : Modal._focusable()[0]) || modal;
      const alreadyEditing = modal.contains(document.activeElement) && document.activeElement.matches('input,textarea,select,[contenteditable="true"]');
      if (!alreadyEditing) { try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }
      if (restoreState) {
        modal.scrollTop = restoreState.modalTop || 0;
        modal.scrollLeft = restoreState.modalLeft || 0;
        // Focus and image layout can both nudge a scroller after this tick.
        const restorePosition = () => {
          if (Modal._current !== next) return;
          Modal._restoreUiState(bodyRoot, restoreState, true);
          modal.scrollTop = restoreState.modalTop || 0;
          modal.scrollLeft = restoreState.modalLeft || 0;
        };
        requestAnimationFrame(restorePosition);
        // Give lazily decoded portraits/chart images one more chance to settle
        // without shifting the restored reading position.
        setTimeout(restorePosition, 160);
        syncState.hasUnsavedEdit = !!restoreState.dirty;
      }
    }, 0);
  },

  _focusable() {
    const modal = document.getElementById('modal');
    if (!modal) return [];
    const sel = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(modal.querySelectorAll(sel)).filter(el => el.offsetParent !== null || el === document.activeElement);
  },

  _onKeydown(e) {
    if (typeof AppImageViewer !== 'undefined' && AppImageViewer.active) return;
    if (!syncState.modalOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      Modal.dismiss();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = Modal._focusable();
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !items.includes(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  },

  markDirty() {
    syncState.hasUnsavedEdit = true;
  },

  canBack() {
    return !!Modal._backFn || Modal._history.length > 0;
  },

  // Explicit Back, Escape, and tapping outside all step back once. At the
  // root dialog they close normally. The X remains an unambiguous close-all.
  dismiss() {
    if (Modal.canBack()) Modal.back();
    else Modal.close();
  },

  back() {
    // Prefer the exact captured previous dialog. Bespoke onBack callbacks remain
    // as a fallback for screens opened without an existing modal underneath.
    const prev = Modal._history.pop();
    if (prev) {
      Modal._restoring = true;
      try {
        Modal.open(prev.title, prev.body, prev.footer, {
          ...(prev.opts || {}),
          replace: true,
          __restoreEntry: prev
        });
      } finally { Modal._restoring = false; }
      return;
    }
    if (Modal._backFn) {
      const back = Modal._backFn;
      Modal._backFn = null;
      Modal._restoring = true;
      try { back(); }
      finally { Modal._restoring = false; }
      return;
    }
    Modal.close();
  },

  close() {
    if (typeof CodexEditor !== 'undefined') CodexEditor.close();
    Modal._backFn = null;
    Modal._history.length = 0;
    Modal._current = null;
    Modal._restoring = false;
    document.removeEventListener('keydown', Modal._onKeydown, true);
    document.getElementById('modalBackdrop').classList.remove('active');
    document.getElementById('modal').innerHTML = '';
    syncState.modalOpen = false;
    syncState.hasUnsavedEdit = false;
    const back = Modal._lastFocus;
    Modal._lastFocus = null;
    if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
    if (syncState.remoteUpdateWaiting) {
      App.updateSyncPill('waiting', 'Update waiting');
      App.toast('Cloud update waiting. Pull Latest when ready.');
    }
  },

  backdrop(event) {
    if (event.target.id === 'modalBackdrop') Modal.dismiss();
  }
};

const Board = {
  key(raw) { return String(raw || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board'; },
  attr(key, defaultOpen=false) {
    const k = Board.key(key);
    const open = Object.prototype.hasOwnProperty.call(boardOpenState, k) ? boardOpenState[k] : !!defaultOpen;
    return `data-board-key="${k}" ${open ? 'open' : ''}`;
  },
  capture() {
    document.querySelectorAll('details[data-board-key]').forEach(el => {
      boardOpenState[el.dataset.boardKey] = el.open;
    });
    // v41.85: remembering which boards are open is a nicety, but capture() runs
    // as the first step of every commit — unguarded, a full storage quota threw
    // here and took the whole save with it, cloud included. iOS shares one quota
    // across localStorage and sessionStorage, so a full phone hit exactly this.
    try { sessionStorage.setItem('shacklesBoardOpenStateV13', JSON.stringify(boardOpenState)); }
    catch (e) { /* board state is a convenience; never worth failing a save */ }
  },
  bind() {
    document.querySelectorAll('details[data-board-key]').forEach(el => {
      if (el.dataset.boundBoard === '1') return;
      el.dataset.boundBoard = '1';
      el.addEventListener('toggle', () => {
        boardOpenState[el.dataset.boardKey] = el.open;
        // v41.85: remembering which boards are open is a nicety, but capture() runs
    // as the first step of every commit — unguarded, a full storage quota threw
    // here and took the whole save with it, cloud included. iOS shares one quota
    // across localStorage and sessionStorage, so a full phone hit exactly this.
    try { sessionStorage.setItem('shacklesBoardOpenStateV13', JSON.stringify(boardOpenState)); }
    catch (e) { /* board state is a convenience; never worth failing a save */ }
      });
    });
  }
};
