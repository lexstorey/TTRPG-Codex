/* v46.6 — the council from the boards (design/council: Main, Member, Add,
   Entry, Desktop; Alex chose board 1, by allegiance, on 2026-10-26).

   PLAN D7: the council is part of Codex › Organisations, not a screen. 37
   still owns the data and its actions (npc.council, npc.councilAllegiance,
   state.councilHeadNpcId; Actions.saveCouncilMember / addCouncilNpc /
   removeCouncilNpc); this file draws:

   - the card at the top of Organisations (Entry): name, how many lords, the
     head, and the balance bar; it replaces 106's row;
   - the council page (Main): the Modal, full height on a phone — ‹ Organisations
     · Council · Add, the balance, the Head of Council card, then the lords by
     allegiance from Allied to Hostile. A group of three or more folds into its
     faces and names, with Show;
   - a lord's sheet (Member): the five allegiances and Head of Council as
     37's own radio and checkbox ids, Save, Open in the Codex, Leave the council;
   - Add to the council (Add): find a person, pick them, where they start;
   - from 900px (Desktop): five columns, Hostile to Allied, beside the chosen
     lord; a lord can be dragged to another column.

   App.go('council') opens the page over Codex › Organisations; the old screen
   is no longer shown.
*/
const CouncilPage = (() => {
  const esc = v => Utils.esc(String(v ?? ''));
  const icon = (name, size = 18) => Components.icon(name, { size });
  const LEVELS = [
    // `ink` is the colour for words on parchment; `colour` alone fails contrast for three of them.
    { id: 'allied', label: 'Allied', hint: 'firmly with the party', colour: '#2f6b3f', ink: '#2f6b3f' },
    { id: 'supportive', label: 'Supportive', hint: 'leans toward the party', colour: '#7fa486', ink: '#3f6b4a' },
    { id: 'undecided', label: 'Undecided', hint: 'not committed either way', colour: '#b9a77f', ink: '#5c4a30' },
    { id: 'opposed', label: 'Opposed', hint: 'leans against the party', colour: '#c9734a', ink: '#9a4a26' },
    { id: 'hostile', label: 'Hostile', hint: 'actively against the party', colour: '#8a2f20', ink: '#8a2f20' }
  ];
  const SCALE = LEVELS.slice().reverse(); // Hostile → Allied, as the picker and the desktop columns read
  const wide = () => !!(typeof DesktopShell !== 'undefined' && DesktopShell.wide && DesktopShell.wide());
  const open = new Set();
  let chosen = '';

  const lords = () => Council.members();
  const levelOf = n => Council.normalise(n.councilAllegiance);
  const nameOf = n => (App.displayName ? App.displayName(n.name) || n.name : n.name) || 'Unnamed NPC';
  const subOf = n => [n.job, n.location].filter(Boolean).join(' · ');
  const TINTS = ['#c99a8b', '#8fb3a0', '#a99bc9', '#9fcbbf', '#d4b07a', '#9fb5cc'];
  const tint = key => { let h = 0; for (const c of String(key || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TINTS[h % TINTS.length]; };
  function face(n, size = 40) {
    const src = ImageCache.resolve('npcs', n);
    const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px`;
    return src
      ? `<span class="cn-face" aria-hidden="true" style="${st};background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></span>`
      : `<span class="cn-face" aria-hidden="true" style="${st};background:${tint(n.id)}">${esc(nameOf(n).trim().charAt(0).toUpperCase() || '?')}</span>`;
  }
  function counts(list = lords()) {
    const c = Object.fromEntries(LEVELS.map(l => [l.id, 0]));
    list.forEach(n => { c[levelOf(n)] += 1; });
    return { ...c, against: c.hostile + c.opposed, with: c.supportive + c.allied, total: list.length };
  }
  function balance(c, small) {
    if (!c.total) return '';
    const seg = l => c[l.id] ? `<span style="flex:${c[l.id]};background:${l.colour}"></span>` : '';
    return `<span class="cn-bar${small ? ' is-small' : ''}" aria-hidden="true">${SCALE.map(seg).join('')}</span>
      <span class="cn-balance-line"><b class="is-against">${c.against} against</b><b>${c.undecided} undecided</b><b class="is-with">${c.with} with us</b></span>`;
  }
  const isHead = n => { const h = Council.head(); return !!h && String(h.id) === String(n.id); };
  const pill = n => { const l = LEVELS.find(x => x.id === levelOf(n)); return `<span class="cn-pill" style="background:${l.ink}">${esc(l.label)}</span>`; };   // v46.15: the darker ink, so the pale levels read

  // --- the Organisations card (Entry) ---------------------------------------------
  function card() {
    const list = lords();
    const c = counts(list);
    const h = Council.head();
    const sub = c.total ? `${c.total} Pirate Lord${c.total === 1 ? '' : 's'}${h ? ` · head: ${nameOf(h)}` : ''}` : 'No lords yet. Add the first.';
    return `<button type="button" class="cn-card codex-council-row" onclick="CouncilPage.open()">
      <span class="cn-card-top"><span class="cn-crest">${icon('crown', 22)}</span><span class="cn-card-text"><b>The Pirate Council</b><small>${esc(sub)}</small></span>${icon('chevron-right', 18)}</span>
      ${balance(c, true)}</button>`;
  }
  function placeCard() {
    const body = document.getElementById('codexOverviewBody');
    if (!body || App.currentCodexType?.() !== 'org' || !App.categoryOn('org')) return;
    const old = body.querySelector('.codex-council-row');
    if (old && old.classList.contains('cn-card')) return;
    if (!old && !lords().length && !App.isDM()) return;
    const holder = document.createElement('div');
    holder.innerHTML = card();
    const el = holder.firstElementChild;
    if (old) old.replaceWith(el);
    else { const list = body.querySelector('.lrow-list, .codex-list, .card'); if (list) list.before(el); else body.prepend(el); }
  }

  // --- the council page (Main, Desktop) -------------------------------------------
  function row(n) {
    return `<button type="button" class="cn-row" onclick="CouncilPage.member('${esc(n.id)}')">${face(n)}<span class="cn-row-text"><b>${esc(nameOf(n))}${n.status === 'Dead' ? ' <small class="cn-dead">dead</small>' : ''}</b>${subOf(n) ? `<small>${esc(subOf(n))}</small>` : ''}</span>${icon('chevron-right', 16)}</button>`;
  }
  function group(l, list) {
    if (!list.length) return '';
    const folded = list.length > 2 && !open.has(l.id);
    const head = `<div class="cn-group-head"><i style="background:${l.colour}"></i>${esc(l.label)} · ${list.length}<span>${esc(l.hint)}</span></div>`;
    const body = folded
      ? `<button type="button" class="cn-fold" onclick="CouncilPage.unfold('${l.id}')" aria-expanded="false"><span class="cn-pile">${list.slice(0, 4).map(n => face(n, 36)).join('')}</span><span class="cn-fold-names">${esc(list.map(n => nameOf(n).split(' ')[0]).join(', '))}</span><b>Show</b></button>`
      : `<div class="cn-list">${list.map(row).join('')}</div>`;
    return `<section class="cn-group" data-level="${l.id}" aria-label="${esc(l.label)}">${head}${body}</section>`;
  }
  function headCard() {
    const h = Council.head();
    if (!h) return lords().length ? '<p class="cn-note">No Head of Council. Open a lord to give them the seat.</p>' : '';
    return `<button type="button" class="cn-headcard" onclick="CouncilPage.member('${esc(h.id)}')"><span class="cn-head-face">${face(h, 48)}<span class="cn-crown">${icon('crown', 13)}</span></span>
      <span class="cn-row-text"><small class="cn-kicker">Head of Council</small><b>${esc(nameOf(h))}</b>${subOf(h) ? `<small>${esc(subOf(h))}</small>` : ''}</span>${pill(h)}</button>`;
  }
  function phonePage() {
    const list = lords();
    const c = counts(list);
    const groups = LEVELS.map(l => group(l, list.filter(n => levelOf(n) === l.id))).join('');
    return `<div class="cn-page">
      <div class="cn-page-head"><button type="button" class="cn-link" onclick="Modal.close()">‹ Organisations</button><span>Council</span><button type="button" class="cn-link" onclick="CouncilPage.add()">Add</button></div>
      <div class="cn-page-body">
        <div class="cn-title"><h3>The Pirate Council</h3><span>${c.total ? `${c.total} Pirate Lord${c.total === 1 ? '' : 's'} · where each stands with the party` : 'Nobody sits on the council yet.'}</span></div>
        ${c.total ? `<section class="cn-balance" aria-label="The balance">${balance(c)}<span class="cn-balance-sub"><span>Hostile ${c.hostile} · Opposed ${c.opposed}</span><span>Supportive ${c.supportive} · Allied ${c.allied}</span></span></section>` : ''}
        ${headCard()}
        ${groups || `<div class="cn-empty"><p>Add a person from the Codex, or a new one. Everyone on the council is a Pirate Lord, and one of them can be Head of Council.</p><button type="button" class="cn-btn is-primary" onclick="CouncilPage.add()">Add to the council</button></div>`}
      </div></div>`;
  }
  function deskPage() {
    const list = lords();
    const c = counts(list);
    const pick = list.find(n => String(n.id) === String(chosen)) || Council.head() || list[0];
    const col = l => {
      const ms = list.filter(n => levelOf(n) === l.id);
      return `<div class="cn-col" data-level="${l.id}" ondragover="event.preventDefault()" ondrop="CouncilPage.drop(event, '${l.id}')">
        <b class="cn-col-head" style="color:${l.ink}">${esc(l.label)} · ${ms.length}</b>
        ${ms.map(n => `<button type="button" class="cn-chip${pick && String(pick.id) === String(n.id) ? ' is-on' : ''}${isHead(n) ? ' is-head' : ''}" draggable="true" ondragstart="event.dataTransfer.setData('text/plain', '${esc(n.id)}')" onclick="CouncilPage.choose('${esc(n.id)}')">${esc(nameOf(n))}${isHead(n) ? ` ${icon('crown', 12)}` : ''}</button>`).join('')}
      </div>`;
    };
    return `<div class="cn-page cn-desk">
      <div class="cn-desk-head"><h3>The Pirate Council</h3><span>${esc(`${c.total} Pirate Lord${c.total === 1 ? '' : 's'} · ${c.against} against · ${c.undecided} undecided · ${c.with} with us`)}</span><span class="cn-spacer"></span><button type="button" class="cn-btn is-primary is-small" onclick="CouncilPage.add()">Add to the council</button><button type="button" class="cn-btn is-small" onclick="Modal.close()">Close</button></div>
      <div class="cn-desk-body">
        <section class="cn-board" aria-label="By allegiance">${c.total ? `<span class="cn-bar" aria-hidden="true">${SCALE.map(l => c[l.id] ? `<span style="flex:${c[l.id]};background:${l.colour}"></span>` : '').join('')}</span>` : ''}
          <div class="cn-cols">${SCALE.map(col).join('')}</div>
          <p class="cn-note">From against to with; drag a lord across, or choose one to open them beside the board.</p></section>
        <section class="cn-side" aria-label="The chosen lord">${pick ? memberBody(pick, true) : '<p class="cn-note">Nobody sits on the council yet.</p>'}</section>
      </div></div>`;
  }
  function draw(replace) {
    const html = wide() ? deskPage() : phonePage();
    if (replace && document.querySelector('#modal .cn-page')) Modal.open('Council', html, '', { replace: true });
    else Modal.open('Council', html);
  }
  function openPage() { open.clear(); chosen = ''; draw(false); }
  function unfold(id) { open.add(id); draw(true); }
  function choose(id) { chosen = String(id); draw(true); }
  async function drop(ev, level) {
    ev.preventDefault();
    const id = ev.dataTransfer && ev.dataTransfer.getData('text/plain');
    const n = (state.npcs || []).find(x => String(x.id) === String(id));
    if (!n || !n.council || !Council.canSee(n) || levelOf(n) === level) return;
    const before = Council.level(n.councilAllegiance).label;
    n.councilAllegiance = level;
    chosen = String(n.id);
    await Actions.commit('Changed Council allegiance', { npc: n.name || 'Unnamed NPC', allegiance: `${before} → ${Council.level(level).label}` });
    draw(true);
  }

  // --- a lord (Member) -------------------------------------------------------------
  function memberBody(n, inline) {
    const lvl = levelOf(n);
    const h = Council.head();
    const head = isHead(n);
    const headNote = head ? 'Only one lord holds it. Turning this off leaves the seat empty.'
      : h ? `Only one lord holds it. Turning this on takes it from ${nameOf(h)}.` : 'Only one lord holds it. The seat is empty.';
    const chips = [n.secret && App.isDM?.() ? '<span class="cn-chip-tag">Secret</span>' : '', n.status && n.status !== 'Alive' ? `<span class="cn-chip-tag is-warn">${esc(n.status)}</span>` : '',
      '<span class="cn-chip-tag">Pirate Lord</span>', head ? '<span class="cn-chip-tag is-head">Head of Council</span>' : ''].join('');
    const seg = SCALE.map(l => `<label class="cn-seg${l.id === lvl ? ' is-on' : ''}"><input type="radio" name="councilMemberAllegiance" value="${l.id}" ${l.id === lvl ? 'checked' : ''} onchange="CouncilPage.picked(this)"><i style="background:${l.colour}"></i>${esc(l.label)}</label>`).join('');
    const now = LEVELS.find(l => l.id === lvl);
    return `<div class="cn-member${inline ? ' is-inline' : ''}">
      <div class="cn-member-top">${face(n, inline ? 56 : 64)}<span class="cn-row-text"><b class="cn-member-name">${esc(nameOf(n))}</b>${subOf(n) ? `<small>${esc(subOf(n))}</small>` : ''}<span class="cn-chips">${chips}</span></span></div>
      <fieldset class="cn-field"><legend>Where they stand with the party</legend><div class="cn-segs" role="radiogroup" aria-label="Allegiance">${seg}</div><span class="cn-note" id="cnLevelNote">${esc(now.label)}: ${esc(now.hint)}.</span></fieldset>
      <label class="cn-switch-row"><span class="cn-row-text"><b>Head of Council</b><small>${esc(headNote)}</small></span><input type="checkbox" id="councilMemberHead" role="switch" ${head ? 'checked' : ''}><span class="cn-switch" aria-hidden="true"></span></label>
      <button type="button" class="cn-btn is-primary is-wide" onclick="CouncilPage.save('${esc(n.id)}')">Save</button>
      <div class="cn-actions"><button type="button" class="cn-btn" onclick="Council.viewNpc('${esc(n.id)}')">Open in the Codex</button><button type="button" class="cn-btn is-danger" onclick="CouncilPage.leave('${esc(n.id)}')">Leave the council</button></div>
    </div>`;
  }
  function member(id) {
    const n = (state.npcs || []).find(x => String(x.id) === String(id));
    if (!n || !n.council) return;
    if (!Council.canSee(n)) return App.toast('That secret is not shared with this profile.');
    if (wide()) return choose(id);
    Modal.open(nameOf(n), `<div class="sh-sheet cn-sheet">${memberBody(n, false)}</div>`);
  }
  function picked(input) {
    document.querySelectorAll('#modal .cn-seg').forEach(l => l.classList.toggle('is-on', l.contains(input)));
    const l = LEVELS.find(x => x.id === input.value);
    const note = document.getElementById('cnLevelNote');
    if (l && note) note.textContent = `${l.label}: ${l.hint}.`;
  }
  async function save(id) { await Actions.saveCouncilMember(id); chosen = String(id); draw(false); }
  async function leave(id) { await Actions.removeCouncilNpc(id); chosen = ''; draw(false); }

  // --- Add to the council (Add) ----------------------------------------------------
  function add() {
    const avail = Council.availableNpcs();
    const rows = avail.map(n => `<button type="button" class="cn-row cn-pick" data-id="${esc(n.id)}" data-find="${esc((n.name + ' ' + (n.job || '') + ' ' + (n.location || '')).toLowerCase())}" aria-pressed="false" onclick="CouncilPage.pick(this)">${face(n)}<span class="cn-row-text"><b>${esc(nameOf(n))}${n.status === 'Dead' ? ' <small class="cn-dead">dead</small>' : ''}</b>${subOf(n) ? `<small>${esc(subOf(n))}</small>` : ''}</span><span class="cn-tick">${icon('check', 18)}</span></button>`).join('');
    const seg = SCALE.map(l => `<label class="cn-seg${l.id === 'undecided' ? ' is-on' : ''}"><input type="radio" name="cnAddLevel" value="${l.id}" ${l.id === 'undecided' ? 'checked' : ''} onchange="CouncilPage.startAt(this)">${esc(l.label)}</label>`).join('');
    Modal.open('Add to the council', `<div class="sh-sheet cn-sheet cn-add">
      <div class="sh-sheet-head"><h3>Add to the council</h3></div>
      ${avail.length ? `<label class="cn-find">${icon('search', 18)}<input type="search" placeholder="Find a person" aria-label="Find a person" oninput="CouncilPage.find(this.value)"></label>
      <span class="cn-label">People not on the council</span>
      <div class="cn-list cn-pick-list">${rows}</div>
      <span class="cn-label">Where they start</span>
      <div class="cn-segs" role="radiogroup" aria-label="Starting allegiance">${seg}</div>
      <span class="cn-note">Everyone on the council is a Pirate Lord.</span>
      <input type="hidden" id="councilNpcId" value=""><input type="hidden" id="councilAddAllegiance" value="undecided">
      <button type="button" class="cn-btn is-primary is-wide" id="cnAddBtn" disabled onclick="CouncilPage.addPicked()">Choose someone to add</button>`
      : '<p class="cn-note">Everyone you can see is already on the council.</p>'}
      <button type="button" class="cn-btn is-wide" onclick="Council.createNpc()">Someone new: add a person first</button>
    </div>`);
  }
  function find(q) {
    const s = String(q || '').trim().toLowerCase();
    document.querySelectorAll('#modal .cn-pick').forEach(b => { b.hidden = !!s && !b.dataset.find.includes(s); });
  }
  function pick(btn) {
    document.querySelectorAll('#modal .cn-pick').forEach(b => { const on = b === btn; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
    document.getElementById('councilNpcId').value = btn.dataset.id;
    const add = document.getElementById('cnAddBtn');
    add.disabled = false;
    add.textContent = `Add ${btn.querySelector('b').firstChild.textContent.trim()}`;
  }
  function startAt(input) {
    document.querySelectorAll('#modal .cn-add .cn-seg').forEach(l => l.classList.toggle('is-on', l.contains(input)));
    document.getElementById('councilAddAllegiance').value = input.value;
  }
  async function addPicked() {
    if (!document.getElementById('councilNpcId')?.value) return App.toast('Choose someone to add first.');
    await Actions.addCouncilNpc();
    draw(false);
  }

  // --- wiring -----------------------------------------------------------------------
  Council.add = add;
  Council.openMember = member;
  const goInner = App.go;
  App.go = function(screen, ...rest) {
    if (screen !== 'council') return goInner.call(this, screen, ...rest);
    if (activeScreen !== 'codex') goInner.call(this, 'codex');
    if (App.currentCodexType?.() !== 'org') App.setCodexOverviewType('org');
    setTimeout(openPage, 0);
  };
  const refresh = App.refreshCodexOverviewBody;
  App.refreshCodexOverviewBody = function(...a) { const r = refresh.apply(this, a); placeCard(); return r; };
  const codex = Render.codex;
  Render.codex = function(...a) { const r = codex.apply(this, a); placeCard(); return r; };
  // A change made elsewhere (realtime, Undo) repaints an open council page.
  const all = Render.all;
  Render.all = function(...a) { const r = all.apply(this, a); if (document.querySelector('#modal .cn-page')) draw(true); return r; };

  return { open: openPage, card, member, add, unfold, choose, drop, picked, save, leave, find, pick, startAt, addPicked, counts };
})();
