/*
  00c-easter-eggs.js
  Central registry for local-only UI "easter egg" overlay modes
  (Mutiny, Gay, Flumph, Daddy Problem, Skuttles, Christmas, ...).

  This is the ONE place to look to add, remove, or restyle a mode's
  banner card (the strip shown under the top summary pills, e.g.
  "FLUMPH MODE — Sir Andy's cloister has floated up...").

  --------------------------------------------------------------------
  HOW TO ADD A NEW EASTER EGG MODE
  --------------------------------------------------------------------
  1. In 00-config.js, add a new id constant, e.g.:
       const UI_EASTER_EGG_COMMUNIST = 'communist';

  2. Add one entry to EASTER_EGGS below, keyed by that id. That single
     entry is enough to make the mode:
       - show its banner card under the top summary pills
         (Render.topSummary -> App.uiOverlayModeCard)
       - report a readable name in Settings/toasts
         (App.uiOverlayName)
       - toggle a <body> class other CSS can theme off of
         (App.applyUiOverlayClass, e.g. "body.communist-mode .topbar {}")

  3. Add a small CSS "theme" block for the new cardClass in
     assets/css/styles.css, right alongside the other mode-card themes
     (search for "MODE CARD" there). Only set colors/background/
     border/decoration — layout, sizing, and the responsive breakpoint
     are already handled by the shared ".mode-card" / ".mode-emblem"
     classes. This is the part that broke before: Flumph, Daddy
     Problem, Skuttles, and Christmas mode each hand-rolled their own
     copy of the layout rules and one of them (grid-column: 1 / -1)
     kept getting left out, so the card rendered squashed into a
     single narrow column of the #topSummary grid on phones (and some
     laptop widths). Because layout now lives in exactly one place,
     that class of bug can't happen again for new modes.

  4. If the mode needs a trigger (a tap combo, a name match, a date
     range, a game-state condition like low morale, etc.), add that
     logic near the other App.register..., App.activate..., and
     App.is...Active() helpers in 05-app-shell.js and have it call
     App.setUiEasterEgg(UI_EASTER_EGG_COMMUNIST) to turn the mode on.
     Triggers are inherently bespoke to each joke, so they intentionally
     stay out of this registry — this file only owns "what the mode
     looks like when it's on," not "when it turns on."

  5. Optional: if the mode should also rewrite on-screen copy (like Gay
     Mode's gayModeText, Flumph Mode's flumphModeText, or Skuttles
     Mode's skuttlesModeText), add a matching function and wire it into
     the mode-text switch in 05-app-shell.js (search for
     "App.flumphModeText(text)").

  --------------------------------------------------------------------
  HOW TO REMOVE A MODE
  --------------------------------------------------------------------
  Delete its EASTER_EGGS entry, its CSS theme block, and any trigger
  code that calls App.setUiEasterEgg with its id. Nothing else in the
  app references a mode by name outside of those three places.

  --------------------------------------------------------------------
  HOW TO CHANGE A MODE'S TEXT, IMAGE, OR COLORS
  --------------------------------------------------------------------
  - Banner title/description/image: edit its entry below.
  - Banner colors/background: edit its CSS theme block in styles.css.
  - Toast messages / trigger behavior: those live in 05-app-shell.js
    next to the trigger for that specific mode, since they're usually
    written in-character for the joke rather than reusable copy.

  --------------------------------------------------------------------
  FIELD REFERENCE
  --------------------------------------------------------------------
  label        Human-readable name shown in Settings and toasts, e.g.
               "Flumph Mode".
  bodyClass    Class toggled on <body> while this mode is active (lets
               other CSS theme the whole page, e.g.
               "body.flumph-mode .topbar {...}").
  cardClass    Class on the banner card element itself. Combined with
               the shared ".mode-card" base class for layout.
  title        Bold heading inside the banner card (usually the label,
               in caps).
  description  Body copy inside the banner card. May contain simple
               HTML entities (e.g. &rsquo;) but should never contain
               live user input — it's inserted as raw HTML.
  media        Either:
                 { type: 'image', src }
                   A portrait/banner image path, relative to the site
                   root, without the "?v=..." cache-busting suffix
                   (that's added automatically from APP_VERSION).
               or:
                 { type: 'emblem', char, className }
                   A single character/emoji badge (used by Mutiny
                   Mode's ☭ and Christmas Mode's ❄). className is
                   optional extra styling on top of the shared
                   ".mode-emblem" class.
  manual       true if a user can toggle this on/off themselves (shown
               in Settings with a Disable button); false for automatic/
               state-driven modes like Mutiny (low morale) and
               Christmas (calendar date).
*/

// v46.33 (Alex, 2026-11-28): every mode is off until the modes pass. Nothing turns one on
// (taps, Mutiny's morale, Christmas's dates), no banner, body class or word swap is drawn,
// and the code below stays as it is. Set to true to bring them back as they were.
const EASTER_EGGS_ON = false;

const EASTER_EGGS = {
  [UI_EASTER_EGG_MUTINY]: {
    label: 'Mutiny Mode',
    bodyClass: 'mutiny-mode',
    cardClass: 'mutiny-mode-card',
    title: 'MUTINY MODE',
    description: `The anger of the workers shall be known. Restore morale to ${MUTINY_MORALE_THRESHOLD}+ to end the uprising.`,
    media: { type: 'emblem', char: '☭', className: 'mutiny-emblem' },
    manual: false
  },
  [UI_EASTER_EGG_GAY]: {
    label: 'Gay Mode',
    bodyClass: 'gay-mode',
    cardClass: 'gay-mode-card',
    title: 'GAY MODE',
    description: 'Happy Birthday Nick, I&rsquo;ve made the app more to your liking.',
    media: { type: 'image', src: 'assets/img/gay-mode-pinned.jpg' },
    manual: true
  },
  [UI_EASTER_EGG_FLUMPH]: {
    label: 'Flumph Mode',
    bodyClass: 'flumph-mode',
    cardClass: 'flumph-mode-card',
    title: 'FLUMPH MODE',
    description: 'Sir Andy\'s cloister has floated up from the Underdark on tiny anti-gravity jets. Telepathic audit underway; emergency stench spray primed.',
    media: { type: 'image', src: 'assets/img/flumph-andy.jpg' },
    manual: true
  },
  [UI_EASTER_EGG_DADDY]: {
    label: 'Daddy Problem Mode',
    bodyClass: 'daddy-mode',
    cardClass: 'daddy-mode-card',
    title: 'DADDY PROBLEM MODE',
    description: 'Captain Kosilius has seized the interface. Scribnash is following, the cheese is missing, and the Eldritch Blast has missed.',
    media: { type: 'image', src: 'assets/img/daddy-kosilius-cheese.jpg' },
    manual: true
  },
  [UI_EASTER_EGG_SKUTTLES]: {
    label: 'Skuttles Mode',
    bodyClass: 'skuttles-mode',
    cardClass: 'skuttles-mode-card',
    title: 'SKUTTLES MODE',
    description: 'Many moons ago, Skuttles find way from Island Joke. Now Skuttles merge with machine spirit. Small piano make ape noise when poked.',
    media: { type: 'image', src: 'assets/img/skuttles-banner.jpg' },
    manual: true
  },
  [UI_EASTER_EGG_CHRISTMAS]: {
    label: 'Christmas Mode',
    bodyClass: 'christmas-mode',
    cardClass: 'christmas-mode-card',
    title: 'CHRISTMAS MODE',
    description: 'The sleigh is operational. Festive Spirit is now a tracked concern.',
    media: { type: 'emblem', char: '❄', className: 'christmas-emblem' },
    manual: false
  }
};
