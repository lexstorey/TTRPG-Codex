/*
  42-confirm.js — v41.51

  Replaces the last 17 native confirm() dialogs.

  THE SPLIT
  ---------
  Not every destructive action deserves a dialog. Actions.commit already pushes
  an UndoHistory snapshot and raises a toast carrying an Undo button (see
  App._commitUndoPending in 05-app-shell.js), so anything that is purely a
  state change is already reversible in one tap. Interrupting the DM mid-session
  to ask "are you sure" about something they can undo instantly is friction for
  nothing — that is the pattern habit trackers use, and it is right here too.

  So:

    * Pure state changes  -> no dialog at all. Do it, and let the existing
      undo toast carry the escape hatch. Deleting a quest, an NPC, a marker,
      a squadron, resetting a battle.

    * Genuinely irreversible -> a styled confirm sheet, because Undo cannot put
      back what has left the device. Anything that deletes an image from cloud
      Storage, wipes the log, resets the browser, or overwrites everything from
      a backup file. UndoHistory would restore the record and leave a broken
      image reference.

  That distinction is the whole design. Undo is not a substitute for a warning
  when the thing being destroyed lives outside state.

  App.confirmSheet returns a Promise<boolean>, so call sites read as
  `if (!await App.confirmSheet({...})) return;`.
*/
(() => {
  'use strict';

  let resolver = null;

  App.confirmSheet = function(opts = {}) {
    const title = String(opts.title || 'Are you sure?');
    const body = String(opts.body || '');
    const confirmLabel = String(opts.confirmLabel || 'Delete');
    const note = String(opts.note || '');
    return new Promise(resolve => {
      // A second sheet opening over the first would strand the earlier promise
      // forever, so settle it before replacing it.
      if (resolver) { const stale = resolver; resolver = null; stale(false); }
      resolver = resolve;
      Modal.open(title, `<div class="form-grid">
        <div class="confirm-body">${Utils.esc(body)}</div>
        ${note ? `<div class="rule-note compact-rule">${Utils.esc(note)}</div>` : ''}
      </div><div class="form-actions confirm-actions">
        <button class="button danger" onclick="App._confirmSheetAnswer(true)">${Utils.esc(confirmLabel)}</button>
        <button class="button secondary" onclick="App._confirmSheetAnswer(false)">Cancel</button>
      </div>`);
      setTimeout(() => document.querySelector('#modal .confirm-actions .secondary')?.focus(), 60);
    });
  };

  App._confirmSheetAnswer = function(yes) {
    const done = resolver;
    resolver = null;
    Modal.close();
    if (typeof Haptics !== 'undefined' && yes) App.haptic('tap');
    if (done) done(!!yes);
  };

  // Dismissing the sheet any other way (backdrop, the X, the device back
  // button) has to count as "no", or the promise never settles and the caller
  // hangs silently.
  const closeInner = Modal.close.bind(Modal);
  Modal.close = function(...args) {
    const done = resolver;
    resolver = null;
    const out = closeInner(...args);
    if (done) done(false);
    return out;
  };
})();
