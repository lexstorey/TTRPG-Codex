/* web-v46.26: tells the opening (index.html's #codexSplash) when the app is ready to be seen.

   The opening plays for 1.1 s, but on a slow phone the app is still drawing then (about 1.5 s
   with the CPU slowed to a budget phone's), and once drawn it swaps this device's saved copy
   for the cloud copy a moment later. The opening now stays until both are done (the inline
   script caps it at 3 s), so it fades onto the finished, up-to-date screen:
     - drawn: a screen is showing, or a gate (campaigns, password, who you are, the DM lock);
     - the cloud copy: the first Store.pullCloud of the visit has settled, if one started,
       but never more than 0.4 s after the screen is drawn (v46.27: a slow pull made a
       refresh linger).
   It watches rather than wraps App.startApp, because start-up may run before this file loads. */
(() => {
  'use strict';
  if (!window.CodexSplash || !window.CodexSplash.ready) return;
  let pulling = null;
  if (typeof Store !== 'undefined' && typeof Store.pullCloud === 'function') {
    const pull = Store.pullCloud;
    Store.pullCloud = function(...args) {
      const out = pull.apply(this, args);
      if (!pulling && out && typeof out.then === 'function') pulling = out.then(() => {}, () => {});
      return out;
    };
  }
  // index.html marks #screen-overview active before anything is drawn, so a screen counts
  // only once it has content.
  const drawn = () => !!document.querySelector('.player-gate.active') || ((el) => !!el && el.childElementCount > 0)(document.querySelector('.screen.active'));
  const started = performance.now();
  let sent = false;
  function tick() {
    if (sent) return;
    if (!drawn() && performance.now() - started < 3000) return requestAnimationFrame(tick);
    // v46.29: the opening starts its animation and sound now, with the page drawn.
    if (window.CodexSplash.drawn) window.CodexSplash.drawn();
    // A gate needs nothing more; the app gives its first cloud pull a moment to land.
    const gate = !!document.querySelector('.player-gate.active');
    const wait = gate ? Promise.resolve() : new Promise(res => setTimeout(res, 60)).then(() => pulling && Promise.race([pulling, new Promise(res => setTimeout(res, 400))]));
    wait.then(() => { sent = true; window.CodexSplash.ready(); });
  }
  requestAnimationFrame(tick);
})();
