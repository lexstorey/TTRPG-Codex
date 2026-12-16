/* web-v46.22: Battle — the ship's stage, shared by the whole table (the
   "Ship battle" canvas: Main, Action-Broadside, Chase, Sailing, Boarding,
   Fleet-battle, Squadron and their desktop boards).

   Ship › Actions becomes Ship › Battle (channel id `actions` is kept, so saved
   channels and 28's panes still work). The screen has three parts:
     1. the vitals — Hull · Crew · Morale · Supplies · Speed · Exhaustion — on
        every stage, each opening where that number is changed;
     2. the stage switch — Sailing · Chase · Combat · Boarding · Fleet. A tap
        moves everyone: it is campaign data (`state.battle.stage`), committed,
        and the line under it says who moved it and when;
     3. the stage: only what matters now.

   state.battle (a record; mergeStates merges it field by field):
     stage, by, at, round, wind, route,
     turn       { moved, action, officers: [a, b], last: [a, b] } — this round
     chase      { weChase, distance (index into chaseRows), round, action }
     conditions [{ id, name, round }]   — an id array, merged by id
     boarding   { with }
     fleet      { round, acting }

   Rules text comes from 12 (ActionsScreen.ref, liveCoreActions,
   broadsideReadiness) and 39 (Fleet); nothing is restated here except the
   fleet actions, which had no data before. */
const Battle = (() => {
  const esc = s => Utils.esc(s == null ? '' : String(s));
  const icon = (name, size = 18) => (typeof Components !== 'undefined' && Components.icon ? Components.icon(name, { size }) : '');
  const STAGES = [['sailing', 'Sailing'], ['chase', 'Chase'], ['combat', 'Combat'], ['boarding', 'Boarding'], ['fleet', 'Fleet']];
  const WINDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const ROUTES = [['known', 'Known', 10], ['new', 'New', 15], ['danger', 'Danger', 20]];
  const FLEET_ACTS = [
    ['Open fire', 'Attack · 300 ft, to 900 ft at disadvantage'],
    ['Full broadside', '+1 damage per die · −2 defence until its next turn'],
    ['Board', 'Same square · one fewer damage die'],
    ['Evasive', 'Attacks against it at disadvantage'],
    ['Full sail', 'Movement doubled']
  ];

  function B() {
    if (!state.battle || typeof state.battle !== 'object' || Array.isArray(state.battle)) state.battle = {};
    const b = state.battle;
    if (!STAGES.some(([id]) => id === b.stage)) b.stage = 'combat';
    b.round = Math.max(1, Utils.int(b.round, 1));
    if (!b.turn || typeof b.turn !== 'object') b.turn = {};
    if (!Array.isArray(b.turn.officers)) b.turn.officers = ['', ''];
    if (!Array.isArray(b.turn.last)) b.turn.last = ['', ''];
    if (!b.chase || typeof b.chase !== 'object') b.chase = {};
    if (typeof b.chase.weChase !== 'boolean') b.chase.weChase = true;
    b.chase.distance = Math.max(0, Math.min(chaseRows().length - 1, Utils.int(b.chase.distance, 2)));
    b.chase.round = Math.max(1, Utils.int(b.chase.round, 1));
    if (!Array.isArray(b.conditions)) b.conditions = [];
    if (!b.boarding || typeof b.boarding !== 'object') b.boarding = { with: '' };
    if (!b.fleet || typeof b.fleet !== 'object') b.fleet = {};
    b.fleet.round = Math.max(1, Utils.int(b.fleet.round, 1));
    if (!ROUTES.some(([id]) => id === b.route)) b.route = 'new';
    return b;
  }
  const chaseRows = () => (typeof ActionsScreen !== 'undefined' ? ActionsScreen.ref('chaseRows') : []) || [];
  const me = () => (App.isDM && App.isDM() ? (state.settings?.playerName || 'The DM') : (state.settings?.playerName || 'Someone'));
  const ago = iso => {
    const t = Date.parse(iso || '');
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
    const d = Math.round(h / 24);
    return `${d} day${d === 1 ? '' : 's'} ago`;
  };
  const stageName = id => (STAGES.find(s => s[0] === id) || [id, id])[1];
  const officerOf = role => String(((state.officers || []).find(o => o.role === role) || {}).name || '').trim();
  const shortName = n => (App.displayName ? App.displayName(n) || n : n);
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  async function save(label, details) { await Actions.commit(cap(label), details || {}); }

  // --- the vitals ----------------------------------------------------------
  function vitals() {
    const s = state.ship || {};
    const hull = Rules.shipSystem('hull') || { hp: 0, maxHp: 0 };
    const days = Rules.daysSupplyLeft();
    const crew = Utils.n(s.currentCrew), maxCrew = Utils.n(s.maxCrew);
    const ex = Math.max(0, Math.min(5, Utils.int(s.exhaustion)));
    const speed = Rules.effectiveSailSpeed(Utils.n(s.speedWaterFt || 60));
    const tone = (bad, warn) => (bad ? ' is-bad' : warn ? ' is-warn' : '');
    const v = (id, label, value, aria, call, cls = '') => `<button type="button" class="sbt-vital${cls}" data-vital="${id}" aria-label="${esc(aria)}" onclick="${call}"><small>${esc(label)}</small><b>${esc(value)}</b></button>`;
    return `<div class="sbt-vitals" role="group" aria-label="The ship at a glance">
      ${v('hull', 'Hull', hull.hp, `Hull ${hull.hp} of ${hull.maxHp}`, "ShipScreens.part('hull')", tone(hull.maxHp && hull.hp / hull.maxHp <= 0.25, hull.hp < hull.maxHp))}
      ${(() => { const bal = Rules.crewBalance(); // v46.23: short-handed shows how short, and opens Loadout's crew bar
        return bal < 0 ? v('crew', `${-bal} short`, crew, `Crew ${crew}, ${-bal} short to sail and fire. Open Loadout.`, "AppNav.pick('ship', 'loadout')", ' is-bad')
          : v('crew', 'Crew', crew, `Crew ${crew} of ${maxCrew}`, 'Forms.crew()', bal === 0 ? ' is-warn' : ''); })()}
      ${v('morale', 'Morale', Utils.signed(Rules.moraleMod()), `Morale ${Utils.n(s.morale)}, ${Utils.signed(Rules.moraleMod())} to ship checks`, 'Forms.crew()', tone(Utils.n(s.morale) < 5, Utils.n(s.morale) <= 8))}
      ${v('supplies', 'Supply', Number.isFinite(days) ? `${days}d` : '—', Number.isFinite(days) ? `Supplies for about ${days} days` : 'Supplies', "ShipScreens.adjust('supplies')", tone(Number.isFinite(days) && days <= 3, Number.isFinite(days) && days <= 7))}
      ${v('speed', 'Speed', speed, `Speed ${Rules.speedText(speed)}`, 'App.openMovement()')}
      ${v('exhaustion', 'Exh.', ex, `Exhaustion ${ex} of 5`, 'ShipScreens.exhaustion()', tone(ex >= 4, ex > 0))}
    </div>`;
  }
  function stageBar() {
    const b = B();
    const line = b.by && b.at ? `${esc(shortName(b.by))} moved everyone to ${esc(stageName(b.stage))} · ${esc(ago(b.at))}` : 'Tap a stage to move everyone to it';
    return `<nav class="sbt-stages" aria-label="Battle stage">${STAGES.map(([id, label]) => `<button type="button" class="sbt-stage${b.stage === id ? ' is-on' : ''}" ${b.stage === id ? 'aria-current="step"' : ''} data-stage="${id}" onclick="Battle.setStage('${id}')">${label}</button>`).join('')}</nav>
      <div class="sbt-moved">${line}</div>`;
  }
  const head = () => `<div class="sbt-head">${vitals()}${stageBar()}</div>`;

  async function setStage(id) {
    const b = B();
    if (!STAGES.some(s => s[0] === id) || b.stage === id) return;
    b.stage = id;
    b.by = me();
    b.at = new Date().toISOString();
    await save(`moved everyone to ${stageName(id)}`, { stage: stageName(id) });
  }

  // --- shared bits ---------------------------------------------------------
  const roundRow = (label, n, step, extra = '') => `<div class="sbt-round">
      <b>${esc(label)} ${n}</b>
      <button type="button" class="sbt-sq" aria-label="Back a round" onclick="${step}(-1)" ${n <= 1 ? 'disabled' : ''}>−</button>
      <button type="button" class="sbt-sq" aria-label="Next round" onclick="${step}(1)">+</button>${extra}</div>`;
  const row = (title, sub, call, mark = '', cls = '') => `<button type="button" class="sbt-row${cls}" onclick="${call}">${mark}<span class="sbt-row-text"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${icon('chevron-right', 16)}</button>`;
  const mark = (txt, tone = '') => `<span class="sbt-mark${tone ? ` is-${tone}` : ''}" aria-hidden="true">${txt}</span>`;
  function sheet(title, html) { Modal.open(title, `<div class="sh-sheet sbt-sheet">${html}</div>`); }
  const rulesList = items => `<ul class="sbt-rules">${(items || []).map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;

  // --- Combat --------------------------------------------------------------
  function windBit() {
    const b = B();
    const w = WINDS.indexOf(b.wind);
    const rot = w < 0 ? 0 : w * 45;
    return `<span class="sbt-div" aria-hidden="true"></span>
      <button type="button" class="sbt-wind" onclick="Battle.windNext()" aria-label="${w < 0 ? 'Wind not set, tap to set it' : `Wind from the ${esc(b.wind)}, tap to turn it`}">
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11"></circle>${w < 0 ? '' : `<path transform="rotate(${rot + 180} 13 13)" d="M13 4v15 M13 19l-4-4 M13 19l4-4"></path>`}</svg>
        <span>${w < 0 ? 'Wind' : `Wind ${esc(b.wind)}`}</span></button>
      <button type="button" class="sbt-small" onclick="Battle.windRoll()">Roll</button>`;
  }
  function officers() {
    return (state.officers || []).filter(o => String(o.name || '').trim());
  }
  function combat() {
    const b = B(), t = b.turn;
    const water = Rules.effectiveSailSpeed(Utils.n(state.ship.speedWaterFt || 60));
    const withWind = Rules.effectiveSailSpeed(Utils.n(state.ship.speedWithWindFt || 90));
    const act = t.action ? actionFor(t.action) : null;
    const officerRow = i => {
      const who = t.officers[i];
      const repeat = who && t.last.includes(who);
      return row(`Officer ${i + 1}${who ? ` · ${esc(shortName(who))}` : ''}`,
        who ? (repeat ? '<span class="is-warn">Acted last round too</span>' : 'Acted this round') : 'Choose who acts',
        `Battle.officer(${i})`, mark(who ? (repeat ? '!' : '✓') : String(i + 3), who ? (repeat ? 'warn' : 'done') : ''));
    };
    const conds = b.conditions.map(c => {
      const fire = /fire/i.test(c.name);
      const rounds = Math.max(1, b.round - Utils.int(c.round, b.round) + 1);
      return `<button type="button" class="sbt-cond" onclick="Battle.condition('${esc(c.id)}')">${esc(c.name)}${fire ? ` · round ${rounds} · put out DC ${10 + rounds}` : ''}</button>`;
    }).join('');
    const infamy = Rules.infamy();
    return `${roundRow('Round', b.round, 'Battle.round', windBit())}
      <div class="sbt-col"><section class="sbt-card" aria-labelledby="btTurn"><h2 id="btTurn" class="sbt-card-title">Our turn</h2>
        ${row('Move', `${esc(Rules.speedText(water))} · ${esc(Rules.speedText(withWind))} with the wind`, 'Battle.toggleMove()', mark(t.moved ? '✓' : '1', t.moved ? 'done' : ''))}
        ${row(`Ship action${act ? ` · ${esc(act.title)}` : ''}`, act ? esc(actionLine(act)) : 'Choose one: fire, broadside, grapple…', 'Battle.actions()', mark(act ? '✓' : '2', act ? 'done' : ''))}
        ${officerRow(0)}${officerRow(1)}
      </section>
      <div class="sbt-conds"><span class="sbt-label">Conditions</span>${conds}<button type="button" class="sbt-cond is-add" onclick="Battle.addCondition()">+ Add</button></div>
      <div class="sbt-card sbt-refs">${row('Impositions', `Infamy ${infamy} · ${Rules.impositionUsedToday() ? 'one used today' : 'one ready today'}`, 'App.openInfamy()')}
        ${row('Weapons and ram', `${Rules.weaponPull().length} kinds in use`, "ShipScreens.combat('weapons')")}
        ${row('Special ammunition', `${(ActionsScreen.ref('specialAmmo') || []).length} kinds`, 'ActionsScreen.openRef(0)')}
        ${row('Abilities and false flags', `${Rules.equippedLoadoutAbilities ? Rules.equippedLoadoutAbilities().length : 0} abilities · ${(state.falseFlags || []).length} flags`, "ShipScreens.combat('abilities')")}</div></div>
      <section class="sbt-card sbt-desk" aria-labelledby="btActs"><h2 id="btActs" class="sbt-card-title">Ship actions <small>one a round</small></h2>
        ${liveActions().map(a => row(esc(a.title), esc(actionLine(a)), `Battle.actions(${esc(JSON.stringify(a.title))})`, '', t.action === a.title ? ' is-on' : '')).join('')}</section>`;
  }
  function round(d) {
    const b = B();
    const next = Math.max(1, b.round + d);
    if (next === b.round) return;
    if (d > 0) b.turn = { moved: false, action: '', officers: ['', ''], last: b.turn.officers.slice() };
    b.round = next;
    save(`round ${next}`);
  }
  function windNext() { const b = B(); const i = WINDS.indexOf(b.wind); b.wind = WINDS[(i + 1) % WINDS.length]; save(`wind ${b.wind}`); }
  function windRoll() { const b = B(); b.wind = WINDS[Math.floor(Math.random() * WINDS.length)]; save(`rolled the wind: ${b.wind}`); }
  function toggleMove() { const b = B(); b.turn.moved = !b.turn.moved; save(b.turn.moved ? 'moved' : 'took back the move'); }

  // Ship actions: 12's live cards. A pick is remembered for the round.
  const liveActions = () => (typeof ActionsScreen !== 'undefined' && ActionsScreen.liveCoreActions ? ActionsScreen.liveCoreActions() : []);
  const actionFor = title => liveActions().find(a => a.title === title) || null;
  function broadsideOptions() {
    const out = [];
    ['Left', 'Right'].forEach(arc => {
      const by = new Map();
      (state.weaponSlots || []).filter(s => s.arc === arc && s.weaponId !== 'none' && s.manned).forEach(s => {
        const n = by.get(s.weaponId) || 0;
        by.set(s.weaponId, n + 1);
      });
      by.forEach((n, id) => {
        if (n < 4) return;
        const w = Utils.getWeapon(id) || {};
        const avg = Utils.n(String(w.damage || '').match(/^\s*(\d+)/)?.[1]);
        const half = /half damage/i.test(String(w.special || ''));
        const each = half ? Math.floor(avg / 2) : avg;
        out.push({ side: arc === 'Left' ? 'Port' : 'Starboard', n, name: w.name || 'weapon', avg, half, fail: each * n, crew: n * Utils.n(w.crew) });
      });
    });
    return out.sort((a, b) => b.fail - a.fail);
  }
  function actionLine(a) {
    if (a.title === 'Broadside') {
      const o = broadsideOptions()[0];
      return o ? `${o.side} · ${o.n} × ${o.name} · DC 12 Dex` : 'Not ready: 4 manned of one kind on a side';
    }
    if (a.stat) return `${a.stat.label}: ${a.stat.value}`;
    return (a.bullets || [])[0] || '';
  }
  let picked = '';
  function actions(title) {
    picked = title || B().turn.action || 'Broadside';
    sheet('Ship action', `<div id="btActSheet">${actionsBody()}</div>`);
  }
  function actionsBody() {
    const list = liveActions();
    const a = list.find(x => x.title === picked) || list[0];
    if (!a) return '<div class="sbt-empty">No ship actions.</div>';
    picked = a.title;
    let detail = '';
    if (a.title === 'Broadside') {
      const opts = broadsideOptions();
      detail = opts.length ? opts.map(o => `<div class="sbt-broadside"><b>${esc(o.side)} · ${o.n} × ${esc(o.name)}</b>
          <span>Dex save DC 12 · fail <b>${o.fail}</b> (${o.n} × ${o.half ? `${o.avg}, halved` : o.avg}) · save <b>${Math.floor(o.fail / 2)}</b> if ${o.half ? Math.floor(o.avg / 2) : o.avg} meets their threshold</span>
          <small>Ignores thresholds · ${o.crew} crew</small></div>`).join('')
        : '<div class="sbt-note">Not ready: a broadside needs four or more manned weapons of one kind on one side.</div>';
    } else if (a.stat) detail = `<div class="sbt-stat"><small>${esc(a.stat.label)}</small><b>${esc(a.stat.value)}</b>${a.stat.meta ? `<span>${esc(a.stat.meta)}</span>` : ''}</div>`;
    return `<div class="sh-sheet-head"><h3>Ship action · round ${B().round}</h3></div>
      <div class="sbt-pick" role="radiogroup" aria-label="Ship action">${list.map(x => `<button type="button" role="radio" aria-checked="${x.title === a.title}" class="${x.title === a.title ? 'is-on' : ''}" onclick="Battle.pickAction(${esc(JSON.stringify(x.title))})">${esc(x.title)}</button>`).join('')}</div>
      <div class="sbt-detail"><h4>${esc(a.title)}</h4>${detail}${rulesList(a.bullets)}${a.title === 'Broadside' ? '' : (a.extraHtml || '')}</div>
      <button type="button" class="sh-save" onclick="Battle.useAction()">Use ${esc(a.title)}</button>`;
  }
  function pickAction(title) { picked = title; const el = document.getElementById('btActSheet'); if (el) el.innerHTML = actionsBody(); }
  async function useAction() { const b = B(); b.turn.action = picked; Modal.close(); await save(`ship action ${picked}`); }

  function officer(i) {
    const list = officers();
    const t = B().turn;
    const other = t.officers[1 - i];
    sheet(`Officer ${i + 1}`, `<div class="sh-sheet-head"><h3>Officer action ${i + 1}</h3></div>
      <div class="sbt-note">Two officer actions a round, a different officer each.</div>
      <div class="sbt-list">${list.map(o => {
        const n = String(o.name).trim();
        const taken = other === n;
        return `<button type="button" class="sbt-row${t.officers[i] === n ? ' is-on' : ''}" ${taken ? 'disabled' : ''} onclick="Battle.setOfficer(${i}, ${esc(JSON.stringify(n))})"><span class="sbt-row-text"><b>${esc(shortName(n))}</b><small>${esc(o.role)}${taken ? ' · already acting' : t.last.includes(n) ? ' · acted last round' : ''}</small></span></button>`;
      }).join('') || '<div class="sbt-empty">No officers named yet. Name them in Ship › Helm › Crew.</div>'}</div>
      ${t.officers[i] ? `<button type="button" class="sbt-quiet" onclick="Battle.setOfficer(${i}, '')">Clear</button>` : ''}`);
  }
  async function setOfficer(i, name) { const b = B(); b.turn.officers[i] = name; Modal.close(); await save(name ? `officer ${shortName(name)} acted` : 'cleared an officer'); }

  // Conditions: 12's cards; a condition remembers the round it started.
  function addCondition() {
    const cards = ActionsScreen.ref('conditionCards') || [];
    sheet('Add a condition', `<div class="sh-sheet-head"><h3>Add a condition</h3></div><div class="sbt-list">${cards.map(c => `<button type="button" class="sbt-row" onclick="Battle.saveCondition(${esc(JSON.stringify(c[0]))})"><span class="sbt-row-text"><b>${esc(c[0])}</b><small>${esc((c[1] || [])[0] || '')}</small></span></button>`).join('')}</div>`);
  }
  async function saveCondition(name) { const b = B(); b.conditions.push({ id: Utils.uid('cond'), name, round: b.round }); Modal.close(); await save(`${name} added`); }
  function condition(id) {
    const c = B().conditions.find(x => x.id === id);
    if (!c) return;
    const card = (ActionsScreen.ref('conditionCards') || []).find(x => x[0] === c.name);
    sheet(c.name, `<div class="sh-sheet-head"><h3>${esc(c.name)}</h3></div><div class="sbt-note">Since round ${esc(c.round)}.</div>${rulesList(card ? card[1] : [])}
      <button type="button" class="sh-save" onclick="Battle.removeCondition('${esc(id)}')">It's over</button>`);
  }
  async function removeCondition(id) { const b = B(); const c = b.conditions.find(x => x.id === id); b.conditions = b.conditions.filter(x => x.id !== id); Modal.close(); await save(`${c ? c.name : 'condition'} ended`); }

  // --- Chase ---------------------------------------------------------------
  const RESULTS = [['Crit', 2], ['Success', 1], ['Fail', -1], ['Crit fail', -2]];
  function chase() {
    const c = B().chase;
    const rows = chaseRows();
    const here = rows[c.distance] || ['', ''];
    const acts = ActionsScreen.ref('chaseActionCards') || [];
    const act = acts.find(a => a[0] === c.action) || acts[0];
    const end = c.distance === 0 ? 'In range: this is ship combat now.' : c.distance === rows.length - 1 ? (c.weChase ? 'They got away.' : 'We got away.') : '';
    return `<div class="sbt-seg is-dark" role="radiogroup" aria-label="Who chases">${[[true, 'We chase'], [false, 'They chase us']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${c.weChase === v}" class="${c.weChase === v ? 'is-on' : ''}" onclick="Battle.chaseWho(${v})">${l}</button>`).join('')}</div>
      ${roundRow('Round', c.round, 'Battle.chaseRound', `<span class="sbt-of">of 5 · an hour each</span>`)}
      <section class="sbt-card sbt-pad" aria-label="Distance">
        <div class="sbt-steps" role="radiogroup" aria-label="Distance">${rows.map((r, i) => `<button type="button" role="radio" aria-checked="${i === c.distance}" class="${i === c.distance ? 'is-on' : ''}" onclick="Battle.chaseTo(${i})">${esc(String(r[0]).replace(/^Ship /, ''))}</button>`).join('')}</div>
        <div class="sbt-note">${esc(here[0])} is ${esc(here[1])}.${end ? ` <b>${esc(end)}</b>` : ''}</div>
        ${c.distance === 0 ? `<button type="button" class="sbt-go" onclick="Battle.setStage('combat')">Go to Combat</button>` : ''}
      </section>
      <section class="sbt-card sbt-pad" aria-labelledby="btChaseAct"><h2 id="btChaseAct" class="sbt-card-title">Our chase action</h2>
        <div class="sbt-pick" role="radiogroup" aria-label="Chase action">${acts.map(a => `<button type="button" role="radio" aria-checked="${act && a[0] === act[0]}" class="${act && a[0] === act[0] ? 'is-on' : ''}" onclick="Battle.chaseAction(${esc(JSON.stringify(a[0]))})">${esc(a[0])}</button>`).join('')}</div>
        ${act ? `<div class="sbt-note">${esc((act[1] || []).join(' '))}</div>` : ''}
        <div class="sbt-check"><b>Sailing check</b> d20 ${esc(Utils.signed(Rules.moraleMod()))} <small>morale</small></div>
        <div class="sbt-results" role="group" aria-label="Apply the result">${RESULTS.map(([l, n]) => `<button type="button" class="${n > 0 ? 'is-good' : 'is-bad'}" onclick="Battle.chaseResult(${n})"><b>${l}</b><small>${Math.abs(n)} ${n > 0 ? 'our way' : 'their way'}</small></button>`).join('')}</div>
      </section>`;
  }
  function chaseWho(v) { const c = B().chase; if (c.weChase === v) return; c.weChase = v; save(v ? 'we chase' : 'they chase us'); }
  function chaseRound(d) { const c = B().chase; const n = Math.max(1, c.round + d); if (n === c.round) return; c.round = n; save(`chase round ${n}`); }
  function chaseTo(i) { const c = B().chase; if (c.distance === i) return; c.distance = i; save(`chase at ${chaseRows()[i]?.[0] || i}`); }
  function chaseAction(name) { const c = B().chase; c.action = name; save(`chase action ${name}`); }
  // "Our way" is closer when we chase and further when we flee.
  function chaseResult(n) {
    const c = B().chase;
    const max = chaseRows().length - 1;
    const step = c.weChase ? -n : n;
    const next = Math.max(0, Math.min(max, c.distance + step));
    c.distance = next;
    c.round += 1;
    save(`chase result, now ${chaseRows()[next]?.[0] || next}`);
  }

  // --- Sailing -------------------------------------------------------------
  function sailing() {
    const b = B();
    Rules.resetDailyDutiesIfNewDay?.();
    const duties = state.dailyDuties || [];
    const nav = officerOf('Quartermaster');
    const card = (ActionsScreen.ref('explorationCards') || [])[0];
    const supplies = Utils.n(Utils.getResource('supplies')?.qty);
    const burn = Rules.dailySupplyBurn();
    const who = d => {
      const n = d.officer && d.officer !== 'Any' ? officerOf(d.officer) : '';
      return n ? shortName(n) : d.officer || '';
    };
    return `<section class="sbt-card sbt-pad" aria-labelledby="btNav"><h2 id="btNav" class="sbt-card-title">Navigate${nav ? ` · ${esc(shortName(nav))}` : ''}<small>every 2-day leg</small></h2>
        <div class="sbt-seg" role="radiogroup" aria-label="Route">${ROUTES.map(([id, l, dc]) => `<button type="button" role="radio" aria-checked="${b.route === id}" class="${b.route === id ? 'is-on' : ''}" onclick="Battle.route('${id}')">${l} · ${dc}</button>`).join('')}</div>
        <div class="sbt-note">${esc(card ? (card[1] || []).find(x => /^Critical success/i.test(x)) || '' : '')}</div>
      </section>
      <section class="sbt-card" aria-labelledby="btDuties"><h2 id="btDuties" class="sbt-card-title">Today’s duties <small>${duties.filter(d => d.done).length} of ${duties.length}</small></h2>
        ${duties.map(d => `<button type="button" class="sbt-row sbt-duty${d.done ? ' is-done' : ''}" aria-pressed="${!!d.done}" onclick="Actions.toggleDuty('${esc(d.id)}')">${mark(d.done ? '✓' : '', d.done ? 'done' : '')}<span class="sbt-row-text"><b>${esc(d.name)}${who(d) ? ` · ${esc(who(d))}` : ''}</b><small>${esc(d.check || '')}${d.effect ? ` · ${esc(d.effect)}` : ''}</small></span></button>`).join('') || '<div class="sbt-empty">No duties.</div>'}
      </section>
      <div class="sbt-day"><span>${burn} supplies a day · ${supplies} left</span><button type="button" class="sbt-small" onclick="CampaignBar.toggle('day', this)">Pass a day</button></div>`;
  }
  function route(id) { const b = B(); if (b.route === id) return; b.route = id; save(`route ${id}`); }

  // --- Boarding ------------------------------------------------------------
  function boarding() {
    const b = B();
    const card = (ActionsScreen.ref('boardingCards') || [])[0];
    const lines = (card ? card[1] : []).slice(2);
    const crew = Utils.n(state.ship.currentCrew);
    const party = (App.rosterEntries ? App.rosterEntries() : state.roster || []).filter(r => r && r.role !== 'dm' && (App.rosterIsActive ? App.rosterIsActive(r) : r.active !== false));
    const face = (r, i) => {
      const src = App.rosterPrimarySrc ? App.rosterPrimarySrc(r) : '';
      const n = App.displayName ? App.displayName(r.name) || r.name : r.name;
      return `<span class="sbt-face" style="z-index:${20 - i}" title="${esc(n)}">${src ? `<img src="${esc(src)}" alt="">` : esc(String(n || '?').charAt(0))}</span>`;
    };
    return `<section class="sbt-card sbt-pad">
        <label class="sbt-field"><span>Grappled with</span><input id="btBoardWith" value="${esc(b.boarding.with || '')}" placeholder="Their ship" autocomplete="off" onchange="Battle.boardWith(this.value)"></label>
        <div class="sbt-note">Hand to hand: roll initiative on a 5-foot map.</div>
      </section>
      <section class="sbt-card" aria-label="The deck"><h2 class="sbt-card-title">The deck</h2>${rulesList(lines)}</section>
      <div class="sbt-card sbt-crew"><span class="sbt-faces">${party.slice(0, 4).map(face).join('')}</span><span class="sbt-row-text"><b>On deck · ${crew} crew, ${party.length} of the party</b><small>Crew use the commoner stat block</small></span></div>
      <div class="sbt-two">
        <button type="button" class="sbt-go is-quiet" onclick="Battle.cutLoose()">Cut loose · DC 15</button>
        <button type="button" class="sbt-go" onclick="Battle.setStage('combat')">Back to combat</button>
      </div>`;
  }
  function boardWith(v) { const b = B(); const t = String(v || '').trim().slice(0, 80); if (b.boarding.with === t) return; b.boarding.with = t; save(t ? `grappled with ${t}` : 'cleared the grappled ship'); }
  function cutLoose() {
    const a = actionFor('Cut Loose');
    sheet('Cut loose', `<div class="sh-sheet-head"><h3>Cut loose</h3></div>${a && a.stat ? `<div class="sbt-stat"><small>${esc(a.stat.label)}</small><b>${esc(a.stat.value)}</b><span>${esc(a.stat.meta || '')}</span></div>` : ''}${rulesList(a ? a.bullets : [])}
      <button type="button" class="sh-save" onclick="Modal.close(); Battle.setStage('combat')">We're free: back to combat</button>`);
  }

  // --- Fleet battle --------------------------------------------------------
  function fleet() {
    const b = B();
    const fs = state.fleetSheet || {};
    const squads = fs.squadrons || [];
    const doctrine = (typeof Fleet !== 'undefined' && Fleet.doctrines ? Fleet.doctrines() : []).find(d => d.id === fs.doctrine);
    const f = fs.flagship || {};
    // v46.36 (Dave): the flagship gets the same hits bar as a squadron.
    // v46.37 (Dave): rows read like Ship › Fleet's table — face, name over
    // commodore · ships · guns, then AV · Damage · DV · Hits under one header.
    const FS = typeof FleetScreen !== 'undefined' && FleetScreen.face ? FleetScreen : null;
    const bar = (s, name, who, sub, onclick, cls) => {
      const hp = Fleet.hp(s), max = Fleet.maxHp(s);
      const unset = !String(s.dv || '').trim() || !String(s.av || '').trim();
      const p = FS ? FS.person(who[0], who[1]) : null;
      const line = [p ? p.name : '', FS ? FS.config(s).replace(s === f ? /^1 / : /^$/, '') : ''].filter(Boolean).join(' · ');
      return `<button type="button" class="sbt-row sbt-squad${cls}${Fleet.destroyed(s) ? ' is-gone' : ''}" onclick="${onclick}">
        <span class="sbt-sq-top">${FS ? FS.face(p) : ''}<span class="sbt-sq-name"><b>${name}</b>${line ? `<small>${esc(line)}</small>` : ''}</span>
          <span class="sbt-sq-cells" aria-label="AV ${esc(s.av || 'not set')}, damage ${esc(Fleet.damageText(s))}, DV ${esc(s.dv || 'not set')}, ${hp} hits"><span class="${unset ? 'is-warn' : ''}">${unset ? 'Set' : esc(s.av)}</span><b>${esc(Fleet.damageText(s))}</b><span class="${unset ? 'is-warn' : ''}">${unset ? 'Set' : esc(s.dv)}</span><span>${hp}</span></span>
          ${icon('chevron-right', 16)}</span>
        <span class="sh-bar" aria-hidden="true"><span class="sh-fill${hp < max ? ' is-hurt' : ''}" style="width:${max ? Math.round(hp / max * 100) : 0}%"></span></span>
        <small class="sbt-sq-foot">${esc(sub)} · ${hp}/${max}</small></button>`;
    };
    const cols = `<div class="sbt-sq-cols" aria-hidden="true"><span>AV</span><span>Damage</span><span>DV</span><span>Hits</span></div>`;
    const sq = s => bar(s, esc(s.name || 'Squadron'), [s.commodoreLink, s.commodoreName], `${Fleet.shipsAfloat(s)} of ${Fleet.shipCount(s)} afloat`, `Battle.squadron('${esc(s.id)}')`, b.fleet.acting === s.id ? ' is-acting' : '');
    return `${roundRow('Round', b.fleet.round, 'Battle.fleetRound')}
      ${doctrine ? `<div class="sbt-doctrine"><b>${esc(doctrine.name)}</b> ${esc(doctrine.text)}</div>` : `<button type="button" class="sbt-doctrine is-unset" onclick="Forms.fleetDoctrine()">No doctrine yet · choose one</button>`}
      <section class="sbt-card" aria-labelledby="btSq"><h2 id="btSq" class="sbt-card-title">Squadrons <small>tap one to act</small></h2>
        ${squads.length ? cols : ''}${squads.map(sq).join('') || `<div class="sbt-empty">No squadrons yet. Add them in Ship › Fleet.</div>`}
      </section>
      ${f.name ? `<div class="sbt-card sbt-flagship">${cols}${bar(f, `Flagship · ${esc(f.name)}`, [f.admiralNpcId, f.admiralName], Fleet.destroyed(f) ? 'Sunk: the doctrine is lost' : 'Signals one squadron to move', 'Fleet.promptDamageFlagship(1)', '')}
        ${Fleet.hp(f) < Fleet.maxHp(f) ? `<button type="button" class="sh-link sbt-repair" onclick="Fleet.promptDamageFlagship(-1)">Repair the flagship</button>` : ''}</div>` : ''}`;
  }
  function fleetRound(d) { const b = B(); const n = Math.max(1, b.fleet.round + d); if (n === b.fleet.round) return; b.fleet.round = n; b.fleet.acting = ''; save(`fleet round ${n}`); }
  function squadron(id) {
    const s = (state.fleetSheet?.squadrons || []).find(x => String(x.id) === String(id));
    if (!s) return;
    const b = B();
    if (b.fleet.acting !== s.id) { b.fleet.acting = s.id; Store.saveLocal?.(); }
    const stat = (l, v) => `<span><small>${esc(l)}</small><b>${esc(v)}</b></span>`;
    sheet(s.name || 'Squadron', `<div class="sh-sheet-head"><h3>${esc(s.name || 'Squadron')}</h3><span class="sbt-links">${Fleet.hp(s) < Fleet.maxHp(s) ? `<button type="button" class="sh-link" onclick="Modal.close(); Fleet.promptDamage('${esc(s.id)}', -1)">Repair</button>` : ''}<button type="button" class="sh-link" onclick="Forms.fleetSquadron('${esc(s.id)}')">Edit</button></span></div>
      <div class="sbt-note">${Fleet.shipsAfloat(s)} of ${Fleet.shipCount(s)} ships afloat · ${esc(Fleet.movement(s))}</div>
      <div class="sbt-stats">${stat('Hits', `${Fleet.hp(s)}/${Fleet.maxHp(s)}`)}${stat('Defence', s.dv || '—')}${stat('Attack', s.av || '—')}${stat('Damage', Fleet.damageText(s))}</div>
      <div class="sbt-list">${FLEET_ACTS.map(([n, l]) => `<div class="sbt-row is-static"><span class="sbt-row-text"><b>${esc(n)}</b><small>${esc(l)}</small></span></div>`).join('')}</div>
      <div class="sbt-two"><button type="button" class="sbt-go is-quiet" onclick="Modal.close(); Fleet.promptDamage('${esc(s.id)}', 1)">Take a hit</button><button type="button" class="sbt-go" onclick="Battle.squadronDone('${esc(s.id)}')">Done, next</button></div>`);
  }
  async function squadronDone(id) {
    const b = B();
    const list = (state.fleetSheet?.squadrons || []).filter(s => !Fleet.destroyed(s));
    const i = list.findIndex(s => String(s.id) === String(id));
    const next = list[i + 1];
    b.fleet.acting = next ? next.id : '';
    Modal.close();
    await save(next ? `${next.name} to act` : 'every squadron has acted');
  }

  // --- the screen ----------------------------------------------------------
  const BODY = { sailing, chase, combat, boarding, fleet };
  function html() {
    const b = B();
    return `<div class="sh-screen sbt-screen" data-pane="actions" data-stage="${esc(b.stage)}">${head()}<div class="sbt-body">${(BODY[b.stage] || combat)()}</div></div>`;
  }
  function render() {
    const host = document.getElementById('screen-overview');
    if (host) host.innerHTML = html();
  }
  const inner = Render.overview;
  Render.overview = function(...args) {
    if ((App.shipPane ? App.shipPane() : 'helm') === 'actions') return render();
    return inner.apply(this, args);
  };
  Render.stores = Render.loadout = Render.actions = Render.overview;

  return { B, html, render, setStage, round, windNext, windRoll, toggleMove, actions, pickAction, useAction, officer, setOfficer,
    addCondition, saveCondition, condition, removeCondition, chaseWho, chaseRound, chaseTo, chaseAction, chaseResult,
    route, boardWith, cutLoose, fleetRound, squadron, squadronDone, broadsideOptions };
})();
