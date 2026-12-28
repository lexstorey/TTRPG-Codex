/* web-v48.3: someone's ties as a picture (the "Codex+ ties" canvas, boards Picture and Desktop).

   The person in the middle and everyone tied to them around the outside, each kind of tie always
   on its own side, so you learn where to look:

                     Family and heart
        Good terms   <the person>   Bad terms
        Work and debts          The party

   and "Also tied" for what says neither way: a line with no tag, or a word this table made that
   goes under Something else, or was never asked (before v48.4 a new tag couldn't say good or bad).
   Only sides with someone in them are drawn.

   - Nothing is stored: it reads the ties, feelings and organisations 137 and 48 already have, and
     only what this person can see.
   - Offered from three people on two sides. Fewer than that says more as a list (board Quiet).
   - On a phone, List · Picture beside the Ties heading; the choice is kept on the device. A tap on
     a face puts what's between them under the picture. From 1100px the sheet opens wide with the
     picture beside it, every line in it, and no list repeating it (board Desktop).
   - A full side ends in "+3", which opens that side where it is. One holding more than twice its
     share (forty workers, say) ends in "see all 42" instead: a list with a search, by tag.
   - v48.5: each thing once. A feeling the tag already says isn't repeated under it, and the dead
     who share a tag on Bad terms or Also tied are one row ("7 victims"), however many there are.
   - v48.7: someone with a tie everyone sees and one only the DM does is one face, for the DM: the
     hidden one's words under the other's, marked DM only.
   - 137 draws the section and repaints it; this file only says what goes in it. */
const TiesPicture = (() => {
  'use strict';
  const esc = v => Utils.esc(v == null ? '' : String(v));
  const str = v => (v == null ? '' : String(v)).trim();
  const icon = (n, size) => (Components.icon ? Components.icon(n, { size }) : '');
  const { keyOf, refOf, sideOf, flip, chip, goneWord, FEEL_TONE } = Ties.parts;

  const VIEW_KEY = 'codex-ties-view';
  const WIDE = window.matchMedia('(min-width: 1100px)');
  const LEAST = 3;                       // people, on at least two sides
  // id, heading, icon on its line, colour, how many it holds on a phone and on a desktop
  const SIDES = [
    ['family', 'Family and heart', 'heart', 4, 4], ['good', 'Good terms', 'beer', 3, 3], ['bad', 'Bad terms', 'swords', 3, 3],
    ['work', 'Work and debts', 'coins', 4, 3], ['party', 'The party', 'users', 4, 3], ['also', 'Also tied', 'ellipsis', 4, 3]
  ];
  const ORDER = ['Romantic', 'Friendly', 'Helpful', 'Indifferent', 'Suspicious', 'Afraid', 'Hostile', 'Enemy'];
  const ours = ref => ref.type !== 'npc';   // a player's character, past or present

  // What each person's picture is showing: the face tapped, the sides opened past their "+3".
  // By person, because going to someone from it and Back leaves two sheets in play.
  const showing = new Map();
  const fresh = of => { const it = { picked: '', open: new Set() }; showing.set(of, it); return it; };
  const at = of => showing.get(of) || fresh(of);

  // --- who goes where ------------------------------------------------------------------------
  function sideFor(ref, other, words, tones) {
    if (words.some(w => w.group === 'family' || w.group === 'heart')) return 'family';
    if (words.some(w => w.tone === 'foe')) return 'bad';
    if (words.some(w => w.tone === 'ok')) return 'good';
    if (words.some(w => w.group === 'work')) return 'work';
    if (!ours(ref) && ours(other)) return 'party';
    if (tones.includes('heart')) return 'family';
    if (tones.includes('foe') || tones.includes('warn')) return 'bad';
    if (tones.includes('ok')) return 'good';
    return ours(other) ? 'party' : 'also';
  }
  // Everyone in it: [{ key, ref, name, short, side, tone, chips, caption, line, said, day, gone, secret, tie }]
  function people(ref) {
    const out = Ties.forRef(ref).map(t => {
      const me = sideOf(t, ref), them = flip(me), other = t[them];
      const words = Ties.words(t, them);
      const feel = [t.feel?.[me], t.feel?.[them]].filter(Boolean);
      // An NPC's sheet says how they feel; a character's own sheet, how people feel about them.
      const first = ours(ref) ? t.feel?.[them] || t.feel?.[me] : t.feel?.[me] || t.feel?.[them];
      const tone = words[0] && words[0].tone !== 'plain' ? words[0].tone : first ? FEEL_TONE[first] : 'plain';
      return { ref: other, side: sideFor(ref, other, words, feel.map(f => FEEL_TONE[f])), tone, first,
        tagged: words.length > 0,
        chips: words.length ? words.map(w => [w.word, w.tone]) : first ? [[first, FEEL_TONE[first]]] : [],
        line: str(t.line), said: Ties.parts.unsaid(t, words.length ? '' : first).join(' '), day: Number(t.day) || 0, secret: t.secret === true, tie: true };
    });
    // The DM's own tie for someone (137) goes with the one everyone sees: one person, one face.
    [...out].filter(p => p.secret).forEach(p => {
      const seen = out.find(x => !x.secret && keyOf(x.ref) === keyOf(p.ref));
      if (seen) { seen.own = p; out.splice(out.indexOf(p), 1); }
    });
    // A Romantic attitude names one player and isn't a tie (npc.romanticWith).
    Ties.parts.soft(ref).forEach(([npc, player]) => {
      const other = keyOf(npc) === keyOf(ref) ? player : npc;
      if (!Ties.parts.canSee(other)) return;
      const has = out.find(p => keyOf(p.ref) === keyOf(other));
      if (!has) out.push({ ref: other, side: 'family', tone: 'heart', first: 'Romantic', chips: [['Romantic', 'heart']], line: '', said: '', day: 0 });
      else {
        // How they feel about this one player, or a tag that says it, comes before the attitude.
        const t = Ties.between(npc, player), side = t && sideOf(t, npc);
        if (!t || (!t.feel?.[side] && !Ties.parts.inLove(t, side))) has.chips.push(['Romantic', 'heart']);
      }
    });
    out.forEach(p => { p.key = keyOf(p.ref); p.name = Ties.nameOf(p.ref); p.short = Ties.shortName(p.ref); p.gone = goneWord(p.ref); });
    // Two Bessas need more than "Bessa".
    const twice = out.map(p => p.short).filter((x, i, all) => all.indexOf(x) !== i);
    out.forEach(p => { if (twice.includes(p.short)) p.short = p.name; });
    // The living first; tags before feelings, and feelings from warmest to coldest.
    const rank = p => (p.tagged ? -1 : p.first ? ORDER.indexOf(p.first) : ORDER.length);
    out.sort((x, y) => !!x.gone - !!y.gone || rank(x) - rank(y) || x.name.localeCompare(y.name));
    return out;
  }
  // The organisations they lead or belong to stand with their work.
  function orgs(ref) {
    const id = String(ref.id);
    const mine = ref.type === 'npc' ? App.npcOrgs?.(id) || []
      : ref.type === 'player' ? (state.orgs || []).filter(o => CodexEntries.visible('org', o) && (o.memberPlayerIds || []).map(String).includes(id)).map(org => ({ org, role: 'Member' })) : [];
    return mine.map(({ org, role }) => {
      const n = (App.orgMembers?.(org) || []).length + (App.orgPlayers?.(org) || []).length;
      const o = { type: 'org', id: String(org.id) }, name = str(org.name) || 'Unnamed';
      return { key: keyOf(o), ref: o, name, short: name, side: 'work', tone: 'work', chips: [[role === 'Leader' ? 'Leads it' : 'Member', 'work']],
        line: n > 1 ? `${n} members` : '', said: '', day: 0, gone: '', org };
    });
  }
  // The dead who share a tag are one row: a captain's victims shouldn't outgrow everyone living.
  const plural = w => w.toLowerCase().replace(/([^aeiou])y$/, '$1ie').replace(/(s|x|z|ch|sh)$/, '$1e') + 's';
  function rows(id, all) {
    if (id !== 'bad' && id !== 'also') return all;
    const by = new Map();
    all.filter(p => p.tagged && p.gone === 'Dead').forEach(p => by.set(p.chips[0][0], [...(by.get(p.chips[0][0]) || []), p]));
    const piles = [...by].filter(([, list]) => list.length > 1);
    if (!piles.length) return all;
    const names = list => { const two = list.slice(0, 2).map(p => p.name), n = list.length - two.length; return n ? `${two.join(', ')} and ${n} more` : two.join(' and '); };
    return [...all.filter(p => !piles.some(([, list]) => list.includes(p))),
      ...piles.map(([word, list]) => ({ key: `dead-${word}`, pile: list, name: `${list.length} ${plural(word)}`, line: names(list), tone: list[0].tone }))];
  }
  function sides(ref) {
    const who = people(ref);
    const all = [...who, ...orgs(ref)];
    const list = SIDES.map(([id, name, ic, narrow, wide]) => ({ id, name, icon: ic, cap: WIDE.matches ? wide : narrow, all: all.filter(p => p.side === id) })).filter(s => s.all.length).map(s => ({ ...s, rows: rows(s.id, s.all) }));
    return who.length >= LEAST && list.length > 1 ? list : null;
  }

  // --- drawing it ------------------------------------------------------------------------------
  function face(p, size) {
    if (!p.org) return Ties.face(p.ref, size);
    const src = Utils.safeImageUrl(CodexEntries.image('org', p.org, 'connection') || '');
    return `<span class="tie-face is-org" aria-hidden="true" style="width:${size}px;height:${size}px;${src ? `background-image:url(&quot;${esc(src)}&quot;)` : ''}">${src ? '' : icon('flag', 24)}</span>`;
  }
  const lock = p => (p.secret || p.own ? `<span class="tp-lock">${icon('lock', 12)}</span>` : '');
  const open = p => `CodexEntries.open('${esc(p.ref.type)}','${esc(p.ref.id)}')`;
  const dmChip = '<span class="tie-chip is-secret">DM only</span>';
  const chips = p => p.chips.map(([w, tone]) => chip(w, tone)).join('') + (p.gone ? chip(p.gone, 'plain') : '') + (p.secret ? dmChip : '');
  // What the DM alone sees about someone everyone sees a tie to.
  function own(p, tag) {
    if (!p.own) return '';
    const box = tag === 'p' ? 'p' : 'span';
    return `<${box} class="tp-top-line">${dmChip}${p.own.chips.map(([w, tone]) => chip(w, tone)).join('')}</${box}>${[p.own.line, p.own.said].filter(Boolean).map(x => `<${tag}>${esc(x)}</${tag}>`).join('')}`;
  }
  // Two faces and a count, opening that side's list.
  const heap = p => `<span class="tp-face tp-heap">${p.pile.slice(0, 2).map(x => face(x, 38)).join('')}</span>`;
  const listOf = (ref, id) => `Ties.page('${esc(ref.type)}','${esc(ref.id)}','${id}')`;
  function pileRow(p, ref, id) {
    const attrs = `data-k="${esc(p.key)}" aria-label="${esc(`${p.name}, dead: ${p.line}. See them`)}" onclick="${listOf(ref, id)}"`;
    return WIDE.matches ? `<div class="tp-one is-gone"><button type="button" class="tp-text tp-pile" ${attrs}>${heap(p)}<span><span class="tp-top-line"><b>${esc(p.name)}</b>${chip('Dead', 'plain')}</span><small>${esc(p.line)}</small></span></button></div>`
      : `<button type="button" class="tp-one is-gone" ${attrs}>${heap(p)}<b>${esc(p.name)}</b><small>Dead</small></button>`;
  }
  function small(p, now) {
    const cap = p.chips[0]?.[0] || '';
    const size = text => { const n = Math.max(...text.split(/\s+/).map(w => w.length)); return n > 12 ? ' class="is-longer is-longest"' : n > 10 ? ' class="is-longer"' : n > 9 ? ' class="is-long"' : ''; };
    return `<button type="button" class="tp-one is-${esc(p.tone)}" data-k="p-${esc(p.key)}" aria-pressed="${now.picked === p.key}" aria-label="${esc([p.name, cap, p.gone, p.secret ? 'DM only' : p.own ? 'and a tie only the DM sees' : ''].filter(Boolean).join(', '))}" onclick="TiesPicture.pick('${esc(p.key)}', this)">
      <span class="tp-face">${face(p, 52)}${lock(p)}</span><b${size(p.short)}>${esc(p.short)}</b>${cap ? `<small${size(cap)}>${esc(cap)}</small>` : ''}</button>`;
  }
  function large(p, ref) {
    const text = `<span class="tp-top-line"><b>${esc(p.name)}</b>${chips(p)}</span>${p.line ? `<small>${esc(p.line)}</small>` : ''}${p.said ? `<small>${esc(p.said)}</small>` : ''}${own(p, 'small')}`;
    return `<div class="tp-one is-${esc(p.tone)}"><button type="button" class="tp-face" data-k="p-${esc(p.key)}" aria-label="Open ${esc(p.name)}" onclick="${open(p)}">${face(p, 52)}${lock(p)}</button>
      <button type="button" class="tp-text" onclick="${p.tie ? `Ties.edit('${esc(keyOf(ref))}','${esc(p.key)}')` : open(p)}">${text}</button></div>`;
  }
  function side(s, ref) {
    const now = at(keyOf(ref));
    const wide = WIDE.matches;
    const many = s.rows.length > s.cap * 2;
    const full = many || (s.rows.length > s.cap && !now.open.has(s.id));
    const shown = full ? s.rows.slice(0, s.cap - 1) : s.rows;
    const more = s.rows.length - shown.length;
    const all = `onclick="${listOf(ref, s.id)}" aria-label="See all ${s.all.length} under ${esc(s.name)}"`;
    const rest = !more ? '' : many && wide ? `<button type="button" class="tp-more" data-k="all-${s.id}" ${all}>See all ${s.all.length} ›</button>`
      : many ? `<button type="button" class="tp-one" data-k="all-${s.id}" ${all}><span class="tp-face"><span class="tie-face tp-plus">+${more}</span></span><small>see all</small></button>`
      : wide ? `<button type="button" class="tp-more" data-k="more-${s.id}" aria-label="Show ${more} more under ${esc(s.name)}" onclick="TiesPicture.more('${s.id}', this)">+${more} more</button>`
      : `<button type="button" class="tp-one" data-k="more-${s.id}" aria-label="Show ${more} more under ${esc(s.name)}" onclick="TiesPicture.more('${s.id}', this)"><span class="tp-face"><span class="tie-face tp-plus">+${more}</span></span><small>more</small></button>`;
    return `<section class="tp-side is-${s.id}" aria-label="${esc(s.name)}" data-n="${s.rows.length}"><h4>${esc(s.name)}</h4><div class="tp-people">${shown.map(p => (p.pile ? pileRow(p, ref, s.id) : wide ? large(p, ref) : small(p, now))).join('')}${rest}</div></section>`;
  }
  const disc = (s, cls) => `<i class="tp-disc is-${s.id} ${cls}">${icon(s.icon, WIDE.matches ? 18 : 15)}</i>`;
  const slant = (s, x) => `<svg class="tp-slant is-${s.id}" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="50" y1="0" x2="${x}" y2="100" vector-effect="non-scaling-stroke"/></svg>${disc(s, x < 50 ? 'at-low-left' : 'at-low-right')}`;
  function picture(ref, list) {
    const get = id => list.find(s => s.id === id);
    const top = get('family'), left = get('good'), right = get('bad');
    const foot = ['work', 'party', 'also'].map(get).filter(Boolean);
    // Two at the foot lean out to each; one, or the third, hangs straight down.
    const down = foot.length === 1 ? foot[0] : foot[2];
    const lines = `${top ? `<i class="tp-line is-up is-family"></i>${disc(top, 'at-up')}` : ''}${left ? `<i class="tp-line is-left is-good"></i>${disc(left, 'at-left')}` : ''}${right ? `<i class="tp-line is-right is-bad"></i>${disc(right, 'at-right')}` : ''}
      ${foot.length > 1 ? slant(foot[0], 15) + slant(foot[1], 85) : ''}${down ? `<i class="tp-line is-down is-${down.id}"></i>${foot.length === 1 || WIDE.matches ? disc(down, 'at-down') : ''}` : ''}`;
    const even = left && right && left.rows.length === right.rows.length;
    return `<div class="tie-pic ${WIDE.matches ? 'is-wide' : 'is-narrow'}${even ? ' is-even' : ''}${at(keyOf(ref)).open.size ? ' is-open' : ''}" data-foot="${foot.length}">${top ? side(top, ref) : ''}${left ? side(left, ref) : ''}
      <div class="tp-mid"><div class="tp-lines" aria-hidden="true">${lines}</div>${Ties.face(ref, WIDE.matches ? 140 : 92, 'tp-me')}</div>
      ${right ? side(right, ref) : ''}${foot.length ? `<div class="tp-foot">${foot.map(s => side(s, ref)).join('')}</div>` : ''}</div>`;
  }
  // What's between them, under the picture (a phone has no room for every line).
  function card(ref, list) {
    const p = list.flatMap(s => s.all).find(x => x.key === at(keyOf(ref)).picked);
    if (!p) return '';
    return `<div class="tp-card"><p class="tp-top-line"><b>${esc(p.name)}</b>${chips(p)}</p>${p.line ? `<p>${esc(p.line)}</p>` : ''}${p.said ? `<p class="tie-sub">${esc(p.said)}</p>` : ''}${own(p, 'p')}
      <div class="tp-card-foot"><span class="tie-sub">${p.day > 0 ? `Since day ${esc(p.day)}` : ''}</span>${p.tie ? `<button type="button" class="tie-btn" onclick="Ties.edit('${esc(keyOf(ref))}','${esc(p.key)}')">${Ties.parts.canEdit(ref, p.ref) ? 'Edit' : 'The tie'}</button>` : ''}<button type="button" class="tie-btn is-main" onclick="${open(p)}">Open</button></div></div>`;
  }

  // --- one side with a crowd on it: 137's page, with these rows ------------------------------------
  const sideName = id => (SIDES.find(s => s[0] === id) || [])[1] || 'Ties';
  function row(p, ref) {
    const under = [p.line, p.said].filter(Boolean);
    return `<div class="tie-row"><button type="button" class="tie-row-face" aria-label="Open ${esc(p.name)}" onclick="${open(p)}">${face(p, 44)}</button>
      <button type="button" class="tie-row-main" onclick="${p.tie ? `Ties.edit('${esc(keyOf(ref))}','${esc(p.key)}')` : open(p)}"><span class="tie-row-text"><span class="tie-row-top"><b>${esc(p.name)}</b>${chips(p)}</span>
      ${under.map(x => `<small>${esc(x)}</small>`).join('')}${own(p, 'small')}</span><span class="tie-chev" aria-hidden="true">›</span></button></div>`;
  }
  // By the first word each is known by, the longest list first, organisations last.
  function sideList(ref, id, find) {
    const all = [...people(ref), ...orgs(ref)].filter(p => p.side === id);
    const want = str(find).toLowerCase();
    const mine = all.filter(p => !want || [p.name, p.line, p.gone, ...p.chips.map(c => c[0]), ...(p.own ? [p.own.line, ...p.own.chips.map(c => c[0])] : [])].join(' ').toLowerCase().includes(want));
    const by = new Map();
    mine.forEach(p => { const k = p.org ? 'Organisations' : p.chips[0]?.[0] || 'No tag yet'; by.set(k, [...(by.get(k) || []), p]); });
    const groups = [...by].sort((x, y) => (x[0] === 'Organisations') - (y[0] === 'Organisations') || y[1].length - x[1].length || x[0].localeCompare(y[0]));
    return `<div class="tie-page" data-ties-page="${esc(keyOf(ref))}" data-ties-side="${esc(id)}"><p class="tie-sub">${esc(`${Ties.nameOf(ref)} · ${all.length} in all`)}</p>
      ${all.length > 8 ? `<input type="search" id="tieFind" class="tie-input" placeholder="Find a name or a tag" aria-label="Find a tie" value="${esc(find)}" oninput="Ties.filter(this.value)">` : ''}
      <div data-tie-groups>${groups.map(([word, list]) => `<section class="tie-group"><h4 class="tie-gh is-${{ family: 'family', good: 'friends', bad: 'bad', work: 'work' }[id] || 'plain'}"><i aria-hidden="true"></i>${esc(word)} <span class="tie-gn">${list.length}</span></h4><div class="tie-rows">${list.map(p => row(p, ref)).join('')}</div></section>`).join('') || `<p class="tie-sub">${want ? 'Nobody matches.' : 'Nobody here now.'}</p>`}</div></div>`;
  }

  // --- what 137 asks for ------------------------------------------------------------------------
  const view = () => { try { return localStorage.getItem(VIEW_KEY) === 'picture' ? 'picture' : 'list'; } catch (_) { return 'list'; } };
  const head = (of, on) => `<div class="tie-head"><h3 class="tie-h">Ties</h3><div class="tie-views" role="group" aria-label="Show the ties as">${[['list', 'List'], ['picture', 'Picture']].map(([id, name]) => `<button type="button" data-k="view-${id}" aria-pressed="${on === id}" onclick="TiesPicture.show('${id}', this)">${name}</button>`).join('')}</div></div>`;
  // → null: too few for one, the list as it always was. { head } : the list, with the switch over it.
  // { html }: the picture instead of the list.
  function section(ref, add, keep) {
    const of = keyOf(ref);
    if (!keep) fresh(of);
    const list = sides(ref);
    if (!list) return null;
    if (WIDE.matches) return { html: `<div class="tie-head"><h3 class="tie-h">Ties</h3>${add}</div>${picture(ref, list)}` };
    if (view() !== 'picture') return { head: head(of, 'list') };
    return { html: `${head(of, 'picture')}${picture(ref, list)}<div data-tp-card aria-live="polite">${card(ref, list)}</div><div class="tie-acts">${add}</div>` };
  }

  // --- taps ---------------------------------------------------------------------------------------
  const blockOf = btn => btn?.closest?.('[data-ties-for]') || null;
  // Repaint, keep the tapped control where it was under the thumb, and keep focus on it.
  function redraw(from, k) {
    const el = blockOf(from);
    if (!el) return;
    const was = from.getBoundingClientRect().top;
    Ties.refresh();
    const next = el.querySelector(`[data-k="${CSS.escape(k)}"]`) || el.querySelector('.tp-one:last-child, button');
    const box = el.closest('#modal');
    if (next && box) box.scrollTop += next.getBoundingClientRect().top - was;
    next?.focus({ preventScroll: true });
  }
  function show(id, btn) {
    try { localStorage.setItem(VIEW_KEY, id === 'picture' ? 'picture' : 'list'); } catch (_) { /* no storage: it stays a list */ }
    fresh(blockOf(btn)?.dataset.tiesFor || '');
    redraw(btn, `view-${id}`);
  }
  function pick(key, btn) {
    const el = blockOf(btn);
    if (!el) return;
    const ref = refOf(el.dataset.tiesFor), now = at(el.dataset.tiesFor);
    now.picked = btn.getAttribute('aria-pressed') === 'true' ? '' : key;
    el.querySelectorAll('.tp-one[aria-pressed]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === `p-${now.picked}`)));
    const box = el.querySelector('[data-tp-card]');
    const list = sides(ref);
    if (!box || !list) return;
    box.innerHTML = card(ref, list);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (now.picked) box.firstElementChild?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }
  function more(id, btn) {
    const of = blockOf(btn)?.dataset.tiesFor;
    const it = of && sides(refOf(of))?.find(s => s.id === id);
    if (!it) return;
    at(of).open.add(id);
    const next = it.rows[it.cap - 1];
    redraw(btn, next.pile ? next.key : `p-${next.key}`);
  }
  WIDE.addEventListener?.('change', () => Ties.refresh());

  return { section, sides, people, show, pick, more, sideList, sideName };
})();
