/*
  24-bastion-ux.js — v41.0 Bastion experience layer

  Phases 3-6 of the Bastion redesign, layered over 23-bastions.js in the same
  override style the rest of the app uses. This file owns:

    * the structured order-option catalogue (what an order actually GETS you)
    * the facility picker — tiles, slot pips, order filters, steppers
    * the facility detail sheet — options, passives, upgrades, rules last
    * the three-step group turn wizard with per-order option choices
    * construction projects wired to the campaign calendar
    * the Bastion Events reference table

  23-bastions.js keeps ownership of data normalisation, chart/marker handling,
  Codex connections, navigation and the weekly schedule. Everything this file
  needs from it arrives through App.bastionCore.
*/
(() => {
  const C = App.bastionCore;
  if (!C) return;
  const { esc, clean, visible, currentLevel, facilityCap, bastions, bastionFor,
          facilityFor, liveSpecial, isRetired, orderStatus, actorLabel, rosterById,
          normaliseOrder, normaliseBastion,
          SPECIAL_FACILITIES, SPECIAL_BY_ID, REPEATABLE_FACILITIES,
          LEVEL_TIERS, BASTION_EVENTS, bastionTurnButton } = C;

  const ORDER_TYPES = ['Craft','Trade','Recruit','Research','Harvest','Empower'];
  const orderClass = order => `ob-${String(order || '').toLowerCase()}`;
  const badge = order => order ? `<span class="ob ${orderClass(order)}">${esc(order)}</span>` : '';
  const gp = n => `${Number(n).toLocaleString()} GP`;
  const day = () => Math.max(1, Utils.int(state.campaign?.currentDay || 1));
  const roll = n => Math.floor(Math.random() * n) + 1;
  const rollN = (count, sides) => Array.from({length:count}, () => roll(sides));

  /* ================================================================
     Order options — the core data addition.
     days:null means "per the crafting rules", shown as Variable.
     ================================================================ */
  const DETAIL = {
    /* ---------------- Level 5 ---------------- */
    'arcane-study':{ orders:[
      {id:'focus',label:'Arcane Focus',days:7,cost:0,yields:'An Arcane Focus, held in the Bastion until you claim it.'},
      {id:'book',label:'Blank book',days:7,cost:10,yields:'One blank book.'},
      {id:'item',label:'Magic item (Arcana)',days:null,cost:null,minLevel:9,yields:'A Common or Uncommon item from the Arcana tables. Time and cost follow the crafting rules.'}
    ], passives:[
      {name:'Arcane Study Charm',text:'After a Long Rest in your Bastion, gain a Charm to cast Identify without a spell slot or Material components. Lasts 7 days or until used.'}
    ]},

    'armory':{ orders:[
      {id:'stock',label:'Stock the Armory',days:7,cost:null,costText:'100 GP + 100 GP per defender (halved with a Smithy)',
       yields:'While stocked, defender losses are rolled on d8s instead of d6s. The stock is spent by the next attack.',effect:'stock-armory'}
    ], passives:[
      {name:'Stocked defence',text:'Any event that makes you roll for defender losses uses d8s in place of d6s while the Armory holds stock.'}
    ]},

    'barrack':{ repeatable:true, capacity:{roomy:12,vast:25}, orders:[
      {id:'recruit',label:'Recruit Bastion Defenders',days:0,cost:0,yields:'Up to four Bastion Defenders join and take quarters here. Free.',effect:'recruit-defenders'}
    ], enlarge:{cost:2000,text:'A Vast Barrack quarters twenty-five defenders instead of twelve.'}},

    'garden':{ repeatable:true, config:{label:'Garden type',changeDays:21,options:[
        {id:'decorative',name:'Decorative',yields:'Ten floral bouquets (5 GP each), ten vials of Perfume, or ten Candles'},
        {id:'food',name:'Food',yields:'100 days of Rations'},
        {id:'herb',name:'Herb',yields:'Ten Healer’s Kits, or one Potion of Healing'},
        {id:'poison',name:'Poison',yields:'Two vials of Antitoxin, or one vial of Basic Poison'}
      ]}, orders:[
      {id:'harvest',label:'Harvest the Garden',days:7,cost:0,yields:'The chosen garden type’s produce. A Vast Garden harvests both of its component gardens.',useConfig:true}
    ], enlarge:{cost:2000,text:'A Vast Garden holds two component gardens and gains a hireling.'}},

    'library':{ orders:[
      {id:'lore',label:'Research a topic',days:7,cost:0,needsTarget:'Person, place, object, creature, event or legend',
       yields:'Up to three accurate facts about the topic that you did not already know.'}
    ]},

    'rookery':{ orders:[
      {id:'talisman',label:'Craft a Mist talisman',days:21,cost:0,needsTarget:'Which Domain of Dread',
       yields:'A Mist talisman linked to the chosen domain. Nothing else can happen here for the 21 days.'}
    ], passives:[
      {name:'Messenger Ravens',text:'After a Long Rest here, send a raven with a message of 25 words or fewer to any creature you have met, at any distance on your plane. The raven returns after 7 days.'}
    ]},

    'sanctuary':{ orders:[
      {id:'focus',label:'Craft a sacred focus',days:7,cost:0,yields:'A Druidic Focus (wooden staff) or a Holy Symbol, held until claimed.'}
    ], passives:[
      {name:'Sanctuary Charm',text:'After a Long Rest in your Bastion, gain a Charm to cast Healing Word once without a spell slot. Lasts 7 days or until used.'}
    ]},

    'seance-parlor':{ orders:[
      {id:'fortune',label:'Have your fortune read',days:0,cost:0,yields:'Heroic Inspiration, once per Long Rest.'}
    ], passives:[
      {name:'Speak with Dead',text:'After a Long Rest here, cast Speak with Dead free of slot and components, targeting any named dead creature whose remains or treasured object you hold.'}
    ]},

    'smithy':{ orders:[
      {id:'tools',label:'Craft with Smith’s Tools',days:null,cost:null,needsTarget:'What to forge',yields:'Anything makeable with Smith’s Tools, per the crafting rules.'},
      {id:'item',label:'Magic item (Armament)',days:null,cost:null,minLevel:9,yields:'A Common or Uncommon item from the Armaments tables.'}
    ], passives:[
      {name:'Forge discount',text:'Having a Smithy halves the cost of stocking your Armory.'}
    ]},

    'storehouse':{ orders:[
      {id:'buy',label:'Buy trade goods',days:7,cost:null,costText:'Up to 500 GP (2,000 at level 9, 5,000 at level 13)',
       yields:'Non-magical goods to the chosen value, stored here.'},
      {id:'sell',label:'Sell stored goods',days:7,cost:0,
       yields:'Buyers pay 10% over standard price — 20% at level 9, 50% at 13, 100% at 17.'}
    ]},

    'workshop':{ config:{label:'Artisan’s Tools',free:true,note:'Six kinds chosen when the Workshop was built; nine when Vast.'}, orders:[
      {id:'gear',label:'Craft adventuring gear',days:null,cost:null,needsTarget:'What to make',yields:'Anything makeable with this Workshop’s chosen tools.'},
      {id:'item',label:'Magic item (Implement)',days:null,cost:null,minLevel:9,yields:'A Common or Uncommon item from the Implements tables.'}
    ], passives:[
      {name:'Source of Inspiration',text:'A full Short Rest in the Workshop grants Heroic Inspiration, once per Long Rest.'}
    ], enlarge:{cost:2000,text:'A Vast Workshop gains two hirelings and three more kinds of Artisan’s Tools.'}},

    /* ---------------- Level 9 ---------------- */
    'ancient-altar':{ orders:[
      {id:'purge',label:'Purge a Haunted facility',days:7,cost:null,costText:'1,000 GP, or a blood sacrifice',
       needsTarget:'Which Haunted facility',yields:'The chosen facility is no longer Haunted. You must stay in the Bastion for the full rite.'}
    ], passives:[
      {name:'Blasphemous Charm',text:'After a Long Rest at the Altar, gain a magical Charm lasting 7 days or until used.'}
    ]},

    'cabinet-of-curiosities':{ orders:[
      {id:'curios',label:'Acquire curios',days:28,cost:null,costText:'150 / 600 / 6,000 / 60,000 GP',
       yields:'Magic items of a rarity set by your investment — Common, Uncommon, Rare or Very Rare. More Haunted facilities means more items, and a higher chance one is cursed.'}
    ]},

    'gaming-hall':{ orders:[
      {id:'den',label:'Run a gambling den',days:7,cost:0,yields:'Your share of the house winnings.',
       roll:{die:100,label:'Winnings',table:[[1,50,'1d6 × 10 GP'],[51,85,'2d6 × 10 GP'],[86,95,'4d6 × 10 GP'],[96,100,'10d6 × 10 GP']]}}
    ]},

    'greenhouse':{ orders:[
      {id:'herbs',label:'Brew healing herbs',days:7,cost:0,yields:'One Potion of Healing (greater).'},
      {id:'poison',label:'Extract a poison',days:7,cost:0,needsTarget:'Assassin’s Blood, Malice, Pale Tincture or Truth Serum',
       yields:'One application of the chosen poison, in a vial.'}
    ], passives:[
      {name:'Fruit of Restoration',text:'A plant here bears three magical fruits. Eating one grants the benefit of Lesser Restoration. Picked fruit loses its magic after 24 hours; the plant replaces them daily at dawn.'}
    ]},

    'infirmary':{ orders:[
      {id:'antitoxin',label:'Craft Antitoxin',days:7,cost:0,costText:'Free, or 50/100 GP to enhance one or both',
       yields:'Two vials of Antitoxin. An enhanced vial also ends the Poisoned condition, for 28 days.'},
      {id:'potion',label:'Upgrade healing potions',days:14,cost:0,
       yields:'Up to two Potions of Healing you supply become greater — superior at level 13.'}
    ], passives:[
      {name:'Triage',text:'When your Bastion is attacked, reroll a number of defender-loss dice equal to this facility’s hirelings. You must use the new roll.'}
    ], enlarge:{cost:2000,text:'A Vast Infirmary gains two hirelings and can treat four items at a time.'}},

    'laboratory':{ orders:[
      {id:'supplies',label:'Craft with Alchemist’s Supplies',days:null,cost:null,needsTarget:'What to brew',yields:'Anything makeable with Alchemist’s Supplies.'},
      {id:'poison',label:'Craft a poison',days:7,cost:null,costText:'Half the poison’s price',
       needsTarget:'Burnt Othur Fumes, Essence of Ether or Torpor',yields:'One application of the chosen poison, in a vial.'}
    ]},

    'sacristy':{ orders:[
      {id:'water',label:'Craft Holy Water',days:7,cost:0,costText:'Free, or 100 GP per extra 1d8 (max 500 GP)',
       yields:'A flask of Holy Water, more potent the more you spend.'},
      {id:'relic',label:'Magic item (Relic)',days:null,cost:null,yields:'A Common or Uncommon item from the Relics tables.'}
    ], passives:[
      {name:'Spell Refreshment',text:'A full Short Rest in your Bastion recovers one expended spell slot of level 5 or lower, once per Long Rest.'}
    ]},

    'scriptorium':{ orders:[
      {id:'replica',label:'Copy a book',days:7,cost:0,yields:'A copy of a non-magical book. Requires a blank book.'},
      {id:'scroll',label:'Scribe a Spell Scroll',days:null,cost:null,needsTarget:'Which Cleric or Wizard spell, level 3 or lower',
       yields:'One Spell Scroll. Time and cost per the crafting rules.'},
      {id:'paperwork',label:'Print paperwork',days:7,cost:null,costText:'1 GP per copy, up to 50',
       yields:'Up to fifty broadsheets or pamphlets, distributed free within 50 miles.'}
    ]},

    'stable':{ repeatable:true, orders:[
      {id:'animals',label:'Buy or sell mounts',days:7,cost:null,costText:'Market price of anything bought',
       yields:'Mounts bought at cost and stabled here. Sales pay 20% over standard — 50% at level 13, 100% at 17.'}
    ], passives:[
      {name:'Well-handled',text:'A mount that spends 14 days here gives Advantage on all Wisdom (Animal Handling) checks made about it.'}
    ], enlarge:{cost:2000,text:'A Vast Stable houses six Large animals instead of three.'}},

    'teleportation-circle':{ orders:[
      {id:'caster',label:'Invite a spellcaster',days:0,cost:0,
       yields:'On an even roll a friendly spellcaster arrives and stays 14 days or until they cast for you — one Wizard spell of level 4 or lower, 8th at level 17.',
       roll:{die:2,label:'Invitation',table:[[1,1,'Declined — no benefit'],[2,2,'Accepted — the spellcaster arrives']]}}
    ]},

    'theater':{ orders:[
      {id:'production',label:'Stage a production',days:21,cost:0,needsTarget:'The play or concert',
       yields:'14 days of rehearsal then at least 7 of performances. If more DC 15 Performance checks succeed than fail, every contributor gains a Theater die (d6; d8 at 13, d10 at 17).'}
    ]},

    'training-area':{ repeatable:true, config:{label:'Expert trainer',changeDays:0,note:'Swappable on any Bastion turn.',options:[
        {id:'battle',name:'Battle Expert',yields:'React to reduce weapon or unarmed damage by 1d4'},
        {id:'skills',name:'Skills Expert',yields:'Proficiency in Acrobatics, Athletics, Performance, Sleight of Hand or Stealth'},
        {id:'tools',name:'Tools Expert',yields:'Proficiency with one tool of your choice'},
        {id:'unarmed',name:'Unarmed Combat Expert',yields:'Unarmed Strikes deal an extra 1d4 Bludgeoning'},
        {id:'weapon',name:'Weapon Expert',yields:'Proficiency with a chosen weapon, or its mastery property'}
      ]}, orders:[
      {id:'train',label:'Run training',days:7,cost:0,useConfig:true,
       yields:'Anyone training 8 hours a day for the week gains the trainer’s benefit for the following 7 days.'}
    ]},

    'trophy-room':{ orders:[
      {id:'lore',label:'Research a topic',days:7,cost:0,needsTarget:'Legend, creature or famous object',
       yields:'Up to three accurate facts you did not already know.'},
      {id:'trinket',label:'Hunt for a trinket',days:7,cost:0,yields:'On an even roll, a Common magic item from the Implements table.',
       roll:{die:2,label:'Search',table:[[1,1,'Nothing useful found'],[2,2,'A Common Implement is found']]}}
    ]},

    /* ---------------- Level 13 ---------------- */
    'archive':{ config:{label:'Reference book',options:[
        {id:'arcana',name:'Bigby’s Handy Arcana Codex',yields:'Advantage on Intelligence (Arcana) Study checks'},
        {id:'history',name:'The Chronepsis Chronicles',yields:'Advantage on Intelligence (History) Study checks'},
        {id:'investigation',name:'Investigations of the Inquisitive',yields:'Advantage on Intelligence (Investigation) Study checks'},
        {id:'nature',name:'Material Musings on the Nature of the World',yields:'Advantage on Intelligence (Nature) Study checks'},
        {id:'religion',name:'The Old Faith and Other Religions',yields:'Advantage on Intelligence (Religion) Study checks'}
      ]}, orders:[
      {id:'lore',label:'Search for helpful lore',days:7,cost:0,needsTarget:'The subject',
       yields:'Knowledge as though the hireling had cast Legend Lore.'}
    ], passives:[
      {name:'Reference Book',text:'While you and the book are in the Bastion, you have Advantage on the matching Intelligence check when you Study.'}
    ], enlarge:{cost:2000,text:'A Vast Archive holds two more reference books.'}},

    'lightning-generator':{ orders:[
      {id:'animate',label:'Animate a Bastion object',days:7,cost:0,needsTarget:'Which Large or Huge object',
       yields:'Animate Objects on the chosen object for 7 days, without Concentration.'}
    ], passives:[
      {name:'Charm of Electromancy',text:'A Long Rest here deals 8d6 Lightning damage to you and grants a 3-charge Charm to cast Telekinesis. Lasts 7 days.'},
      {name:'Revivification',text:'Raise Dead and Resurrection cast here cost 1,000 GP less in Material components.'}
    ]},

    'meditation-chamber':{ orders:[
      {id:'peace',label:'Seek inner peace',days:7,cost:0,yields:'The next time you roll for a Bastion Event, roll twice and choose either result.',effect:'event-advantage'}
    ], passives:[
      {name:'Fortify Self',text:'Meditate here for 7 uninterrupted days to gain Advantage on two randomly determined kinds of saving throw for the next 7 days.'}
    ]},

    'menagerie':{ orders:[
      {id:'creature',label:'Acquire a creature',days:7,cost:null,costText:'50 to 3,500 GP by Challenge Rating',
       needsTarget:'Which creature',yields:'The creature is housed and cared for, and counts as a Bastion Defender unless you say otherwise.'}
    ]},

    'observatory':{ orders:[
      {id:'discovery',label:'Study the stars',days:7,cost:0,
       yields:'On an odd roll, a Charm of Darkvision, Heroism or Vitality for you or an ally on your plane.',
       roll:{die:2,label:'Discovery',table:[[1,1,'A Charm is bestowed'],[2,2,'Nothing is gained']]}}
    ], passives:[
      {name:'Observatory Charm',text:'After a Long Rest in the Observatory, gain a Charm to cast Contact Other Plane without a spell slot. Lasts 7 days or until used.'}
    ]},

    'pub':{ config:{label:'Beverage on tap',changeDays:0,note:'Switchable at the start of any Bastion turn.',options:[
        {id:'bigby',name:'Bigby’s Burden',yields:'Enlarge effect for 24 hours, no save'},
        {id:'spider',name:'Kiss of the Spider Queen',yields:'Spider Climb for 24 hours'},
        {id:'moonlight',name:'Moonlight Serenade',yields:'Darkvision 60 ft for 24 hours, or +60 ft if you have it'},
        {id:'positive',name:'Positive Reinforcement',yields:'Resistance to Necrotic damage for 24 hours'},
        {id:'sterner',name:'Sterner Stuff',yields:'Auto-succeed saves against Frightened for 24 hours'}
      ]}, orders:[
      {id:'info',label:'Gather information',days:7,cost:0,needsTarget:'Who you are looking for',
       yields:'Your spies report everything of note within 10 miles, and can locate any creature familiar to you within 50 miles — plus where it has been for 7 days.'}
    ], enlarge:{cost:2000,text:'A Vast Pub keeps two beverages on tap and gains three servers.'}},

    'reliquary':{ orders:[
      {id:'talisman',label:'Prepare a talisman',days:7,cost:0,
       yields:'A talisman standing in for one spell’s Material components worth 1,000 GP or less — and it is not consumed. Re-prepare it here after each use.'}
    ], passives:[
      {name:'Reliquary Charm',text:'After a Long Rest in your Bastion, gain a Charm to cast Greater Restoration once without a slot or components. Lasts 7 days or until used.'}
    ]},

    'spirit-vault':{ orders:[
      {id:'occult',label:'Question the imprisoned',days:7,cost:0,
       yields:'Information as though you had cast Contact Other Plane. On a 1, the work is psychically savage — 6d6 to you, or the hireling dies.',
       roll:{die:6,label:'Strain',table:[[1,1,'Psychic backlash — 6d6 damage, or the hireling dies'],[2,6,'Knowledge gained safely']]}}
    ], passives:[
      {name:'Esoteric Knowledge',text:'A Long Rest here grants a Charm of Exorcism or Malediction for 7 days or until used.'},
      {name:'Always Haunted',text:'This facility always counts as Haunted.'}
    ]},

    /* ---------------- Level 17 ---------------- */
    'demiplane':{ orders:[
      {id:'runes',label:'Inscribe resilience runes',days:7,cost:0,
       yields:'For 7 days, a full Long Rest in the Demiplane grants Temporary Hit Points equal to five times your level.'}
    ], passives:[
      {name:'Fabrication',text:'Inside, take a Magic action to create a non-magical object up to 5 feet in any dimension and worth 5 GP or less. Once per Long Rest.'}
    ]},

    'guildhall':{ config:{label:'Guild',options:[
        {id:'adventurers',name:'Adventurers’ Guild',yields:'Hunt a CR 2 or lower Beast within 50 miles — 1d6+1 days'},
        {id:'bakers',name:'Bakers’ Guild',yields:'Cater a prestigious event for 500 GP or a favour owed'},
        {id:'brewers',name:'Brewers’ Guild',yields:'Fifty 40-gallon barrels of ale delivered in 7 days'},
        {id:'masons',name:'Masons’ Guild',yields:'A defensive wall built free, at 1 day per 5-ft square'},
        {id:'shipbuilders',name:'Shipbuilders’ Guild',yields:'A vehicle built at full cost, 1 day per 1,000 GP'},
        {id:'thieves',name:'Thieves’ Guild',yields:'Steal a non-magical object within 50 miles — 1d6+1 days'}
      ]}, orders:[
      {id:'assignment',label:'Send the guild on assignment',days:7,cost:null,costText:'Depends on the guild',
       useConfig:true,yields:'Your guild carries out its assignment. Timing varies by guild.'}
    ]},

    'liminal-space':{ orders:[
      {id:'stranger',label:'Petition a stranger',days:7,cost:1000,
       yields:'On an even roll an entity takes up residence, counting as a defender and reducing loss dice by 1. On an odd roll it kills the hireling. Up to three entities.',
       roll:{die:2,label:'Petition',table:[[1,1,'Refused — the hireling is killed'],[2,2,'Accepted — an entity moves in']]}}
    ], passives:[
      {name:'Dark Bargains',text:'Wander the demiplane for 7 uninterrupted days to gain a Dark Gift feat, replacing any previously gained this way.'},
      {name:'Always Haunted',text:'This facility always counts as Haunted.'}
    ]},

    'sanctum':{ orders:[
      {id:'rites',label:'Perform fortifying rites',days:7,cost:0,needsTarget:'Who benefits',
       yields:'For 7 days the beneficiary gains Temporary Hit Points equal to your level after each Long Rest, wherever they are.'}
    ], passives:[
      {name:'Sanctum Charm',text:'After a Long Rest in your Bastion, gain a Charm to cast Heal once without a spell slot. Lasts 7 days or until used.'},
      {name:'Sanctum Recall',text:'You always have Word of Recall prepared and may make the Sanctum its destination. One creature arriving there also gains the benefit of Heal.'}
    ]},

    'war-room':{ orders:[
      {id:'lieutenant',label:'Recruit a lieutenant',days:0,cost:0,yields:'One more Warrior Veteran lieutenant, up to ten.',effect:'recruit-lieutenant'},
      {id:'soldiers',label:'Muster an army',days:7,cost:null,costText:'1 GP per soldier per day, ongoing',
       yields:'Each lieutenant musters 100 Guards, or 20 mounted. The army disbands if unfed for a day or unled.'}
    ], passives:[
      {name:'Inner circle',text:'Each lieutenant housed in the Bastion reduces the number of defender-loss dice by 1 when the Bastion is attacked.'}
    ]}
  };

  const detailFor = id => DETAIL[String(id || '')] || {};
  const optionsFor = facility => {
    const d = detailFor(facility?.catalogueId);
    const level = currentLevel();
    return (d.orders || []).filter(o => !o.minLevel || level >= o.minLevel);
  };
  const optionById = (facility, optionId) =>
    (detailFor(facility?.catalogueId).orders || []).find(o => o.id === String(optionId)) || null;
  const optionDays = (facility, option) =>
    option && option.days != null ? Utils.int(option.days) : Math.max(0, Utils.int(facility?.durationDays ?? 7));
  const optionCostLabel = option => option?.costText
    ? option.costText
    : option?.cost === 0 ? 'No cost' : option?.cost == null ? 'Per the rules' : gp(option.cost);
  const optionDaysLabel = option => option?.daysText
    ? option.daysText
    : option?.days == null ? 'Variable' : option.days === 0 ? 'Immediate' : `${option.days} days`;

  App.bastionOrderOptions = optionsFor;

  /* ================================================================
     Facility picker — tiles, slot pips, order filters
     ================================================================ */
  let pickerFilter = '';
  let pickerAvailableOnly = true;
  let pickerSearch = '';
  let pickerBastionId = '';
  const pickerCounts = new Map();

  const facilityTileMarkup = (item, count, level, cap) => {
    const locked = item.level > level;
    const repeatable = REPEATABLE_FACILITIES.has(item.id);
    const selected = count > 0;
    const d = detailFor(item.id);
    const lead = (d.orders && d.orders[0] && d.orders[0].yields) || item.summary;
    const prereq = item.prerequisite && item.prerequisite !== 'None' ? item.prerequisite : '';
    const search = `${item.name} ${item.source} ${item.order} ${item.prerequisite} ${item.summary}`;
    return `<div class="bfac-tile${selected ? ' is-selected' : ''}${locked ? ' is-locked' : ''}"
        data-facility-tile="${esc(item.id)}" data-order="${esc(item.order)}" data-level="${item.level}"
        data-search="${esc(search.toLocaleLowerCase())}"
        ${locked || repeatable ? '' : `onclick="Forms.toggleBastionFacility('${esc(item.id)}')"`}>
      <button type="button" class="bfac-info" aria-label="About ${esc(item.name)}" onclick="event.stopPropagation();Forms.bastionFacilityInfo('${esc(item.id)}')">i</button>
      <div class="bfac-head">${badge(item.order)}<span class="bfac-name">${esc(item.name)}</span>${selected
        ? `<span class="bfac-tick">✓${count > 1 ? ` ${count}` : ''}</span>`
        : ''}</div>
      <div class="bfac-does">${esc(lead)}</div>
      ${prereq ? `<div class="bfac-prereq">⚠ Needs: ${esc(prereq)}</div>` : ''}
      <div class="bfac-meta">
        <span>${esc(item.space)}</span>
        <span>${item.hirelings} hireling${item.hirelings === 1 ? '' : 's'}</span>
        <span>${esc(item.source)}</span>
        ${repeatable ? '<span>Repeatable</span>' : ''}
        ${locked ? `<span class="is-lock">Level ${item.level}</span>` : ''}
      </div>
      ${repeatable && !locked ? `<div class="bfac-stepper" onclick="event.stopPropagation()">
        <button type="button" aria-label="Fewer ${esc(item.name)}" onclick="Forms.stepBastionFacility('${esc(item.id)}',-1)">−</button>
        <span data-count-for="${esc(item.id)}">${count}</span>
        <button type="button" aria-label="More ${esc(item.name)}" onclick="Forms.stepBastionFacility('${esc(item.id)}',1)">+</button>
      </div>` : ''}
    </div>`;
  };

  const renderPickerBody = () => {
    const level = currentLevel(), cap = facilityCap(level);
    const tiers = LEVEL_TIERS.filter(tier => !pickerAvailableOnly || tier <= level);
    return tiers.map(tier => {
      const rows = SPECIAL_FACILITIES.filter(item => item.level === tier);
      if (!rows.length) return '';
      return `<section class="bfac-tier" data-tier="${tier}">
        <div class="bfac-tier-head"><h3>Level ${tier}</h3><span class="bfac-rule"></span>
          <span class="chip">${rows.length}</span></div>
        <div class="bfac-grid">${rows.map(item => facilityTileMarkup(item, pickerCounts.get(item.id) || 0, level, cap)).join('')}</div>
      </section>`;
    }).join('');
  };

  const paintSlots = () => {
    const level = currentLevel(), cap = facilityCap(level);
    let used = 0;
    pickerCounts.forEach((count, id) => {
      const item = SPECIAL_BY_ID.get(id);
      if (item && item.level <= level) used += count;
    });
    const bar = document.getElementById('bastionSlotBar');
    const pips = document.getElementById('bastionSlotPips');
    const text = document.getElementById('bastionSlotText');
    if (!bar || !pips || !text) return;
    const total = Math.max(cap, used);
    pips.innerHTML = Array.from({length:total}, (_, i) => `<span class="bfac-pip${i < used ? ' is-full' : ''}"></span>`).join('');
    bar.classList.toggle('is-over', used > cap);
    text.innerHTML = `${used > cap ? `Over by ${used - cap}` : `${used} of ${cap} slots used`}<small>Level ${level} allows ${cap} special facilities per Bastion</small>`;
  };

  const repaintPicker = () => {
    const host = document.getElementById('bastionPickerBody');
    if (host) host.innerHTML = renderPickerBody();
    Forms.filterBastionFacilities(pickerSearch);
    paintSlots();
  };

  Forms.manageBastionFacilities = function(bastionId) {
    // v41.24: this module redefines the 23-bastions.js version, so opening the
    // guard there alone would have changed nothing at runtime.
    const bastion = bastionFor(bastionId);
    if (!bastion) return;
    pickerBastionId = String(bastionId);
    pickerFilter = ''; pickerSearch = ''; pickerAvailableOnly = true;
    pickerCounts.clear();
    liveSpecial(bastion).forEach(row => pickerCounts.set(row.catalogueId, (pickerCounts.get(row.catalogueId) || 0) + 1));

    const filterChips = ['', ...ORDER_TYPES].map(order =>
      `<button type="button" class="bfac-fchip${order === '' ? ' is-on' : ''}" data-order-filter="${esc(order)}"
        onclick="Forms.filterBastionFacilitiesByOrder('${esc(order)}')">${order || 'All orders'}</button>`).join('');

    Modal.open('Special Facilities', `<div class="bfac-picker">
      <div class="bfac-slotbar" id="bastionSlotBar">
        <span class="bfac-pips" id="bastionSlotPips"></span>
        <span class="bfac-slottext" id="bastionSlotText"></span>
      </div>
      <div class="bfac-controls">
        <input id="bastionFacilitySearch" type="search" placeholder="Search name, source or prerequisite"
          oninput="Forms.filterBastionFacilities(this.value)" autocomplete="off">
        <div class="bfac-filters">${filterChips}</div>
        <label class="bfac-toggle"><input type="checkbox" id="bastionAvailOnly" checked
          onchange="Forms.toggleBastionAvailability(this.checked)"> Available now — hide locked tiers</label>
      </div>
      <div id="bastionPickerBody"></div>
      <div class="bfac-empty" id="bastionPickerEmpty" hidden>No facilities match those filters.</div>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveBastionFacilities('${esc(bastionId)}')">Save Facilities</button>
      <button class="button secondary" onclick="App.openHolding('${esc(bastionId)}')">Cancel</button>
    </div>`);
    repaintPicker();
  };

  Forms.toggleBastionFacility = function(catalogueId) {
    const current = pickerCounts.get(catalogueId) || 0;
    pickerCounts.set(catalogueId, current > 0 ? 0 : 1);
    repaintPicker();
  };
  Forms.stepBastionFacility = function(catalogueId, delta) {
    const cap = facilityCap(currentLevel());
    const next = Math.max(0, Math.min(cap, (pickerCounts.get(catalogueId) || 0) + Utils.int(delta)));
    pickerCounts.set(catalogueId, next);
    repaintPicker();
  };
  Forms.toggleBastionAvailability = function(on) {
    pickerAvailableOnly = on !== false;
    repaintPicker();
  };
  Forms.filterBastionFacilitiesByOrder = function(order) {
    pickerFilter = String(order || '');
    document.querySelectorAll('[data-order-filter]').forEach(el =>
      el.classList.toggle('is-on', el.dataset.orderFilter === pickerFilter));
    Forms.filterBastionFacilities(pickerSearch);
  };
  Forms.filterBastionFacilities = function(value = '') {
    pickerSearch = String(value || '');
    const query = pickerSearch.trim().toLocaleLowerCase();
    let shown = 0;
    document.querySelectorAll('[data-facility-tile]').forEach(tile => {
      const matchOrder = !pickerFilter || tile.dataset.order === pickerFilter;
      const matchText = !query || String(tile.dataset.search || '').includes(query);
      const show = matchOrder && matchText;
      tile.hidden = !show;
      if (show) shown++;
    });
    document.querySelectorAll('.bfac-tier').forEach(tier => {
      tier.hidden = ![...tier.querySelectorAll('[data-facility-tile]')].some(t => !t.hidden);
    });
    const empty = document.getElementById('bastionPickerEmpty');
    if (empty) empty.hidden = shown > 0;
  };

  Forms.bastionFacilityInfo = function(catalogueId) {
    const item = SPECIAL_BY_ID.get(String(catalogueId));
    if (!item) return;
    const d = detailFor(item.id);
    const orders = (d.orders || []).map(o => `<div class="bfd-option-static">
        <div class="bfd-option-main"><b>${esc(o.label)}</b><span>${esc(o.yields)}</span></div>
        <div class="bfd-option-cost"><b>${esc(optionDaysLabel(o))}</b>${esc(optionCostLabel(o))}</div>
      </div>`).join('');
    App.openSheet(item.name, `<article class="bfd">
      <header class="bfd-head"><div>${badge(item.order)}<h3>${esc(item.name)}</h3>
        <div class="bfd-chips"><span class="chip">Level ${item.level}</span><span class="chip">${esc(item.space)}</span>
        <span class="chip">${item.hirelings} hireling${item.hirelings === 1 ? '' : 's'}</span>
        <span class="chip">${esc(item.source)}${item.page && item.page !== '—' ? ` p.${esc(item.page)}` : ''}</span></div></div>
      </header>
      ${item.prerequisite && item.prerequisite !== 'None' ? `<div class="bfd-prereq">⚠ Requires ${esc(item.prerequisite)}</div>` : ''}
      ${orders ? `<section class="bfd-sect"><h4>Orders you can issue here</h4>${orders}</section>` : ''}
      ${(d.passives || []).length ? `<section class="bfd-sect"><h4>Always active</h4>${(d.passives || []).map(p =>
        `<div class="bfd-passive"><b>${esc(p.name)}</b><span>${esc(p.text)}</span></div>`).join('')}</section>` : ''}
      ${d.enlarge ? `<section class="bfd-sect"><h4>Upgrade</h4><div class="bfd-passive"><b>Enlarge to Vast — ${gp(d.enlarge.cost)}</b><span>${esc(d.enlarge.text)}</span></div></section>` : ''}
      <details class="bfd-rules"><summary>Full rules summary</summary><div class="bfd-rules-body">${esc(item.summary)}</div></details>
    </article>`);
  };

  Actions.saveBastionFacilities = async function(bastionId) {
    const bastion = bastionFor(bastionId);
    if (!bastion) return;
    const level = currentLevel(), cap = facilityCap(level);
    let active = 0;
    pickerCounts.forEach((count, id) => {
      const item = SPECIAL_BY_ID.get(id);
      if (item && item.level <= level) active += count;
    });
    if (active > cap) return App.toast(`Choose no more than ${cap} active special facilities at Level ${level}.`);
    const prior = new Map();
    liveSpecial(bastion).forEach(row => {
      const rows = prior.get(row.catalogueId) || [];
      rows.push(row); prior.set(row.catalogueId, rows);
    });
    const next = [];
    SPECIAL_FACILITIES.forEach(item => {
      const existing = prior.get(item.id) || [];
      const wanted = Math.max(0, Utils.int(pickerCounts.has(item.id) ? pickerCounts.get(item.id) : existing.length));
      for (let i = 0; i < wanted; i++) {
        next.push(C.normaliseSpecial(existing[i] || {
          id:Utils.uid('special-facility'), catalogueId:item.id,
          status:item.level > level ? 'Planned' : 'Active'
        }));
      }
    });
    bastion.specialFacilities = [...next, ...(bastion.specialFacilities || []).filter(isRetired)];
    normaliseBastion(bastion);
    const valid = new Set(bastion.specialFacilities.map(row => String(row.id)));
    const chart = C.chartForBastion(bastion);
    if (chart) (chart.pins || []).forEach(pin => {
      if (pin.facilityId && !valid.has(String(pin.facilityId)) &&
          !(bastion.basicFacilities || []).some(row => String(row.id) === String(pin.facilityId))) {
        pin.facilityId = ''; pin.facilityLevel = '';
      }
    });
    Modal.close();
    await Actions.commit('Updated Bastion facilities', {bastion:bastion.name, active, level});
    App.openHolding(bastion.id);
  };

  /* ================================================================
     Facility detail sheet
     ================================================================ */
  Components.bastionFacilityDetail = function(bastion, facility) {
    if (!bastion || !facility) return '<div class="empty">Facility not found.</div>';
    if (isRetired(facility)) return `<article class="bfd"><header class="bfd-head"><div><h3>${esc(facility.name)}</h3>
      <div class="bfd-chips"><span class="chip warn">Retired</span></div></div></header>
      <p class="bfd-lead">${esc(facility.summary)}</p>
      <div class="form-actions"><button class="button secondary" onclick="Modal.back()">Back</button></div></article>`;

    const level = currentLevel();
    const locked = Number(facility.level || 5) > level;
    const d = detailFor(facility.catalogueId);
    const isSpecial = facility.facilityType === 'special';
    const cfg = d.config;
    const chosen = cfg && (cfg.options || []).find(o => o.id === facility.configId || o.name === facility.variant);

    const orderRows = isSpecial ? (d.orders || []).map(o => {
      const unavailable = o.minLevel && level < o.minLevel;
      return `<div class="bfd-option${unavailable ? ' is-locked' : ''}">
        <div class="bfd-option-main"><b>${esc(o.label)}</b><span>${esc(o.yields)}</span>
          ${o.needsTarget ? `<em>Choose: ${esc(o.needsTarget)}</em>` : ''}</div>
        <div class="bfd-option-cost"><b>${esc(optionDaysLabel(o))}</b>${unavailable ? `level ${o.minLevel}+` : esc(optionCostLabel(o))}</div>
      </div>`;
    }).join('') : '';

    const relatedOrders = (bastion.orders || [])
      .filter(order => String(order.facilityId) === String(facility.id))
      .sort((a,b) => Utils.int(b.startDay) - Utils.int(a.startDay)).slice(0,5)
      .map(order => `<div class="lrow"><span class="lrow-main"><span class="lrow-text">
        <span class="lrow-title">${esc(order.order)}${order.target ? ` · ${esc(order.target)}` : ''}</span>
        <span class="lrow-sub">Day ${order.startDay} → ${order.dueDay}${order.result ? ` · ${esc(order.result)}` : ''}</span>
      </span></span><span class="chip ${orderStatus(order) === 'Ready' ? 'warn' : order.status === 'Completed' ? 'ok' : ''}">${esc(orderStatus(order))}</span></div>`).join('');

    return `<article class="bfd${locked ? ' is-locked' : ''}">
      <header class="bfd-head"><div>
        ${isSpecial ? badge(facility.order) : '<span class="ob ob-basic">Basic</span>'}
        <h3>${esc(facility.name)}</h3>
        <div class="bfd-chips">
          ${isSpecial ? `<span class="chip">Level ${facility.level}</span>` : ''}
          <span class="chip">${esc(facility.space || 'Roomy')}</span>
          ${facility.hirelings != null ? `<span class="chip">${Utils.int(facility.hirelings)} hireling${Utils.int(facility.hirelings) === 1 ? '' : 's'}</span>` : ''}
          <span class="chip ${facility.status === 'Active' ? 'ok' : 'warn'}">${esc(facility.status || 'Active')}</span>
          ${facility.haunted ? '<span class="chip warn">Haunted</span>' : ''}
          ${facility.stocked ? '<span class="chip ok">Stocked</span>' : ''}
        </div></div>
        ${locked ? `<span class="chip warn">Locked until Level ${facility.level}</span>` : ''}
      </header>
      ${facility.prerequisite && facility.prerequisite !== 'None' ? `<div class="bfd-prereq">⚠ Requires ${esc(facility.prerequisite)}</div>` : ''}
      ${cfg ? `<section class="bfd-sect"><h4>${esc(cfg.label)}</h4>
        <div class="bfd-config">${chosen ? `<b>${esc(chosen.name)}</b><span>${esc(chosen.yields || '')}</span>`
          : `<b>Not chosen yet</b><span>${esc(cfg.note || 'The DM can set this when editing the facility.')}</span>`}
        ${cfg.changeDays ? `<em>Changing it takes ${cfg.changeDays} days.</em>` : ''}</div></section>` : ''}
      ${orderRows ? `<section class="bfd-sect"><h4>Orders you can issue here</h4>${orderRows}</section>` : ''}
      ${(d.passives || []).length ? `<section class="bfd-sect"><h4>Always active</h4>${(d.passives || []).map(p =>
        `<div class="bfd-passive"><b>${esc(p.name)}</b><span>${esc(p.text)}</span></div>`).join('')}</section>` : ''}
      ${d.enlarge && facility.space !== 'Vast' ? `<section class="bfd-sect"><h4>Upgrade</h4>
        <div class="bfd-passive"><b>Enlarge to Vast — ${gp(d.enlarge.cost)}</b><span>${esc(d.enlarge.text)}</span>
        ${App.isDM() ? `<button class="button small" style="margin-top:8px" onclick="Forms.bastionProject('${esc(bastion.id)}','enlarge-special','${esc(facility.id)}')">Start upgrade</button>` : ''}</div></section>` : ''}
      ${facility.notes ? `<section class="bfd-sect"><h4>Notes</h4><p class="bfd-lead">${Utils.nl(facility.notes)}</p></section>` : ''}
      <section class="bfd-sect"><h4>Recent orders</h4>
        <div class="lrow-list">${relatedOrders || '<div class="empty empty-compact">No orders recorded for this facility.</div>'}</div></section>
      <details class="bfd-rules"><summary>Full rules summary</summary><div class="bfd-rules-body">${esc(facility.summary || '')}</div></details>
      <div class="form-actions">
        ${isSpecial ? `<button class="button primary" onclick="Forms.specialFacility('${esc(bastion.id)}','${esc(facility.id)}')">Edit Facility</button>` : ''}
        <button class="button secondary" onclick="Modal.back()">Back</button>
      </div>
    </article>`;
  };
})();

/* ===================================================================
   24-bastion-ux.js, part 2 — group turn wizard, construction projects
   wired to the campaign calendar.
   =================================================================== */
(() => {
  const C = App.bastionCore;
  if (!C) return;
  const { esc, clean, currentLevel, facilityCap, orderCap, bastions, bastionFor, facilityFor,
          liveSpecial, isRetired, orderStatus, actorLabel, rosterById, eventForRoll,
          normaliseOrder, scheduleInterval, SPECIAL_BY_ID, BASTION_EVENTS,
          bastionTurnButton, BASIC_FACILITIES } = C;

  const gp = n => `${Number(n).toLocaleString()} GP`;
  const today = () => Math.max(1, Utils.int(state.campaign?.currentDay || 1));
  const sum = a => a.reduce((x, y) => x + y, 0);
  const badge = order => order ? `<span class="ob ob-${String(order).toLowerCase()}">${esc(order)}</span>` : '';
  const opts = App.bastionOrderOptions || (() => []);
  const optFor = (facility, id) => opts(facility).find(o => o.id === id) || null;
  const optDays = (facility, o) => o && o.days != null ? Utils.int(o.days) : Math.max(0, Utils.int(facility?.durationDays ?? 7));
  const optDaysLabel = o => o?.daysText ? o.daysText : o?.days == null ? 'Variable' : o.days === 0 ? 'Immediate' : `${o.days} days`;
  const optCostLabel = o => o?.costText ? o.costText : o?.cost === 0 ? 'No cost' : o?.cost == null ? 'Per the rules' : gp(o.cost);

  /* ============================ Turn wizard ============================ */
  let draft = null;

  const draftFor = bastionId => {
    draft.bastions[bastionId] = draft.bastions[bastionId] || {maintain:false, orders:{}};
    return draft.bastions[bastionId];
  };
  const turnableFacilities = bastion => liveSpecial(bastion).filter(row =>
    Number(row.level || 5) <= currentLevel() && !['Damaged','Inactive','Planned'].includes(row.status));
  // v41.65: a Bastion issues orders to a limited number of its special
  // facilities each turn — one at level 5, rising to four at 17. It used to
  // offer a slot for every facility it owned, which at level 9 with two
  // Bastions meant eight orders in a turn instead of four.
  const ordersUsed = bastionId => Object.keys(draftFor(bastionId).orders || {}).length;
  const capReached = bastionId => ordersUsed(bastionId) >= orderCap(currentLevel());

  const stage = html => {
    const host = document.getElementById('bastionTurnStage');
    if (host) host.innerHTML = html;
  };

  // v46.3: the Turn and Review boards (design/holdings). The draft, the cap,
  // targets and the save are as before; only the markup changed. A facility is
  // given its order or left to maintain, and a bastion with no orders maintains.
  const STEPS = ['Who takes it', 'Orders', 'Review'];
  const stepBar = n => `<div class="bt-head"><button type="button" class="bt-cancel" onclick="Modal.close()">Cancel</button><span class="bt-title">Bastion turn · day ${draft.turnDay}</span><span></span></div>
    <ol class="bt-steps" aria-label="Step ${n} of 3">${STEPS.map((label, i) => `<li class="${i + 1 < n ? 'is-done' : ''}${i + 1 === n ? ' is-now' : ''}"><span></span>${label}</li>`).join('')}</ol>`;
  const foot = html => `<div class="bt-foot">${html}</div>`;

  const stepOne = () => {
    const roster = App.nonDmRoster();
    const lastBy = id => {
      const turn = (state.bastionTurns || []).filter(t => !t.automatic && String(t.actorRosterId) === String(id))
        .sort((a, b) => Utils.int(b.day) - Utils.int(a.day))[0];
      return turn ? `Last took a turn on day ${turn.day}` : 'Has not taken a turn yet';
    };
    const cards = roster.map(row => `<button type="button" class="btw-who bt-who${String(row.id) === String(draft.actorId) ? ' is-on' : ''}" aria-pressed="${String(row.id) === String(draft.actorId)}"
        onclick="Forms.setBastionTurnActor('${esc(row.id)}')">
        ${Components.secretPersonAvatar ? Components.secretPersonAvatar(row) : `<span class="btw-av">${esc((row.name || '?')[0])}</span>`}
        <span class="btw-who-k"><b>${esc(actorLabel(row))}</b><small>${esc(lastBy(row.id))}</small></span>
      </button>`).join('');
    return `${stepBar(1)}<div class="bt-body">
      <p class="bt-help">One turn for the whole party, taken by one player. Each bastion still gets its own orders.</p>
      ${draft.overrideNote}
      <div class="btw-who-list">${cards || '<div class="empty empty-compact">No player profiles found.</div>'}</div></div>
      ${foot('<span></span><button type="button" class="bt-next" onclick="Forms.bastionTurnStep(2)">Orders</button>')}`;
  };

  const targetFieldFor = (bastion, facility, chosen) => {
    if (!chosen?.needsTarget) return '';
    const d = draftFor(bastion.id);
    const current = d.orders[facility.id]?.target || '';
    const choices = App.orderTargetChoices ? App.orderTargetChoices(chosen.needsTarget, bastion) : null;
    const set = `Forms.setBastionOrderTarget('${esc(bastion.id)}','${esc(facility.id)}',this.value)`;
    if (!choices || !choices.length) return `<input class="btw-target bt-select" type="text" aria-label="${esc(chosen.needsTarget)}" placeholder="${esc(chosen.needsTarget)}" value="${esc(current)}" oninput="${set}">`;
    const known = choices.some(c => c === current);
    return `<select class="btw-target bt-select" aria-label="${esc(chosen.needsTarget)}" onchange="${set}">
      <option value=""${current ? '' : ' selected'}>${esc(chosen.needsTarget)}…</option>
      ${choices.map(c => `<option value="${esc(c)}"${c === current ? ' selected' : ''}>${esc(c)}</option>`).join('')}
      ${current && !known ? `<option value="${esc(current)}" selected>${esc(current)}</option>` : ''}
    </select>`;
  };
  const facilityBlock = (bastion, facility) => {
    const d = draftFor(bastion.id);
    const chosenId = d.orders[facility.id]?.optionId || '';
    const list = opts(facility);
    const chosen = optFor(facility, chosenId);
    const locked = !chosen && capReached(bastion.id);
    const hire = Utils.int(facility.hirelings);
    const kind = facility.order || 'Order';
    const options = list.map(o => {
      const mech = App.orderMechanicHint ? App.orderMechanicHint(facility.catalogueId, o.id) : '';
      return `<option value="${esc(o.id)}"${o.id === chosenId ? ' selected' : ''}>${esc(o.label)} · ${esc(optDaysLabel(o))}${mech ? ` · ${esc(mech)}` : ''}</option>`;
    }).join('');
    return `<section class="btw-fac bt-fac${chosen ? ' is-chosen' : ''}${locked ? ' is-locked' : ''}">
      <div class="bt-fac-head"><b>${esc(facility.name)}</b><small>${hire ? `${hire} hireling${hire === 1 ? '' : 's'}` : ''}</small></div>
      <div class="bt-chips" role="group" aria-label="${esc(facility.name)}">
        <button type="button" class="${chosen ? 'is-on' : ''}" aria-pressed="${!!chosen}" ${locked || !list.length ? 'disabled' : ''} onclick="Forms.chooseBastionOption('${esc(bastion.id)}','${esc(facility.id)}','${esc(chosenId || list[0]?.id || '')}')">${esc(kind)}</button>
        <button type="button" class="${chosen ? '' : 'is-on'}" aria-pressed="${!chosen}" onclick="Forms.chooseBastionOption('${esc(bastion.id)}','${esc(facility.id)}','')">Maintain</button>
      </div>
      ${locked ? `<small class="bt-locked">No orders left this turn (${orderCap(currentLevel())} a bastion at level ${currentLevel()}).</small>` : ''}
      ${chosen ? `<label class="bt-label">${esc(kind)} what<select class="bt-select" onchange="Forms.chooseBastionOption('${esc(bastion.id)}','${esc(facility.id)}',this.value)">${options}</select></label>
        ${chosen.yields ? `<small class="bt-yields">${esc(chosen.yields)}${optCostLabel(chosen) ? ` · ${esc(optCostLabel(chosen))}` : ''}</small>` : ''}
        ${targetFieldFor(bastion, facility, chosen)}` : ''}
    </section>`;
  };

  const stepTwo = () => {
    const actor = rosterById(draft.actorId);
    const many = bastions().length > 1;
    const rows = bastions().map(bastion => {
      const facilities = turnableFacilities(bastion);
      const cap = orderCap(currentLevel()), used = ordersUsed(bastion.id);
      const basic = (bastion.basicFacilities || []).map(r => String(r.name || '').toLowerCase()).filter(Boolean);
      return `<section class="btw-bastion bt-bastion">
        ${many ? `<h3 class="bt-bastion-name">${esc(bastion.name)}<span class="btw-cap${used >= cap ? ' is-full' : ''}">${used}/${cap} order${cap === 1 ? '' : 's'}</span></h3>` : ''}
        ${facilities.map(f => facilityBlock(bastion, f)).join('') || '<div class="bt-note">No special facilities can take orders at this level, so this bastion maintains.</div>'}
        ${basic.length ? `<div class="bt-note">${esc(basic.join(', ').replace(/, ([^,]*)$/, ' and $1').replace(/^./, c => c.toUpperCase()))} ${basic.length === 1 ? 'is a basic facility. It takes' : 'are basic facilities. They take'} no orders.</div>` : ''}
      </section>`;
    }).join('');
    return `${stepBar(2)}<div class="bt-body">
      <p class="bt-help">${actor ? `${esc(actorLabel(actor))} is taking the turn. ` : ''}Give each special facility an order, or let it maintain.</p>
      ${rows}</div>
      ${foot('<button type="button" class="bt-back" onclick="Forms.bastionTurnStep(1)">Back</button><button type="button" class="bt-next" onclick="Forms.bastionTurnStep(3)">Review</button>')}`;
  };

  const stepThree = () => {
    const events = (App.bastionCore && App.bastionCore.BASTION_EVENTS) || [];
    const actor = rosterById(draft.actorId);
    const blocks = bastions().map(bastion => {
      const d = draftFor(bastion.id);
      const picks = Object.entries(d.orders).map(([facilityId, pick]) => {
        const facility = facilityFor(bastion, facilityId);
        const option = facility && optFor(facility, pick.optionId);
        return facility && option ? { facility, option, pick } : null;
      }).filter(Boolean);
      const maintain = d.maintain || !picks.length;
      const lines = maintain
        ? `<div class="bt-rline"><b>Maintain</b><span>Everyone keeps the place in order. A bastion event is due.</span></div>`
        : picks.map(({ facility, option, pick }) => {
          const days = optDays(facility, option);
          return `<div class="bt-rline"><b>${esc(facility.name)}</b><span>${esc(new RegExp(`^${String(facility.order || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(option.label) || !facility.order ? option.label : `${facility.order} · ${lower(option.label)}`)}${pick.target ? ` (${esc(pick.target)})` : ''}<small>${days ? `Ready on day ${draft.turnDay + days}` : 'Done at once'}${Utils.int(option.cost) ? ` · ${gp(option.cost)}` : ''}</small></span></div>`;
        }).join('');
      const eventPick = maintain ? `<label class="bt-event"><b>Bastion event</b><small>The DM rolls on the events table at the table. Pick what came up, or leave it as no event.</small>
          <select class="bt-select" onchange="Forms.setBastionTurnEvent('${esc(bastion.id)}', this.value)"><option value="">No event</option>${events.map(([lo, hi, label]) => `<option value="${esc(label)}"${d.event === label ? ' selected' : ''}>${esc(label)} (${lo === hi ? lo : `${lo}–${hi}`})</option>`).join('')}</select></label>` : '';
      return `<section class="bt-review"><h3 class="bt-bastion-name">${esc(bastion.name)}</h3><div class="bt-rlines">${lines}</div>${eventPick}</section>`;
    }).join('');
    const longest = Math.max(0, ...bastions().flatMap(bastion => Object.entries(draftFor(bastion.id).orders).map(([fid, pick]) => {
      const f = facilityFor(bastion, fid); const o = f && optFor(f, pick.optionId); return f && o ? optDays(f, o) : 0;
    })));
    return `${stepBar(3)}<div class="bt-body">
      ${blocks}
      <label class="bt-label">Notes for the log<textarea id="bastionTurnNotes" class="bt-select" placeholder="What the party decided, or anything the DM should know">${esc(draft.notes || '')}</textarea></label>
      <p class="bt-help">Finishing writes the orders to ${bastions().length === 1 ? 'the bastion’s' : 'each bastion’s'} log${longest ? ', adds each to the calendar for the day it is ready,' : ''} and sets the next turn for day ${draft.turnDay + scheduleInterval(state)}.${actor ? ` Taken by ${esc(actorLabel(actor))}.` : ''}</p></div>
      ${foot('<button type="button" class="bt-back" onclick="Forms.bastionTurnStep(2)">Back</button><button type="button" class="bt-next" onclick="Actions.saveBastionTurn()">Finish the turn</button>')}`;
  };
  const lower = text => String(text || '').charAt(0).toLowerCase() + String(text || '').slice(1);

  Forms.bastionTurnStep = function(n) {
    const el = document.getElementById('bastionTurnNotes');
    if (el) draft.notes = el.value;
    draft.step = n;
    stage(n === 1 ? stepOne() : n === 2 ? stepTwo() : stepThree());
    document.querySelector('#bastionTurnStage .bt-body')?.scrollTo?.(0, 0);
  };
  Forms.setBastionTurnActor = function(id) { draft.actorId = String(id); Forms.bastionTurnStep(1); };
  Forms.setBastionMaintain = function(bastionId, on) {
    const d = draftFor(bastionId);
    d.maintain = on === true;
    if (d.maintain) { d.orders = {}; d.openFacility = ''; }
    Forms.bastionTurnStep(2);
  };
  Forms.setBastionTurnEvent = function(bastionId, label) { draftFor(bastionId).event = String(label || ''); };
  Forms.toggleBastionFacilityOptions = function(bastionId, facilityId) {
    const d = draftFor(bastionId);
    d.openFacility = d.openFacility === String(facilityId) ? '' : String(facilityId);
    Forms.bastionTurnStep(2);
  };
  Forms.chooseBastionOption = function(bastionId, facilityId, optionId) {
    const d = draftFor(bastionId);
    if (optionId && !d.orders[facilityId] && capReached(bastionId)) {
      return App.toast(`A level ${currentLevel()} bastion can give ${orderCap(currentLevel())} order${orderCap(currentLevel()) === 1 ? '' : 's'} a turn.`);
    }
    if (!optionId) delete d.orders[facilityId];
    else { d.orders[facilityId] = {optionId:String(optionId), target:d.orders[facilityId]?.target || ''}; d.maintain = false; }
    Forms.bastionTurnStep(2);
  };
  Forms.setBastionOrderTarget = function(bastionId, facilityId, value) {
    const d = draftFor(bastionId);
    if (d.orders[facilityId]) d.orders[facilityId].target = String(value || '');
  };

  Forms.bastionTurn = function(focusBastionId = '', override = false) {
    const timing = App.bastionTurnTiming();
    if (!timing.available && !(override && App.isDM())) return App.toast(`Next Bastion Turn is available on Day ${timing.dueDay}.`);
    if (!bastions().length) return App.toast('No Bastions are available.');
    const current = App.currentRosterEntry?.();
    if (!App.isDM() && (!current || current.role === 'dm')) return App.toast('Choose a player profile before taking a Bastion Turn.');
    const useOverride = override && App.isDM() && !timing.available;
    draft = {
      // v46.3: the DM can't take the turn as themselves, so they start on the first player.
      step:1, actorId:String((current && current.role !== 'dm' ? current.id : '') || App.nonDmRoster()[0]?.id || ''),
      override:useOverride, notes:'', bastions:{},
      turnDay: useOverride ? today() : Utils.int(timing.dueDay),
      overrideNote: useOverride
        ? `<div class="rule-note compact-rule bastion-override-note"><b>Early-turn override:</b> the scheduled turn is Day ${timing.dueDay}, but this will be recorded on Day ${today()} and restart the seven-day cycle.</div>`
        : ''
    };
    if (focusBastionId) draftFor(focusBastionId);
    Modal.open(`Bastion turn · day ${draft.turnDay}`, '<div class="btw bt-flow" id="bastionTurnStage"></div>');
    Forms.bastionTurnStep(1);
  };

  Actions.saveBastionTurn = async function() {
    if (!draft) return;
    const notesEl = document.getElementById('bastionTurnNotes');
    if (notesEl) draft.notes = notesEl.value;
    const timing = App.bastionTurnTiming();
    if (!timing.available && !draft.override) return App.toast(`Next Bastion Turn is available on Day ${timing.dueDay}.`);
    const actor = rosterById(draft.actorId);
    const current = App.currentRosterEntry?.();
    if (!actor || actor.role === 'dm') return App.toast('Choose a non-DM player for this Bastion Turn.');
    if (!App.isDM() && String(current?.id || '') !== String(draft.actorId)) return App.toast('Players can only record a Bastion Turn as themselves.');

    const turnDay = draft.turnDay;
    const turn = {id:Utils.uid('bastion-turn'), at:new Date().toISOString(), day:turnDay,
      scheduledDay:Utils.int(timing.dueDay), actorRosterId:actor.id, actorName:actor.name || '',
      actorCharacter:actor.character || '', automatic:false, missed:false, override:!!draft.override,
      notes:String(draft.notes || ''), entries:[]};
    let totalOrders = 0;
    const events = [];

    for (const bastion of bastions()) {
      const d = draftFor(bastion.id);
      // v46.3: a bastion given no orders maintains (the Turn board's Maintain chips).
      if (d.maintain || !Object.keys(d.orders || {}).length) { turn.entries.push({...C.maintainEntry(bastion.id), orderIds:[], ...(d.event ? {event:d.event} : {})}); continue; }
      const orderIds = [];
      // The cap is enforced in the picker; this is the backstop for a draft
      // that somehow arrives over it (an older tab, a level dropped mid-turn).
      const allowed = Object.entries(d.orders).slice(0, orderCap(currentLevel()));
      allowed.forEach(([facilityId, pick]) => {
        const facility = facilityFor(bastion, facilityId);
        const option = facility && optFor(facility, pick.optionId);
        if (!facility || !option) return;
        const days = optDays(facility, option);
        const order = normaliseOrder({
          id:Utils.uid('bastion-order'), bastionId:bastion.id, facilityId:facility.id,
          facilityName:facility.name, order:facility.order, startDay:turnDay,
          durationDays:days, dueDay:turnDay + days, status:'In Progress',
          target:[option.label, pick.target].filter(Boolean).join(' — '), turnId:turn.id
        });
        order.optionId = option.id;
        order.expected = option.yields || '';
        // v41.28: effects used to fire HERE, the moment the order was written
        // down — so four defenders arrived seven days before they could have,
        // and nobody was asked how many they actually wanted. They now apply
        // when the order is resolved (34-order-mechanics.js). The stamp is what
        // tells the resolver an order has NOT already had its effect applied;
        // anything issued before this version lacks it and is left alone rather
        // than being applied twice.
        order.mechanics = App.orderMechanicsVersion || 2;
        bastion.orders.push(order); orderIds.push(order.id); totalOrders++;
        // v41.65: anything that takes days now books its own calendar entry, so
        // the table finds out an order has landed without anyone remembering to
        // check the Bastion. Immediate orders get nothing — there is no future
        // day to mark. Secrecy follows the Bastion: a hidden Bastion must not
        // surface on a player's calendar.
        if (days > 0) {
          const event = {
            id:Utils.uid('bastion-due'), name:`${clean(bastion.name)} · ${clean(facility.name)}`,
            day:order.dueDay, hour:0, completed:false,
            secret:bastion.secret === true, visible:bastion.visible !== false,
            notes:[option.label, pick.target, option.yields].filter(Boolean).join(' — '),
            bastionOrderId:order.id
          };
          order.timeEventId = event.id;
          events.push(event);
        }
      });
      if (orderIds.length) turn.entries.push({bastionId:bastion.id, maintain:false, orderIds});
    }
    if (!turn.entries.length) return App.toast('Choose Maintain or at least one facility order.');

    state.timeEvents = Array.isArray(state.timeEvents) ? state.timeEvents : [];
    events.forEach(event => state.timeEvents.push(event));
    state.bastionTurns.push(turn);
    state.bastionNextTurnDay = turnDay + scheduleInterval(state);
    Modal.close();
    await Actions.commit('Recorded group Bastion Turn', {player:actor.name || actor.character || 'Player', bastions:bastions().length, orders:totalOrders, day:turn.day, calendarEntries:events.length});
    C.setHoldingsPane('bastions');
    const maintained = turn.entries.filter(e => e.maintain);
    App.toast(maintained.length
      ? `Turn recorded for ${actorLabel(actor)} · ${maintained.length} Bastion Event${maintained.length === 1 ? '' : 's'} due.`
      : `Bastion Turn recorded for ${actorLabel(actor)}.`);
    draft = null;
  };

  /* ========================= Construction projects ========================= */
  const PROJECT_KINDS = {
    'basic':        {label:'Add a basic facility',   days:{Cramped:20, Roomy:45, Vast:125}, cost:{Cramped:500, Roomy:1000, Vast:3000}},
    'enlarge-basic':{label:'Enlarge a basic facility', steps:{'Cramped→Roomy':{days:25, cost:500}, 'Roomy→Vast':{days:80, cost:2000}}},
    'enlarge-special':{label:'Enlarge a special facility to Vast', days:0, cost:2000},
    'wall':         {label:'Build defensive wall', perSquare:{days:10, cost:250}},
    'retype-garden':{label:'Change a Garden’s type', days:21, cost:0}
  };
  const projectsOf = bastion => (bastion.projects = Array.isArray(bastion.projects) ? bastion.projects : []);

  Components.bastionProjectsBoard = function(bastion) {
    const rows = projectsOf(bastion).slice().sort((a, b) => Utils.int(a.dueDay) - Utils.int(b.dueDay));
    const open = rows.filter(p => p.status !== 'Complete');
    const body = rows.map(p => {
      const done = p.status === 'Complete';
      const total = Math.max(1, Utils.int(p.dueDay) - Utils.int(p.startDay));
      const pct = done ? 100 : Math.max(0, Math.min(100, Math.round(((today() - Utils.int(p.startDay)) / total) * 100)));
      return `<div class="bproj${done ? ' is-done' : ''}">
        <div class="bproj-k"><b>${esc(p.label)}</b>
          <small>${done ? `Completed Day ${p.completedDay || p.dueDay}` : `Day ${p.startDay} → ${p.dueDay}`}${p.costGp ? ` · ${gp(p.costGp)}` : ''}</small>
          ${done ? '' : `<span class="bproj-bar"><i style="width:${pct}%"></i></span>`}</div>
        ${done ? '<span class="chip ok">Done</span>'
               : App.isDM() ? `<button class="button mini" onclick="Actions.completeBastionProject('${esc(bastion.id)}','${esc(p.id)}')">Complete now</button>`
               : `<span class="chip">${Math.max(0, Utils.int(p.dueDay) - today())}d left</span>`}
      </div>`;
    }).join('');
    return `<details class="compact-board bastion-board" ${Board.attr(`bastion-projects-${bastion.id}`, false)}>
      <summary><span>Construction</span><span class="chip">${open.length}</span></summary>
      <div class="board-body"><div class="bproj-list">${body || '<div class="empty empty-compact">No building work under way.</div>'}</div>
      ${App.isDM() ? `<div class="list-actions"><button class="button small" onclick="Forms.bastionProject('${esc(bastion.id)}')">Start a project</button></div>` : ''}
      </div></details>`;
  };

  Forms.bastionProject = function(bastionId, presetKind = '', refId = '') {
    if (!App.isDM()) return App.toast('Only the DM or Dev can start construction.');
    const bastion = bastionFor(bastionId);
    if (!bastion) return;
    const kind = presetKind || 'basic';
    const kindOptions = Object.entries(PROJECT_KINDS).map(([id, def]) =>
      `<option value="${id}" ${id === kind ? 'selected' : ''}>${esc(def.label)}</option>`).join('');
    Modal.open('Start a Bastion project', `<div class="form-grid">
      <div class="rule-note compact-rule">Special facilities are granted by level and cost nothing to build. These are the timed projects the rules do define — they land on the campaign calendar and complete on their due day.</div>
      <div><label>Project</label><select id="bprojKind" onchange="Forms.updateBastionProjectFields()">${kindOptions}</select></div>
      <div id="bprojBasicRow"><label>Facility</label><select id="bprojBasic">${BASIC_FACILITIES.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select></div>
      <div id="bprojSpaceRow"><label>Space</label><select id="bprojSpace" onchange="Forms.updateBastionProjectFields()">
        <option value="Cramped">Cramped — 500 GP, 20 days</option>
        <option value="Roomy" selected>Roomy — 1,000 GP, 45 days</option>
        <option value="Vast">Vast — 3,000 GP, 125 days</option></select></div>
      <div id="bprojStepRow" hidden><label>Enlargement</label><select id="bprojStep" onchange="Forms.updateBastionProjectFields()">
        <option value="Cramped→Roomy">Cramped → Roomy — 500 GP, 25 days</option>
        <option value="Roomy→Vast">Roomy → Vast — 2,000 GP, 80 days</option></select></div>
      <div id="bprojSquaresRow" hidden><label>Wall squares (5 ft each)</label>
        <input id="bprojSquares" type="number" min="1" value="4" oninput="Forms.updateBastionProjectFields()">
        <div class="field-help">250 GP and 10 days per square. A Masons’ Guild cuts it to 1 day per square.</div></div>
      <label class="check-row" id="bprojMasonRow" hidden><input id="bprojMason" type="checkbox" onchange="Forms.updateBastionProjectFields()"><span>Built by a Masons’ Guild (1 day per square, free)</span></label>
      <div class="bproj-quote" id="bprojQuote"></div>
      <label class="check-row"><input id="bprojInstant" type="checkbox"><span>Complete immediately (DM/Dev)</span></label>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveBastionProject('${esc(bastionId)}','${esc(refId)}')">Start project</button>
      <button class="button secondary" onclick="App.openHolding('${esc(bastionId)}')">Cancel</button>
    </div>`);
    Forms.updateBastionProjectFields();
  };

  const quoteProject = () => {
    const kind = document.getElementById('bprojKind')?.value || 'basic';
    if (kind === 'basic') {
      const space = document.getElementById('bprojSpace')?.value || 'Roomy';
      return {days:PROJECT_KINDS.basic.days[space], cost:PROJECT_KINDS.basic.cost[space],
        label:`Build ${document.getElementById('bprojBasic')?.value || 'facility'} (${space})`};
    }
    if (kind === 'enlarge-basic') {
      const step = document.getElementById('bprojStep')?.value || 'Cramped→Roomy';
      const def = PROJECT_KINDS['enlarge-basic'].steps[step];
      return {days:def.days, cost:def.cost, label:`Enlarge ${step}`};
    }
    if (kind === 'enlarge-special') return {days:0, cost:2000, label:'Enlarge special facility to Vast'};
    if (kind === 'wall') {
      const squares = Math.max(1, Utils.int(document.getElementById('bprojSquares')?.value || 1));
      const mason = document.getElementById('bprojMason')?.checked;
      return {days:squares * (mason ? 1 : 10), cost:mason ? 0 : squares * 250,
        label:`${squares} square${squares === 1 ? '' : 's'} of defensive wall`, squares};
    }
    return {days:21, cost:0, label:'Change Garden type'};
  };

  Forms.updateBastionProjectFields = function() {
    const kind = document.getElementById('bprojKind')?.value || 'basic';
    const show = (id, on) => { const el = document.getElementById(id); if (el) el.hidden = !on; };
    show('bprojBasicRow', kind === 'basic');
    show('bprojSpaceRow', kind === 'basic');
    show('bprojStepRow', kind === 'enlarge-basic');
    show('bprojSquaresRow', kind === 'wall');
    show('bprojMasonRow', kind === 'wall');
    const q = quoteProject();
    const el = document.getElementById('bprojQuote');
    if (el) el.innerHTML = `<b>${q.days === 0 ? 'Immediate' : `${q.days} days`}</b>
      <span>${q.cost ? gp(q.cost) : 'No cost'}${q.days ? ` · finishes Day ${today() + q.days}` : ''}</span>`;
  };

  Actions.saveBastionProject = async function(bastionId, refId = '') {
    if (!App.isDM()) return;
    const bastion = bastionFor(bastionId);
    if (!bastion) return;
    const kind = document.getElementById('bprojKind')?.value || 'basic';
    const q = quoteProject();
    const instant = document.getElementById('bprojInstant')?.checked || q.days === 0;
    const start = today();
    const project = {
      id:Utils.uid('bastion-project'), kind, label:q.label, refId:String(refId || ''),
      startDay:start, dueDay:start + q.days, costGp:q.cost, squares:q.squares || 0,
      basicName:document.getElementById('bprojBasic')?.value || '',
      space:document.getElementById('bprojSpace')?.value || '',
      status:instant ? 'Complete' : 'Building', completedDay:instant ? start : ''
    };
    projectsOf(bastion).push(project);
    if (instant) applyProject(bastion, project);
    else linkProjectEvent(bastion, project);
    Modal.close();
    await Actions.commit(instant ? 'Completed Bastion project' : 'Started Bastion project', {bastion:bastion.name, project:project.label, days:q.days, cost:q.cost});
    App.openHolding(bastion.id);
  };

  // Projects appear on the Calendar screen through the app's existing timeEvents.
  const linkProjectEvent = (bastion, project) => {
    state.timeEvents = Array.isArray(state.timeEvents) ? state.timeEvents : [];
    const event = {id:Utils.uid('event'), name:`${bastion.name}: ${project.label}`, day:project.dueDay,
      hour:0, completed:false, secret:false, visible:true,
      notes:`Bastion construction finishes. Started Day ${project.startDay}${project.costGp ? `, cost ${gp(project.costGp)}` : ''}.`,
      bastionProjectId:project.id};
    state.timeEvents.push(event);
    project.timeEventId = event.id;
  };

  const applyProject = (bastion, project) => {
    if (project.kind === 'basic') {
      bastion.basicFacilities = Array.isArray(bastion.basicFacilities) ? bastion.basicFacilities : [];
      bastion.basicFacilities.push({id:Utils.uid('basic-facility'), name:project.basicName || 'Bedroom',
        space:project.space || 'Roomy', status:'Active', notes:''});
    }
    if (project.kind === 'wall') bastion.defensiveWalls = Math.max(0, Utils.int(bastion.defensiveWalls)) + Utils.int(project.squares);
    if (project.kind === 'enlarge-special' && project.refId) {
      const facility = (bastion.specialFacilities || []).find(f => String(f.id) === String(project.refId));
      if (facility) facility.space = 'Vast';
    }
    project.status = 'Complete';
    project.completedDay = project.completedDay || today();
  };

  Actions.completeBastionProject = async function(bastionId, projectId) {
    if (!App.isDM()) return;
    const bastion = bastionFor(bastionId);
    const project = projectsOf(bastion || {}).find(p => String(p.id) === String(projectId));
    if (!bastion || !project) return;
    applyProject(bastion, project);
    if (project.timeEventId) {
      const ev = (state.timeEvents || []).find(e => String(e.id) === String(project.timeEventId));
      if (ev) { ev.completed = true; ev.completedDay = today(); }
    }
    await Actions.commit('Completed Bastion project', {bastion:bastion.name, project:project.label});
    App.openHolding(bastion.id);
  };

  // Projects whose due day has arrived complete themselves when time advances.
  const originalSchedule = App.processBastionSchedule;
  App.processBastionSchedule = function(oldDay, newDay, options = {}) {
    const created = originalSchedule.call(App, oldDay, newDay, options);
    const target = options.target || state;
    const now = Math.max(1, Utils.int(newDay || target?.campaign?.currentDay || 1));
    (target.fleet || []).filter(C.isBastion).forEach(bastion => {
      (Array.isArray(bastion.projects) ? bastion.projects : []).forEach(project => {
        if (project.status !== 'Complete' && Utils.int(project.dueDay) <= now) applyProject(bastion, project);
      });
    });
    return created;
  };

  /* ================= Wire the new boards into the Bastion sheet ================= */
  const originalDetailCard = Components.bastionDetailCard.bind(Components);
  Components.bastionDetailCard = function(bastion) {
    const html = originalDetailCard(bastion);
    const anchor = '<div class="ship-detail-actions holding-detail-actions">';
    const board = Components.bastionProjectsBoard(bastion);
    return html.includes(anchor) ? html.replace(anchor, board + anchor) : html + board;
  };
})();

/* ===================================================================
   24-bastion-ux.js, part 3 — Holdings header and the Bastion form.

   Fixes three things reported from the running app:
     * "Holdings"/"Bastions" headings sat at 1.32:1 on the dark deck, because
       02-shell.css only ever gave a light colour to h2 and this screen uses h3.
     * A Bastion could be added but not removed — Delete lived only on the
       detail sheet, never on the Edit dialog people actually reach for.
     * The geographic marker list ignored the location, so every marker in the
       campaign was offered in one flat list regardless of where the Bastion is.
   =================================================================== */
(() => {
  const C = App.bastionCore;
  if (!C) return;
  const { esc, clean, visible, currentLevel, facilityCap, orderCap, bastions, ships,
          bastionFor, isBastion } = C;

  const geoMaps = () => (state.maps || [])
    .filter(map => map.chartType === 'world' || map.chartType === 'place');

  /* ---------------- Holdings screen ---------------- */
  Render.holdings = function() {
    // v41.5: Fleet and Bastions are separate campaign features sharing one
    // screen and one state.fleet array, so each is filtered out by pane rather
    // than by hiding the screen. Holdings itself is only reachable when at
    // least one of them is on (see 25-features.js).
    const showFleet = App.featureEnabled('fleet');
    const showBastions = App.featureEnabled('bastions');
    let pane = C.getHoldingsPane();
    if (!showFleet && pane === 'fleet') { pane = 'bastions'; C.setHoldingsPane(pane); }
    if (!showBastions && pane === 'bastions') { pane = 'fleet'; C.setHoldingsPane(pane); }
    const fleet = ships(), rows = bastions();
    const level = currentLevel(), cap = facilityCap(level);
    const tab = (key, label, count) => {
      if ((key === 'fleet' && !showFleet) || (key === 'bastions' && !showBastions)) return '';
      return `<button type="button" class="fchip${pane === key ? ' active' : ''}"
      onclick="App.switchHoldingsPane('${key}')">${label} <span class="fcount">${count}</span></button>`;
    };

    const body = pane === 'fleet'
      ? `<section class="holding-section">
           <div class="section-title"><h3>Fleet</h3><span class="hint">${fleet.length} tracked vessel${fleet.length === 1 ? '' : 's'}</span></div>
           <div class="holding-grid">${fleet.map(row => Components.holdingCard(row)).join('') || '<div class="empty">No fleet ships yet.</div>'}</div>
         </section>`
      : `<section class="holding-section">
           <div class="section-title"><h3>Bastions</h3><span class="hint">Shared party holdings</span></div>
           <div class="bastion-level-banner"><div><span>Shared Bastion Level</span><b>Level ${level}</b>
             <small>${cap} special facilities per Bastion</small></div>
             <div class="bastion-level-actions">
               <button class="button small secondary" onclick="App.openFacilityReference()">Facility Reference</button>
               ${App.isDM() ? `<button class="button small" onclick="Forms.bastionLevel()">Change Level</button>` : ''}
             </div></div>
           ${Components.bastionScheduleBanner()}
           <div class="holding-grid bastion-grid">${rows.map(row => Components.bastionCard(row)).join('') || '<div class="empty">No Bastions yet.</div>'}</div>
         </section>`;

    document.getElementById('screen-holdings').innerHTML = `
      <header class="hold-hero">
        <div class="hold-hero-top">
          <div class="hold-hero-k">
            <span class="hold-eyebrow">Party assets</span>
            <h2>Bastions</h2>
          </div>
          ${pane === 'fleet'
            ? `<button class="button small primary" onclick="Forms.fleet('','Ship')">Add Ship</button>`
            : App.isDM() ? `<button class="button small primary" onclick="Forms.bastion()">Add Bastion</button>` : ''}
        </div>
        <p class="hold-hero-sub">The Bastions the party holds on the map.</p>
        <div class="hold-stats">
          <div><b>${rows.length}</b><span>Bastions</span></div>
          <div><b>${level}</b><span>Bastion level</span></div>
          <div><b>${orderCap(level)}</b><span>Orders per turn</span></div>
        </div>
      </header>
      <div class="status-chips holdings-tabs" role="tablist" aria-label="Holdings sections">
        ${tab('bastions','Bastions',rows.length)}${tab('fleet','Fleet',fleet.length)}
      </div>
      ${body}`;
    requestAnimationFrame(() => App.pruneNotesToggles());
  };

  /* ---------------- Location drives the marker list ---------------- */
  // The place a Bastion sits at should decide which markers are worth offering.
  // Markers whose own label, or whose chart, matches the chosen place are
  // grouped first; everything else stays reachable but out of the way.
  const markerOptions = (placeName, selectedValue) => {
    const key = Utils.locationKey(clean(placeName) || '');
    const near = [], rest = [];
    geoMaps().filter(visible).forEach(map => (map.pins || []).forEach(pin => {
      if (Utils.canViewMapPin && !Utils.canViewMapPin(map, pin)) return;
      const value = `${map.id}::${pin.id}`;
      const row = {value, label:`${pin.label || 'Unnamed marker'} — ${map.name}`,
        exact: key && Utils.locationKey(pin.label) === key};
      const related = key && (row.exact || Utils.locationKey(map.name) === key);
      (related ? near : rest).push(row);
    }));
    const opt = row => `<option value="${esc(row.value)}" ${selectedValue === row.value ? 'selected' : ''}>${esc(row.label)}</option>`;
    return {
      html: (near.length ? `<optgroup label="At ${esc(clean(placeName))}">${near.map(opt).join('')}</optgroup>` : '')
          + (rest.length ? `<optgroup label="${near.length ? 'Everywhere else' : 'All markers'}">${rest.map(opt).join('')}</optgroup>` : ''),
      near, exact: near.filter(r => r.exact)
    };
  };

  const currentPlaceName = () => {
    const id = document.getElementById('bastionLocationId')?.value || '';
    if (id) {
      const loc = (state.locations || []).find(row => String(row.id) === String(id));
      if (loc) return loc.name;
    }
    return document.getElementById('bastionLocation')?.value
        || document.getElementById('bastionName')?.value || '';
  };

  Forms.syncBastionGeoMarker = function(keepChoice = false) {
    const select = document.getElementById('bastionGeo');
    if (!select) return;
    const place = currentPlaceName();
    const previous = keepChoice ? select.value : '';
    const {html, exact, near} = markerOptions(place, previous);
    const autoLabel = exact.length === 1
      ? `Match automatically — ${exact[0].label.split(' — ')[0]}`
      : 'Match automatically by name';
    select.innerHTML = `<option value="auto">${esc(autoLabel)}</option><option value="none">No map link</option>${html}`;
    const has = value => Array.from(select.options || []).some(o => o.value === value);
    if (previous && has(previous)) select.value = previous;
    else select.value = 'auto';
    const help = document.getElementById('bastionGeoHelp');
    if (help) {
      help.textContent = !clean(place)
        ? 'Set a location or Place record first and matching markers will be offered here.'
        : exact.length === 1
          ? `“${clean(place)}” matches one marker exactly, so it will link on its own unless you pick another.`
          : near.length
            ? `${near.length} marker${near.length === 1 ? '' : 's'} at ${clean(place)} are listed first.`
            : `No marker matches “${clean(place)}” yet — pick one manually or leave it unlinked.`;
    }
  };

  /* ---------------- Modern Edit Bastion ---------------- */
  Forms.bastion = function(id = '') {
    // v41.23: this module redefines Forms.bastion, so the matching change in
    // 23-bastions.js is dead code without this one — any player can edit an
    // existing Bastion, but creating one is still a DM act, as is deleting.
    if (!id && !App.isDM()) return App.toast('Only the DM or Dev can add a Bastion.');
    const row = id ? bastionFor(id) : null;
    const b = row || {name:'', status:'Active', location:'', crew:0, defenders:0, defensiveWalls:0,
      features:'', notes:'', linkedLocationId:'', linkedMapId:'', linkedPinId:'', referenceDisabled:false};
    const places = (state.locations || []).filter(visible).slice()
      .sort((a, c) => clean(a.name).localeCompare(clean(c.name), undefined, {sensitivity:'base'}))
      .map(loc => `<option value="${esc(loc.id)}" ${String(loc.id) === String(b.linkedLocationId) ? 'selected' : ''}>${esc(loc.name)}</option>`).join('');
    const statuses = ['Active','Owned Island','Under construction','Contested','Abandoned','Lost'];
    const statusOptions = statuses.map(s => `<option value="${esc(s)}" ${clean(b.status) === s ? 'selected' : ''}>${esc(s)}</option>`).join('')
      + (clean(b.status) && !statuses.includes(clean(b.status)) ? `<option value="${esc(b.status)}" selected>${esc(b.status)}</option>` : '');

    Modal.open(id ? 'Edit Bastion' : 'Add Bastion', `<div class="mform">
      <section class="mform-sect"><h4>Identity</h4><div class="mform-grid">
        <div class="span-2"><label for="bastionName">Name</label>
          <input id="bastionName" value="${esc(b.name)}" autocomplete="off" placeholder="e.g. Tidewater Rock"
            oninput="Forms.syncBastionGeoMarker(true)"></div>
        <div><label for="bastionStatus">Status</label><select id="bastionStatus">${statusOptions}</select></div>
        <div><label for="bastionLocation">Location</label>
          <input id="bastionLocation" data-free-suggest="locations" autocomplete="off" value="${esc(b.location)}"
            placeholder="Where it sits" oninput="Forms.syncBastionGeoMarker(true)"></div>
      </div></section>

      <section class="mform-sect"><h4>Garrison</h4><div class="mform-grid">
        <div><label for="bastionCrew">Stationed crew</label><input id="bastionCrew" type="number" min="0" inputmode="numeric" value="${Utils.int(b.crew)}"></div>
        <div><label for="bastionDefenders">Bastion Defenders</label><input id="bastionDefenders" type="number" min="0" inputmode="numeric" value="${Utils.int(b.defenders)}"></div>
        <div><label for="bastionWalls">Defensive wall squares</label><input id="bastionWalls" type="number" min="0" inputmode="numeric" value="${Utils.int(b.defensiveWalls)}"></div>
        <label class="check-row"><input id="bastionWallsEnclose" type="checkbox" ${b.wallsEnclose ? 'checked' : ''}>
          <span>Walls fully enclose the Bastion — removes two dice from attack losses</span></label>
      </div></section>

      <section class="mform-sect"><h4>On the map</h4><div class="mform-grid">
        <div class="span-2"><label for="bastionLocationId">Place record</label>
          <select id="bastionLocationId" onchange="Forms.syncBastionGeoMarker()"><option value="">Match by name</option>${places}</select></div>
        <div class="span-2"><label for="bastionGeo">Geographic marker</label>
          <select id="bastionGeo"></select>
          <div class="field-help" id="bastionGeoHelp"></div></div>
      </div></section>

      <section class="mform-sect"><h4>Detail</h4><div class="mform-grid">
        <div class="span-2"><label for="bastionFeatures">Defences, hirelings and notable features</label>
          <textarea id="bastionFeatures" placeholder="Anything the party should remember about the place">${esc(b.features)}</textarea></div>
        <div class="span-2"><label for="bastionNotes">Notes</label>
          <textarea id="bastionNotes" placeholder="How you came by it, who lives there, what it owes you">${esc(b.notes)}</textarea></div>
      </div></section>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveBastion('${esc(id)}')">Save Bastion</button>
      ${id ? `<button class="button secondary" onclick="Forms.manageBastionFacilities('${esc(id)}')">Special Facilities</button>
              ${App.isDM() ? `<button class="button danger" onclick="Actions.deleteBastion('${esc(id)}')">Delete</button>` : ''}` : ''}
    </div>`);

    // Seed the marker list from whatever the record already had.
    const select = document.getElementById('bastionGeo');
    if (select) {
      const saved = b.referenceDisabled ? 'none'
        : (b.linkedMapId && b.linkedPinId) ? `${b.linkedMapId}::${b.linkedPinId}` : 'auto';
      Forms.syncBastionGeoMarker();
      if (Array.from(select.options || []).some(o => o.value === saved)) select.value = saved;
    }
  };
})();

/* ===================================================================
   24-bastion-ux.js, part 4 — type-to-confirm deletion, and mounting
   unequipped ship weapons at a Bastion.
   =================================================================== */
(() => {
  const C = App.bastionCore;
  if (!C) return;
  const { esc, clean, bastions, bastionFor, isBastion } = C;

  /* ============ Type-to-confirm deletion ============ */
  // Deleting a Bastion takes its turn history and orders with it, and deleting a
  // ship is just as final. Typing the name is deliberately slower than a second
  // button: it makes you read which record you are about to destroy. The match
  // ignores case and surrounding whitespace so it is a confirmation, not a test.
  let pendingDelete = null;

  const namesMatch = (a, b) =>
    clean(a).toLocaleLowerCase() === clean(b).toLocaleLowerCase();

  App.confirmDeleteByName = function({title, name, kind, warning, onConfirm}) {
    pendingDelete = {name:String(name || ''), onConfirm};
    Modal.open(title || `Delete ${kind || 'record'}`, `<div class="form-grid">
      <div class="cdel-warn">
        <b>This cannot be undone from here.</b>
        <span>${warning || ''}</span>
      </div>
      <div>
        <label for="cdelInput">Type <b class="cdel-name">${esc(name)}</b> to confirm</label>
        <input id="cdelInput" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
          placeholder="Type the name to enable Delete" oninput="App.checkDeleteName()"
          onkeydown="if(event.key==='Enter'){event.preventDefault();App.runConfirmedDelete();}">
        <div class="field-help" id="cdelHelp">Capitals do not matter.</div>
      </div>
    </div><div class="form-actions">
      <button class="button danger" id="cdelGo" disabled onclick="App.runConfirmedDelete()">Delete ${esc(kind || '')}</button>
      <button class="button secondary" onclick="Modal.close()">Cancel</button>
    </div>`);
    setTimeout(() => document.getElementById('cdelInput')?.focus(), 60);
  };

  App.checkDeleteName = function() {
    const input = document.getElementById('cdelInput');
    const go = document.getElementById('cdelGo');
    const help = document.getElementById('cdelHelp');
    if (!input || !go || !pendingDelete) return;
    const typed = input.value;
    const ok = namesMatch(typed, pendingDelete.name);
    go.disabled = !ok;
    input.classList.toggle('is-ok', ok);
    help.textContent = ok ? 'Name matches — this is now permanent.'
      : clean(typed) ? 'That is not the name yet. Capitals do not matter.'
      : 'Capitals do not matter.';
  };

  App.runConfirmedDelete = async function() {
    const input = document.getElementById('cdelInput');
    if (!pendingDelete || !input || !namesMatch(input.value, pendingDelete.name)) return;
    const run = pendingDelete.onConfirm;
    pendingDelete = null;
    await run();
  };

  // Bastion
  Actions.deleteBastion = function(id) {
    // v41.66: this used to return in silence, and the Edit Bastion form showed
    // its Delete button to everyone — so a player tapped Delete and nothing at
    // all happened, with no way to tell a refusal from a broken button. The
    // button is now DM-only, and a refusal says so.
    if (!App.isDM()) return App.toast('Only the DM can delete a Bastion.');
    const row = bastionFor(id);
    if (!row) return App.toast('That Bastion no longer exists.');
    const chart = C.chartForBastion(row);
    App.confirmDeleteByName({
      title:'Delete Bastion', kind:'Bastion', name:row.name,
      warning:`Its Bastion Turn history, active orders, construction projects and facilities go with it.${chart ? ' The linked Bastion chart is kept as an unlinked chart.' : ''}`,
      onConfirm:() => Actions.confirmDeleteBastion(id)
    });
  };

  // Fleet ship
  if (typeof Actions.deleteFleet === 'function') {
    const originalDeleteFleet = Actions.deleteFleet.bind(Actions);
    Actions.deleteFleet = function(id) {
      const row = (state.fleet || []).find(x => String(x.id) === String(id));
      if (!row) return;
      if (isBastion(row)) return Actions.deleteBastion(id);
      App.confirmDeleteByName({
        title:'Delete Fleet Ship', kind:'Ship', name:row.name,
        warning:'The vessel and its recorded crew and notes are removed from the fleet.',
        onConfirm:() => originalDeleteFleet(id)
      });
    };
  }

  // Codex ship
  if (typeof Actions.deleteShip === 'function') {
    const originalDeleteShip = Actions.deleteShip.bind(Actions);
    Actions.deleteShip = function(id) {
      const row = (state.ships || []).find(x => String(x.id) === String(id));
      if (!row) return originalDeleteShip(id);
      App.confirmDeleteByName({
        title:'Delete Ship', kind:'Ship', name:row.name,
        warning:'The ship record, its crew list and any notes are removed from the Codex.',
        onConfirm:() => originalDeleteShip(id)
      });
    };
  }

  /* ============ Bastion armaments ============ */
  // Weapons sitting unequipped in the ship's hold can be mounted at a Bastion.
  // Mounting takes one out of the shared pool and unmounting puts it back, so
  // the Loadout count and the Bastion emplacements never double-count a weapon.
  const emplacements = bastion => (bastion.emplacements = Array.isArray(bastion.emplacements) ? bastion.emplacements : []);
  const weapon = id => Utils.getWeapon(id);
  const stock = () => (state.weaponInventory || []).filter(i => Utils.int(i.qty) > 0);

  App.bastionWeaponCrew = bastion => emplacements(bastion)
    .filter(e => e.manned).reduce((sum, e) => sum + Utils.int(weapon(e.weaponId).crew), 0);

  const returnToStock = weaponId => {
    state.weaponInventory = Array.isArray(state.weaponInventory) ? state.weaponInventory : [];
    const row = state.weaponInventory.find(i => String(i.weaponId) === String(weaponId));
    if (row) row.qty = Utils.int(row.qty) + 1;
    else state.weaponInventory.push({id:Utils.uid('owned-weapon'), weaponId:String(weaponId), qty:1, notes:''});
  };
  const takeFromStock = weaponId => {
    const row = (state.weaponInventory || []).find(i => String(i.weaponId) === String(weaponId) && Utils.int(i.qty) > 0);
    if (!row) return false;
    row.qty = Utils.int(row.qty) - 1;
    return true;
  };

  Components.bastionArmamentsBoard = function(bastion) {
    const rows = emplacements(bastion);
    const crew = App.bastionWeaponCrew(bastion);
    const stationed = Utils.int(bastion.crew);
    const short = crew > stationed;
    const body = rows.map(e => {
      const w = weapon(e.weaponId);
      return `<div class="barm${e.manned ? '' : ' is-idle'}">
        <div class="barm-k">
          <b>${esc(w.name)}</b>
          <small>${esc(w.damage || '—')} · ${esc(w.range || '—')} · crew ${Utils.int(w.crew)}${e.label ? ` · ${esc(e.label)}` : ''}</small>
          ${e.notes ? `<small>${esc(e.notes)}</small>` : ''}
        </div>
        <span class="chip ${e.manned ? 'ok' : ''}">${e.manned ? 'Manned' : 'Unmanned'}</span>
        <button class="button mini" onclick="Forms.bastionArmament('${esc(bastion.id)}','${esc(e.id)}')">Edit</button>
      </div>`;
    }).join('');
    // v41.13: a Bastion with weapons on it opens the board by default, so the
    // mounted weapons are visible without hunting for a collapsed section.
    return `<details class="compact-board bastion-board" ${Board.attr(`bastion-arms-${bastion.id}`, rows.length > 0)}>
      <summary><span>Armaments</span><span class="chip">${rows.length}</span></summary>
      <div class="board-body">
        <div class="barm-list">${body || '<div class="empty empty-compact">Nothing mounted here yet.</div>'}</div>
        ${rows.length ? `<div class="barm-crew${short ? ' is-short' : ''}">
          <span>Crew to fire everything manned</span><b>${crew} of ${stationed} stationed</b>
          ${short ? '<em>Not enough stationed crew to work every mounted weapon.</em>' : ''}</div>` : ''}
        ${App.isDM() ? `<div class="list-actions"><button class="button small" onclick="Forms.bastionArmament('${esc(bastion.id)}')">Mount a weapon</button></div>` : ''}
      </div></details>`;
  };

  // v41.13: preselectWeaponId lets Ship Loadout carry the weapon that was
  // tapped into the dialog, so the dropdown opens on it rather than on
  // whatever happens to sit first in stores.
  Forms.bastionArmament = function(bastionId, emplacementId = '', preselectWeaponId = '') {
    // v41.25: mounting and unmounting is inventory movement between the ship's
    // stores and a Bastion, and it is reversible — so it follows the same rule
    // as editing a Bastion rather than the DM-only deletion rule.
    const bastion = bastionFor(bastionId);
    if (!bastion) return;
    const existing = emplacementId ? emplacements(bastion).find(e => String(e.id) === String(emplacementId)) : null;
    const available = stock();
    if (!existing && !available.length) {
      return App.toast('No unequipped weapons in stores. Add one from Ship Loadout first.');
    }
    const options = existing
      ? `<option value="${esc(existing.weaponId)}" selected>${esc(weapon(existing.weaponId).name)}</option>`
      : available.map(i => {
          const w = weapon(i.weaponId);
          const picked = preselectWeaponId && String(i.weaponId) === String(preselectWeaponId) ? ' selected' : '';
          return `<option value="${esc(i.weaponId)}"${picked}>${esc(w.name)} — ${Utils.int(i.qty)} in stores · crew ${Utils.int(w.crew)}</option>`;
        }).join('');
    // v41.25: mounting five identical ballistas used to mean opening this
    // dialog five times. The quantity is capped by what is actually in stores
    // for the selected weapon, and the cap follows the dropdown.
    const inStock = id => Utils.int((available.find(i => String(i.weaponId) === String(id)) || {}).qty);
    const qtyHelp = id => {
      const n = inStock(id);
      return n > 1 ? `${n} in stores — mount up to all ${n} at once.` : `${n} in stores.`;
    };
    const firstPick = existing ? existing.weaponId
      : (preselectWeaponId && available.some(i => String(i.weaponId) === String(preselectWeaponId))
          ? preselectWeaponId : (available[0] || {}).weaponId);
    App.syncBastionArmamentQty = function() {
      const sel = document.getElementById('barmWeapon');
      const qty = document.getElementById('barmQty');
      const help = document.getElementById('barmQtyHelp');
      if (!sel || !qty) return;
      const max = Math.max(1, inStock(sel.value));
      qty.max = String(max);
      if (Utils.int(qty.value) > max) qty.value = String(max);
      if (help) help.textContent = qtyHelp(sel.value);
    };

    Modal.open(existing ? 'Edit Emplacement' : 'Mount a Weapon', `<div class="mform">
      <section class="mform-sect"><h4>${esc(bastion.name)}</h4><div class="mform-grid">
        <div class="span-2"><label for="barmWeapon">Weapon</label>
          <select id="barmWeapon" ${existing ? 'disabled' : ''} onchange="App.syncBastionArmamentQty()">${options}</select>
          <div class="field-help">${existing
            ? 'Unmount to return this weapon to the ship’s stores.'
            : 'Drawn from the unequipped weapons in Ship Loadout. Mounting takes one out of stores.'}</div></div>
        ${existing ? '' : `<div><label for="barmQty">How many</label>
          <input id="barmQty" type="number" min="1" step="1" value="1">
          <div class="field-help" id="barmQtyHelp">${qtyHelp(firstPick)}</div></div>`}
        <div><label for="barmLabel">Position</label>
          <input id="barmLabel" value="${esc(existing?.label || '')}" placeholder="e.g. Sea wall, north tower" autocomplete="off">
          ${existing ? '' : '<div class="field-help">With more than one, each gets this name plus a number.</div>'}</div>
        <label class="check-row"><input id="barmManned" type="checkbox" ${!existing || existing.manned ? 'checked' : ''}>
          <span>Manned — counts toward the crew needed to fire</span></label>
        <div class="span-2"><label for="barmNotes">Notes</label>
          <textarea id="barmNotes" placeholder="Arc of fire, ammunition, who works it">${esc(existing?.notes || '')}</textarea></div>
      </div></section>
    </div><div class="form-actions">
      <button class="button primary" onclick="Actions.saveBastionArmament('${esc(bastionId)}','${esc(emplacementId)}')">${existing ? 'Save' : 'Mount weapon'}</button>
      ${existing ? `<button class="button danger" onclick="Actions.unmountBastionArmament('${esc(bastionId)}','${esc(emplacementId)}')">Unmount</button>` : ''}
    </div>`);
    if (!existing) App.syncBastionArmamentQty();
  };

  Actions.saveBastionArmament = async function(bastionId, emplacementId = '') {
    const bastion = bastionFor(bastionId);
    if (!bastion) return;
    const list = emplacements(bastion);
    const existing = emplacementId ? list.find(e => String(e.id) === String(emplacementId)) : null;
    const weaponId = existing ? existing.weaponId : String(document.getElementById('barmWeapon')?.value || '');
    if (!weaponId) return App.toast('Choose a weapon to mount.');
    const label = clean(document.getElementById('barmLabel')?.value);
    const manned = document.getElementById('barmManned')?.checked !== false;
    const notes = String(document.getElementById('barmNotes')?.value || '');

    if (existing) {
      existing.label = label;
      existing.manned = manned;
      existing.notes = notes;
      Modal.close();
      await Actions.commit('Edited Bastion emplacement', {bastion:bastion.name, weapon:weapon(weaponId).name});
      return App.openHolding(bastion.id);
    }

    // Take one at a time so the shared ship inventory stays the single source
    // of truth — if stores run out mid-way we mount what we actually got
    // rather than inventing weapons.
    const wanted = Math.max(1, Utils.int(document.getElementById('barmQty')?.value) || 1);
    let mounted = 0;
    for (let i = 0; i < wanted; i++) {
      if (!takeFromStock(weaponId)) break;
      list.push({
        id: Utils.uid('bastion-arm'),
        weaponId,
        // A shared position name is meaningless repeated verbatim, so number
        // them. A single mount keeps the name exactly as typed.
        label: label && wanted > 1 ? `${label} ${mounted + 1}` : label,
        manned,
        notes
      });
      mounted++;
    }
    if (!mounted) return App.toast('That weapon is no longer in stores.');
    Modal.close();
    await Actions.commit(mounted > 1 ? `Mounted ${mounted} weapons at Bastion` : 'Mounted weapon at Bastion',
      {bastion:bastion.name, weapon:weapon(weaponId).name, count:mounted});
    if (mounted < wanted) App.toast(`Only ${mounted} in stores — mounted ${mounted}.`);
    App.openHolding(bastion.id);
  };

  Actions.unmountBastionArmament = async function(bastionId, emplacementId) {
    const bastion = bastionFor(bastionId);
    const row = emplacements(bastion || {}).find(e => String(e.id) === String(emplacementId));
    if (!bastion || !row) return;
    bastion.emplacements = emplacements(bastion).filter(e => String(e.id) !== String(emplacementId));
    returnToStock(row.weaponId);
    Modal.close();
    await Actions.commit('Unmounted weapon from Bastion', {bastion:bastion.name, weapon:weapon(row.weaponId).name});
    App.openHolding(bastion.id);
  };

  // Reachable from Ship Loadout, which is where people look at spare weapons.
  Forms.mountWeaponAtBastion = function(weaponId) {
    const rows = bastions();
    if (!rows.length) return App.toast('There are no Bastions to mount it at.');
    if (rows.length === 1) return Forms.bastionArmament(rows[0].id, '', weaponId);
    Modal.open('Mount at which Bastion?', `<div class="form-grid">
      <div class="rule-note compact-rule">Mounting moves <b>${esc(weapon(weaponId).name)}</b> out of the ship’s stores and onto the Bastion.</div>
      <div class="barm-pick">${rows.map(b => `<button type="button" class="barm-pick-row" onclick="Forms.bastionArmament('${esc(b.id)}','','${esc(weaponId)}')">
        <span><b>${esc(b.name)}</b><small>${esc(b.location || b.status || 'Bastion')} · ${emplacements(b).length} mounted</small></span>
        <span class="lrow-chevron">›</span></button>`).join('')}</div>
    </div>`);
  };

  if (typeof Components.ownedWeaponCard === 'function') {
  const originalOwnedWeaponCard = Components.ownedWeaponCard.bind(Components);
  Components.ownedWeaponCard = function(item) {
    const html = originalOwnedWeaponCard(item);
    if (!App.isDM() || !bastions().length || Utils.int(item.qty) <= 0) return html;
    // v41.13: the card is a two-column flex row and its right column is only as
    // wide as the ×N chip, so a second button squeezed in beside Edit spilled
    // past the card and off the screen. Both buttons now move to a full-width
    // action row underneath, which wraps instead of overflowing.
    const edit = `<button class="button small" onclick="Forms.ownedWeapon('${item.id}')">Edit</button>`;
    const editWrap = `<div style="margin-top:8px">${edit}</div>`;
    const mount = `<button class="button small secondary" onclick="Forms.mountWeaponAtBastion('${esc(item.weaponId)}')">Mount at Bastion</button>`;
    const actions = `<div class="owned-weapon-actions">${edit}${mount}</div>`;
    if (html.includes(editWrap) && html.endsWith('</div>')) {
      return html.replace(editWrap, '').slice(0, -6) + actions + '</div>';
    }
    // Fallback for any future change to the base card: keep the button
    // reachable rather than silently dropping it.
    return html.includes(edit) ? html.replace(edit, edit + mount) : html;
  };
  }

  /* -------- Where did the weapon go? --------
     A weapon mounted at a Bastion leaves the Loadout's unequipped count and
     reappears in that Bastion's Armaments board, which is two screens away.
     This board sits directly under Unequipped Weapons and names every mounted
     weapon and the Bastion holding it, each row opening that Bastion. */
  Components.bastionMountedBoard = function() {
    const rows = bastions().filter(b => emplacements(b).length);
    if (!rows.length) return '';
    const total = rows.reduce((sum, b) => sum + emplacements(b).length, 0);
    const body = rows.map(b => {
      const list = emplacements(b).map(e => {
        const w = weapon(e.weaponId);
        return `<span class="bmount-item${e.manned ? '' : ' is-idle'}">${esc(w.name)}${e.label ? ` · ${esc(e.label)}` : ''}${e.manned ? '' : ' (unmanned)'}</span>`;
      }).join('');
      return `<button type="button" class="lrow bmount-row" onclick="App.openHolding('${esc(b.id)}')">
        <span class="lrow-main lrow-open"><span class="lrow-text">
          <span class="lrow-title">${esc(b.name)}</span>
          <span class="lrow-sub bmount-items">${list}</span>
        </span><span class="lrow-end"><span class="chip">${emplacements(b).length}</span><span class="lrow-chevron">›</span></span></span>
      </button>`;
    }).join('');
    return `<details class="compact-board" ${Board.attr('bastion-mounted-weapons', true)}>
      <summary><span>Mounted at Bastions</span><span class="chip">${total}</span></summary>
      <div class="board-body">
        <div class="rule-note compact-rule">These weapons are out of the ship’s stores and emplaced ashore. Open a Bastion to edit or unmount one.</div>
        <div class="lrow-list">${body}</div>
      </div></details>`;
  };

  const previousLoadout = Render.loadout.bind(Render);
  Render.loadout = function() {
    previousLoadout();
    const host = document.getElementById('screen-loadout');
    if (!host) return;
    if (typeof App.featureEnabled === 'function' && !App.featureEnabled('bastions')) return;
    const board = Components.bastionMountedBoard();
    if (!board) return;
    const anchor = host.querySelector('details[data-board-key="unequipped-weapons"]');
    if (anchor) anchor.insertAdjacentHTML('afterend', board);
    else host.insertAdjacentHTML('beforeend', board);
    Board.bind();
  };

  // Add the board to the Bastion sheet, ahead of the closing actions.
  const previousDetail = Components.bastionDetailCard.bind(Components);
  Components.bastionDetailCard = function(bastion) {
    const html = previousDetail(bastion);
    const anchor = '<div class="ship-detail-actions holding-detail-actions">';
    const board = Components.bastionArmamentsBoard(bastion);
    return html.includes(anchor) ? html.replace(anchor, board + anchor) : html + board;
  };
})();
