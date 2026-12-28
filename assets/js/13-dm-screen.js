/*
  13-dm-screen.js — v39.45 Secrecy & Plot Hooks

  This layer adds campaign-level visibility metadata to Codex records and a
  permanent d20 navigation screen. The current app uses one shared Supabase
  campaign row and a device-selected player identity, so these controls are
  table etiquette/privacy rather than cryptographic access control.
*/
(() => {
  const SECRET_TYPES = [
    ['quest', 'quests', 'Quest', r => r.title || 'Untitled quest'],
    ['npc', 'npcs', 'NPC', r => r.name || 'Unnamed NPC'],
    ['ship', 'ships', 'Ship', r => r.name || 'Unnamed ship'],
    ['location', 'locations', 'Place', r => r.name || 'Unnamed place'],
    ['map', 'maps', 'Chart', r => r.name || 'Untitled chart'],
    ['pc', 'pcs', 'Past character', r => r.name || 'Unnamed PC'],
    ['event', 'timeEvents', 'Event', r => r.name || 'Untitled event']
  ];
  const SECRET_TYPE_MAP = new Map(SECRET_TYPES.map(row => [row[0], row]));

  App.currentRosterEntry = function() {
    const name = state?.settings?.playerName || '';
    return App.rosterEntries().find(r => r && r.name === name) || null;
  };
  App.nonDmRoster = function() {
    return App.rosterEntries().filter(r => r && r.role !== 'dm');
  };
  // v41.84: the same list, minus anyone who has left the campaign. Used
  // wherever we OFFER a player to pick — sharing a secret, a plot hook, the DM
  // Screen's per-player sections. Lookups still use the full roster, so a
  // secret already shared with someone who has since gone is not silently
  // rewritten behind the DM's back.
  App.activeNonDmRoster = function() {
    return App.nonDmRoster().filter(r => (App.rosterIsActive ? App.rosterIsActive(r) : r.active !== false));
  };

  // --- v48.3 the DM password is never stored as readable text -----------
  // The campaign row is readable with the site's public key, so a DM roster
  // entry holds `dmPasswordHash`, one string, and never `dmPassword`:
  //   pbkdf2-sha256$<rounds>$<salt>$<hash>$<set|moved>$<when>   a password
  //   off$<when>                                                removed by the DM
  // "set" was chosen by the DM; "moved" was made from the readable value an
  // older version left (App.secureDmPassword, on the DM's first unlock). It is
  // one string so a merge can never pair one password's salt with another's hash.
  //
  // Devices still on an older version keep the field and read "no password", so
  // the DM can always get in there. A stale one can still put the readable value
  // back (an old backup restored, or a merge with no base), so:
  //   · beside a hash, a readable value is always dropped (tidy), wherever a
  //     state comes in or goes out;
  //   · between two hashes, one the DM set beats one that was moved, then the
  //     newer wins (newest), so an old copy can't bring back an old password;
  //   · a cloud row that had the readable value back is saved clean (cleanRow).
  const PW_ROUNDS = 600000;
  const pwB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const pwBytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const pwDerive = async (password, salt, rounds) => {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return pwB64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256));
  };
  const pwRead = value => {
    const p = String(value || '').split('$');
    if (p[0] === 'off') return { off: true, kind: 'set', at: p[1] || '' };
    if (p[0] === 'pbkdf2-sha256' && p.length === 6) return { rounds: Number(p[1]), salt: p[2], hash: p[3], kind: p[4], at: p[5] };
    return null;
  };
  const DmPassword = window.DmPassword = {
    async make(password, kind = 'set') {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      return ['pbkdf2-sha256', PW_ROUNDS, pwB64(salt), await pwDerive(String(password), salt, PW_ROUNDS), kind, new Date().toISOString()].join('$');
    },
    off: () => `off$${new Date().toISOString()}`,
    has(entry) {
      if (!entry) return false;
      if (entry.dmPasswordHash) return !pwRead(entry.dmPasswordHash)?.off;
      return typeof entry.dmPassword === 'string' && entry.dmPassword.length > 0;
    },
    async matches(entry, typed) {
      if (!typed || !DmPassword.has(entry)) return false;
      if (!entry.dmPasswordHash) return typed === entry.dmPassword;   // not moved yet
      const v = pwRead(entry.dmPasswordHash);
      if (!v) return false;
      try { return await pwDerive(typed, pwBytes(v.salt), v.rounds) === v.hash; } catch (e) { return false; }
    },
    newest(a, b) {
      if (!a || !b || a === b) return a || b || '';
      const x = pwRead(a) || {}, y = pwRead(b) || {};
      if ((x.kind === 'moved') !== (y.kind === 'moved')) return x.kind === 'moved' ? b : a;
      return String(x.at || '') > String(y.at || '') ? a : b;
    },
    // One roster entry, in place. A readable value with no hash is left for the
    // DM's unlock to move: dropping it would open the seat.
    tidy(entry) {
      if (!entry) return entry;
      if (entry.role !== 'dm') { delete entry.dmPassword; delete entry.dmPasswordHash; return entry; }
      if (typeof entry.dmPasswordHash !== 'string' || !entry.dmPasswordHash) delete entry.dmPasswordHash;
      if (entry.dmPasswordHash || typeof entry.dmPassword !== 'string' || !entry.dmPassword) delete entry.dmPassword;
      return entry;
    },
    tidyRoster(list) { (Array.isArray(list) ? list : []).forEach(DmPassword.tidy); return list; },
    // For a copy that leaves this device as a file: neither form.
    strip(list) { (Array.isArray(list) ? list : []).forEach(r => { if (r) { delete r.dmPassword; delete r.dmPasswordHash; } }); return list; },
    // For a whole campaign about to be written somewhere without anyone unlocking it.
    async seal(list) {
      for (const r of (Array.isArray(list) ? list : [])) {
        if (r && r.role === 'dm' && r.dmPassword && !r.dmPasswordHash) r.dmPasswordHash = await DmPassword.make(r.dmPassword, 'moved');
        DmPassword.tidy(r);
      }
      return list;
    },
    // A restored backup takes the password this campaign has now. Only a
    // campaign that never had one takes the file's (files from before v48.3).
    // Returns what goes on the restored DM entry.
    async forRestore(list, current) {
      const from = current && (current.dmPassword || current.dmPasswordHash) ? current : pwSeat(list);
      const kept = { role: 'dm', dmPassword: from?.dmPassword, dmPasswordHash: from?.dmPasswordHash };
      await DmPassword.seal([kept]);
      DmPassword.strip(list);
      return kept.dmPasswordHash ? { dmPasswordHash: kept.dmPasswordHash } : {};
    },
    // Put a hash on the DM's entry and save, in one commit with no Undo: the
    // snapshot an Undo would go back to is the one with the old password in it.
    put(hash, label) {
      const dm = App.dmRosterEntry();
      if (!dm) return Promise.resolve(false);
      // Always stamped after the one it replaces, whatever this device's clock says.
      const was = pwRead(dm.dmPasswordHash)?.at || '';
      if (was && pwRead(hash).at <= was) hash = hash.slice(0, hash.lastIndexOf('$') + 1) + new Date(Date.parse(was) + 1).toISOString();
      dm.dmPasswordHash = hash;
      delete dm.dmPassword;
      const saved = Actions.commit(label, {});
      App._commitUndoPending = null;
      if (UndoHistory.peekLabel() === label) UndoHistory.stack.shift();
      UndoHistory.persist();
      scrubUndo();
      return saved;
    }
  };
  // Earlier Undo steps on this device hold whole campaigns, readable value included.
  function scrubUndo() {
    if (!pwSeat(state?.roster)?.dmPasswordHash) return;
    let found = false;
    [UndoHistory.baseline, ...UndoHistory.stack.flatMap(e => [e.snapshot, e.after])].forEach(s => (s?.roster || []).forEach(r => {
      if (r && r.dmPassword) { delete r.dmPassword; found = true; }
    }));
    if (found) UndoHistory.persist();
  }
  const pwSeat = list => (Array.isArray(list) ? list : []).find(r => r && r.role === 'dm') || null;

  // A cloud row, before it is used. True if it held something that must not stay there.
  function cleanRow(row) {
    const list = row?.data?.roster;
    if (!Array.isArray(list)) return false;
    let dirty = false;
    list.forEach(r => {
      if (!r || !(r.dmPassword || r.dmPasswordHash)) return;
      if (r.role === 'dm') {
        const of = entry => (entry && String(entry.id) === String(r.id) && entry.dmPasswordHash) || '';
        // What the cloud held last time, and what the DM has set here since.
        const here = of(pwSeat(state?.roster));
        const known = DmPassword.newest(of(pwSeat(Store._syncBase?.roster)), pwRead(here)?.kind === 'moved' ? '' : here);
        const best = DmPassword.newest(known, r.dmPasswordHash);
        if (best && best !== r.dmPasswordHash) { r.dmPasswordHash = best; dirty = true; }
      }
      const readable = !!r.dmPassword;
      DmPassword.tidy(r);
      if (readable && !r.dmPassword) dirty = true;
    });
    return dirty;
  }
  let firstPullDone = () => {};
  const firstPull = new Promise(resolve => { firstPullDone = resolve; });
  const pullInner = Store.pullCloud;
  Store.pullCloud = async function(...args) {
    try { return await pullInner.apply(this, args); } finally { firstPullDone(); }
  };
  const applyRowInner = Store.applyCloudRow;
  Store.applyCloudRow = function(row, opts) {
    const dirty = cleanRow(row);
    const applied = applyRowInner.call(this, row, opts);
    if (applied) {
      scrubUndo();
      // A merge saves itself (localAhead); otherwise save the clean copy over it.
      if (dirty && !state.meta?.localAhead) setTimeout(() => Store.saveCloud({ changeSummary: 'Kept the DM password unreadable' }), 0);
    }
    firstPullDone();
    return applied;
  };
  const retrySaveInner = Store._mergeAndRetrySave;
  Store._mergeAndRetrySave = function(row, ...rest) { cleanRow(row); return retrySaveInner.call(this, row, ...rest); };
  const payloadInner = Store.cloudPayload;
  Store.cloudPayload = function(...args) {
    const payload = payloadInner.apply(this, args);
    DmPassword.tidyRoster(payload.roster);
    return payload;
  };
  const mergeRecordInner = Store.mergeRecord;
  Store.mergeRecord = function(base, local, remote) {
    const out = mergeRecordInner.call(this, base, local, remote);
    const holds = r => !!r && (!!r.dmPassword || !!r.dmPasswordHash);
    if (!holds(local) && !holds(remote)) return out;
    if (out.role === 'dm') {
      const theirs = remote?.dmPasswordHash || '';
      let mine = local?.dmPasswordHash || '';
      if (base && mine === (base.dmPasswordHash || '')) mine = '';     // not changed here
      // Moved here from a password an older device has since replaced: theirs stands,
      // and the next unlock moves it.
      if (pwRead(mine)?.kind === 'moved' && !theirs && remote?.dmPassword && remote.dmPassword !== base?.dmPassword) {
        mine = '';
        out.dmPassword = remote.dmPassword;
      }
      out.dmPasswordHash = DmPassword.newest(mine, theirs);
    }
    return DmPassword.tidy(out);
  };

  // Move a readable password to a hash, once: the first time the DM is in the seat,
  // whether they typed it just now or this device remembered them. Waits for the
  // visit's first cloud copy, so a password changed elsewhere is not moved twice.
  let securing = null;
  App.secureDmPassword = function() {
    const due = () => {
      const dm = App.dmRosterEntry();
      return dm && dm.dmPassword && !dm.dmPasswordHash && App.selectedProfileIsDM() && App._dmUnlocked.has(String(dm.id)) ? dm : null;
    };
    if (securing || !due()) return securing || Promise.resolve(false);
    securing = (async () => {
      try {
        if (cloudReady && state.settings.autoPull !== false) await Promise.race([firstPull, new Promise(r => setTimeout(r, 6000))]);
        const readable = due()?.dmPassword;
        if (!readable) return false;
        const hash = await DmPassword.make(readable, 'moved');
        // Never drop the readable value for a hash that would not let the DM in.
        if (!await DmPassword.matches({ dmPasswordHash: hash }, readable)) return false;
        if (due()?.dmPassword !== readable) return false;                // replaced meanwhile
        return await DmPassword.put(hash, 'Stored the DM password safely');
      } catch (e) {
        console.warn('The DM password could not be moved yet; it will be tried at the next unlock.');
        return false;
      } finally { securing = null; }
    })();
    return securing;
  };

  // --- v39.52 DM password lock ------------------------------------------
  // A DM profile may set an optional password. While a password is set and the
  // current session hasn't been unlocked, selecting/switching to that DM
  // profile is stopped by a lock prompt, and — critically — App.isDM() reports
  // false so no DM-only or secret content renders until the password is
  // entered. This is table etiquette, not cryptographic security: the shared
  // campaign row is readable by anyone with cloud access, and dev mode
  // bypasses the lock (and can set a new password, which is the way back in
  // when it is forgotten). Dev mode is deliberately exempt so a developer is
  // never locked out of their own app.
  // v41.74: the unlock used to live only in memory, so every refresh asked for
  // the password again. It is now remembered per campaign for the same window
  // the crew profile already uses, and can be dropped with Lock DM.
  const DM_UNLOCK_COOKIE = 'shackles_dm_unlocked';
  const DM_UNLOCK_TTL_HOURS = 168;
  App._dmUnlocked = App._dmUnlocked || new Set();       // DM roster ids unlocked
  (function restoreDmUnlock() {
    try {
      const raw = App.getCookie(Campaign.localKey(DM_UNLOCK_COOKIE)) || '';
      raw.split(',').map(s => s.trim()).filter(Boolean).forEach(id => App._dmUnlocked.add(id));
    } catch (e) { /* a blocked cookie just means asking again */ }
  })();
  const rememberDmUnlock = () => {
    try {
      App.setCookie(Campaign.localKey(DM_UNLOCK_COOKIE), [...App._dmUnlocked].join(','), DM_UNLOCK_TTL_HOURS);
    } catch (e) { /* not fatal: the unlock still holds for this session */ }
  };
  App.dmRosterEntry = function() {
    return App.rosterEntries().find(r => r && r.role === 'dm') || null;
  };
  App.dmHasPassword = function(entry = App.dmRosterEntry()) {
    return DmPassword.has(entry);
  };
  // Is the *currently selected* profile a DM whose password gate is satisfied?
  App.isDmUnlocked = function() {
    if (devMode) return true;
    const dm = App.dmRosterEntry();
    if (!dm) return false;
    if (!App.dmHasPassword(dm)) return true;             // no password set → open
    return App._dmUnlocked.has(String(dm.id));
  };
  App.markDmUnlocked = function(entry = App.dmRosterEntry()) {
    if (entry) { App._dmUnlocked.add(String(entry.id)); rememberDmUnlock(); }
  };
  App.relockDm = function() {
    const dm = App.dmRosterEntry();
    if (dm) App._dmUnlocked.delete(String(dm.id));
    rememberDmUnlock();
  };
  // v41.74: hand the DM a way to drop the remembered unlock on a shared device.
  App.lockDmNow = function() {
    App.relockDm();
    App.toast('DM locked. The password is needed again.');
    Render.all();
  };
  // Gate the canonical DM check. Selecting the DM profile only grants DM powers
  // once the (optional) password has been entered this session.
  const baseIsDM = App.isDM.bind(App);
  App.isDM = function() {
    if (devMode) return true;
    if (!baseIsDM()) return false;
    return App.isDmUnlocked();
  };
  // A profile is "the DM identity" regardless of lock state — used to decide
  // whether a password prompt is needed at selection time.
  App.selectedProfileIsDM = function() {
    return !!state?.settings?.playerName && state.settings.playerName === App.dmName();
  };

  // Intercept the two identity entry points so switching to a password-locked
  // DM profile shows the lock before DM powers apply. The lock's submit/cancel
  // then finishes or reverts the switch.
  const originalSelectPlayer = App.selectPlayer.bind(App);
  App.selectPlayer = function(name) {
    const previous = state?.settings?.playerName || '';
    const result = originalSelectPlayer(name);
    if (App.needsDmUnlock()) App.openDmLock(previous);
    else App.secureDmPassword();
    return result;
  };
  const originalSavePlayerSettings = Actions.savePlayerSettings.bind(Actions);
  Actions.savePlayerSettings = function(name, manual = false) {
    const previous = state?.settings?.playerName || '';
    const result = originalSavePlayerSettings(name, manual);
    if (App.needsDmUnlock()) App.openDmLock(previous);
    else App.secureDmPassword();
    return result;
  };
  // On boot, a remembered DM cookie must also pass the lock. ensurePlayerSelected
  // runs at startup after state is loaded; gate it there too.
  const originalEnsurePlayerSelected = App.ensurePlayerSelected.bind(App);
  App.ensurePlayerSelected = function() {
    const result = originalEnsurePlayerSelected();
    if (App.needsDmUnlock()) App.openDmLock('');
    else App.secureDmPassword();
    return result;
  };


  App.needsDmUnlock = function() {
    if (devMode) return false;
    if (!App.selectedProfileIsDM()) return false;
    const dm = App.dmRosterEntry();
    return App.dmHasPassword(dm) && !App._dmUnlocked.has(String(dm.id));
  };
  App._dmLockReturn = null;   // profile to fall back to if the lock is cancelled
  App.openDmLock = function(previousProfile = '') {
    App._dmLockReturn = previousProfile || '';
    const gate = document.getElementById('dmLockGate');
    if (!gate) return;
    const err = document.getElementById('dmLockError');
    const input = document.getElementById('dmLockPassword');
    if (err) err.hidden = true;
    if (input) input.value = '';
    gate.classList.add('active');
    document.body.style.overflow = 'hidden';
    setTimeout(() => input?.focus(), 0);
  };
  App.closeDmLock = function() {
    const gate = document.getElementById('dmLockGate');
    if (gate) gate.classList.remove('active');
    document.body.style.overflow = '';
  };
  App.submitDmLock = async function(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('dmLockPassword');
    const err = document.getElementById('dmLockError');
    const dm = App.dmRosterEntry();
    const entered = input ? input.value : '';
    if (err) err.hidden = true;
    const right = await DmPassword.matches(dm, entered);
    // Checking takes a moment; the lock may have been cancelled meanwhile.
    if (!document.getElementById('dmLockGate')?.classList.contains('active')) return;
    if (right) {
      App.markDmUnlocked(dm);
      App._dmLockReturn = null;
      App.closeDmLock();
      Store.saveLocal();
      App.renderNav?.();
      Render.all();
      App.toast(`DM seat unlocked. Signed in as ${App.displayName(state.settings.playerName) || dm.name}.`);
      App.secureDmPassword();
    } else {
      if (err) err.hidden = false;
      if (input) { input.value = ''; input.focus(); }
    }
  };
  // v40.25: DM quick sign-in on the player gate. Typing the DM password
  // directly signs in as the DM profile and unlocks the seat in one step,
  // instead of tapping the DM name and then answering the lock prompt. The
  // form only appears when a DM password is actually set — without one,
  // tapping the DM name is already a single step. Same table-privacy gate as
  // the lock itself, not real security.
  App.updatePlayerGateDmForm = function() {
    const form = document.getElementById('playerGateDmForm');
    if (!form) return;
    const dm = App.dmRosterEntry();
    const show = !!(dm && App.dmHasPassword(dm) && !devMode);
    form.hidden = !show;
    const err = document.getElementById('playerGateDmError');
    const input = document.getElementById('playerGateDmPassword');
    if (err) err.hidden = true;
    if (input) input.value = '';
  };
  App.submitPlayerGateDm = async function(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('playerGateDmPassword');
    const err = document.getElementById('playerGateDmError');
    const dm = App.dmRosterEntry();
    const entered = input ? input.value : '';
    if (dm && App.isCrewName(dm.name) && await DmPassword.matches(dm, entered)) {
      App.markDmUnlocked(dm);
      if (input) input.value = '';
      App.selectPlayer(dm.name);   // already unlocked, so no lock prompt follows
      App.toast(`DM seat unlocked. Signed in as ${App.displayName(dm.name) || dm.name}.`);
    } else {
      if (err) err.hidden = false;
      if (input) { input.value = ''; input.focus(); }
    }
  };
  const originalOpenPlayerGate = App.openPlayerGate.bind(App);
  App.openPlayerGate = function() {
    const result = originalOpenPlayerGate();
    App.updatePlayerGateDmForm();
    return result;
  };

  // Backing out of the lock returns to whichever profile was active before, or
  // reopens the sign-in gate if there was none.
  App.cancelDmLock = function() {
    const fallback = App._dmLockReturn || '';
    App._dmLockReturn = null;
    App.closeDmLock();
    if (fallback && App.isCrewName(fallback)) {
      state.settings.playerName = fallback;
      App.setCookie(Campaign.localKey(PLAYER_COOKIE), fallback, PLAYER_TTL_HOURS);
      Store.saveLocal();
      App.renderNav?.();
      Render.all();
    } else {
      state.settings.playerName = '';
      App.setCookie(Campaign.localKey(PLAYER_COOKIE), '', -1);
      Store.saveLocal();
      App.openPlayerGate?.();
    }
  };

  Utils.normaliseSecretIds = function(values, roster = App.rosterEntries()) {
    const byName = new Map(roster.map(r => [String(r.name || '').toLocaleLowerCase(), r.id]));
    const valid = new Set(roster.filter(r => r.role !== 'dm').map(r => String(r.id)));
    const out = [];
    (Array.isArray(values) ? values : []).forEach(raw => {
      let id = String(raw || '').trim();
      if (!id) return;
      if (!valid.has(id)) id = byName.get(id.toLocaleLowerCase()) || '';
      if (id && valid.has(id) && !out.includes(id)) out.push(id);
    });
    return out;
  };
  Utils.canViewSecret = function(record) {
    if (!record || record.secret !== true) return true;
    if (App.isDM()) return true;
    const current = App.currentRosterEntry();
    if (!current || current.role === 'dm') return false;
    return Utils.normaliseSecretIds(record.secretKnownBy).includes(String(current.id));
  };
  Utils.secretKnownBy = function(record) {
    const ids = Utils.normaliseSecretIds(record?.secretKnownBy);
    return App.nonDmRoster().filter(r => ids.includes(String(r.id)));
  };
  Utils.secretRecordFor = function(type, id) {
    const def = SECRET_TYPE_MAP.get(type);
    if (!def) return null;
    return (state[def[1]] || []).find(r => String(r.id) === String(id)) || null;
  };
  Utils.secretRecords = function() {
    const rows = [];
    SECRET_TYPES.forEach(([type, key, kind, nameFn]) => {
      (state[key] || []).forEach(record => {
        if (!record || record.secret !== true) return;
        rows.push({ type, kind, record, id:String(record.id), name:nameFn(record) });
      });
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity:'base' }));
  };
  Utils.readSecretAccess = function(prefix, record = null) {
    const secret = !!document.getElementById(`${prefix}Secret`)?.checked;
    const current = App.currentRosterEntry();
    const playerCreator = (!App.isDM() && current && current.role !== 'dm') ? String(current.id) : '';
    const creatorId = String(record?.secretCreatedBy || playerCreator || '');
    const selected = [...document.querySelectorAll(`[data-secret-known-prefix="${prefix}"]:checked`)]
      .map(el => String(el.value || '')).filter(Boolean);
    // A player who creates or edits a secret cannot accidentally hide it from
    // themselves, and the original player creator remains included forever
    // while the record stays Secret.
    if (secret && !App.isDM() && current && current.role !== 'dm' && !selected.includes(String(current.id))) selected.push(String(current.id));
    if (secret && creatorId && !selected.includes(creatorId)) selected.push(creatorId);
    return {
      secret,
      visible: !secret,
      secretKnownBy: secret ? Utils.normaliseSecretIds(selected) : [],
      secretCreatedBy: secret ? creatorId : ''
    };
  };
  Utils.applySecretAccess = function(record, prefix) {
    if (!record) return record;
    Object.assign(record, Utils.readSecretAccess(prefix, record));
    Utils.invalidateDerivedCaches?.();
    return record;
  };

  // v39.51: a real faceted d20 drawn as SVG replaces the old clip-path blob.
  // The projection is a front-on icosahedron: outer hexagonal silhouette, a
  // central triangular face carrying the 20, and facet lines to each vertex.
  Components.d20Emblem = function(cls = '') {
    return `<span class="dm-emblem${cls ? ` ${cls}` : ''}" aria-hidden="true"><svg viewBox="0 0 64 64" focusable="false">
      <defs>
        <linearGradient id="d20FaceGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3cd74"/><stop offset="1" stop-color="#b3801f"/></linearGradient>
        <linearGradient id="d20CoreGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eebd5c"/><stop offset="1" stop-color="#a06f1c"/></linearGradient>
      </defs>
      <polygon points="32,3 57.1,17.5 57.1,46.5 32,61 6.9,46.5 6.9,17.5" fill="url(#d20FaceGrad)" stroke="#33210a" stroke-width="2.4" stroke-linejoin="round"/>
      <g stroke="#33210a" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" fill="none" opacity=".8">
        <path d="M32 13.6 32 3M32 13.6 6.9 17.5M32 13.6 57.1 17.5M13.4 44 6.9 17.5M13.4 44 6.9 46.5M13.4 44 32 61M50.6 44 57.1 17.5M50.6 44 57.1 46.5M50.6 44 32 61"/>
      </g>
      <polygon points="32,13.6 13.4,44 50.6,44" fill="url(#d20CoreGrad)" stroke="#33210a" stroke-width="2.2" stroke-linejoin="round"/>
      <text x="32" y="39.5" text-anchor="middle" font-size="15.5" font-weight="900" fill="#2b1a06">20</text>
    </svg></span>`;
  };
  Components.secretPersonAvatar = function(r) {
    const src = App.rosterPrimarySrc(r);
    const initial = String(r.character || r.name || '?').trim().charAt(0).toLocaleUpperCase() || '?';
    return src
      ? `<span class="secret-person-avatar"><img src="${Utils.esc(src)}" alt="" loading="lazy"></span>`
      : `<span class="secret-person-avatar">${Utils.esc(initial)}</span>`;
  };
  const SECRET_LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';

  Components.secretAccessFields = function(record = {}, prefix = 'record') {
    const selected = new Set(Utils.normaliseSecretIds(record.secretKnownBy));
    const current = App.currentRosterEntry();
    const creatorId = String(record.secretCreatedBy || '');
    if (creatorId) selected.add(creatorId);
    if (record.secret && !App.isDM() && current && current.role !== 'dm') selected.add(String(current.id));
    const roster = App.activeNonDmRoster();
    const people = roster.map(r => {
      const isCreator = !!creatorId && String(r.id) === creatorId;
      const isCurrentPlayer = !!(!App.isDM() && current && current.role !== 'dm' && String(r.id) === String(current.id));
      const forced = isCreator || isCurrentPlayer;
      const checked = selected.has(String(r.id)) || forced;
      const char = String(r.character || '').trim();
      const fixedLabel = isCreator ? ' · creator' : isCurrentPlayer ? ' · you' : '';
      return `<label class="secret-person-option${isCurrentPlayer ? ' is-self' : ''}${isCreator ? ' is-creator' : ''}">
        <input type="checkbox" value="${Utils.esc(r.id)}" data-secret-known-prefix="${Utils.esc(prefix)}" ${checked ? 'checked' : ''} ${forced ? 'disabled' : ''}>
        ${Components.secretPersonAvatar(r)}
        <span class="secret-person-text"><b>${Utils.esc(r.name || 'Player')}</b>${char ? `<small>${Utils.esc(char)}${fixedLabel}</small>` : `<small>No character name set${fixedLabel}</small>`}</span>
      </label>`;
    }).join('') || '<div class="empty empty-compact">No player profiles are available.</div>';
    return `<section class="secret-access-panel" data-secret-panel="${Utils.esc(prefix)}">
      <label class="secret-master-toggle"><input id="${Utils.esc(prefix)}Secret" type="checkbox" ${record.secret ? 'checked' : ''} onchange="App.toggleSecretAccess('${Utils.esc(prefix)}')"><span class="secret-lock-icon" aria-hidden="true">${SECRET_LOCK_SVG}</span><span><b>Secret</b><small>Only selected players, the DM and Dev can see this entry.</small></span></label>
      <div class="secret-known-picker" id="${Utils.esc(prefix)}SecretPeople" ${record.secret ? '' : 'hidden'}>
        <div class="secret-known-heading">Players who know</div>
        <div class="secret-person-grid">${people}</div>
        <div class="field-hint">The creator is always included. The DM and Dev always have access and are not listed.</div>
      </div>
    </section>`;
  };
  App.toggleSecretAccess = function(prefix) {
    const on = !!document.getElementById(`${prefix}Secret`)?.checked;
    const panel = document.getElementById(`${prefix}SecretPeople`);
    if (panel) panel.hidden = !on;
  };
  Components.secretChip = record => record?.secret ? '<span class="chip secret-chip">◆ Secret</span>' : '';
  Utils.canViewEventDetails = event => !event?.secret || Utils.canViewSecret(event);
  Utils.eventDisplayName = event => Utils.canViewEventDetails(event) ? String(event?.name || 'Untitled event') : 'Secret Event';
  App.openTimeEvent = function(id) {
    const event = (state.timeEvents || []).find(row => String(row.id) === String(id));
    if (!event) return;
    if (!Utils.canViewEventDetails(event)) return App.toast('This is a Secret Event.');
    Forms.timeEvent(id);
  };

  // Upgrade loaded/local/cloud state after the existing migration has done its work.
  if (!Array.isArray(DefaultState.plotHooks)) DefaultState.plotHooks = [];
  const originalUpgradeState = Store.upgradeState.bind(Store);
  Store.upgradeState = function(target) {
    originalUpgradeState(target);
    if (!Array.isArray(target.plotHooks)) target.plotHooks = [];
    if (!Array.isArray(target.dayPasses)) target.dayPasses = [];
    // v41.57: handouts, and the quest links pointing at them. Runs on fresh
    // installs too, so the Codex has a well-formed array before first render.
    if (!Array.isArray(target.handouts)) target.handouts = [];
    target.handouts.forEach(h => {
      h.name = String(h.name || '');
      h.notes = String(h.notes || '');
      h.secret = h.secret === true;
      h.visible = !h.secret;
    });
    {
      const live = new Set(target.handouts.map(h => String(h.id)));
      (target.quests || []).forEach(q => {
        if (!Array.isArray(q.handoutIds)) q.handoutIds = [];
        // A link to a deleted handout would otherwise linger forever.
        q.handoutIds = q.handoutIds.map(String).filter(id => live.has(id));
      });
    }
    // v41.44: chart levels. Runs on fresh installs too, so a brand-new device
    // has a base level on every chart before the first render rather than only
    // after the first cloud pull.
    (target.maps || []).forEach(m => Utils.normalizeMapLevels(m));
    // v41.45: the fleet combat sheet. Runs on fresh boot too, so the Fleet
    // screen always has a well-formed sheet to render before any cloud pull.
    if (!target.fleetSheet || typeof target.fleetSheet !== 'object' || Array.isArray(target.fleetSheet)) {
      target.fleetSheet = Utils.clone(DefaultState.fleetSheet);
    }
    const fs = target.fleetSheet;
    fs.name = String(fs.name || '');
    fs.doctrine = String(fs.doctrine || '');
    if (!Array.isArray(fs.characters)) fs.characters = [];
    if (!Array.isArray(fs.squadrons)) fs.squadrons = [];
    if (!fs.flagship || typeof fs.flagship !== 'object' || Array.isArray(fs.flagship)) {
      fs.flagship = Utils.clone(DefaultState.fleetSheet.flagship);
    }
    // v41.74: a departed profile with no Fallen PC record gets one, so it stops
    // being invisible in both lists. Marked so a deliberately deleted record is
    // not recreated on the next pass.
    (target.roster || []).forEach(r => {
      if (!r || r.role === 'dm' || r.active !== false || r.retiredPcMade) return;
      const name = String(r.character || '').trim() || String(r.name || '').trim();
      if (!name) return;
      target.pcs = target.pcs || [];
      if (!target.pcs.some(pc => pc.fromRosterId === r.id)) {
        target.pcs.push({
          id: Utils.uid('pc'), fromRosterId: r.id, name,
          aliases: Utils.cleanAliases(r.aliases || [], [name]),
          level: '', charClass: '', outcome: 'Retired',
          reason: `${r.name} left the campaign.`,
          imageUrl: r.imageUrl || '', imagePath: r.imagePath || ''
        });
      }
      r.retiredPcMade = true;
    });

    // v41.67: typed-in flagship hits/damage become ship type + armament.
    // Fleet is a window property (39-fleet.js), so this guard is real.
    if (typeof Fleet !== 'undefined' && Fleet.normalizeFlagship) Fleet.normalizeFlagship(fs.flagship);
    // v41.47: Fleet shipped as a nav key that no saved menu contained, so the
    // button was invisible until someone went hunting in the customiser. Seed
    // it into every stored menu ONCE, just before More, then never again --
    // so anyone who deliberately hides it keeps it hidden.
    if (target.fleetNavSeeded !== true) {
      const prefs = target.userPrefs && typeof target.userPrefs === 'object' ? target.userPrefs : null;
      if (prefs) {
        Object.values(prefs).forEach(pref => {
          const nav = pref && pref.nav;
          if (!nav || !Array.isArray(nav.shown) || nav.shown.includes('fleet')) return;
          const at = nav.shown.indexOf('more');
          if (at >= 0) nav.shown.splice(at, 0, 'fleet'); else nav.shown.push('fleet');
          if (Array.isArray(nav.order) && !nav.order.includes('fleet')) {
            const o = nav.order.indexOf('more');
            if (o >= 0) nav.order.splice(o, 0, 'fleet'); else nav.order.push('fleet');
          }
        });
      }
      target.fleetNavSeeded = true;
    }
    const roster = Array.isArray(target.roster) ? target.roster : [];
    // v39.52: the optional DM password lives on the DM roster entry; players never
    // carry one. v48.3: as a hash, and never as readable text beside one.
    DmPassword.tidyRoster(roster);
    const normaliseIds = values => Utils.normaliseSecretIds(values, roster);
    SECRET_TYPES.forEach(([, key]) => {
      (target[key] || []).forEach(record => {
        record.secret = record.secret === true;
        record.visible = !record.secret;
        record.secretKnownBy = normaliseIds(record.secretKnownBy);
        if (typeof record.secretCreatedBy !== 'string') record.secretCreatedBy = '';
      });
    });
    target.plotHooks = target.plotHooks.filter(Boolean).map(hook => ({
      id: String(hook.id || Utils.uid('hook')),
      title: String(hook.title || '').trim(),
      status: ['Open','In Progress','Resolved','Archived'].includes(hook.status) ? hook.status : 'Open',
      notes: String(hook.notes || ''),
      ownerId: String(hook.ownerId || ''),
      sharedWith: normaliseIds(hook.sharedWith).filter(id => id !== String(hook.ownerId || '')),
      createdDay: Utils.int(hook.createdDay, target.campaign?.currentDay || 1),
      updatedAt: String(hook.updatedAt || '')
    })).filter(hook => hook.title);
  };

  // Permanent d20 navigation item. Like More, it is forced visible and cannot
  // be removed from menu customisation.
  App.NAV_DEFS.dmscreen = {
    label: 'DM Screen', screen: 'dmscreen', locked: true,
    // v39.55: a clean outline d20 that reads at 20px and matches the other
    // stroke-only nav glyphs. Hexagonal silhouette, a central "up" top face,
    // and facet lines from each face corner to the two nearest die vertices so
    // all six outer points read as a proper icosahedron rather than a blob.
    icon: '<path d="M12 2.4L20.5 7.2V16.8L12 21.6L3.5 16.8V7.2Z"></path><path d="M12 6.4L17 15H7Z"></path><path d="M12 6.4L12 2.4M12 6.4L3.5 7.2M12 6.4L20.5 7.2M7 15L3.5 16.8M7 15L3.5 7.2M17 15L20.5 16.8M17 15L20.5 7.2M7 15L12 21.6M17 15L12 21.6"></path>'
  };
  Object.values(App.NAV_TEMPLATES).forEach(template => {
    if (!template.shown.includes('dmscreen')) {
      const moreAt = template.shown.indexOf('more');
      template.shown.splice(moreAt >= 0 ? moreAt : template.shown.length, 0, 'dmscreen');
    }
  });
  const originalGetNavPrefs = App.getNavPrefs.bind(App);
  const forceDmScreenBeforeMore = list => {
    const ordered = (Array.isArray(list) ? list : []).filter(key => key !== 'dmscreen');
    const moreAt = ordered.indexOf('more');
    ordered.splice(moreAt >= 0 ? moreAt : ordered.length, 0, 'dmscreen');
    return ordered;
  };
  App.getNavPrefs = function(name) {
    const nav = originalGetNavPrefs(name);
    // Force the button into every saved layout as well as every template. This
    // also repairs old profiles that had it appended after More on first load.
    nav.order = forceDmScreenBeforeMore(nav.order);
    nav.shown = forceDmScreenBeforeMore(nav.shown);
    return nav;
  };

  // Add secrecy controls to every first-class Codex editor without duplicating
  // each large form implementation.
  const withVisibleFormState = (keys, fn) => {
    if (App.isDM()) return fn();
    const saved = {};
    keys.forEach(key => { saved[key] = state[key]; state[key] = (state[key] || []).filter(Utils.canViewSecret); });
    Utils.invalidateDerivedCaches?.();
    try { return fn(); }
    finally { keys.forEach(key => { state[key] = saved[key]; }); Utils.invalidateDerivedCaches?.(); }
  };
  const formDefs = [
    ['quest','quests','q'], ['npc','npcs','n'], ['ship','ships','shipSecret'],
    ['location','locations','locSecret'], ['map','maps','mapSecret'], ['pc','pcs','pcSecret'],
    ['timeEvent','timeEvents','eventSecret']
  ];
  formDefs.forEach(([formName, collection, prefix]) => {
    const original = Forms[formName];
    if (typeof original !== 'function') return;
    Forms[formName] = function(id, ...rest) {
      const record = id ? (state[collection] || []).find(x => String(x.id) === String(id)) : {};
      if (id && record && !Utils.canViewSecret(record)) return App.toast('That secret is not shared with this profile.');
      const result = formName === 'ship'
        ? withVisibleFormState(['ships','npcs'], () => original.call(Forms, id, ...rest))
        : original.call(Forms, id, ...rest);
      // Quest and Time Event had old single Secret checkboxes; replace them
      // with the full player-access picker used by the rest of the Codex.
      if (formName === 'quest') document.getElementById('qSecret')?.closest('.check-row')?.remove();
      if (formName === 'timeEvent') document.getElementById('eSecret')?.closest('.check-row')?.remove();
      const modal = document.getElementById('modal');
      const actions = modal?.querySelector('.form-actions');
      if (actions && !modal.querySelector(`[data-secret-panel="${prefix}"]`)) {
        actions.insertAdjacentHTML('beforebegin', Components.secretAccessFields(record || {}, prefix));
      }
      return result;
    };
  });

  // Apply picker values immediately before the existing save commits. This
  // keeps all established image compression, validation, and cloud behaviour.
  const saveDefs = [
    ['saveQuest','quests','q'], ['saveNpc','npcs','n'], ['saveShip','ships','shipSecret'],
    ['saveLocation','locations','locSecret'], ['saveMap','maps','mapSecret'], ['savePc','pcs','pcSecret'],
    ['saveTimeEvent','timeEvents','eventSecret']
  ];
  saveDefs.forEach(([actionName, collection, prefix]) => {
    const original = Actions[actionName];
    if (typeof original !== 'function') return;
    Actions[actionName] = async function(id, ...rest) {
      const before = new Set((state[collection] || []).map(x => String(x.id)));
      const existing = id ? (state[collection] || []).find(x => String(x.id) === String(id)) : null;
      const access = Utils.readSecretAccess(prefix, existing);
      const originalCommit = Actions.commit;
      Actions.commit = async function(action, details, ...commitRest) {
        const record = existing || (state[collection] || []).find(x => !before.has(String(x.id)));
        if (record) {
          Object.assign(record, access, { secretCreatedBy: access.secret ? access.secretCreatedBy : '' });
          Utils.invalidateDerivedCaches?.();
          if (record.secret) {
            const kind = SECRET_TYPES.find(row => row[1] === collection)?.[2] || 'Codex entry';
            action = `${id ? 'Edited' : 'Added'} secret ${kind}`;
            details = { type:kind, knownBy:record.secretKnownBy.length };
          }
        }
        return originalCommit.call(Actions, action, details, ...commitRest);
      };
      try { return await original.call(Actions, id, ...rest); }
      finally { Actions.commit = originalCommit; }
    };
  });


  // Follow-up actions on a secret entry must not reveal its title or name in
  // the shared activity log. The action itself remains auditable, but only by
  // generic record type and operation.
  const wrapSecretMutation = (actionName, kind, findRecord) => {
    const original = Actions[actionName];
    if (typeof original !== 'function') return;
    Actions[actionName] = async function(...args) {
      const record = findRecord(...args);
      if (!record?.secret) return original.apply(Actions, args);
      const originalCommit = Actions.commit;
      Actions.commit = function(_action, _details, ...commitRest) {
        return originalCommit.call(Actions, `Updated secret ${kind}`, { type:kind }, ...commitRest);
      };
      try { return await original.apply(Actions, args); }
      finally { Actions.commit = originalCommit; }
    };
  };
  const byId = key => id => (state[key] || []).find(x => String(x.id) === String(id));
  wrapSecretMutation('completeQuest', 'Quest', byId('quests'));
  wrapSecretMutation('reopenQuest', 'Quest', byId('quests'));
  wrapSecretMutation('deleteQuest', 'Quest', byId('quests'));
  wrapSecretMutation('deleteNpc', 'NPC', byId('npcs'));
  wrapSecretMutation('deleteShip', 'Ship', byId('ships'));
  wrapSecretMutation('deleteLocation', 'Place', byId('locations'));
  wrapSecretMutation('deleteMap', 'Chart', byId('maps'));
  wrapSecretMutation('deletePc', 'Past character', byId('pcs'));
  wrapSecretMutation('uploadHDMap', 'Chart', byId('maps'));
  wrapSecretMutation('toggleMapPin', 'Chart', byId('maps'));
  wrapSecretMutation('saveMapPin', 'Chart', mapId => byId('maps')(mapId));
  wrapSecretMutation('deleteMapPin', 'Chart', mapId => byId('maps')(mapId));
  wrapSecretMutation('toggleLocationPin', 'Place', (id, name='') => {
    const direct = byId('locations')(id);
    if (direct) return direct;
    const key = Utils.locationKey(name);
    return key ? (state.locations || []).find(loc => Utils.locationKey(loc.name) === key) : null;
  });
  wrapSecretMutation('savePlaceGallery', 'Place', locationId => byId('locations')(locationId));
  wrapSecretMutation('deletePlaceGallery', 'Place', locationId => byId('locations')(locationId));

  // Visibility-aware relationship/reference helpers prevent hidden records from
  // leaking through blue note links, family lists, romance cards, or Place sheets.
  const originalCodexTargets = Utils.codexReferenceTargets.bind(Utils);
  Utils.codexReferenceTargets = () => originalCodexTargets().filter(target => {
    const record = Utils.secretRecordFor(target.type, target.id);
    return !record || Utils.canViewSecret(record);
  });
  const originalFamilyTargets = Utils.familyTargets.bind(Utils);
  Utils.familyTargets = () => originalFamilyTargets().filter(target => {
    const record = Utils.secretRecordFor(target.type, target.id);
    return !record || Utils.canViewSecret(record);
  });
  const originalRomanceTargets = Utils.romanceTargets.bind(Utils);
  Utils.romanceTargets = () => originalRomanceTargets().filter(target => {
    const record = Utils.secretRecordFor(target.type, target.id);
    return !record || Utils.canViewSecret(record);
  });
  const originalRomances = Utils.romanticNpcsForRoster.bind(Utils);
  Utils.romanticNpcsForRoster = r => originalRomances(r).filter(Utils.canViewSecret);
  const originalLocationLinks = Utils.locationLinks.bind(Utils);
  Utils.locationLinks = name => {
    const links = originalLocationLinks(name);
    return {
      npcs: links.npcs.filter(Utils.canViewSecret),
      quests: links.quests.filter(Utils.canViewSecret),
      holdings: links.holdings,
      ships: links.ships.filter(Utils.canViewSecret),
      charts: links.charts.filter(Utils.canViewSecret),
      pins: links.pins.filter(({map, pin}) => Utils.canViewSecret(map) && Utils.canViewMapPin(map, pin))
    };
  };
  const originalLocationRecordFor = Utils.locationRecordFor.bind(Utils);
  Utils.locationRecordFor = name => {
    const record = originalLocationRecordFor(name);
    return record && Utils.canViewSecret(record) ? record : null;
  };
  const originalLocationLinkedChart = Components.locationLinkedChart;
  Components.locationLinkedChart = function(loc) {
    const chart = originalLocationLinkedChart(loc);
    return chart && Utils.canViewSecret(chart) ? chart : null;
  };
  if (typeof Components.holdingReference === 'function') {
    const originalHoldingReference = Components.holdingReference;
    Components.holdingReference = function(holding) {
      const ref = originalHoldingReference(holding);
      // holdingReference returns the linked Codex object as `record` for both
      // Fleet Ships and Islands. Clear both the object and its display name so
      // a hidden record cannot leak through a Holding shortcut.
      if (ref.record && !Utils.canViewSecret(ref.record)) {
        ref.record = null;
        ref.name = '';
      }
      if (ref.world?.map && !Utils.canViewSecret(ref.world.map)) ref.world = null;
      return ref;
    };
  }
  const originalKnownLocations = Utils.knownLocations.bind(Utils);
  Utils.knownLocations = function() {
    if (App.isDM()) return originalKnownLocations();
    const map = new Map();
    const add = raw => {
      const value = Utils.tidyLocation(raw); if (!value) return;
      const key = Utils.locationKey(value); if (!map.has(key)) map.set(key, value);
    };
    (state.quests || []).filter(Utils.canViewSecret).forEach(r => add(r.location));
    (state.npcs || []).filter(Utils.canViewSecret).forEach(r => add(r.location));
    (state.fleet || []).forEach(r => add(r.location));
    (state.ships || []).filter(Utils.canViewSecret).forEach(r => { add(r.name); add(r.homePort); });
    (state.locations || []).filter(Utils.canViewSecret).forEach(r => add(r.name));
    return [...map.values()].sort((a,b) => a.localeCompare(b, undefined, { sensitivity:'base' }));
  };

  // Render visible records only. The arrays are swapped for the duration of a
  // synchronous render and restored immediately afterwards.
  const patchRender = (name, keys) => {
    const original = Render[name];
    if (typeof original !== 'function') return;
    Render[name] = function(...args) {
      if (App.isDM()) return original.apply(Render, args);
      const saved = {};
      keys.forEach(key => { saved[key] = state[key]; state[key] = (state[key] || []).filter(Utils.canViewSecret); });
      Utils.invalidateDerivedCaches?.();
      try { return original.apply(Render, args); }
      finally { keys.forEach(key => { state[key] = saved[key]; }); Utils.invalidateDerivedCaches?.(); }
    };
  };
  patchRender('quests', ['quests']);
  patchRender('npcs', ['npcs','pcs']);
  patchRender('ships', ['ships','npcs']);
  patchRender('holdings', ['ships','locations','maps','npcs','quests']);
  patchRender('maps', ['quests','npcs','ships','locations','maps','pcs']);

  // Direct routes are guarded as well as list rendering.
  const guardOpen = (name, type, collection) => {
    const original = App[name];
    if (typeof original !== 'function') return;
    App[name] = function(id, ...rest) {
      const record = (state[collection] || []).find(x => String(x.id) === String(id));
      if (record && !Utils.canViewSecret(record)) return App.toast('That secret is not shared with this profile.');
      return original.call(App, id, ...rest);
    };
  };
  guardOpen('openQuest','quest','quests');
  guardOpen('openNpc','npc','npcs');
  guardOpen('openPc','pc','pcs');
  guardOpen('openShip','ship','ships');
  guardOpen('openLocation','location','locations');
  const originalMapOpen = MapEditor.open.bind(MapEditor);
  MapEditor.open = function(id, ...rest) {
    const map = (state.maps || []).find(x => String(x.id) === String(id));
    if (map && !Utils.canViewSecret(map)) return App.toast('That secret chart is not shared with this profile.');
    return originalMapOpen(id, ...rest);
  };
  // Map markers are separate objects, but a Quest/Settlement marker can expose
  // the exact title of a hidden secret record. Hide only those unambiguous
  // linked marker kinds; ordinary descriptive markers remain unchanged.
  Utils.canViewMapPin = function(map, pin) {
    if (App.isDM() || !pin) return true;
    const key = Utils.codexMentionKey(pin.label || '');
    if (!key) return true;
    let matches = [];
    if (pin.kind === 'quest') {
      matches = (state.quests || []).filter(q => Utils.codexMentionKey(q.title || '') === key);
    } else if (['port','region'].includes(pin.kind)) {
      matches = (state.locations || []).filter(loc => Utils.codexMentionKey(loc.name || '') === key);
    }
    return !matches.length || matches.some(Utils.canViewSecret);
  };
  const originalMapRender = MapEditor.render.bind(MapEditor);
  MapEditor.render = function(...args) {
    const map = this.map?.();
    if (!map || App.isDM()) return originalMapRender(...args);
    const pins = map.pins || [];
    map.pins = pins.filter(pin => Utils.canViewMapPin(map, pin));
    try { return originalMapRender(...args); }
    finally { map.pins = pins; }
  };

  // Shared row rendering handles secret markers. Map previews retain their own layout.
  const originalMapCard = Components.mapCard;
  Components.mapCard = function(m, hero) {
    let html = originalMapCard(m, hero);
    if (m.secret) html = html.replace('class="map-card', 'class="map-card secret-record-row').replace('</div><div class="map-card-sub">', ' <span class="chip secret-chip">◆ Secret</span></div><div class="map-card-sub">');
    return html;
  };

  const addDetailSecretChip = html => html.replace('<div class="npc-detail-chips">', '<div class="npc-detail-chips"><span class="chip secret-chip">◆ Secret</span>');
  const originalNpcCard = Components.npcCard;
  Components.npcCard = function(n, dead) { const html = originalNpcCard(n, dead); return n.secret ? addDetailSecretChip(html) : html; };
  const originalPcCard = Components.pcCard;
  Components.pcCard = function(pc) { const html = originalPcCard(pc); return pc.secret ? html.replace('class="card npc-card dead-npc-card"', 'class="card npc-card dead-npc-card secret-record-row"').replace('<div class="npc-chips">', '<div class="npc-chips"><span class="chip secret-chip">◆ Secret</span>') : html; };
  const originalShipDetailCard = Components.shipDetailCard;
  Components.shipDetailCard = function(ship) { const html = originalShipDetailCard(ship); return ship.secret ? addDetailSecretChip(html) : html; };
  const originalLocationCard = Components.locationCard;
  Components.locationCard = function(loc) { const html = originalLocationCard(loc); return loc.secret ? addDetailSecretChip(html) : html; };

  // Plot Hooks -------------------------------------------------------------
  App.canViewPlotHook = function(hook) {
    if (!hook) return false;
    if (App.isDM()) return true;
    const id = String(App.currentRosterEntry()?.id || '');
    return !!id && (String(hook.ownerId) === id || (hook.sharedWith || []).includes(id));
  };
  App.canEditPlotHook = function(hook) {
    if (!hook) return false;
    return App.isDM() || String(hook.ownerId) === String(App.currentRosterEntry()?.id || '');
  };
  App.plotHookOwner = hook => App.nonDmRoster().find(r => String(r.id) === String(hook?.ownerId)) || null;
  App.plotHookPeople = hook => {
    const ids = new Set([String(hook?.ownerId || ''), ...(hook?.sharedWith || []).map(String)]);
    return App.nonDmRoster().filter(r => ids.has(String(r.id)));
  };
  Components.plotHookRow = function(hook, compact=false) {
    const owner = App.plotHookOwner(hook);
    const people = App.plotHookPeople(hook);
    const statusClass = hook.status === 'Resolved' ? 'ok' : hook.status === 'Archived' ? '' : hook.status === 'In Progress' ? 'warn' : 'info';
    return `<button type="button" class="lrow plot-hook-row" onclick="App.openPlotHook('${Utils.esc(hook.id)}')">
      <span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${Utils.esc(hook.title || 'Untitled hook')}</span><span class="lrow-sub">${Utils.esc(owner?.name || 'Unassigned')}${people.length > 1 ? ` · shared with ${people.length - 1}` : ''}${compact ? '' : ` · Day ${Utils.int(hook.createdDay)}`}</span></span></span>
      <span class="lrow-end"><span class="chip ${statusClass}">${Utils.esc(hook.status || 'Open')}</span><span class="lrow-chevron">›</span></span>
    </button>`;
  };
  Components.plotHookCard = function(hook) {
    const owner = App.plotHookOwner(hook);
    const people = App.plotHookPeople(hook);
    const canEdit = App.canEditPlotHook(hook);
    return `<article class="npc-detail-card plot-hook-detail">
      <header class="npc-detail-summary plot-hook-summary">${Components.d20Emblem('d20-avatar')}<div class="npc-detail-summary-main"><div class="npc-detail-title">${Utils.esc(hook.title || 'Untitled hook')}</div><div class="npc-detail-meta">Created by ${Utils.esc(owner?.name || 'Unknown')} · Day ${Utils.int(hook.createdDay)}</div><div class="npc-detail-chips"><span class="chip info">Plot Hook</span><span class="chip">${Utils.esc(hook.status || 'Open')}</span></div></div></header>
      <section class="hook-shared-section"><div class="profile-relationship-heading">Invited players</div><div class="profile-alias-chips">${people.map(r => `<span class="chip">${Utils.esc(r.name)}</span>`).join('') || '<span class="row-sub">No players assigned.</span>'}</div></section>
      <section class="npc-detail-notes">${Utils.codexNote((hook.notes || '').trim() || 'No details recorded.')}</section>
      ${canEdit ? `<div class="npc-detail-actions"><button class="button" onclick="Forms.plotHook('${Utils.esc(hook.id)}')">Edit</button><button class="button danger" onclick="Actions.deletePlotHook('${Utils.esc(hook.id)}')">Delete</button></div>` : ''}
    </article>`;
  };
  App.openPlotHook = function(id) {
    const hook = (state.plotHooks || []).find(x => String(x.id) === String(id));
    if (!hook || !App.canViewPlotHook(hook)) return App.toast('That Plot Hook is not shared with this profile.');
    App.openSheet(hook.title || 'Plot Hook', Components.plotHookCard(hook));
  };
  Forms.plotHook = function(id='') {
    const hook = id ? (state.plotHooks || []).find(x => String(x.id) === String(id)) : null;
    if (hook && !App.canEditPlotHook(hook)) return App.openPlotHook(id);
    const current = App.currentRosterEntry();
    const ownerId = hook?.ownerId || (current?.role !== 'dm' ? current?.id : App.activeNonDmRoster()[0]?.id || '');
    const ownerField = App.isDM()
      ? `<div class="phf-field"><label for="hookOwner">Lead player</label><select id="hookOwner">${App.activeNonDmRoster().map(r => `<option value="${Utils.esc(r.id)}" ${String(r.id) === String(ownerId) ? 'selected' : ''}>${Utils.esc(r.name)}${r.character ? ` — ${Utils.esc(r.character)}` : ''}</option>`).join('')}</select></div>`
      : `<input id="hookOwner" type="hidden" value="${Utils.esc(ownerId)}"><div class="phf-created">${current ? Components.secretPersonAvatar(current) : ''}<span>Created by <b>${Utils.esc(current?.name || 'Current player')}</b>${current?.character ? `<small>${Utils.esc(current.character)}</small>` : ''}</span></div>`;
    const currentStatus = hook?.status || 'Open';
    const statusSeg = ['Open','In Progress','Resolved','Archived'].map(status =>
      `<label class="hook-status-option"><input type="radio" name="hookStatusChoice" value="${status}" ${currentStatus === status ? 'checked' : ''}><span>${status}</span></label>`).join('');
    const selected = new Set((hook?.sharedWith || []).map(String));
    const people = App.activeNonDmRoster().filter(r => String(r.id) !== String(ownerId)).map(r =>
      `<label class="secret-person-option"><input type="checkbox" data-hook-shared value="${Utils.esc(r.id)}" ${selected.has(String(r.id)) ? 'checked' : ''}>${Components.secretPersonAvatar(r)}<span class="secret-person-text"><b>${Utils.esc(r.name)}</b><small>${Utils.esc(r.character || 'No character name set')}</small></span></label>`).join('');
    Modal.open(hook ? 'Edit Plot Hook' : 'Add Plot Hook', `<div class="plot-hook-form">
      <div class="phf-field"><label for="hookTitle">Title</label><input id="hookTitle" value="${Utils.esc(hook?.title || '')}" placeholder="A rumour, plan, goal, or unresolved thread"></div>
      ${ownerField}
      <div class="phf-field"><label>Status</label><div class="hook-status-seg" role="radiogroup" aria-label="Plot Hook status">${statusSeg}</div></div>
      <div class="phf-field"><label>Invite other players</label><div class="secret-person-grid hook-person-grid">${people || '<div class="row-sub">No other players available.</div>'}</div><div class="field-hint">The lead player, the DM and Dev can always see this hook.</div></div>
      <div class="phf-field"><label for="hookNotes">Details</label><textarea id="hookNotes" placeholder="What should the invited players know or work on?">${Utils.esc(hook?.notes || '')}</textarea></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.savePlotHook('${Utils.esc(id)}')">Save Plot Hook</button>${hook ? `<button class="button danger" onclick="Actions.deletePlotHook('${Utils.esc(id)}')">Delete</button>` : ''}</div>`);
  };
  Actions.savePlotHook = async function(id='') {
    state.plotHooks = state.plotHooks || [];
    let hook = id ? state.plotHooks.find(x => String(x.id) === String(id)) : null;
    if (hook && !App.canEditPlotHook(hook)) return;
    const title = (document.getElementById('hookTitle')?.value || '').trim();
    if (!title) return App.toast('Give the Plot Hook a title.');
    const ownerId = document.getElementById('hookOwner')?.value || App.currentRosterEntry()?.id || '';
    if (!ownerId) return App.toast('Choose a lead player.');
    const sharedWith = [...document.querySelectorAll('[data-hook-shared]:checked')].map(el => String(el.value)).filter(value => value && value !== String(ownerId));
    if (!hook) {
      hook = { id:Utils.uid('hook'), createdDay:state.campaign.currentDay };
      state.plotHooks.push(hook);
    }
    Object.assign(hook, {
      title,
      ownerId:String(ownerId),
      sharedWith:[...new Set(sharedWith)],
      status:document.querySelector('input[name="hookStatusChoice"]:checked')?.value || document.getElementById('hookStatus')?.value || 'Open',
      notes:document.getElementById('hookNotes')?.value || '',
      updatedAt:new Date().toISOString()
    });
    Modal.close();
    await Actions.commit(id ? 'Edited private Plot Hook' : 'Added private Plot Hook', { sharedWith:hook.sharedWith.length });
  };
  Actions.deletePlotHook = async function(id) {
    const hook = (state.plotHooks || []).find(x => String(x.id) === String(id));
    if (!hook || !App.canEditPlotHook(hook)) return;
    state.plotHooks = (state.plotHooks || []).filter(x => String(x.id) !== String(id));
    Modal.close();
    await Actions.commit('Deleted private Plot Hook', { sharedWith:(hook.sharedWith || []).length });
  };

  // DM Screen --------------------------------------------------------------
  const SECRET_TYPE_GLYPH = { quest:'Q', npc:'N', ship:'S', location:'P', map:'M', pc:'†', event:'◷' };
  Components.secretRecordRow = function(item, playerId='') {
    const known = Utils.secretKnownBy(item.record);
    const knownText = known.length ? `Known by ${known.map(r => r.name).join(', ')}` : 'DM only — no player knows yet';
    const glyph = SECRET_TYPE_GLYPH[item.type] || '◆';
    return `<button type="button" class="lrow secret-index-row" onclick="App.openSecretRecord('${Utils.esc(item.type)}','${Utils.esc(item.id)}')"><span class="codex-type-avatar type-${Utils.esc(item.type)}" aria-hidden="true">${Utils.esc(glyph)}</span><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${Utils.esc(item.name)}</span><span class="lrow-sub">${Utils.esc(item.kind)}${playerId ? '' : ` · ${Utils.esc(knownText)}`}</span></span></span><span class="lrow-end"><span class="lrow-chevron">›</span></span></button>`;
  };
  App.openSecretRecord = function(type, id) {
    const record = Utils.secretRecordFor(type, id);
    if (!record || !Utils.canViewSecret(record)) return App.toast('That secret is not shared with this profile.');
    if (type === 'quest') return App.openQuest(id);
    if (type === 'npc') return App.openNpc(id);
    if (type === 'ship') return App.openShip(id);
    if (type === 'location') return App.openLocation(id);
    if (type === 'pc') return App.openPc(id);
    if (type === 'event') return Forms.timeEvent(id);
    if (type === 'map') { Modal.close(); return MapEditor.open(id); }
  };
  // v40.3: one resolver powers both the DM dossier filter and the dossier
  // itself. This keeps manual romances, surname/manual family, captaincies,
  // aliases and Codex backlinks in sync with the full character profile.
  Utils.playerDossierConnections = function(r) {
    const romances = Utils.romanceMembersFor({ type:'player', id:r.id })
      .slice().sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity:'base' }));
    const family = Utils.familyMembersFor({ type:'player', id:r.id })
      .slice().sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity:'base' }));
    const ships = Utils.shipRoleAssignments({ type:'player', id:r.id }, 'captain');
    const commodoreShips = Utils.shipRoleAssignments({ type:'player', id:r.id }, 'commodore');
    const aliases = Utils.cleanAliases(r.aliases || [], [r.name, r.character]);
    const mentions = typeof Utils.codexBacklinksFor === 'function'
      ? Utils.codexBacklinksFor('player', String(r.id || '')).slice()
      : [];
    return {
      romances,
      family,
      ships,
      commodoreShips,
      aliases,
      mentions,
      total: romances.length + family.length + ships.length + commodoreShips.length + aliases.length + mentions.length
    };
  };

  // v40.4: Character Intel sections remember their local open/closed state
  // for the current browser session. New sections remain closed by default.
  const DOSSIER_SECTION_STORAGE = 'shacklesDmDossierSectionsV1';
  let dossierSectionState = {};
  try {
    const saved = JSON.parse(sessionStorage.getItem(DOSSIER_SECTION_STORAGE) || '{}');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) dossierSectionState = saved;
  } catch (e) { /* optional UI memory */ }
  App.rememberDossierSection = function(details) {
    const key = String(details?.dataset?.dossierSection || '');
    if (!key) return;
    dossierSectionState[key] = details.open === true;
    try { sessionStorage.setItem(DOSSIER_SECTION_STORAGE, JSON.stringify(dossierSectionState)); }
    catch (e) { /* optional UI memory */ }
  };

  Components.dossierConnectionCard = function(kind, title, items, options={}) {
    if (!items?.length) return '';
    const displayCount = Number.isFinite(options.count) ? options.count : items.length;
    const countLabel = `${displayCount} ${displayCount === 1 ? (options.singular || 'link') : (options.plural || 'links')}`;
    const rows = items.map(item => {
      if (kind === 'alias') return `<span class="dossier-alias-chip">${Utils.esc(item)}</span>`;
      if (kind === 'captain' || kind === 'commodore') {
        const open = item.source === 'holding' ? `App.openHolding('${Utils.esc(item.id)}')` : `App.openShip('${Utils.esc(item.id)}')`;
        const source = item.source === 'holding' ? 'Fleet Holding' : 'Ship';
        return `<button type="button" class="dossier-connection-link" onclick="${open}"><span><b>${Utils.esc(item.name || 'Unnamed ship')}</b><small>${source} · ${Utils.esc(item.status || 'Active')}</small></span><span class="dossier-link-chevron" aria-hidden="true">›</span></button>`;
      }
      const name = item.name || 'Unnamed record';
      const detail = kind === 'romance'
        ? `${item.kind || 'Character'} · ${item.automatic ? 'Romantic' : 'Manually linked'}`
        : kind === 'family'
          ? `${item.kind || 'Character'}${item.manual && !item.surnameMatch ? ' · Manually linked' : ''}`
          : item.kind || 'Codex record';
      return `<button type="button" class="dossier-connection-link" data-ref-type="${Utils.esc(item.type)}" data-ref-id="${Utils.esc(item.id)}" onclick="App.openCodexReference(this.dataset.refType,this.dataset.refId)"><span><b>${Utils.esc(name)}</b><small>${Utils.esc(detail)}</small></span><span class="dossier-link-chevron" aria-hidden="true">›</span></button>`;
    }).join('');
    const more = options.more || '';
    const sectionKey = String(options.sectionKey || '');
    const sectionAttrs = sectionKey
      ? ` data-dossier-section="${Utils.esc(sectionKey)}" ontoggle="App.rememberDossierSection(this)"${dossierSectionState[sectionKey] ? ' open' : ''}`
      : '';
    return `<details class="dossier-connection-card is-${Utils.esc(kind)}"${sectionAttrs}><summary><span class="dossier-connection-mark" aria-hidden="true"></span><span class="dossier-connection-title"><b>${Utils.esc(title)}</b><small>${Utils.esc(countLabel)}</small></span><span class="dossier-connection-count" aria-hidden="true">${displayCount}</span></summary><div class="dossier-connection-content"><div class="dossier-connection-list${kind === 'alias' ? ' is-aliases' : ''}">${rows}</div>${more}</div></details>`;
  };

  Components.characterConnections = function(r) {
    const data = Utils.playerDossierConnections(r);
    const mentionShown = data.mentions.slice(0, 6);
    const mentionMore = data.mentions.length > 6
      ? `<button type="button" class="dossier-view-all" onclick="App.openCodexBacklinks('player','${Utils.esc(r.id)}')">View all ${data.mentions.length}</button>`
      : '';
    const sectionPrefix = `player:${String(r.id || '')}`;
    const cards = [
      Components.dossierConnectionCard('romance', 'Romantic relationships', data.romances, { singular:'relationship', plural:'relationships', sectionKey:`${sectionPrefix}:romance` }),
      Components.dossierConnectionCard('family', 'Family', data.family, { singular:'relative', plural:'relatives', sectionKey:`${sectionPrefix}:family` }),
      Components.dossierConnectionCard('captain', 'Ship captaincies', data.ships, { singular:'ship', plural:'ships', sectionKey:`${sectionPrefix}:captain` }),
      Components.dossierConnectionCard('commodore', 'Commodore commands', data.commodoreShips, { singular:'ship', plural:'ships', sectionKey:`${sectionPrefix}:commodore` }),
      Components.dossierConnectionCard('mention', 'Mentioned in', mentionShown, { singular:'record', plural:'records', count:data.mentions.length, more:mentionMore, sectionKey:`${sectionPrefix}:mention` }),
      Components.dossierConnectionCard('alias', 'Aliases', data.aliases, { singular:'alias', plural:'aliases', sectionKey:`${sectionPrefix}:alias` })
    ].filter(Boolean).join('');
    return cards || '<div class="empty empty-compact dossier-no-connections">No visible romances, family, ship commands, aliases or related Codex records.</div>';
  };

  Components.playerDossier = function(r, secrets, hooks) {
    const src = App.rosterPrimarySrc(r);
    const avatar = src ? `<span class="dossier-avatar"><img src="${Utils.esc(src)}" alt=""></span>` : `<span class="dossier-avatar">${Utils.esc((r.character || r.name || '?')[0])}</span>`;
    const secretRows = secrets.map(item => Components.secretRecordRow(item, r.id)).join('') || '<div class="empty empty-compact">No secrets are shared with this player yet.</div>';
    const hookRows = hooks.map(h => Components.plotHookRow(h, true)).join('') || '<div class="empty empty-compact">No Plot Hooks involve this player.</div>';
    const connectionData = Utils.playerDossierConnections(r);
    const counts = [];
    if (secrets.length) counts.push(`<span class="chip secret-chip">${secrets.length} secret${secrets.length === 1 ? '' : 's'}</span>`);
    if (hooks.length) counts.push(`<span class="chip info">${hooks.length} hook${hooks.length === 1 ? '' : 's'}</span>`);
    if (connectionData.total) counts.push(`<span class="chip dossier-connection-chip">${connectionData.total} connection${connectionData.total === 1 ? '' : 's'}</span>`);
    if (!counts.length) counts.push('<span class="chip dossier-empty-chip">No linked intel yet</span>');
    return `<details class="dm-dossier"><summary>${avatar}<span class="dm-dossier-title"><b>${Utils.esc(r.name)}</b><small>${Utils.esc(r.character || 'No character name set')}</small></span><span class="dm-dossier-counts">${counts.join('')}</span></summary><div class="dm-dossier-body">
      <section class="dossier-panel dossier-character-intel">
        <div class="dossier-panel-heading"><span><b>Character intel</b><small>Tap a category to expand relationships and related Codex records</small></span><span class="dossier-panel-count">${connectionData.total}</span></div>
        <div class="dossier-connection-grid">${Components.characterConnections(r)}</div>
      </section>
      <div class="dossier-hidden-grid">
        <section class="dossier-panel dossier-secrets-panel"><div class="dossier-panel-heading"><span><b>Secrets they know</b><small>Secret records shared with this player</small></span><span class="dossier-panel-count is-secret">${secrets.length}</span></div><div class="lrow-list">${secretRows}</div></section>
        <section class="dossier-panel dossier-hooks-panel"><div class="dossier-panel-heading"><span><b>Plot Hooks</b><small>Private threads involving this player</small></span><span class="dossier-panel-count is-hook">${hooks.length}</span></div><div class="lrow-list">${hookRows}</div></section>
      </div>
      <div class="dossier-profile-action"><button class="button small secondary" onclick="App.openRosterProfile('${Utils.esc(r.id)}')">Open full profile</button></div>
    </div></details>`;
  };
  // v39.51: Render.dmScreen is defined in 14-codex-overview.js, which owns the
  // search/filter state the screen shares with the Codex overview. The previous
  // baseline implementation lived here and has been removed to avoid divergence.

  // Render.all predates this screen; intercept just this one while preserving
  // the established fast path for every other screen.
  const originalRenderAll = Render.all.bind(Render);
  Render.all = function(...args) {
    if (activeScreen !== 'dmscreen') return originalRenderAll(...args);
    document.getElementById('shipTitle').textContent = Campaign.displayName();
    document.getElementById('campaignSub').textContent = App.displayName(state.settings.playerName) || 'No profile chosen';
    App.renderNav?.();
    Render.topSummary();
    Render.dmScreen();
    Board.bind();
    App.linkLabels?.(document);
    App.tuneNumberInputs?.(document);
    App.pruneNotesToggles?.();
  };
})();
