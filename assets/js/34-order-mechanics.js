/*
  34-order-mechanics.js — v41.28

  Bastion orders had almost no mechanics. Of 50 order options, 32 have a
  quantifiable outcome in their yield text, 4 declared an `effect` and only 3
  did anything — and one of those was wrong: Recruit Bastion Defenders added
  exactly 4 every time, when the rule is "up to four". `event-advantage` was
  declared and never handled at all.

  Two design decisions worth stating.

  WHEN effects apply
  ------------------
  They now apply when the order is RESOLVED, not when it is issued. An order
  takes 7 days; adding four defenders the moment you write the order down was
  simply wrong, and it also meant nobody was present to make a choice. Orders
  issued before this version already applied their effect at creation, so they
  carry no `mechanics` marker and are deliberately skipped at resolution —
  otherwise upgrading would silently double every in-flight order.

  WHO rolls
  ---------
  The app never rolls in secret. Where the rules call for a die, the sheet asks
  for the number and shows what it means as you type. "Roll it for me" fills
  the same field with a random number that stays editable, so a physical roll
  always wins and the app is a convenience, not an authority. Trophy Room and
  Observatory say "roll any die" in the source, so the prompt says that too and
  only parity is read.
*/
(() => {
  'use strict';

  const esc = Utils.esc;
  const int = n => Utils.int(n);
  const gp = n => `${Number(n || 0).toLocaleString()} GP`;
  const bastionFor = id => (state.fleet || []).find(r => String(r.id) === String(id));
  const rollDie = sides => Math.floor(Math.random() * sides) + 1;

  const catalogueIdFor = (bastion, order) => {
    const f = (bastion.specialFacilities || []).find(x => String(x.id) === String(order.facilityId));
    return f ? String(f.catalogueId || '') : '';
  };
  const keyFor = (bastion, order) => `${catalogueIdFor(bastion, order)}:${order.optionId || ''}`;

  /* ==========================================================
     Barrack capacity — "up to four" is also bounded by beds
     ========================================================== */
  const barrackCapacity = bastion => (bastion.specialFacilities || [])
    .filter(f => String(f.catalogueId) === 'barrack' && (f.status || 'Active') === 'Active')
    .reduce((sum, f) => sum + (String(f.space) === 'Vast' ? 25 : 12), 0);

  /* ==========================================================
     Mechanics, keyed by catalogueId:optionId
     ========================================================== */
  const MECHANICS = {
    'barrack:recruit': {
      kind: 'count',
      label: 'How many defenders join?',
      hint: b => {
        const cap = barrackCapacity(b);
        return `Up to four. Your Barracks quarter ${cap}; ${int(b.defenders)} are stationed.`;
      },
      min: 1,
      max: b => Math.max(0, Math.min(4, barrackCapacity(b) - int(b.defenders))),
      full: 'Your Barracks are full — no more defenders can be quartered here.',
      apply: (b, v) => { b.defenders = int(b.defenders) + v.count; },
      result: (b, v) => `${v.count} Bastion Defender${v.count === 1 ? '' : 's'} joined. Now ${int(b.defenders)}.`
    },

    'war-room:lieutenant': {
      kind: 'fixed',
      note: b => {
        const n = lieutenantsOf(b);
        return n >= 10 ? 'You already have ten lieutenants, the maximum.'
          : `You have ${n} lieutenant${n === 1 ? '' : 's'}; this makes ${n + 1}.`;
      },
      blocked: b => lieutenantsOf(b) >= 10,
      apply: b => setLieutenants(b, lieutenantsOf(b) + 1),
      result: b => `Lieutenants: ${lieutenantsOf(b)} of 10.`
    },

    'armory:stock': {
      kind: 'fixed',
      note: () => 'While stocked, defender losses roll d8s instead of d6s. The stock is spent by the next attack.',
      apply: b => { const f = warStore(b, 'armory'); if (f) f.stocked = true; },
      result: () => 'The Armory is stocked.'
    },

    'meditation-chamber:peace': {
      kind: 'fixed',
      note: () => 'The next Bastion Event is rolled twice, and you choose either result.',
      apply: b => { b.eventAdvantage = true; },
      result: () => 'Next Bastion Event: roll twice, choose either result.'
    },

    'gaming-hall:den': {
      kind: 'roll',
      die: 100,
      prompt: 'Roll 1d100 for the house winnings',
      bands: [
        { lo: 1, hi: 50, dice: 1, label: '1d6 × 10 GP' },
        { lo: 51, hi: 85, dice: 2, label: '2d6 × 10 GP' },
        { lo: 86, hi: 95, dice: 4, label: '4d6 × 10 GP' },
        { lo: 96, hi: 100, dice: 10, label: '10d6 × 10 GP' }
      ],
      // 00 on a d100 reads as 100.
      normalise: n => (int(n) === 0 ? 100 : int(n)),
      readout(n) {
        const band = this.bands.find(b => n >= b.lo && n <= b.hi);
        return band ? `${band.label} — roll ${band.dice}d6 below.` : '';
      },
      result: (b, v) => `Rolled ${v.roll} — ${v.bandLabel}. Winnings ${gp(v.gold)}.`
    },

    'observatory:discovery': {
      kind: 'parity',
      prompt: 'Roll any die',
      odd: 'A Charm of Darkvision, Heroism or Vitality, for you or an ally on your plane.',
      even: 'Nothing is gained.',
      good: 'odd',
      result: (b, v) => `Rolled ${v.roll} (${v.roll % 2 ? 'odd' : 'even'}) — ${v.text}`
    },

    'trophy-room:trinket': {
      kind: 'parity',
      prompt: 'Roll any die',
      even: 'The hireling finds a magic item — roll on the Implements (Common) table.',
      odd: 'The hireling finds nothing useful.',
      good: 'even',
      result: (b, v) => `Rolled ${v.roll} (${v.roll % 2 ? 'odd' : 'even'}) — ${v.text}`
    },

    'war-room:soldiers': {
      kind: 'army',
      apply: (b, v) => {
        b.army = {
          soldiers: v.soldiers,
          mounted: v.mounted,
          // Upkeep is owed from the day the army musters. Nothing is prepaid.
          paidThroughDay: int(state.campaign.currentDay)
        };
      },
      result: (b, v) => `${v.soldiers.toLocaleString()} ${v.mounted ? 'mounted ' : ''}soldiers mustered. Upkeep ${gp(v.soldiers)} per day.`
    }
  };

  function warStore(bastion, catalogueId) {
    return (bastion.specialFacilities || []).find(f => String(f.catalogueId) === catalogueId);
  }
  function lieutenantsOf(bastion) {
    const f = warStore(bastion, 'war-room');
    return Math.max(2, int(f && f.lieutenants ? f.lieutenants : 2));
  }
  function setLieutenants(bastion, n) {
    const f = warStore(bastion, 'war-room');
    if (f) f.lieutenants = Math.min(10, Math.max(2, n));
  }

  /* ==========================================================
     Army upkeep — derived, never a drifting stored balance
     ==========================================================
     Storing a pool that something has to remember to decrement goes wrong the
     first time a day is passed on another device. Instead the army records the
     day it is paid through; arrears are always currentDay - paidThroughDay,
     recomputed on every render.
  */
  App.bastionArmy = function(bastion) {
    const a = bastion && bastion.army;
    if (!a || !int(a.soldiers)) return null;
    const today = int(state.campaign.currentDay);
    const daysOwed = Math.max(0, today - int(a.paidThroughDay));
    return {
      soldiers: int(a.soldiers),
      mounted: !!a.mounted,
      perDay: int(a.soldiers),
      paidThroughDay: int(a.paidThroughDay),
      daysOwed,
      owedGp: daysOwed * int(a.soldiers)
    };
  };

  Components.bastionArmyBoard = function(bastion) {
    const a = App.bastionArmy(bastion);
    if (!a) return '';
    const tone = a.daysOwed === 0 ? 'ok' : a.daysOwed > 7 ? 'is-danger' : 'is-warn';
    return `<div class="army-board ${tone}">
      <div class="army-head"><b>${a.soldiers.toLocaleString()} ${a.mounted ? 'mounted ' : ''}soldiers</b>
        <span class="chip ${a.daysOwed === 0 ? 'ok' : 'warn'}">${a.daysOwed === 0 ? 'Paid up' : `${a.daysOwed} day${a.daysOwed === 1 ? '' : 's'} in arrears`}</span></div>
      <div class="army-rows">
        <div><span>Upkeep</span><b>${gp(a.perDay)} per day</b></div>
        <div><span>Funded through</span><b>Day ${a.paidThroughDay}</b></div>
        <div><span>Owed now</span><b>${gp(a.owedGp)}</b></div>
      </div>
      <div class="list-actions">
        <button class="button small" onclick="Forms.bastionArmyUpkeep('${esc(bastion.id)}')">Pay upkeep</button>
        ${App.isDM() ? `<button class="button small secondary" onclick="Actions.disbandBastionArmy('${esc(bastion.id)}')">Disband</button>` : ''}
      </div>
      <div class="rule-note compact-rule">The army disbands if it goes unfed for a day, unless the DM says otherwise — this counter is a record, not an automatic penalty.</div>
    </div>`;
  };

  Forms.bastionArmyUpkeep = function(bastionId) {
    const bastion = bastionFor(bastionId);
    const a = bastion && App.bastionArmy(bastion);
    if (!a) return;
    const purse = App.treasury ? App.treasury().get() : 0;
    Modal.open('Pay Army Upkeep', `<div class="form-grid">
      <div class="rule-note compact-rule">${a.soldiers.toLocaleString()} soldiers cost <b>${gp(a.perDay)}</b> a day. Funded through Day ${a.paidThroughDay}; ${a.daysOwed} day${a.daysOwed === 1 ? '' : 's'} owed, <b>${gp(a.owedGp)}</b>. Ship gold: ${gp(purse)}.</div>
      <div><label for="armyDays">Days to fund</label>
        <input id="armyDays" type="number" min="1" step="1" value="${Math.max(1, a.daysOwed)}" oninput="App.syncArmyUpkeep('${esc(bastionId)}')">
        <div class="field-help" id="armyDaysHelp"></div></div>
      <label class="check"><input type="checkbox" id="armyFromGold" checked> Take it from ship gold</label>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.payBastionArmyUpkeep('${esc(bastionId)}')">Pay</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
    App.syncArmyUpkeep(bastionId);
  };

  App.syncArmyUpkeep = function(bastionId) {
    const bastion = bastionFor(bastionId);
    const a = bastion && App.bastionArmy(bastion);
    const el = document.getElementById('armyDays');
    const help = document.getElementById('armyDaysHelp');
    if (!a || !el || !help) return;
    const days = Math.max(1, int(el.value) || 1);
    const cost = days * a.perDay;
    const purse = App.treasury ? App.treasury().get() : 0;
    const through = int(a.paidThroughDay) + days;
    help.textContent = `${gp(cost)} — funds through Day ${through}.` + (cost > purse ? ` Ship gold is only ${gp(purse)}.` : '');
  };

  Actions.payBastionArmyUpkeep = async function(bastionId) {
    const bastion = bastionFor(bastionId);
    const a = bastion && App.bastionArmy(bastion);
    if (!a) return;
    const days = Math.max(1, int(document.getElementById('armyDays')?.value) || 1);
    const cost = days * a.perDay;
    const fromGold = document.getElementById('armyFromGold')?.checked !== false;
    if (fromGold && App.treasury && App.treasury().get() < cost) {
      return App.toast(`Ship gold is only ${gp(App.treasury().get())} — not enough for ${gp(cost)}.`);
    }
    if (fromGold && typeof Actions.adjustResource === 'function') Actions.adjustResource('shipGold', -cost, { silent: true });
    bastion.army.paidThroughDay = int(bastion.army.paidThroughDay) + days;
    Modal.close();
    await Actions.commit('Paid Bastion army upkeep', { bastion: bastion.name, days, cost });
    App.openHolding(bastion.id);
  };

  Actions.disbandBastionArmy = async function(bastionId) {
    const bastion = bastionFor(bastionId);
    if (!bastion || !bastion.army) return;
    const n = int(bastion.army.soldiers);
    delete bastion.army;
    await Actions.commit('Disbanded Bastion army', { bastion: bastion.name, soldiers: n });
    App.openHolding(bastion.id);
  };

  // Hang the board off the Bastion sheet.
  const detailInner = Components.bastionDetailCard.bind(Components);
  Components.bastionDetailCard = function(bastion) {
    const html = detailInner(bastion);
    const board = Components.bastionArmyBoard(bastion);
    if (!board) return html;
    const anchor = '<div class="ship-detail-actions holding-detail-actions">';
    return html.includes(anchor) ? html.replace(anchor, board + anchor) : html + board;
  };

  /* ==========================================================
     Dice + prompt widgets
     ========================================================== */
  function diceWidget(spec) {
    const suggest = spec.die || 20;
    return `<div class="omech">
      <label for="omRoll">${esc(spec.prompt)}</label>
      <div class="omech-roll">
        <input id="omRoll" type="number" inputmode="numeric" min="0" step="1" placeholder="?" oninput="App.syncOrderMechanic()">
        <button type="button" class="button small secondary" onclick="App.rollForOrderMechanic(${suggest})">Roll a d${suggest} for me</button>
      </div>
      <div class="omech-readout" id="omReadout">Enter what you rolled${spec.die ? ` on a d${spec.die}` : ''}.</div>
    </div>`;
  }

  App.rollForOrderMechanic = function(sides) {
    const el = document.getElementById('omRoll');
    if (!el) return;
    el.value = String(rollDie(sides));
    App.syncOrderMechanic();
    App.announce(`Rolled ${el.value}. Change it if you rolled your own.`);
  };
  App.rollSecondOrderMechanic = function(count, sides) {
    const el = document.getElementById('omRoll2');
    if (!el) return;
    let total = 0;
    for (let i = 0; i < count; i++) total += rollDie(sides);
    el.value = String(total);
    App.syncOrderMechanic();
  };

  // Recomputed live so the sheet always shows what the entered number means.
  let ACTIVE = null;

  App.syncOrderMechanic = function() {
    if (!ACTIVE) return;
    const { spec, bastion } = ACTIVE;
    const readout = document.getElementById('omReadout');
    const result = document.getElementById('bastionOrderResult');
    const v = readMechanic();
    if (readout) readout.innerHTML = v.readout || 'Enter what you rolled.';
    const second = document.getElementById('omSecond');
    if (second) second.hidden = !v.needsSecond;
    if (result && v.complete) {
      result.value = spec.result(bastion, v);
      // Remember what we put there so the post-apply rewrite below can tell a
      // prefill from something the DM actually typed.
      ACTIVE.prefill = result.value;
    }
  };

  function readMechanic() {
    const { spec, bastion } = ACTIVE;
    if (spec.kind === 'count') {
      const el = document.getElementById('omCount');
      const count = Math.max(0, int(el && el.value));
      return { count, complete: count > 0, readout: count > 0 ? `${count} joining.` : 'Choose how many.' };
    }
    if (spec.kind === 'fixed') return { complete: true };
    if (spec.kind === 'army') {
      const mounted = document.getElementById('omMounted')?.checked === true;
      const lts = lieutenantsOf(bastion);
      const soldiers = lts * (mounted ? 20 : 100);
      return {
        mounted, soldiers, complete: true,
        readout: `${lts} lieutenant${lts === 1 ? '' : 's'} × ${mounted ? 20 : 100} = <b>${soldiers.toLocaleString()}</b> ${mounted ? 'mounted ' : ''}soldiers · upkeep ${gp(soldiers)} per day.`
      };
    }
    if (spec.kind === 'parity') {
      const n = int(document.getElementById('omRoll')?.value);
      if (!n) return { complete: false, readout: 'Enter what you rolled — any die will do.' };
      const odd = n % 2 === 1;
      const text = odd ? spec.odd : spec.even;
      const win = (spec.good === 'odd') === odd;
      return { roll: n, text, complete: true, readout: `<b>${n}</b> is ${odd ? 'odd' : 'even'} — <span class="${win ? 'omech-good' : 'omech-bad'}">${esc(text)}</span>` };
    }
    if (spec.kind === 'roll') {
      const raw = document.getElementById('omRoll')?.value;
      if (raw === '' || raw == null) return { complete: false, readout: 'Enter what you rolled on a d100 (00 counts as 100).' };
      const n = spec.normalise(raw);
      const band = spec.bands.find(x => n >= x.lo && n <= x.hi);
      if (!band) return { complete: false, readout: `${n} is outside 1–100.` };
      const g = int(document.getElementById('omRoll2')?.value);
      const gold = g * 10;
      return {
        roll: n, bandLabel: band.label, band, gold,
        needsSecond: true, complete: g > 0,
        readout: `<b>${n}</b> — ${esc(band.label)}.` + (g > 0 ? ` Winnings <b>${gp(gold)}</b>.` : ` Now roll ${band.dice}d6.`)
      };
    }
    return { complete: true };
  }

  function mechanicMarkup(spec, bastion) {
    if (spec.kind === 'count') {
      const max = typeof spec.max === 'function' ? spec.max(bastion) : spec.max;
      if (max <= 0) return `<div class="rule-note compact-rule">${esc(spec.full)}</div>`;
      return `<div class="omech">
        <label for="omCount">${esc(spec.label)}</label>
        <input id="omCount" type="number" min="${spec.min}" max="${max}" step="1" value="${max}" oninput="App.syncOrderMechanic()">
        <div class="field-help">${esc(typeof spec.hint === 'function' ? spec.hint(bastion) : spec.hint || '')}</div>
        <div class="omech-readout" id="omReadout"></div>
      </div>`;
    }
    if (spec.kind === 'fixed') {
      const blocked = typeof spec.blocked === 'function' && spec.blocked(bastion);
      return `<div class="rule-note compact-rule">${esc(typeof spec.note === 'function' ? spec.note(bastion) : spec.note)}</div>
        ${blocked ? '' : '<div class="omech-readout" id="omReadout" hidden></div>'}`;
    }
    if (spec.kind === 'army') {
      return `<div class="omech">
        <label class="check"><input type="checkbox" id="omMounted" onchange="App.syncOrderMechanic()"> Mounted soldiers (20 each instead of 100)</label>
        <div class="omech-readout" id="omReadout"></div>
      </div>`;
    }
    if (spec.kind === 'parity' || spec.kind === 'roll') {
      const second = spec.kind === 'roll' ? `<div class="omech" id="omSecond" hidden>
        <label for="omRoll2">Total of the winnings dice</label>
        <div class="omech-roll">
          <input id="omRoll2" type="number" inputmode="numeric" min="0" step="1" placeholder="?" oninput="App.syncOrderMechanic()">
          <button type="button" class="button small secondary" onclick="App.rollWinningsForMe()">Roll them for me</button>
        </div>
      </div>` : '';
      return diceWidget(spec) + second;
    }
    return '';
  }

  App.rollWinningsForMe = function() {
    const v = readMechanic();
    if (!v.band) return App.toast('Enter the d100 result first.');
    App.rollSecondOrderMechanic(v.band.dice, 6);
  };

  /* ==========================================================
     Resolution
     ========================================================== */
  const formInner = Forms.resolveBastionOrder;
  Forms.resolveBastionOrder = function(bastionId, orderId) {
    formInner.call(Forms, bastionId, orderId);
    const bastion = bastionFor(bastionId);
    const order = (bastion?.orders || []).find(r => String(r.id) === String(orderId));
    ACTIVE = null;
    if (!bastion || !order) return;
    const spec = MECHANICS[keyFor(bastion, order)];
    // Orders issued before v41.28 already applied their effect when they were
    // written down, so they resolve as plain text — see the note at the top.
    if (!spec || int(order.mechanics) < 2) return;
    ACTIVE = { spec, bastion, order };
    const host = document.querySelector('#modal .form-grid');
    if (!host) return;
    host.insertAdjacentHTML('beforeend', `<div class="omech-wrap">${mechanicMarkup(spec, bastion)}</div>`);
    App.syncOrderMechanic();
  };

  const applyInner = Actions.resolveBastionOrder;
  Actions.resolveBastionOrder = async function(bastionId, orderId) {
    const ctx = ACTIVE;
    if (ctx && String(ctx.order.id) === String(orderId)) {
      const v = readMechanic();
      if (!v.complete) { ACTIVE = null; return App.toast('Fill in the roll or the amount first.'); }
      const blocked = typeof ctx.spec.blocked === 'function' && ctx.spec.blocked(ctx.bastion);
      if (!blocked && typeof ctx.spec.apply === 'function') ctx.spec.apply(ctx.bastion, v);
      ctx.order.mechanicApplied = true;
      // The result line reports the state AFTER the effect ("Now 12 defenders"),
      // so it has to be rewritten once the effect has actually landed —
      // otherwise it reports the total from before the order resolved. Only
      // touched if the DM left our prefill alone.
      const box = document.getElementById('bastionOrderResult');
      if (box && box.value === ctx.prefill) box.value = ctx.spec.result(ctx.bastion, v);
    }
    ACTIVE = null;
    return applyInner.call(Actions, bastionId, orderId);
  };

  App.orderMechanicsVersion = 2;

  /* ==========================================================
     Telling the wizard which options will ask something
     ========================================================== */
  const HINT = { count: 'asks how many', roll: 'needs a roll', parity: 'needs a roll', army: 'asks a choice' };
  App.orderMechanicHint = function(catalogueId, optionId) {
    const spec = MECHANICS[`${catalogueId}:${optionId}`];
    return spec ? (HINT[spec.kind] || '') : '';
  };

  /* ==========================================================
     Target pickers
     ==========================================================
     Some needsTarget prompts enumerate their own answers in the prompt text,
     and two can be answered from data the app already holds — the Bastion's
     Haunted facilities, and the Menagerie Creatures table imported from the
     CSV. Everything else ("Who you are looking for") stays free text, because
     a picker there would be a worse text box.
  */
  const ENUMERATED = {
    'Assassin’s Blood, Malice, Pale Tincture or Truth Serum':
      ['Assassin’s Blood', 'Malice', 'Pale Tincture', 'Truth Serum'],
    'Burnt Othur Fumes, Essence of Ether or Torpor':
      ['Burnt Othur Fumes', 'Essence of Ether', 'Torpor']
  };

  function menagerieCreatures() {
    if (typeof FACILITY_RULES === 'undefined') return [];
    const entry = FACILITY_RULES['menagerie'];
    if (!entry) return [];
    const table = (entry.blocks || []).find(b => b.t === 'table' && /Menagerie Creatures/i.test(b.title || ''));
    if (!table) return [];
    // Creature and cost, so the choice carries the price with it.
    return table.rows.map(r => `${r[0]} (${r[2]})`);
  }

  App.orderTargetChoices = function(prompt, bastion) {
    const key = String(prompt || '');
    if (ENUMERATED[key]) return ENUMERATED[key];

    if (/Haunted facility/i.test(key)) {
      const haunted = (bastion?.specialFacilities || []).filter(f => f.haunted).map(f => f.name);
      // No picker when there is nothing to pick — an empty dropdown is worse
      // than a text box, and the DM may be recording something off-book.
      return haunted.length ? haunted : null;
    }

    if (/Which creature/i.test(key)) {
      const list = menagerieCreatures();
      return list.length ? list : null;
    }

    return null;
  };
})();
