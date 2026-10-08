/*
  12-actions-screen.js
  v36.1 Actions screen: a linked ship-action quick reference. This file reuses
  existing Overview/Loadout state and components rather than creating parallel
  movement, weapon, fitting, flag, ram, or imposition systems.
*/

const ActionsScreen = {
  coreActions: [
    {
      title: 'Fire Weapons', chips: ['Ship Action', 'weapons'],
      bullets: [
        'Fire each crewed ship weapon once this round.',
        'Targets can be crew, ship weapons, ship components, or hull.',
        'Crew usually has half cover: +2 AC and +2 Dexterity saves.',
        'End-on target: bow/stern-only target gains half cover against that weapon.'
      ]
    },
    {
      title: 'Broadside', chips: ['Ship Action', '4+ same weapons', 'hull only'],
      bullets: [
        'Four or more same-type ship weapons fire together at one hull target.',
        'Target makes a DC 12 Dexterity saving throw. Magical weapon bonuses apply to the DC if relevant.',
        'Failed save: average damage of one weapon × number of weapons.',
        'Successful save: half damage only if one weapon’s average damage meets or exceeds the target threshold.',
        'Broadside bypasses ship and siege damage thresholds.',
        'All weapons must be crewed and able to fire.'
      ]
    },
    {
      title: 'Evasive Maneuvers', chips: ['Ship Action', 'defence'],
      bullets: [
        'Attacks against the ship and crew have disadvantage until the start of the ship’s next turn.',
        'The ship cannot travel at full speed this round.'
      ]
    },
    {
      title: 'Grapple Ship', chips: ['Ship Action', '30 ft', 'DC 15'],
      bullets: [
        'Target ship must be within 30 ft.',
        'Make a ship check using morale against DC 15.',
        'On success, ships are grappled and move at half speed of the slowest ship.',
        'The grappling ship can spend actions to halve the distance until adjacent.'
      ]
    },
    {
      title: 'Cut Loose', chips: ['Ship Action', 'grappled', 'DC 15'],
      bullets: [
        'A grappled ship can try to cut free.',
        'Make a ship check using morale against DC 15.',
        'On success, the ship is no longer grappled and can manoeuvre.'
      ]
    },
    {
      title: 'Full Sails', chips: ['Ship Action', '+30 ft'],
      bullets: ['The ship moves an additional 30 ft this round.']
    },
    {
      title: 'Brace for Impact', chips: ['Ship Action', 'resistance'],
      bullets: ['Crew gain resistance to damage from attacks targeting the ship until the start of the ship’s next turn.']
    },
    {
      title: 'Chum the Water', chips: ['Bonus Action', 'hazard'],
      bullets: [
        'Dump chum, blood, or a bleeding animal overboard.',
        'At the end of each round, roll 1d4. On a 4, 1d4 reef sharks or another predator arrive.',
        'The DM may increase the chance or number if more blood/chum enters the water.'
      ]
    },
    {
      title: 'Weigh / Drop Anchor', chips: ['Ship Action', 'anchor'],
      bullets: [
        'Anchored speed is 0.',
        'Anchored ship has advantage on checks/saves to resist being moved by ramming, grappling, or currents.',
        'Club Hauling: dropping anchor while moving deals 4d6 hull damage ignoring threshold; ship can halt or pivot up to 90°, then the anchor is lost.',
        'Partially raised anchor: each moving round before secured, DC 14 Dexterity save or hull takes 4d6 ignoring threshold.'
      ]
    }
  ],
  specialAmmo: [
    ['Chainshot', 'Double damage to sails; half damage to hull/components.'],
    ['Grapeshot', 'Hits 1d6 crew and double damage to crew; half damage to ship/sails.'],
    ['Alchemist’s fire', '4d6 fire; nearby creature/1d4 crew DC 12 Dex or 2d6 fire; ship catches fire.'],
    ['Liquid ice', '4d6 cold; cannot damage ship/sails; nearby creature/1d4 crew DC 12 Dex or 2d6 cold.'],
    ['Plague Bundle', 'No damage; nearby creature/1d4 crew exposed to sewer plague.'],
    ['Smoke Shot', 'No damage; 30 ft smoke/fog cloud effect.'],
    ['Explosive Shell', '+2d6 piercing/shrapnel; nearby creature/1d4 crew DC 12 Dex or 2d6 piercing.'],
    ['Unworked stones', 'Normal damage, free, attacks at disadvantage.'],
    ['Harpoon', 'Target grappled on hit; range limited by rope length, usually 90 ft.']
  ],
  chaseRows: [
    ['Ship Combat', 'under 600 ft'], ['Close', '600–1200 ft'], ['Medium', '1200–3000 ft'], ['Far', '3000–5000 ft'], ['Escaped', 'over 5000 ft']
  ],
  conditionCards: [
    ['Uncontrolled', ['Cannot make ability checks.', 'Moves straight at current speed.', 'Direction can be affected by currents or other external forces.']],
    ['Undermanned', ['Less than required crew.', 'All ship ability checks and saving throws at disadvantage.', 'Officer Action Pool reduced to 0.']],
    ['Fire', ['After taking fire damage, DC 12 Constitution save or catch fire.', 'Burning ship takes 2d6 fire damage each round, ignoring threshold.', 'Extinguish as ship action: Dexterity save DC 10 + rounds on fire.']],
    ['Broken', ['Hull below half HP.', 'Cannot gain full speed with wind.', 'Daily travel pace is halved.']],
    ['Sinking', ['Hull at 0 HP.', 'Cannot move or attack.', 'Sinks completely 1 minute after gaining condition unless magic intervenes.']]
  ],
  hazards: [
    ['Strong currents', ['Creature in current: failed DC 15 Strength (Athletics) moves 30 ft with current at start of turn.', 'Vessel in current: failed DC 15 Strength save moves 30 ft with current at start of vessel turn.']],
    ['Fire', ['Officers make a DC 15 Wisdom (Survival) group check.', 'Failure: hull takes fire damage and fire continues.', 'Small DC 10: 2d6 hull, morale −1. Medium DC 15: 4d6 hull, morale −2. Large DC 20: 6d6 hull, morale −3.']],
    ['Infestation', ['End each day with Wisdom (Survival) check to clear.', 'Low DC 10: lose 2d10 rations, morale −1. Medium DC 15: 3d10, morale −2. High DC 20: 4d10, morale −3.', 'Critical failure loses all rations. If not cleared within 2 days, sickness spreads.']],
    ['Sickness', ['Ship travels at half speed.', 'Surgeon attempts Intelligence (Medicine) each day.', 'Low DC 10: no crew death. Medium DC 15: 2d6 crew death. High DC 20: 3d6 crew death.', 'Failure: roll crew death, morale −1, sickness persists.']],
    ['Crew conflict', ['Captain or first mate makes Charisma (Intimidation, Deception, or Persuasion).', 'Low DC 10: morale drops 1d4. Medium DC 15: 2d4. High DC 20: 3d4.']],
    ['Whirlpool', ['Within 120 ft of edge: captain makes Dexterity save.', 'Failure: restrained and pulled 30 ft inward each round. Success: move half speed away.', 'Small DC 10: 3d10 hull. Medium DC 15: 5d10. Large DC 20: 10d10.']],
    ['Submerged structure', ['Within 60 ft: lookout DC 15 Wisdom (Perception) to spot.', 'Entering hazard grounds ship; grounded ship fails Dexterity saves and attacks against it have advantage.', 'Hard hazards like reefs deal 6d10 hull damage.', 'Freeing ship takes 1 hour and DC 14 ship Strength (Athletics); failure causes 2d10 damage or 6d10 for hard hazards.']],
    ['Floating object', ['Entering square causes hull damage.', 'Small: 2d10. Medium: 4d10. Large: 6d10 bludgeoning.']],
    ['Fog', ['Visibility reduced to 60 ft.', 'Beyond 60 ft is heavily obscured.', 'Navigation and Perception checks at disadvantage.']],
    ['Rough seas', ['All ship Dexterity checks at disadvantage.', 'Ship travels at half speed for the day.']],
    ['Storm', ['Each hour: ship makes Dexterity save; failure damages hull.', 'Low DC 10: 2d10 hull, morale −1d4. Medium DC 15: 4d10, morale −2d4. High DC 20: 6d10, morale −3d4.', 'd20 extra condition: 1–3 water spout, 4–6 whirlpool, 7–10 becalmed after storm, 11–13 man overboard, 14–20 none.']],
    ['Man overboard', ['1d4 crew fall overboard; start encounter and roll initiative.', 'Each creature in water makes swim check at start of turn.', 'Calm DC 10: failed swim moves 20 ft. Rough DC 15: 30 ft. Very rough DC 20: 40 ft.', 'Rope throw: DC 15 Strength (Athletics), limited by rope length, usually 50 ft.', 'Pulled more than 90 ft from ship: lost to sea. Morale −2 per crew lost.']],
    ['Becalmed sea', ['A ship cannot move using sails.', 'Roll 1d6 days for duration.', 'More common after a storm.']],
    ['Water spout', ['Place 60×60 ft token.', 'Each round roll d8 for direction; it moves 150 ft / 5 squares.', 'Anything within 60 ft makes DC 15 Dexterity save; flying creatures have disadvantage.', 'Failure: moved 60 ft toward spout, movement reduced to 0, takes 8d8 bludgeoning. If ship, roll 2d10 crew sucked up and killed.']]
  ]
};

(function attachActionsScreenHelpers() {
  const esc = (v) => Utils.esc(v == null ? '' : String(v));
  const chipList = (items) => (items || []).filter(Boolean).map(c => `<span class="chip action-chip">${esc(c)}</span>`).join('');
  const bullets = (items) => `<ul class="action-bullets">${(items || []).map(b => `<li>${esc(b)}</li>`).join('')}</ul>`;


  // v39: the four static reference datasets can be overridden by the DM (or
  // dev mode) via state.actionsRef.<kind>. null/absent = the defaults above.
  // coreActions are computed live from ship state, so they stay code-owned.
  ActionsScreen.ref = function(kind) {
    const o = (state.actionsRef || {})[kind];
    return Array.isArray(o) && o.length ? o : ActionsScreen[kind];
  };
  Components.refEditButton = function(kind, label) {
    if (!App.isDM()) return '';
    const custom = Array.isArray((state.actionsRef || {})[kind]) && state.actionsRef[kind].length;
    return `<div class="list-actions ref-edit-actions"><button class="button small secondary" onclick="Forms.actionsRef('${kind}')">Edit ${label}${custom ? ' (customised)' : ''}</button></div>`;
  };

  Components.actionRuleCard = function(item) {
    const table = item.table ? `<div class="actions-mini-table">${item.table.map(r => `<div><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>`).join('')}</div>` : '';
    const stat = item.stat ? `<div class="action-stat-readout">
        <span class="action-stat-label">${esc(item.stat.label)}</span>
        <span class="action-stat-value">${esc(item.stat.value)}</span>${item.stat.meta ? `<span class="action-stat-meta">${esc(item.stat.meta)}</span>` : ''}
      </div>` : '';
    const extra = item.extraHtml || '';
    return `<div class="action-card"><div class="action-card-head"><h3>${esc(item.title)}</h3><div class="action-chip-row">${chipList(item.chips)}</div></div>${stat}${bullets(item.bullets)}${table}${extra}</div>`;
  };

  // v36.6: the Ship Actions reference is computed from live ship state, so
  // cards show what to actually roll or move instead of restating the rule.
  ActionsScreen.liveCoreActions = function() {
    // House rule: every ship check uses morale only — no ship ability scores.
    const moraleMod = Rules.moraleMod();
    const checkMeta = `morale ${Utils.signed(moraleMod)} — house rule: no ship stats`;
    const water = Rules.effectiveSailSpeed(Utils.n(state.ship.speedWaterFt || 60));
    const withWind = Rules.effectiveSailSpeed(Utils.n(state.ship.speedWithWindFt || 90));
    const anchored = !!state.settings.scavengeMode;

    const broadsideReady = ActionsScreen.broadsideReadiness();

    const actions = ActionsScreen.coreActions.map(a => ({ ...a }));
    const byTitle = (t) => actions.find(a => a.title === t);

    const grapple = byTitle('Grapple Ship');
    if (grapple) grapple.stat = { label: 'Your roll', value: `d20 ${Utils.signed(moraleMod)} vs DC 15`, meta: checkMeta };
    const cut = byTitle('Cut Loose');
    if (cut) cut.stat = { label: 'Your roll', value: `d20 ${Utils.signed(moraleMod)} vs DC 15`, meta: checkMeta };
    const broadside = byTitle('Broadside');
    if (broadside) {
      broadside.extraHtml = broadsideReady.html;
      broadside.chips = [...(broadside.chips || []), broadsideReady.ready ? 'ready now' : 'not ready'];
    }
    const fullSails = byTitle('Full Sails');
    if (fullSails) {
      fullSails.stat = { label: 'This round', value: `${Rules.speedText(water)} → ${Rules.speedText(water + 30)}`,
        meta: `with wind: ${Rules.speedText(withWind)} → ${Rules.speedText(withWind + 30)}` };
    }
    const evasive = byTitle('Evasive Maneuvers');
    if (evasive) evasive.stat = { label: 'Current speed', value: Rules.speedText(water), meta: 'cannot travel at full speed this round' };
    const anchor = byTitle('Weigh / Drop Anchor');
    if (anchor && anchored) anchor.chips = [...(anchor.chips || []), 'currently anchored'];

    // Modification-granted ship actions, computed from what's equipped.
    if (Rules.hasMod('dead-mans-helm')) {
      const used = Rules.helmBurstUsedToday();
      actions.push({
        title: 'Helm Burst', chips: ['Ship Action', '1/day', 'Dead Man’s Helm'],
        stat: { label: used ? 'Used today' : 'This round', value: used ? 'resets on a new day' : `${Rules.speedText(water)} → ${Rules.speedText(water * 2)}`,
          meta: used ? '' : `with wind: ${Rules.speedText(withWind)} → ${Rules.speedText(withWind * 2)}` },
        bullets: ['Once per day, the ship doubles its combat speed for one turn.', 'Granted by the equipped Dead Man’s Helm.'],
        extraHtml: `<div class="ram-fang-use"><button class="button small ${used ? 'secondary' : 'primary'}" ${used ? 'disabled' : ''} onclick="Actions.useHelmBurst()">${used ? 'Helm Burst used today' : 'Use Helm Burst (1/day)'}</button></div>`
      });
    }
    if (Rules.hasMod('taskmasters-drum')) {
      actions.push({
        title: 'Beat the Drum', chips: ['equipped', 'Taskmaster’s Drum'],
        bullets: [(state.fittings.find(f => f.id === 'taskmasters-drum') || {}).effect || 'See Loadout for the drum’s effect.']
      });
    }
    return actions;
  };

  // v39.2: the remaining reference card sets are data (title, bullets, tags)
  // so the DM can edit them like the other tables.
  ActionsScreen.boardingCards = [
    ['Boarding Combat', [
      'Boarding can be declared when ships are grappled and adjacent.',
      'Combat shifts to a standard 5-foot battle map and initiative is rolled normally.',
      'Ship deck is usually 15 ft above the sea.',
      'Masts are usually 100 ft for sailing ship or similar, 60 ft for sloop or similar.',
      'Fighting top is halfway up the mast; crow\u2019s nest is at the top.',
      'Ships drift 10 ft at the start of each round in the direction they face.',
      'Mild wind normally does not affect boarding combat.'
    ], ['5 ft map', 'adjacent grapple']]
  ];
  ActionsScreen.chaseActionCards = [
    ['Push the Crew', ['Move 1 step in your favour; crew gains 1 exhaustion.', 'At 5 exhaustion, the ship drops out of the chase.'], ['chase action']],
    ['Fire', ['Fire weapons that have enough range.', 'Only the ship\u2019s hull can be targeted.'], ['chase action']],
    ['Wear and Fire', ['Turn 90 degrees and fire.', 'Automatically lose 1 step.', 'Hull only.'], ['chase action']],
    ['Sailing Check', ['Captain makes a ship check using morale vs DC 12 + the quarry\u2019s morale modifier.', 'Success: quarry moves back 1 step. Failure: quarry moves forward 1 step.', 'Critical success/failure moves 2 steps.', 'Faster ship +2. Exhausted crew \u22122 per level.'], ['check']]
  ];
  ActionsScreen.explorationCards = [
    ['Navigate / Quartermaster', ['Every 2-day travel leg.', 'Wisdom (Survival) or Intelligence with Cartographer\u2019s/Navigation Tools.', 'Known route DC 10. New route DC 15. Dangerous route DC 20.', 'Critical success: 1 day. Success: 2 days. Failure: 3 days. Critical failure: 3 days and a complication.'], ['2-day leg']],
    ['Lookout', ['One officer rolls Wisdom (Perception) to spot sea threats.', 'Another officer may assist for advantage but cannot perform other duties while assisting.', 'Crew passive perception = 10 + morale modifier.'], ['daily role']],
    ['Stealth / Captain', ['Only possible when visibility is restricted, such as fog.', 'Ship check using morale to hide.'], ['visibility']],
    ['Towing', ['May tow one vessel.', 'If towed vessel is 2 size categories, speed is halved.', 'Difficult conditions may impose disadvantage on ship checks/saves.'], ['travel']]
  ];

  Components.simpleActionCard = function(title, items, chips=[]) {
    return `<div class="action-card"><div class="action-card-head"><h3>${esc(title)}</h3><div class="action-chip-row">${chipList(chips)}</div></div>${bullets(items)}</div>`;
  };

  Components.compactReferenceTable = function(rows, keyLabel='Name', valueLabel='Rule') {
    return `<div class="actions-ref-table" role="table" aria-label="${esc(keyLabel)} reference">
      <div class="actions-ref-head" role="row"><span role="columnheader">${esc(keyLabel)}</span><span role="columnheader">${esc(valueLabel)}</span></div>
      ${(rows || []).map(r => `<div class="actions-ref-row" role="row"><b role="cell">${esc(r[0])}</b><span role="cell">${esc(r[1])}</span></div>`).join('')}
    </div>`;
  };

  ActionsScreen.broadsideReadiness = function() {
    // Broadside readiness should mirror the Loadout layout: a broadside is
    // fired from a side, not from every matching weapon on the whole ship.
    // Count only manned weapons on Left/Right arcs and only show weapon types
    // with at least 4 manned weapons on a side.
    const arcs = ['Left', 'Right'];
    const byWeapon = new Map();
    for (const slot of (state.weaponSlots || [])) {
      if (!arcs.includes(slot.arc) || slot.weaponId === 'none') continue;
      const weapon = Utils.getWeapon(slot.weaponId);
      const key = slot.weaponId || weapon.name;
      const rec = byWeapon.get(key) || {
        id: key,
        name: weapon.name,
        byArc: {
          Left: { manned: 0, unmanned: 0, total: 0 },
          Right: { manned: 0, unmanned: 0, total: 0 }
        }
      };
      const arc = rec.byArc[slot.arc];
      arc.total += 1;
      if (slot.manned) arc.manned += 1;
      else arc.unmanned += 1;
      byWeapon.set(key, rec);
    }

    const records = [...byWeapon.values()]
      .map(rec => {
        const left = rec.byArc.Left;
        const right = rec.byArc.Right;
        const leftReady = left.manned >= 4;
        const rightReady = right.manned >= 4;
        const both = Math.min(left.manned, right.manned);
        return { ...rec, left, right, leftReady, rightReady, both, ready: leftReady || rightReady };
      })
      .sort((a, b) => (b.both - a.both) || (Math.max(b.left.manned, b.right.manned) - Math.max(a.left.manned, a.right.manned)) || a.name.localeCompare(b.name));

    const ready = records.filter(r => r.ready);
    if (!ready.length) {
      const best = records[0];
      const bestText = best ? (() => {
        const side = best.left.manned >= best.right.manned ? 'Left' : 'Right';
        const count = Math.max(best.left.manned, best.right.manned);
        return `${side} ×${count} ${best.name}`;
      })() : 'No side weapons equipped';
      return {
        ready: false,
        html: `<div class="broadside-readiness not-ready"><div class="broadside-title">Broadside readiness</div><div class="broadside-note"><b>Not ready.</b> Best side: ${esc(bestText)}. Needs 4+ manned weapons of the same type on one side.</div></div>`
      };
    }

    const cards = ready.map(r => {
      const chips = [];
      if (r.leftReady) chips.push(`<span class="broadside-chip">Left ×${r.left.manned}</span>`);
      if (r.rightReady) chips.push(`<span class="broadside-chip">Right ×${r.right.manned}</span>`);
      if (r.both >= 4) chips.push(`<span class="broadside-chip both">Both ×${r.both}</span>`);
      const notes = [];
      if (r.left.unmanned) notes.push(`Left has ${r.left.unmanned} unmanned`);
      if (r.right.unmanned) notes.push(`Right has ${r.right.unmanned} unmanned`);
      return `<div class="broadside-option"><div class="broadside-option-head"><b>${esc(r.name)}</b><span>${r.both >= 4 ? 'same type on both sides' : 'ready side'}</span></div><div class="broadside-chip-row">${chips.join('')}</div>${notes.length ? `<div class="broadside-note">${esc(notes.join(' · '))}</div>` : ''}</div>`;
    }).join('');
    return {
      ready: true,
      html: `<div class="broadside-readiness"><div class="broadside-title">Broadside readiness <span>manned side weapons only</span></div>${cards}</div>`
    };
  };

  Rules.equippedLoadoutAbilities = function() {
    const skip = new Set(['leviathans-fang']); // handled by Components.navalRamCard() so its 1/day state stays linked.
    const relevant = new Set([
      'churning-hull','death-vessel','frost-locked-hull','living-vessel','reinforced-hull','vigilant-watch',
      'clockwork-oars','everfull-sails','dragon-sails','broad-rudder','quick-release-sails','screaming-sails','scything-oars','magically-treated-sails',
      'arcane-artillery','concussive-rounds','explosive-rounds','grasping-rounds',
      'guardian-figurehead','red-dragon-figurehead','storm-giant-figurehead','leviathan-figurehead',
      'dead-mans-helm','bones-endless-toil','concealed-weapon-port','smugglers-banner','smuggling-compartments','taskmasters-drum','binding-anchor','hold-endless-salt','false-flag-upgrade','black-flag'
    ]);
    return (state.fittings || [])
      .filter(m => m && m.owned && m.equipped && !skip.has(m.id) && relevant.has(m.id))
      .sort((a,b) => (a.category || '').localeCompare(b.category || '') || (a.name || '').localeCompare(b.name || ''));
  };

  Components.loadoutAbilityCard = function(m) {
    const rawUse = (m.uses || '').trim();
    const uses = rawUse || 'passive';
    const text = (m.effect || '').trim();
    const actionish = /(^|\b)(action|bonus action|reaction)/i.test(text) || !/passive/i.test(uses);
    const typeChip = actionish ? 'Action / limited' : 'Passive';
    const helmBlock = (() => {
      if (m.id !== 'dead-mans-helm') return '';
      const used = Rules.helmBurstUsedToday();
      return `<div class="ram-fang-use">
        <button class="button small ${used ? 'secondary' : 'primary'}" ${used ? 'disabled' : ''} onclick="Actions.useHelmBurst()">${used ? 'Helm Burst used today' : 'Use Helm Burst (1/day)'}</button>
        ${used ? '<span class="ram-fang-reset">Resets when a new day passes.</span>' : ''}
      </div>`;
    })();
    return `<div class="action-card fitted-ability-card">
      <div class="action-card-head"><h3>${esc(m.name)}</h3><div class="action-chip-row">${chipList([typeChip, uses, m.category || 'Modification', 'Equipped'])}</div></div>
      <div class="action-effect">${esc(text || 'No tracked effect.')}</div>
      ${helmBlock}
      ${m.id === 'false-flag-upgrade' && (state.falseFlags || []).length ? `<div class="action-linked-note">Use one of the equipped false flags shown below.</div>` : ''}
    </div>`;
  };

  Components.equippedLoadoutAbilitiesBoard = function() {
    const abilities = Rules.equippedLoadoutAbilities();
    const fangNote = Rules.hasMod('leviathans-fang') ? '<div class="compact-rule action-linked-note">Leviathan’s Fang is shown in the Naval Ram card above so its 1/day button stays linked with Loadout.</div>' : '';
    if (!abilities.length) {
      return `<details class="compact-board actions-board" ${Board.attr('actions-equipped-abilities', true)}><summary><span>Equipped Loadout Abilities</span><span class="chip">0</span></summary><div class="board-body">${fangNote}<div class="empty empty-compact">No active ship abilities equipped. Edit Loadout to install modifications.</div></div></details>`;
    }
    return `<details class="compact-board actions-board" ${Board.attr('actions-equipped-abilities', true)}><summary><span>Equipped Loadout Abilities</span><span class="chip">${abilities.length}</span></summary><div class="board-body">${fangNote}<div class="actions-card-grid">${abilities.map(m => Components.loadoutAbilityCard(m)).join('')}</div></div></details>`;
  };

  // v41.16: retired. This restated Crew, Morale, Hull, Movement and Infamy
  // from the Helm and Loadout screens — all six figures are now permanently
  // on screen in Components.shipBar, above every Ship pane including this one.
  Components.actionsSnapshot = function() {
    const hull = Rules.shipSystem('hull');
    const movement = Rules.movementSummary();
    const mainSpeed = movement.find(m => m.label === 'Water Speed') || movement[0];
    const turn = movement.find(m => m.label === 'Turning') || movement.find(m => m.label === 'Turn');
    return `<div class="actions-snapshot compact-grid">
      ${Components.metric('Ship', state.ship.name || 'Unnamed', 'current vessel')}
      ${Components.metric('Crew', `${state.ship.currentCrew}/${state.ship.maxCrew}`, `${state.ship.operatingCrewRequired} sail • ${Rules.weaponCrew()} fire`)}
      ${Components.metric('Morale', `${state.ship.morale}`, Utils.signed(Rules.moraleMod()))}
      ${Components.metric('Hull', hull ? `${hull.hp}/${hull.maxHp}` : '—', hull && hull.hp <= 0 ? 'sinking' : hull && hull.hp <= hull.maxHp / 2 ? 'broken' : 'current HP')}
      ${Components.metric('Movement', mainSpeed ? mainSpeed.value : '—', turn ? turn.value : '')}
      ${Components.metric('Infamy', Rules.infamy(), Rules.impositionUsedToday() ? 'imposition used' : 'imposition ready')}
    </div>`;
  };

  // v36.6: cross-screen navigation buttons removed — the bottom nav tiles are
  // the primary way between screens. Adjust Crew stays because it's an action
  // (opens a form), not navigation.
  Components.actionsQuickButtons = function() {
    return `<div class="actions-shortcuts list-actions">
      <button class="button small" type="button" onclick="Forms.crew()">Adjust Crew</button>
    </div>`;
  };

  Components.actionsMovementBoard = function() {
    const movement = Rules.movementSummary();
    return `<details class="compact-board actions-board" ${Board.attr('actions-movement', true)}><summary><span>Ship Movement</span><span class="chip">linked</span></summary><div class="board-body"><div class="movement-rows">${movement.map(m => Components.movementRow(m)).join('')}</div></div></details>`;
  };

  Components.actionsEquippedWeaponsBoard = function() {
    const rows = Rules.weaponPull();
    const cards = rows.map(w => Components.weaponSummaryCard(w)).join('') || '<div class="empty empty-compact">No cannons or ballistae equipped.</div>';
    return `<details class="compact-board actions-board" ${Board.attr('actions-equipped-weapons', true)}><summary><span>Equipped Weapons / Ram</span><span class="chip">${rows.length} type(s)</span></summary><div class="board-body"><div class="pull-table actions-pull-table">${cards}${Components.navalRamCard()}</div></div></details>`;
  };

  Components.actionsFlagsBoard = function() {
    const flags = (state.falseFlags || []).map(f => Components.falseFlagCard(f)).join('') || '<div class="empty empty-compact">No false flags recorded.</div>';
    const modNotes = [];
    if (Rules.hasMod('false-flag-upgrade') || (state.falseFlags || []).some(f => f.current)) {
      modNotes.push(Components.simpleActionCard('False Flag', [
        'Captain may raise a false flag as a bonus action.',
        'Deception check + morale bonus vs DC 20.',
        'Once per encounter.',
        'Fails automatically if the ruse is obvious or the target already knows the ship.'
      ], ['Bonus Action', 'DC 20', 'equipped/relevant']));
    }
    if (Rules.hasMod('black-flag')) {
      modNotes.push(Components.simpleActionCard('Black Flag', [
        'Captain may raise the black flag as a bonus action during a naval chase.',
        'Charisma (Intimidation) vs DC 20.',
        'Once per chase; requires the ship to have reached an Infamy threshold.',
        'On success, an outmatched/non-fanatical target may surrender, flee, or slow to parley.'
      ], ['Bonus Action', '1/chase', 'equipped']));
    }
    return `<details class="compact-board actions-board" ${Board.attr('actions-flags', true)}><summary><span>Equipped Flags</span><span class="chip">${(state.falseFlags || []).length}</span></summary><div class="board-body"><div class="flag-grid">${flags}</div>${modNotes.length ? `<div class="actions-card-grid action-subgrid">${modNotes.join('')}</div>` : '<div class="compact-rule">Flag actions appear here only when the relevant flag or modification is equipped/relevant.</div>'}</div></details>`;
  };

  Components.coreShipActionsBoard = function() {
    const live = ActionsScreen.liveCoreActions();
    return `<details class="compact-board actions-board" ${Board.attr('actions-core-ship-actions', true)}><summary><span>Ship Actions</span><span class="chip">${live.length}</span></summary><div class="board-body"><div class="compact-rule">Rolls and speeds below are computed from the current ship, morale, and equipped modifications.</div><div class="actions-card-grid">${live.map(Components.actionRuleCard).join('')}</div></div></details>`;
  };

  Components.specialAmmoBoard = function() {
    return `<details class="compact-board actions-board" ${Board.attr('actions-special-ammo', false)}><summary><span>Special Ammunition</span><span class="chip">reference</span></summary><div class="board-body">${Components.compactReferenceTable(ActionsScreen.ref('specialAmmo'), 'Ammo', 'Effect')}${Components.refEditButton('specialAmmo', 'ammo list')}</div></details>`;
  };

  Components.combatSummaryBoard = function() {
    // House rule: initiative is morale only — ship ability mods are not used.
    const moraleMod = Rules.moraleMod();
    const initiative = moraleMod;
    const turnSummaryCard = `<div class="action-card">
      <div class="action-card-head"><h3>Combat Turn Summary</h3><div class="action-chip-row">${chipList(['turn economy'])}</div></div>
      <div class="action-stat-readout">
        <span class="action-stat-label">Ship Initiative</span>
        <span class="action-stat-value">${esc(Utils.signed(initiative))}</span><span class="action-stat-meta">morale ${esc(Utils.signed(moraleMod))} — house rule: no ship stats</span>
      </div>
      ${bullets([
        'On ship turn: move up to speed and take 1 Ship Action.',
        'Captain chooses whether movement or action happens first.',
        'A ship can never take more than 1 additional Ship Action per round.'
      ])}
    </div>`;
    return `<div class="actions-card-grid actions-top-grid">
      ${turnSummaryCard}
      ${Components.simpleActionCard('Officer Action Pool', [
        '2 Officer Actions per round.',
        'Captain assigns slots at the start of the ship’s turn.',
        'Officer actions can happen before or after the ship action.',
        'Different officers must fill slots each round unless there is no other option.',
        'PCs cannot take actions outside the pool during ship combat.'
      ], ['2 slots', 'rotation'])}
    </div>`;
  };

  ActionsScreen.activeCombatTab = ActionsScreen.activeCombatTab || 'summary';

  ActionsScreen.switchCombatTab = function(tabId) {
    ActionsScreen.activeCombatTab = tabId;
    const bar = document.querySelector('.combat-tab-bar');
    const panelWrap = document.querySelector('.combat-tab-panels');
    // Patch classes in place rather than calling Render.actions(): a full
    // re-render replaces the tab bar DOM node, which resets its horizontal
    // scroll position back to the start — annoying on mobile where later
    // tabs are off-screen. Swapping classes on the existing nodes keeps
    // both the page scroll and the tab bar's scroll position untouched.
    if (bar && panelWrap) {
      bar.querySelectorAll('.combat-tab-btn').forEach(btn => {
        const active = btn.dataset.tab === tabId;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      panelWrap.querySelectorAll('.combat-tab-panel').forEach(panel => {
        panel.classList.toggle('active', panel.dataset.tabPanel === tabId);
      });
      Board.bind();
      return;
    }
    Render.actions();
    Board.bind();
  };

  Components.combatNowTabs = function() {
    const tabs = [
      { id: 'summary', label: 'Turn Summary', render: Components.combatSummaryBoard },
      { id: 'movement', label: 'Movement', render: Components.actionsMovementBoard },
      { id: 'ship-actions', label: 'Ship Actions', render: Components.coreShipActionsBoard },
      { id: 'weapons', label: `Weapons (${Rules.weaponPull().length})`, render: Components.actionsEquippedWeaponsBoard },
      { id: 'abilities', label: `Abilities (${Rules.equippedLoadoutAbilities().length})`, render: Components.equippedLoadoutAbilitiesBoard },
      { id: 'flags', label: `Flags (${(state.falseFlags || []).length})`, render: Components.actionsFlagsBoard },
      { id: 'infamy', label: 'Infamy', render: Components.infamyPanel }
    ];
    const active = tabs.some(t => t.id === ActionsScreen.activeCombatTab) ? ActionsScreen.activeCombatTab : 'summary';
    const tabBar = tabs.map(t => `<button type="button" class="combat-tab-btn${t.id === active ? ' active' : ''}" role="tab" aria-selected="${t.id === active}" data-tab="${t.id}" onclick="ActionsScreen.switchCombatTab('${t.id}')">${esc(t.label)}</button>`).join('');
    const panels = tabs.map(t => `<div class="combat-tab-panel${t.id === active ? ' active' : ''}" data-tab-panel="${t.id}">${t.render()}</div>`).join('');
    return `<div class="combat-tab-bar" role="tablist">${tabBar}</div><div class="combat-tab-panels">${panels}</div>`;
  };

  Components.boardingBoard = function() {
    return `<details class="compact-board actions-board" ${Board.attr('actions-boarding', false)}><summary><span>Boarding</span><span class="chip">transition</span></summary><div class="board-body">${ActionsScreen.ref('boardingCards').map(c => Components.simpleActionCard(c[0], c[1], c[2])).join('')}${Components.refEditButton('boardingCards', 'boarding rules')}</div></details>`;
  };

  Components.chaseBoard = function() {
    return `<details class="compact-board actions-board" ${Board.attr('actions-naval-chase', false)}><summary><span>Naval Chase</span><span class="chip">reference</span></summary><div class="board-body">
      ${Components.compactReferenceTable(ActionsScreen.ref('chaseRows'), 'Distance', 'Range')}${Components.refEditButton('chaseRows', 'chase ranges')}
      <div class="actions-card-grid action-subgrid">
        ${ActionsScreen.ref('chaseActionCards').map(c => Components.simpleActionCard(c[0], c[1], c[2])).join('')}
      </div>
      ${Components.refEditButton('chaseActionCards', 'chase actions')}
      <div class="compact-rule">Chase ends when the quarry moves into ship combat range, escapes, chooses to engage, or the chase lasts more than 5 rounds. Black Flag appears here only when equipped.</div>
    </div></details>`;
  };

  Components.explorationBoard = function() {
    return `<details class="compact-board actions-board" ${Board.attr('actions-exploration', false)}><summary><span>Exploration</span><span class="chip">reference</span></summary><div class="board-body"><div class="actions-card-grid">
      ${ActionsScreen.ref('explorationCards').map(c => Components.simpleActionCard(c[0], c[1], c[2])).join('')}
    </div>${Components.refEditButton('explorationCards', 'exploration rules')}</div></details>`;
  };

  Components.conditionsBoard = function() {
    return `<details class="compact-board actions-board" ${Board.attr('actions-conditions', false)}><summary><span>Ship Conditions</span><span class="chip">reference</span></summary><div class="board-body"><div class="actions-card-grid">${ActionsScreen.ref('conditionCards').map(c => Components.simpleActionCard(c[0], c[1], c[2])).join('')}</div>${Components.refEditButton('conditionCards', 'conditions')}</div></details>`;
  };

  Components.hazardsBoard = function() {
    return `<details class="compact-board actions-board" ${Board.attr('actions-hazards', false)}><summary><span>Hazards at Sea</span><span class="chip">${ActionsScreen.ref('hazards').length}</span></summary><div class="board-body"><div class="actions-card-grid hazards-grid">${ActionsScreen.ref('hazards').map(h => Components.simpleActionCard(h[0], h[1], h[2])).join('')}</div>${Components.refEditButton('hazards', 'hazards')}</div></details>`;
  };

  Render.actions = function() {
    const root = document.getElementById('screen-actions');
    if (!root) return;
    root.innerHTML = `
      <div class="screen-title"><h2>Ship Actions</h2></div>
      <div class="section-title"><h2>Daily Duties</h2><span class="hint">tap to mark done · resets each new day</span></div>
      ${Components.dutyChips()}
      <div class="section-title"><h2>Ship Combat</h2><span class="hint">quick reference tabs</span></div>
      ${Components.combatNowTabs()}
      <div class="section-title"><h2>Reference</h2><span class="hint">opens as a sheet</span></div>
      ${Components.refIndex()}`;
  };
})();
