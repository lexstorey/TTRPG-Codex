#!/usr/bin/env node
/*
  tools/globals-check.js

  Catches one specific, silent, repeat-offender bug.

  Every module in this app is a classic script, and the shared singletons are
  declared with `const`:

      const Store = { ... };          // 04-store-cloud.js
      const ActionsScreen = { ... };  // 12-actions-screen.js
      const Campaign = { ... };       // 00b-campaign.js

  `const` and `let` at the top level of a classic script create bindings in the
  script-global lexical scope, NOT properties of `window`. So `Store` resolves
  fine by name, while `window.Store` is `undefined`.

  That means the natural-looking defensive guard

      if (window.Store && Store.upgradeState) { ... }

  silently never runs, and

      if (window.ActionsScreen) ActionsScreen.activeCombatTab = tab;

  silently never assigns. No error, no warning — the feature just quietly does
  nothing. This has now cost three separate bugs (v41.16 combat-tab deep link,
  v41.20 nav reset and its device stamp), each of which only surfaced because
  something happened to assert on the result.

  The subtlety that makes this worth a tool: 11-bootstrap.js DOES publish these
  to window (`window.Store = Store; ...`) — but it is the LAST script in
  index.html. So `window.Store` is perfectly fine inside a function that runs
  later, and always undefined in code that executes while a module is being
  evaluated. Both forms appear throughout this codebase, and only the second
  is a bug, so this tool only reports top-level usage: function bodies are
  blanked out before scanning, and the bootstrap's own assignments are skipped.

  Scope, and what this tool deliberately does NOT check
  ----------------------------------------------------
  11-bootstrap.js publishes some of these (`window.App = App; window.Store =
  Store; ...`) and it is the LAST script in index.html. So for an exported
  name, `window.App` is undefined during module evaluation and defined by the
  time any deferred callback runs — and this codebase uses that second form
  legitimately in a dozen places. Distinguishing the two reliably needs a real
  parser; a brace-matching approximation was tried and over-reported.

  So this tool reports only the exact case: names the bootstrap NEVER exports
  (Campaign, ActionsScreen, and anything else added later), where `window.X`
  is wrong no matter when it runs. That covered two of the three real bugs.
  The third — `window.Store` at evaluation time — is left to the smoke test,
  which asserts on the result rather than the syntax.

  The fix is always the same:  typeof Store !== 'undefined'

  Usage:  node tools/globals-check.js
  Exits non-zero if any `window.<constGlobal>` reference is found.
*/
const fs = require('fs');
const path = require('path');

const JS_DIR = path.join(__dirname, '..', 'assets', 'js');

// Replace comments with equivalent whitespace so offsets stay meaningful.
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + m.slice(p.length).replace(/./g, ' '));
}

// Blank out function bodies, leaving only code that runs while the script is
// being evaluated.
//
// The discriminator is "runs now" vs "defined for later", NOT "top level of
// file": every module here wraps itself in an IIFE, and an IIFE body runs
// immediately. Blanking it too would hide exactly the code this tool exists to
// check. So a leading IIFE opener is masked before the sweep and its body is
// treated as top level; every function defined inside it is still blanked.
function unwrapLeadingIife(src) {
  const m = src.match(/^\s*[;]?\s*\(\s*(?:async\s+)?(?:\(\s*\)|function\b[^)]*\))\s*(?:=>\s*)?\{/);
  if (!m) return src;
  return ' '.repeat(m[0].length) + src.slice(m[0].length);
}

function blankFunctionBodies(src) {
  let out = src.split('');
  // Three forms: `function foo(...) {`, `=> {`, and object-literal shorthand
  // methods `open(title, html) {` — which is how Modal, App, Store and friends
  // are written, so missing it left a dozen false positives.
  const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'with', 'do', 'else', 'return', 'typeof', 'function']);
  const re = /(?:\bfunction\b[^(){}]*\([^()]*\)\s*|=>\s*|(?:^|[\s,;{}])(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^()]*\)\s*)\{/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m[1] && KEYWORDS.has(m[1])) continue;
    let depth = 0;
    let i = m.index + m[0].length - 1;   // the opening brace
    const start = i;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (depth === 0) break; }
    }
    for (let j = start + 1; j < i && j < out.length; j++) {
      if (out[j] !== '\n') out[j] = ' ';
    }
  }
  return out.join('');
}

function main() {
  const files = fs.readdirSync(JS_DIR).filter(f => f.endsWith('.js')).sort();

  // Pass 1: collect names bound with top-level const/let (column 0 — these
  // modules indent everything inside their IIFEs).
  const lexicalGlobals = new Map();
  for (const file of files) {
    const src = fs.readFileSync(path.join(JS_DIR, file), 'utf8');
    for (const m of src.matchAll(/^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=/gm)) {
      if (!lexicalGlobals.has(m[1])) lexicalGlobals.set(m[1], file);
    }
  }

  // Pass 2: which of them 11-bootstrap.js publishes to window. That file is the
  // LAST script in index.html, so an exported name is undefined during module
  // evaluation and defined by the time any deferred callback runs. A name it
  // never exports is undefined forever.
  const exported = new Set();
  const bootstrap = files.find(f => f.includes('bootstrap'));
  if (bootstrap) {
    const src = fs.readFileSync(path.join(JS_DIR, bootstrap), 'utf8');
    for (const m of src.matchAll(/window\.([A-Za-z_$][\w$]*)\s*=/g)) exported.add(m[1]);
  }

  // Pass 3: flag reads.
  //   never exported  -> always a bug, wherever it appears
  //   exported        -> a bug only where it runs at module-evaluation time
  const hits = [];
  for (const file of files) {
    if (file === bootstrap) continue;
    const src = fs.readFileSync(path.join(JS_DIR, file), 'utf8');
    const clean = stripComments(src);
    for (const m of clean.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*(=(?!=))?/g)) {
      const name = m[1];
      if (!lexicalGlobals.has(name)) continue;
      if (m[2]) continue;                       // an assignment, not a read
      if (exported.has(name)) continue;         // see the note above on scope
      const line = src.slice(0, m.index).split('\n').length;
      hits.push({
        file, line, name,
        declaredIn: lexicalGlobals.get(name),
        text: src.split('\n')[line - 1].trim().slice(0, 90)
      });
    }
  }

  if (!hits.length) {
    console.log(`globals-check: clean (${lexicalGlobals.size} lexical globals across ${files.length} files)`);
    return 0;
  }

  console.log(`globals-check: ${hits.length} unreachable window.* reference(s)\n`);
  for (const h of hits) {
    console.log(`  ${h.file}:${h.line}`);
    console.log(`    window.${h.name} is always undefined — ${h.name} is declared with const/let in ${h.declaredIn}`);
    console.log(`    and never published to window by the bootstrap.`);
    console.log(`    use: typeof ${h.name} !== 'undefined'`);
    console.log(`    ${h.text}\n`);
  }
  return 1;
}

process.exit(main());
