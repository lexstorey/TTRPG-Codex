/*
  40-haptics.js — v41.49

  A short buzz when something actually happens. Taken as a pattern from the
  Streak habit tracker (Flutter, so none of its code was portable — this is a
  native reimplementation of the idea, not a port).

  WHY DEVICE-LOCAL, NOT STATE
  ---------------------------
  The on/off switch lives in localStorage via the existing Pref helper, NOT in
  `state`. Three reasons:
    * navigator.vibrate does not exist on iOS Safari at all, so this is a
      property of the device, not of the campaign or the player.
    * A player with an iPhone and an Android tablet wants different answers on
      each, which synced state cannot express.
    * It keeps a purely cosmetic device toggle out of cloud sync and out of the
      undo history.
  So there is deliberately no DefaultState / mergeDefaults / upgradeState entry
  for this. That is the exception to the usual rule, not an oversight.

  DESIGN RULES
  ------------
  * Feedback only fires on a state CHANGE the person caused. Never on render,
    never on navigation, never on a no-op (hitting Heal on a full squadron is
    silent, because nothing happened).
  * One buzz per action. Batched taps do not stack.
  * Default ON where supported, because the whole point is that it feels better
    out of the box — but one tap turns it off, and the toggle is hidden
    entirely on devices that cannot vibrate rather than lying about it.
*/
(() => {
  'use strict';

  // The Pref helper in 08b-v37-components.js is a const INSIDE an IIFE, so it
  // is not reachable from here at all -- not merely absent from window. Same
  // storage key prefix, so the setting sits alongside the other device prefs.
  const KEY = 'shackles-pref-haptics';
  const readPref = (d) => { try { const v = localStorage.getItem(KEY); return v == null ? d : v; } catch (_) { return d; } };
  const writePref = (v) => { try { localStorage.setItem(KEY, v); } catch (_) {} };
  // navigator.vibrate exists but is a no-op in some desktop browsers; that is
  // harmless. iOS Safari omits it entirely, which is what this really guards.
  const supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  // Short, distinguishable patterns. Nothing here is longer than a light tap:
  // a phone buzzing for a third of a second in a quiet room is obnoxious.
  const PATTERNS = Object.freeze({
    tick:  8,          // a value nudged: Hit 1, level chip, +/- steppers
    tap:   16,         // a thing committed: saved, applied, dropped
    warn:  [12, 40, 12], // something was lost: a ship sunk, a squadron gone
    heavy: 32          // the big one: flagship destroyed
  });

  const Haptics = {
    supported,
    enabled() {
      if (!supported) return false;
      // Absent means on. Only an explicit '0' disables.
      return String(readPref('1')) !== '0';
    },
    setEnabled(on) {
      writePref(on ? '1' : '0');
      if (on) Haptics.fire('tap');
    },
    fire(kind) {
      if (!Haptics.enabled()) return;
      const pattern = PATTERNS[kind] || PATTERNS.tick;
      try { navigator.vibrate(pattern); } catch (_) { /* never let feel break function */ }
    },
    toggle() {
      const next = !Haptics.enabled();
      Haptics.setEnabled(next);
      App.toast(next ? 'Haptics on.' : 'Haptics off.');
      Render.all();
    }
  };
  window.Haptics = Haptics;
  // Convenience alias so call sites read as intent, not machinery.
  App.haptic = kind => Haptics.fire(kind);

  // ---- settings row -------------------------------------------------------
  // Appended to the More screen's settings block. Hidden outright where the
  // device cannot vibrate: a dead switch is worse than no switch.
  if (typeof More !== 'undefined' && typeof More.settings === 'function') {
    const settingsInner = More.settings.bind(More);
    More.settings = function(...args) {
      const html = settingsInner(...args);
      if (!supported) return html;
      const on = Haptics.enabled();
      return html + `<div class="haptics-row">
        <div class="haptics-row-body">
          <div class="haptics-row-title">Haptics</div>
          <div class="haptics-row-sub">A short buzz when you log damage, switch a chart level or drop a marker. This device only.</div>
        </div>
        <button type="button" class="button small ${on ? 'primary' : 'secondary'}" aria-pressed="${on ? 'true' : 'false'}" onclick="Haptics.toggle()">${on ? 'On' : 'Off'}</button>
      </div>`;
    };
  }

  // ---- Fleet ---------------------------------------------------------------
  // Wrapping rather than editing 39-fleet.js keeps every haptic call in this
  // one file, so widening later (or ripping it out) is a single-file job.
  if (typeof Fleet !== 'undefined') {
    const damageInner = Fleet.damage.bind(Fleet);
    Fleet.damage = async function(id, amount) {
      const sq = (state.fleetSheet?.squadrons || []).find(s => String(s.id) === String(id));
      const beforeHp = sq ? Fleet.hp(sq) : 0;
      const beforeAfloat = sq ? Fleet.shipsAfloat(sq) : 0;
      const out = await damageInner(id, amount);
      if (!sq) return out;
      const afterHp = Fleet.hp(sq);
      const afterAfloat = Fleet.shipsAfloat(sq);
      // Nothing changed (already full, already sunk) => stay silent.
      if (afterHp === beforeHp) return out;
      if (afterAfloat === 0 && beforeAfloat > 0) App.haptic('heavy');
      else if (afterAfloat < beforeAfloat) App.haptic('warn');
      else App.haptic('tick');
      return out;
    };

    const flagInner = Fleet.damageFlagship.bind(Fleet);
    Fleet.damageFlagship = async function(amount) {
      const f = state.fleetSheet?.flagship;
      const before = Number(f?.hp) || 0;
      const out = await flagInner(amount);
      const after = Number(f?.hp) || 0;
      if (after === before) return out;
      if (after <= 0 && before > 0) App.haptic('heavy');
      else App.haptic('tick');
      return out;
    };
  }

  // ---- chart levels --------------------------------------------------------
  if (typeof MapEditor !== 'undefined' && typeof MapEditor.setLevel === 'function') {
    const setLevelInner = MapEditor.setLevel.bind(MapEditor);
    MapEditor.setLevel = function(levelId) {
      const before = this.level()?.id;
      const out = setLevelInner(levelId);
      // setLevel returns early when the chip you tapped is already showing.
      if (String(this.level()?.id) !== String(before)) App.haptic('tick');
      return out;
    };
  }
  if (typeof MapEditor !== 'undefined' && typeof MapEditor._dropAt === 'function') {
    const dropInner = MapEditor._dropAt.bind(MapEditor);
    MapEditor._dropAt = function(x, y) {
      const m = this.map();
      const before = (m?.pins || []).length;
      const out = dropInner(x, y);
      if ((this.map()?.pins || []).length > before) App.haptic('tap');
      return out;
    };
  }
})();
