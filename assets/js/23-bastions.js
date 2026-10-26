/*
  23-bastions.js — v41.0 Bastion catalogue prune and event unlock

  Promotes Holdings to a permanent top-level area, replaces legacy Island
  holdings with party Bastions, adds group Bastion Turns, level-gated special
  facilities, and introduces a dedicated Bastion chart type whose markers can
  link directly to facilities. Geographic World/Place markers may also link to
  Bastions by stable assignment or exact-name matching.
*/
(() => {
  const LEVEL_TIERS = [5, 9, 13, 17];
  const LEVEL_CAPACITY = { 5:2, 9:4, 13:5, 17:6 };
  // v41.65: how many special facilities a Bastion HAS (LEVEL_CAPACITY) and how
  // many orders it may issue in one turn are different numbers. A level 9
  // Bastion holds four special facilities but works two of them per turn.
  const LEVEL_ORDER_CAP = { 5:1, 9:2, 13:3, 17:4 };
  const BASIC_FACILITIES = ['Bedroom','Dining Room','Parlor','Courtyard','Kitchen','Storage'];
  const BASTION_PIN_KINDS = ['basic','special','defence','passage','feature'];
  const BASTION_EVENTS = [
    [1,50,'All Is Well'], [51,55,'Attack'], [56,58,'Criminal Hireling'],
    [59,63,'Extraordinary Opportunity'], [64,72,'Friendly Visitors'],
    [73,76,'Guest'], [77,79,'Lost Hirelings'], [80,83,'Magical Discovery'],
    [84,91,'Refugees'], [92,98,'Request for Aid'], [99,100,'Treasure']
  ];

  const SPECIAL_FACILITIES = [
    { id:"arcane-study", name:"Arcane Study", source:"DMG'24", page:"336", level:5, prerequisite:"Arcane Focus or a tool used as a Spellcasting Focus", order:"Craft", space:"Roomy", hirelings:1, duration:7, summary:"Research space that grants an Identify charm and can craft an Arcane Focus, books, and qualifying magic items." },
    { id:"armory", name:"Armory", source:"DMG'24", page:"339", level:5, prerequisite:"None", order:"Trade", space:"Roomy", hirelings:1, duration:7, summary:"Stocks arms and armour; stocked defenders use d8s instead of d6s when losses are determined." },
    { id:"barrack", name:"Barrack", source:"DMG'24", page:"339", level:5, prerequisite:"None", order:"Recruit", space:"Roomy", hirelings:1, duration:0, summary:"Houses up to twelve Bastion Defenders, or twenty-five when Vast, and recruits up to four at a time." },
    { id:"garden", name:"Garden", source:"DMG'24", page:"340", level:5, prerequisite:"None", order:"Harvest", space:"Roomy", hirelings:1, duration:7, summary:"Produces decorative goods, rations, healing herbs, or poison materials; a Vast Garden holds two component gardens." },
    { id:"library", name:"Library", source:"DMG'24", page:"342", level:5, prerequisite:"None", order:"Research", space:"Roomy", hirelings:1, duration:7, summary:"Researches a known person, place, object, creature, event, or legend and returns up to three useful facts." },
    { id:"rookery", name:"Rookery", source:"RHW", page:"—", level:5, prerequisite:"None", order:"Craft", space:"Cramped", hirelings:1, duration:21, summary:"Crafts a Mist talisman over 21 days and sends supernatural messenger ravens that return after seven days." },
    { id:"sanctuary", name:"Sanctuary", source:"DMG'24", page:"345", level:5, prerequisite:"Holy Symbol or Druidic Focus used as a Spellcasting Focus", order:"Craft", space:"Roomy", hirelings:1, duration:7, summary:"Sacred space that grants a Healing Word charm and crafts a sacred focus." },
    { id:"seance-parlor", name:"Séance Parlor", source:"RHW", page:"—", level:5, prerequisite:"None", order:"Research", space:"Cramped", hirelings:1, duration:0, summary:"Reads fortunes to grant Heroic Inspiration and allows a special Speak with Dead after a Long Rest." },
    { id:"smithy", name:"Smithy", source:"DMG'24", page:"347", level:5, prerequisite:"None", order:"Craft", space:"Roomy", hirelings:2, duration:7, summary:"Crafts equipment with Smith’s Tools and qualifying magic armaments." },
    { id:"storehouse", name:"Storehouse", source:"DMG'24", page:"347", level:5, prerequisite:"None", order:"Trade", space:"Roomy", hirelings:1, duration:7, summary:"Buys, stores, and sells trade goods with purchasing and profit limits that increase by level." },
    { id:"workshop", name:"Workshop", source:"DMG'24", page:"349", level:5, prerequisite:"None", order:"Craft", space:"Roomy", hirelings:3, duration:7, summary:"Uses selected Artisan’s Tools to craft gear and qualifying magic implements; a Short Rest can grant Heroic Inspiration." },

    { id:"ancient-altar", name:"Ancient Altar", source:"RHW", page:"—", level:9, prerequisite:"None", order:"Empower", space:"Cramped", hirelings:1, duration:7, summary:"Conducts a seven-day sacrificial rite to purge a Haunted facility and grants a blasphemous charm after a Long Rest." },
    { id:"cabinet-of-curiosities", name:"Cabinet of Curiosities", source:"RHW", page:"—", level:9, prerequisite:"None", order:"Trade", space:"Cramped", hirelings:1, duration:28, summary:"Invests gold over 28 days to acquire magic curios; quantity and curse risk depend on Haunted facilities." },
    { id:"gaming-hall", name:"Gaming Hall", source:"DMG'24", page:"340", level:9, prerequisite:"None", order:"Trade", space:"Vast", hirelings:4, duration:7, summary:"Runs a gambling hall for seven days and generates variable winnings." },
    { id:"greenhouse", name:"Greenhouse", source:"DMG'24", page:"341", level:9, prerequisite:"None", order:"Harvest", space:"Roomy", hirelings:1, duration:7, summary:"Produces restorative fruit, a Greater Potion of Healing, or one of several selected poisons." },
    { id:"infirmary", name:"Infirmary", source:"RHW", page:"—", level:9, prerequisite:"Medicine", order:"Craft", space:"Roomy", hirelings:2, duration:7, summary:"Crafts enhanced Antitoxin or upgrades healing potions, and can reroll defender-loss dice during an attack." },
    { id:"laboratory", name:"Laboratory", source:"DMG'24", page:"342", level:9, prerequisite:"None", order:"Craft", space:"Roomy", hirelings:1, duration:7, summary:"Crafts goods with Alchemist’s Supplies and selected poisons." },
    { id:"sacristy", name:"Sacristy", source:"DMG'24", page:"344", level:9, prerequisite:"Holy Symbol or Druidic Focus used as a Spellcasting Focus", order:"Craft", space:"Roomy", hirelings:1, duration:7, summary:"Crafts enhanced Holy Water and qualifying relics, and supports limited spell-slot recovery." },
    { id:"scriptorium", name:"Scriptorium", source:"DMG'24", page:"346", level:9, prerequisite:"Some options have additional prerequisites", order:"Craft", space:"Roomy", hirelings:1, duration:7, summary:"Copies books, scribes qualifying spell scrolls, and produces distributed paperwork." },
    { id:"stable", name:"Stable", source:"DMG'24", page:"347", level:9, prerequisite:"None", order:"Trade", space:"Roomy", hirelings:1, duration:7, summary:"Houses and trains mounts, then buys or sells them with increasing profit by level." },
    { id:"teleportation-circle", name:"Teleportation Circle", source:"DMG'24", page:"347", level:9, prerequisite:"None", order:"Recruit", space:"Roomy", hirelings:1, duration:0, summary:"Invites a friendly spellcaster who may stay for fourteen days and cast one qualifying Wizard spell." },
    { id:"theater", name:"Theater", source:"DMG'24", page:"348", level:9, prerequisite:"None", order:"Empower", space:"Vast", hirelings:4, duration:21, summary:"Stages a production with fourteen days of preparation and at least seven days of performances, potentially granting a Theater die." },
    { id:"training-area", name:"Training Area", source:"DMG'24", page:"348", level:9, prerequisite:"None", order:"Empower", space:"Vast", hirelings:4, duration:7, summary:"Provides temporary combat, skill, tool, or weapon training through a selected expert trainer." },
    { id:"trophy-room", name:"Trophy Room", source:"DMG'24", page:"349", level:9, prerequisite:"None", order:"Research", space:"Roomy", hirelings:1, duration:7, summary:"Researches lore or searches for a useful common magic trinket." },

    { id:"archive", name:"Archive", source:"DMG'24", page:"337", level:13, prerequisite:"None", order:"Research", space:"Roomy", hirelings:1, duration:7, summary:"Finds helpful lore as though using Legend Lore and houses specialised reference books." },
    { id:"lightning-generator", name:"Lightning Generator", source:"RHW", page:"—", level:13, prerequisite:"None", order:"Empower", space:"Roomy", hirelings:1, duration:7, summary:"Grants an electromancy charm, reduces certain revival costs, and animates one Large or Huge Bastion object for seven days." },
    { id:"meditation-chamber", name:"Meditation Chamber", source:"DMG'24", page:"342", level:13, prerequisite:"None", order:"Empower", space:"Cramped", hirelings:1, duration:7, summary:"Improves the next Bastion Event roll and can grant temporary Advantage on two saving-throw types." },
    { id:"menagerie", name:"Menagerie", source:"DMG'24", page:"343", level:13, prerequisite:"None", order:"Recruit", space:"Vast", hirelings:2, duration:7, summary:"Houses recruited creatures that may be counted as Bastion Defenders." },
    { id:"observatory", name:"Observatory", source:"DMG'24", page:"343", level:13, prerequisite:"Ability to use a Spellcasting Focus", order:"Empower", space:"Roomy", hirelings:1, duration:7, summary:"Grants a Contact Other Plane charm and may bestow another supernatural charm after seven nights." },
    { id:"pub", name:"Pub", source:"DMG'24", page:"344", level:13, prerequisite:"None", order:"Research", space:"Roomy", hirelings:1, duration:7, summary:"Runs a spy network and provides one selected magical beverage, or two when Vast." },
    { id:"reliquary", name:"Reliquary", source:"DMG'24", page:"344", level:13, prerequisite:"Holy Symbol or Druidic Focus used as a Spellcasting Focus", order:"Harvest", space:"Cramped", hirelings:1, duration:7, summary:"Grants a Greater Restoration charm and prepares a reusable talisman for costly spell components." },
    { id:"spirit-vault", name:"Spirit Vault", source:"RHW", page:"—", level:13, prerequisite:"None", order:"Research", space:"Roomy", hirelings:1, duration:7, alwaysHaunted:true, summary:"An always-Haunted vault that grants occult charms and questions imprisoned entities at significant psychic risk." },

    { id:"demiplane", name:"Demiplane", source:"DMG'24", page:"340", level:17, prerequisite:"Arcane Focus or a tool used as a Spellcasting Focus", order:"Empower", space:"Vast", hirelings:1, duration:7, summary:"Creates an extradimensional room that grants arcane resilience and limited fabrication." },
    { id:"guildhall", name:"Guildhall", source:"DMG'24", page:"341", level:17, prerequisite:"Expertise in a skill", order:"Recruit", space:"Vast", hirelings:1, duration:7, summary:"Commands a guild whose members carry out specialised assignments." },
    { id:"liminal-space", name:"Liminal Space", source:"RHW", page:"—", level:17, prerequisite:"None", order:"Recruit", space:"Vast", hirelings:1, duration:7, alwaysHaunted:true, summary:"An always-Haunted extradimensional facility that grants a Dark Gift or recruits up to three dangerous entities as defenders." },
    { id:"sanctum", name:"Sanctum", source:"DMG'24", page:"346", level:17, prerequisite:"Holy Symbol or Druidic Focus used as a Spellcasting Focus", order:"Empower", space:"Roomy", hirelings:4, duration:7, summary:"Provides powerful healing, fortifying rites, and a Word of Recall destination." },
    { id:"war-room", name:"War Room", source:"DMG'24", page:"349", level:17, prerequisite:"Fighting Style or Unarmored Defense", order:"Recruit", space:"Vast", hirelings:2, duration:7, summary:"Recruits veteran lieutenants and musters soldiers; housed lieutenants reduce defender-loss dice." },
  ];
  const SPECIAL_BY_ID = new Map(SPECIAL_FACILITIES.map(row => [row.id, row]));
  // v41.27: the catalogue lives inside this module's IIFE, so the read-only
  // Facility Reference (33-facility-reference.js) has no way to see it. Hand
  // out copies rather than the array itself — a reference view must not be
  // able to mutate the catalogue.
  App.specialFacilityCatalogue = () => SPECIAL_FACILITIES.map(row => ({...row}));
  const REPEATABLE_FACILITIES = new Set(['barrack','garden','stable','training-area']);

  const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
  const catalogueSearchKey = value => clean(value).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[’‘]/g,"'").toLocaleLowerCase();
  const esc = value => Utils.esc(value ?? '');
  const isShip = row => String(row?.kind || '').toLocaleLowerCase() === 'ship';
  const isBastion = row => !!row && !isShip(row);
  const visible = row => !row || typeof Utils.canViewSecret !== 'function' || Utils.canViewSecret(row);
  const currentLevel = () => LEVEL_TIERS.includes(Number(state?.bastionLevel)) ? Number(state.bastionLevel) : 5;
  const tierFor = raw => {
    const n = Number(raw) || 5;
    return LEVEL_TIERS.reduce((best, tier) => n >= tier ? tier : best, 5);
  };
  const facilityCap = level => LEVEL_CAPACITY[tierFor(level)] || 2;
  const orderCap = level => LEVEL_ORDER_CAP[tierFor(level)] || 1;
  // v41.33: both live inside this IIFE, and 35-bastion-visibility.js needs
  // them to render the installed-facility list.
  App.currentBastionLevel = currentLevel;
  App.bastionFacilityCap = facilityCap;
  App.bastionOrderCap = orderCap;
  const rosterById = id => App.rosterEntries().find(row => String(row.id) === String(id)) || null;
  const bastions = () => (state.fleet || []).filter(isBastion);
  const ships = () => (state.fleet || []).filter(isShip);
  const bastionFor = id => (state.fleet || []).find(row => String(row.id) === String(id) && isBastion(row)) || null;
  const chartForBastion = bastion => {
    if (!bastion) return null;
    return (state.maps || []).find(map => map.chartType === 'bastion' && String(map.bastionId || '') === String(bastion.id))
      || (state.maps || []).find(map => String(map.id) === String(bastion.bastionChartId || '') && map.chartType === 'bastion')
      || null;
  };
  const allFacilities = bastion => [
    ...(bastion?.basicFacilities || []).map(row => ({...row, facilityType:'basic', level:5, order:''})),
    ...(bastion?.specialFacilities || []).map(row => ({...row, facilityType:'special'}))
  ];
  const facilityFor = (bastion, id) => allFacilities(bastion).find(row => String(row.id) === String(id)) || null;
  // v41: retired facilities are historical records only. They never occupy a
  // level slot, never appear in the turn form, and never accept an order.
  const isRetired = row => row?.retired === true || row?.status === 'Retired';
  const liveSpecial = bastion => (bastion?.specialFacilities || []).filter(row => !isRetired(row));
  const orderStatus = order => {
    if (order.status === 'Completed') return 'Completed';
    if (Utils.int(order.dueDay) <= Utils.int(state.campaign.currentDay)) return 'Ready';
    return 'In Progress';
  };
  const actorLabel = actor => {
    if (!actor) return 'Unknown player';
    return actor.character ? `${actor.name} · ${actor.character}` : actor.name || 'Unknown player';
  };
  // v41.14: the app no longer rolls Bastion Events. Maintain simply records
  // that a Bastion Event is owed; the DM rolls it at the table off the d100
  // table (kept as a lookup in Forms.bastionEventsTable).
  const maintainEntry = bastionId => ({bastionId:String(bastionId || ''),maintain:true,orderIds:[]});

  const scheduleInterval = target => Math.max(1, Utils.int(target?.bastionTurnIntervalDays || 7));
  const ensureBastionSchedule = target => {
    target.bastionTurnIntervalDays = 7;
    if (!Array.isArray(target.bastionTurns)) target.bastionTurns = [];
    const now = Math.max(1, Utils.int(target?.campaign?.currentDay || 1));
    if (!Number.isFinite(Number(target.bastionNextTurnDay)) || Number(target.bastionNextTurnDay) < 1) {
      const latestTurnDay = (target.bastionTurns || []).reduce((latest,turn) => Math.max(latest,Utils.int(turn?.scheduledDay || turn?.day || 0)),0);
      target.bastionNextTurnDay = latestTurnDay > 0 ? latestTurnDay + 7 : now;
    } else {
      target.bastionNextTurnDay = Math.max(1, Utils.int(target.bastionNextTurnDay));
    }
    return target.bastionNextTurnDay;
  };
  const automaticMaintainTurn = (target,dueDay,weeks=1,fromDay=dueDay) => {
    const entries = (target.fleet || []).filter(isBastion).map(bastion => maintainEntry(bastion.id));
    if (!entries.length) return null;
    const span = Math.max(1,Utils.int(weeks));
    const note = span > 1
      ? `The party was away for ${span} Bastion Turns (Day ${fromDay} to Day ${dueDay}). Each Bastion ran on Maintain throughout; one Bastion Event is rolled for the whole period rather than one per missed week.`
      : 'No group Bastion Turn was taken before the next campaign day. Each Bastion defaulted to Maintain.';
    return {
      id:Utils.uid('bastion-turn'), at:new Date().toISOString(), day:dueDay, scheduledDay:dueDay,
      actorRosterId:'', actorName:'Automatic Maintain', actorCharacter:'Party absent',
      automatic:true, missed:true, override:false, missedWeeks:span, missedFromDay:fromDay,
      notes:note,
      entries
    };
  };
  const processBastionScheduleTarget = (target,newDay=target?.campaign?.currentDay) => {
    ensureBastionSchedule(target);
    const now = Math.max(1, Utils.int(newDay || target?.campaign?.currentDay || 1));
    const created = [];
    // v41: a six-week voyage used to fabricate six turns x every Bastion, each
    // with its own pending event. Collect the missed due days and record them as
    // a single "you were away" turn instead.
    const missed = [];
    while (Utils.int(target.bastionNextTurnDay) < now) {
      const dueDay = Utils.int(target.bastionNextTurnDay);
      const alreadyRecorded = (target.bastionTurns || []).some(turn => Utils.int(turn.scheduledDay || turn.day) === dueDay);
      if (!alreadyRecorded) missed.push(dueDay);
      target.bastionNextTurnDay = dueDay + scheduleInterval(target);
    }
    if (missed.length) {
      const turn = automaticMaintainTurn(target,missed[missed.length-1],missed.length,missed[0]);
      if (turn) { target.bastionTurns.push(turn); created.push(turn); }
    }
    return created;
  };
  App.processBastionSchedule = function(oldDay,newDay,options={}) {
    const target = options.target || state;
    if (options.realign === true && Utils.int(newDay) < Utils.int(oldDay)) {
      target.bastionNextTurnDay = Math.max(1, Utils.int(newDay));
      return [];
    }
    return processBastionScheduleTarget(target,newDay);
  };
  App.bastionTurnTiming = function() {
    ensureBastionSchedule(state);
    const day = Math.max(1,Utils.int(state.campaign?.currentDay || 1));
    const dueDay = Math.max(1,Utils.int(state.bastionNextTurnDay || day));
    const daysRemaining = Math.max(0,dueDay-day);
    // v41.14: an event is owed for every Bastion that ran Maintain on the most
    // recent turn. Deriving it from that turn alone means the notice clears
    // itself when the next turn is recorded — nothing to tick off, and no
    // stale flag left behind if the DM rolls at the table and says nothing.
    const latest = (state.bastionTurns || []).reduce((best,turn) =>
      !best || Utils.int(turn.day) > Utils.int(best.day) ||
      (Utils.int(turn.day) === Utils.int(best.day) && String(turn.at) > String(best.at)) ? turn : best, null);
    const eventsDue = latest ? (latest.entries || []).filter(entry => {
      // v46.3: an event picked on the Review step (entry.event) is no longer owed.
      if (!entry.maintain || entry.event) return false;
      const bastion = bastionFor(entry.bastionId);
      return !!bastion && visible(bastion);
    }).map(entry => bastionFor(entry.bastionId)) : [];
    return {day,dueDay,daysRemaining,available:day >= dueDay,eventsDue,eventTurn:eventsDue.length ? latest : null};
  };
  // v41: unreviewed Bastion Events no longer gate turn-taking. Events are rolled
  // when Maintain is issued, so an unread event is a notice for the DM to read at
  // leisure — surfaced as a separate pill in the schedule banner — never a lock
  // that leaves the whole party unable to use the Bastion tab.
  const bastionTurnButton = (focusBastionId='',compact=false) => {
    const timing = App.bastionTurnTiming();
    if (timing.available) return `<button class="button ${compact ? 'small ' : ''}primary" onclick="Forms.bastionTurn('${esc(focusBastionId)}')">Take ${compact ? 'Turn' : 'Bastion Turn'}</button>`;
    if (App.isDM()) return `<button class="button ${compact ? 'small' : 'secondary'}" onclick="Forms.bastionTurn('${esc(focusBastionId)}',true)">${compact ? 'Early Turn' : 'Record Early Turn'}</button>`;
    return `<button class="button ${compact ? 'small ' : ''}secondary" disabled title="Next Bastion Turn is Day ${timing.dueDay}">${compact ? `Day ${timing.dueDay}` : `Next Turn · Day ${timing.dueDay}`}</button>`;
  };

  // ---------- Data migration and normalisation ----------
  DefaultState.bastionLevel = 5;
  DefaultState.bastionTurns = [];
  DefaultState.bastionTurnIntervalDays = 7;
  DefaultState.bastionNextTurnDay = Math.max(1, Utils.int(DefaultState.campaign?.currentDay || 1));

  const normaliseBasic = row => ({
    id:String(row?.id || Utils.uid('basic-facility')),
    name:clean(row?.name || row?.type || 'Bedroom') || 'Bedroom',
    space:['Cramped','Roomy','Vast'].includes(row?.space) ? row.space : 'Roomy',
    status:['Active','Damaged','Building','Inactive'].includes(row?.status) ? row.status : 'Active',
    notes:String(row?.notes || '')
  });
  const normaliseSpecial = row => {
    const catalogue = SPECIAL_BY_ID.get(String(row?.catalogueId || row?.id || ''))
      || SPECIAL_FACILITIES.find(item => Utils.locationKey(item.name) === Utils.locationKey(row?.name));
    // v41: a saved facility whose catalogue entry no longer exists (the retired
    // Eberron set) must NOT silently become the first catalogue entry, which is
    // what the old `|| SPECIAL_FACILITIES[0]` fallback did — an Orien Helm would
    // reload as an Arcane Study. Retire it instead: the record keeps its name and
    // notes, stays visible to the DM, and no longer consumes a facility slot.
    if (!catalogue) return {
      id:String(row?.instanceId || row?.id || Utils.uid('special-facility')),
      catalogueId:String(row?.catalogueId || ''),
      name:clean(row?.name) || 'Retired facility',
      level:Math.max(5, Utils.int(row?.level || 5)),
      prerequisite:'None', order:'',
      space:['Cramped','Roomy','Vast'].includes(row?.space) ? row.space : 'Roomy',
      hirelings:Math.max(0, Utils.int(row?.hirelings)),
      status:'Retired', notes:String(row?.notes || ''), variant:String(row?.variant || ''),
      source:String(row?.source || ''), sourcePage:String(row?.sourcePage || ''),
      summary:'Removed from the campaign catalogue. Kept for reference; it no longer occupies a facility slot or accepts orders.',
      alwaysHaunted:false, haunted:row?.haunted === true, retired:true,
      durationDays:Math.max(0, Utils.int(row?.durationDays ?? 7))
    };
    return {
      retired:false,
      id:String(row?.instanceId || row?.id || Utils.uid('special-facility')),
      catalogueId:catalogue.id,
      name:catalogue.name,
      level:catalogue.level,
      prerequisite:catalogue.prerequisite,
      order:catalogue.order,
      space:row?.space || catalogue.space,
      hirelings:Math.max(0, Utils.int(row?.hirelings ?? catalogue.hirelings)),
      status:['Active','Damaged','Building','Inactive','Planned'].includes(row?.status) ? row.status : 'Active',
      notes:String(row?.notes || ''),
      variant:String(row?.variant || ''),
      source:String(catalogue.source || ''),
      sourcePage:String(catalogue.page || ''),
      summary:catalogue.summary,
      alwaysHaunted:catalogue.alwaysHaunted === true,
      haunted:catalogue.alwaysHaunted === true || row?.haunted === true,
      durationDays:Math.max(0, Utils.int(row?.durationDays ?? catalogue.duration ?? 7))
    };
  };
  const normaliseOrder = row => ({
    id:String(row?.id || Utils.uid('bastion-order')),
    bastionId:String(row?.bastionId || ''),
    facilityId:String(row?.facilityId || ''),
    facilityName:String(row?.facilityName || ''),
    order:String(row?.order || 'Maintain'),
    startDay:Math.max(1, Utils.int(row?.startDay || state?.campaign?.currentDay || 1)),
    durationDays:Math.max(0, Utils.int(row?.durationDays ?? 7)),
    dueDay:Math.max(1, Utils.int(row?.dueDay || row?.startDay || state?.campaign?.currentDay || 1)),
    status:row?.status === 'Completed' ? 'Completed' : 'In Progress',
    target:String(row?.target || ''),
    result:String(row?.result || ''),
    completedDay:row?.completedDay === '' ? '' : Utils.int(row?.completedDay),
    turnId:String(row?.turnId || '')
  });
  const normaliseBastion = row => {
    row.kind = 'Bastion';
    row.name = clean(row.name || 'Unnamed Bastion') || 'Unnamed Bastion';
    row.status = clean(row.status || 'Active') || 'Active';
    row.location = clean(row.location || row.name);
    row.notes = String(row.notes || '');
    row.crew = Math.max(0, Utils.int(row.crew));
    row.defenders = Math.max(0, Utils.int(row.defenders));
    row.defensiveWalls = Math.max(0, Utils.int(row.defensiveWalls));
    row.features = String(row.features || '');
    row.bastionChartId = String(row.bastionChartId || '');
    row.linkedMapId = String(row.linkedMapId || '');
    row.linkedPinId = String(row.linkedPinId || '');
    row.linkedLocationId = String(row.linkedLocationId || '');
    row.linkedPlaceName = String(row.linkedPlaceName || '');
    row.referenceDisabled = row.referenceDisabled === true;
    // Bastions are shared party holdings. Remove legacy secrecy metadata so
    // an older Secret Bastion is migrated into an ordinary public Bastion.
    delete row.secret;
    delete row.visible;
    delete row.secretKnownBy;
    delete row.secretCreatedBy;
    if (!Array.isArray(row.basicFacilities) || !row.basicFacilities.length) {
      row.basicFacilities = [
        { id:Utils.uid('basic-facility'), name:'Bedroom', space:'Cramped', status:'Active', notes:'' },
        { id:Utils.uid('basic-facility'), name:'Courtyard', space:'Roomy', status:'Active', notes:'' }
      ];
    }
    row.basicFacilities = row.basicFacilities.filter(Boolean).map(normaliseBasic);
    row.specialFacilities = (Array.isArray(row.specialFacilities) ? row.specialFacilities : []).filter(Boolean).map(normaliseSpecial);
    const liveRows = row.specialFacilities.filter(f => !isRetired(f));
    const facilityTotals = liveRows.reduce((map,facility) => map.set(facility.catalogueId,(map.get(facility.catalogueId) || 0) + 1),new Map());
    const facilitySeen = new Map();
    liveRows.forEach(facility => {
      const number = (facilitySeen.get(facility.catalogueId) || 0) + 1;
      facilitySeen.set(facility.catalogueId,number);
      facility.instanceNumber = number;
      const catalogueName = SPECIAL_BY_ID.get(facility.catalogueId)?.name || facility.name;
      facility.name = facilityTotals.get(facility.catalogueId) > 1 ? `${catalogueName} ${number}` : catalogueName;
    });
    row.orders = (Array.isArray(row.orders) ? row.orders : []).filter(Boolean).map(order => normaliseOrder({...order,bastionId:row.id}));
    // Legacy Island HP/Commodore fields were never meaningful. Remove them so
    // they cannot reappear in the new Bastion UI or relationships.
    row.hp = ''; row.maxHp = ''; row.maxCrew = '';
    row.captain = ''; row.commodoreNpcId = ''; row.commodorePlayerId = ''; row.commodoreInherited = false;
    return row;
  };

  const originalUpgrade = Store.upgradeState.bind(Store);
  Store.upgradeState = function(target) {
    // Older upgrade layers know only World and Place charts. Preserve Bastion
    // chart identity and facility-marker metadata before those layers run so a
    // load cannot flatten a Special Facility marker into a generic Place pin.
    const bastionChartMeta = new Map((Array.isArray(target?.maps) ? target.maps : [])
      .filter(map => map && (map.chartType === 'bastion' || map.bastionId || map.orphanedBastionChart === true))
      .map(map => [String(map.id || ''), {
        bastionId:String(map.bastionId || ''),
        orphanedBastionChart:map.orphanedBastionChart === true,
        pins:new Map((Array.isArray(map.pins) ? map.pins : []).filter(Boolean).map(pin => [String(pin.id || ''), {
          kind:String(pin.kind || 'feature'),
          facilityId:String(pin.facilityId || ''),
          facilityLevel:pin.facilityLevel === '' || pin.facilityLevel == null ? '' : Number(pin.facilityLevel)
        }]))
      }]));
    originalUpgrade(target);
    target.bastionLevel = tierFor(target.bastionLevel || 5);
    if (!Array.isArray(target.bastionTurns)) target.bastionTurns = [];
    (target.fleet || []).forEach(row => {
      if (!isShip(row)) normaliseBastion(row);
    });
    target.bastionTurns = target.bastionTurns.filter(Boolean).map(turn => ({
      id:String(turn.id || Utils.uid('bastion-turn')),
      at:String(turn.at || ''),
      day:Math.max(1, Utils.int(turn.day || target.campaign?.currentDay || 1)),
      actorRosterId:String(turn.actorRosterId || ''),
      actorName:String(turn.actorName || ''),
      actorCharacter:String(turn.actorCharacter || ''),
      automatic:turn.automatic === true,
      missed:turn.missed === true,
      override:turn.override === true,
      scheduledDay:Math.max(1, Utils.int(turn.scheduledDay || turn.day || target.campaign?.currentDay || 1)),
      notes:String(turn.notes || ''),
      entries:(Array.isArray(turn.entries) ? turn.entries : []).filter(Boolean).map(entry => ({
        bastionId:String(entry.bastionId || ''),
        maintain:entry.maintain === true,
        orderIds:[...(Array.isArray(entry.orderIds) ? entry.orderIds : [])].map(String)
        // v41.14: eventRoll/eventName/eventStatus/eventResult are deliberately
        // dropped here rather than carried forward, so old saves shed their
        // recorded events on load and nothing downstream can read a stale one.
      }))
    }));
    ensureBastionSchedule(target);
    processBastionScheduleTarget(target,target.campaign?.currentDay);
    (target.maps || []).forEach(map => {
      const saved = bastionChartMeta.get(String(map.id || ''));
      if (saved) {
        map.chartType = 'bastion';
        map.bastionId = saved.bastionId;
        map.orphanedBastionChart = !saved.bastionId && saved.orphanedBastionChart;
        (map.pins || []).forEach(pin => {
          const pinSaved = saved.pins.get(String(pin.id || ''));
          if (!pinSaved) return;
          pin.kind = pinSaved.kind;
          pin.facilityId = pinSaved.facilityId;
          pin.facilityLevel = pinSaved.facilityLevel;
        });
      } else if (map.bastionId || map.orphanedBastionChart === true) {
        map.chartType = 'bastion';
      }
      if (map.chartType === 'bastion') {
        map.bastionId = String(map.bastionId || '');
        map.orphanedBastionChart = !map.bastionId && map.orphanedBastionChart === true;
        (map.pins || []).forEach(pin => {
          pin.kind = Utils.normalizeMapPinKind(pin.kind || 'feature', 'bastion');
          pin.facilityId = String(pin.facilityId || '');
          pin.facilityLevel = pin.facilityLevel ? tierFor(pin.facilityLevel) : '';
        });
      }
    });
    (target.fleet || []).filter(isBastion).forEach(row => {
      const chart = (target.maps || []).find(map => map.chartType === 'bastion' && String(map.bastionId) === String(row.id));
      if (chart) {
        row.bastionChartId = chart.id;
        // Bastion charts are part of the shared Bastion record and are public.
        // This also clears secrecy inherited from a legacy Secret Bastion.
        chart.secret = false;
        chart.visible = true;
        chart.secretKnownBy = [];
        chart.secretCreatedBy = '';
      } else if (row.bastionChartId && !(target.maps || []).some(map => String(map.id) === String(row.bastionChartId))) row.bastionChartId = '';
    });
  };


  // ---------- Navigation ----------
  // v41.65: this line, not the registry in 05-app-shell.js, is what the nav
  // actually renders — it runs later and overwrites the label outright.
  App.NAV_DEFS.holdings.label = 'Bastions';
  App.NAV_DEFS.holdings.locked = true;
  App.NAV_DEFS.holdings.icon = '<path d="M4 20V9l8-5 8 5v11"></path><path d="M8 20v-6h8v6M3 20h18"></path><path d="M7 8V5h3"></path>';
  Object.values(App.NAV_TEMPLATES).forEach(template => {
    template.shown = (template.shown || []).filter(key => key !== 'holdings');
    const shipAt = template.shown.indexOf('ship');
    template.shown.splice(shipAt >= 0 ? shipAt + 1 : Math.max(0, template.shown.indexOf('more')), 0, 'holdings');
  });
  const originalGetNavPrefs = App.getNavPrefs.bind(App);
  App.getNavPrefs = function(name) {
    const nav = originalGetNavPrefs(name);
    nav.order = nav.order.filter(key => key !== 'holdings');
    const shipAt = nav.order.indexOf('ship');
    nav.order.splice(shipAt >= 0 ? shipAt + 1 : Math.max(0, nav.order.indexOf('more')), 0, 'holdings');
    nav.shown = nav.shown.filter(key => key !== 'holdings');
    const shownShip = nav.shown.indexOf('ship');
    nav.shown.splice(shownShip >= 0 ? shownShip + 1 : Math.max(0, nav.shown.indexOf('more')), 0, 'holdings');
    return nav;
  };
  App.shipHubMembers = function() {
    const shown = new Set();
    const nav = App.getNavPrefs();
    nav.order.forEach(key => { if (nav.shown.includes(key) && key !== 'ship') shown.add(key); });
    const members = [];
    if (!shown.has('overview')) members.push(['overview','Helm']);
    ['stores','loadout'].forEach(key => { if (!shown.has(key)) members.push([key,App.NAV_DEFS[key].label]); });
    if (!shown.has('actions')) members.push(['actions','Actions']);
    return members.length ? members : [['stores','Stores'],['loadout','Loadout']];
  };
  // Existing session memory used the old three-way All/Ships/Islands switch.
  // v41.33: Bastions open first — that is where the party's ongoing turns and
  // facilities live, and the fleet is one ship that rarely changes.
  holdingsPane = ['fleet','bastions'].includes(holdingsPane) ? holdingsPane : 'bastions';
  App.switchHoldingsPane = function(pane) {
    holdingsPane = pane === 'fleet' ? 'fleet' : 'bastions';
    Render.holdings();
  };

  // ---------- Location indexes ----------
  const originalLocationLinks = Utils.locationLinks.bind(Utils);
  Utils.locationLinks = function(name) {
    const links = originalLocationLinks(name);
    return {...links, holdings:(links.holdings || []).filter(visible)};
  };
  const originalKnownLocations = Utils.knownLocations.bind(Utils);
  Utils.knownLocations = function() {
    const values = originalKnownLocations();
    const map = new Map(values.map(value => [Utils.locationKey(value),value]));
    bastions().forEach(row => {
      [row.location,row.name].forEach(value => {
        const cleaned = Utils.tidyLocation(value); const key = Utils.locationKey(cleaned);
        if (key && !map.has(key)) map.set(key,cleaned);
      });
    });
    return [...map.values()].sort((a,b) => a.localeCompare(b,undefined,{sensitivity:'base'}));
  };

  // ---------- Geographic and Bastion chart links ----------
  const geographicMaps = () => (state.maps || []).filter(map => map.chartType === 'world' || map.chartType === 'place');
  Components.bastionGeographicPin = function(bastion) {
    if (!bastion || bastion.referenceDisabled) return null;
    if (bastion.linkedMapId && bastion.linkedPinId) {
      const map = geographicMaps().find(row => String(row.id) === String(bastion.linkedMapId));
      const pin = map?.pins?.find(row => String(row.id) === String(bastion.linkedPinId));
      if (map && pin && visible(map) && (!Utils.canViewMapPin || Utils.canViewMapPin(map,pin))) return {map,pin,mode:'manual'};
    }
    const key = Utils.locationKey(bastion.name);
    if (!key) return null;
    const matches = [];
    geographicMaps().forEach(map => {
      if (!visible(map)) return;
      (map.pins || []).forEach(pin => {
        if (Utils.locationKey(pin.label) !== key) return;
        if (Utils.canViewMapPin && !Utils.canViewMapPin(map,pin)) return;
        matches.push({map,pin,mode:'auto'});
      });
    });
    return matches.sort((a,b) => {
      const rank = row => row.map.id === 'isles-of-the-shackles' ? 0 : row.map.chartType === 'world' ? 1 : 2;
      return rank(a)-rank(b) || clean(a.map.name).localeCompare(clean(b.map.name),undefined,{sensitivity:'base'});
    })[0] || null;
  };
  Components.bastionForMapPin = function(map,pin) {
    if (!map || !pin || map.chartType === 'bastion') return null;
    const explicit = bastions().filter(row => String(row.linkedMapId) === String(map.id) && String(row.linkedPinId) === String(pin.id));
    if (explicit.length === 1) return explicit[0];
    const pinIdMatch = bastions().filter(row => String(pin.bastionId || '') === String(row.id));
    if (pinIdMatch.length === 1) return pinIdMatch[0];
    const key = Utils.locationKey(pin.label);
    if (!key) return null;
    const exact = bastions().filter(row => Utils.locationKey(row.name) === key);
    return exact.length === 1 ? exact[0] : null;
  };

  const originalHoldingReference = Components.holdingReference.bind(Components);
  Components.holdingReference = function(row) {
    if (isShip(row)) return originalHoldingReference(row);
    if (!row || row.referenceDisabled) return {type:'bastion',mode:'none',record:null,name:'',world:null,geo:null};
    let record = (state.locations || []).find(loc => String(loc.id) === String(row.linkedLocationId || '') && visible(loc)) || null;
    let name = record?.name || Utils.tidyLocation(row.linkedPlaceName);
    let mode = (record || name || (row.linkedMapId && row.linkedPinId)) ? 'manual' : 'auto';
    if (!name) {
      for (const candidate of [row.name,row.location].map(Utils.tidyLocation).filter(Boolean)) {
        const loc = Utils.locationRecordFor(candidate);
        if (loc && visible(loc)) { record = loc; name = loc.name; break; }
      }
    }
    const geo = Components.bastionGeographicPin(row);
    if (!name && geo) name = geo.pin.label;
    return {type:'bastion',mode,record,name:name || '',world:geo,geo};
  };
  App.openHoldingWorldMap = function(id) {
    const row = bastionFor(id) || (state.fleet || []).find(item => String(item.id) === String(id));
    const ref = row ? Components.holdingReference(row) : null;
    const geo = ref?.geo || ref?.world;
    if (!geo) return App.toast('No matching geographic marker was found.');
    Modal.close();
    MapEditor.openAtPin ? MapEditor.openAtPin(geo.map.id,geo.pin.id) : MapEditor.open(geo.map.id,{pinId:geo.pin.id});
  };

  // ---------- Chart taxonomy ----------
  const originalNormalizePinKind = Utils.normalizeMapPinKind.bind(Utils);
  Utils.normalizeMapPinKind = function(kind,chartType='place') {
    if (chartType !== 'bastion') return originalNormalizePinKind(kind,chartType);
    const raw = String(kind || '').trim().toLocaleLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
    const aliases = {
      '':'feature','poi':'feature','point of interest':'feature','feature':'feature','bastion feature':'feature',
      'basic':'basic','basic facility':'basic','room':'basic',
      'special':'special','special facility':'special',
      'defence':'defence','defense':'defence','wall':'defence','defensive wall':'defence',
      'passage':'passage','entrance':'passage','corridor':'passage','stairs':'passage','staircase':'passage','ramp':'passage','door':'passage'
    };
    const value = aliases[raw] || raw;
    return BASTION_PIN_KINDS.includes(value) ? value : 'feature';
  };
  const originalKindMeta = MapEditor.kindMeta.bind(MapEditor);
  MapEditor.kindMeta = function(kind) {
    const meta = {
      basic:{label:'Basic Facility',short:'Basic',cls:'pin-bastion-basic',color:'#7b8f70'},
      special:{label:'Special Facility',short:'Special',cls:'pin-bastion-special',color:'#b88a2f'},
      defence:{label:'Defence',short:'Defence',cls:'pin-bastion-defence',color:'#8a5f4a'},
      passage:{label:'Entrance / Passage',short:'Passage',cls:'pin-bastion-passage',color:'#4f7d92'},
      feature:{label:'Bastion Feature',short:'Feature',cls:'pin-bastion-feature',color:'#795b8f'}
    };
    return meta[kind] || originalKindMeta(kind);
  };
  const originalKindsForMap = MapEditor.kindsForMap.bind(MapEditor);
  MapEditor.kindsForMap = function(map) {
    return map?.chartType === 'bastion' ? BASTION_PIN_KINDS.slice() : originalKindsForMap(map);
  };
  MapEditor.kindOrder = [...new Set([...MapEditor.kindOrder,...BASTION_PIN_KINDS])];
  // v41.9: this used to set HOLD_MS = 1500, which applied to every chart in the
  // app rather than only bastion floor plans. Long-press timing now lives in
  // one place, MapEditor.HOLD_MS in 10b-map-editor.js.

  // Location-view photos belong only to geographic Place charts. A Bastion
  // floor plan may share a name with a Place, but must never inherit that
  // Place's gallery or Location-view assignment controls.
  const originalLocationGalleryForMap = MapEditor.locationGalleryForMap.bind(MapEditor);
  MapEditor.locationGalleryForMap = function() {
    return this.map()?.chartType === 'bastion' ? null : originalLocationGalleryForMap();
  };

  const originalDropAt = MapEditor._dropAt.bind(MapEditor);
  MapEditor._dropAt = function(clientX,clientY) {
    const map = this.map();
    if (!map || map.chartType !== 'bastion') return originalDropAt(clientX,clientY);
    const frac = this.fractionAt(clientX,clientY) || {x:0.5,y:0.5};
    const pin = {id:Utils.uid('pin'),x:frac.x,y:frac.y,label:'',kind:'feature',note:'',facilityId:'',facilityLevel:''};
    map.pins = map.pins || []; map.pins.push(pin);
    this.hidden.delete('feature'); this.showList = false; this.render(); this.queueSave('Added Bastion marker');
    setTimeout(() => Forms.mapPin(this.mapId,pin.id),60);
  };

  const originalCanViewMapPin = Utils.canViewMapPin?.bind(Utils);
  Utils.canViewMapPin = function(map,pin) {
    if (originalCanViewMapPin && !originalCanViewMapPin(map,pin)) return false;
    if (map?.chartType !== 'bastion' || App.isDM()) return true;
    const bastion = bastionFor(map.bastionId);
    if (!bastion || !visible(bastion)) return false;
    const facility = pin?.facilityId ? facilityFor(bastion,pin.facilityId) : null;
    if (facility?.status === 'Planned') return false;
    const needed = Number(facility?.level || pin?.facilityLevel || 5);
    return needed <= currentLevel();
  };
  // Place helpers must never interpret a Bastion floor plan as a same-name Place chart.
  if (typeof Utils.placeChartsForName === 'function') {
    Utils.placeChartsForName = function(name) {
      const key = Utils.codexEntityNameKey ? Utils.codexEntityNameKey(name) : Utils.locationKey(name);
      return (state.maps || []).filter(map => map.chartType === 'place' && visible(map)
        && (Utils.codexEntityNameKey ? Utils.codexEntityNameKey(map.name) : Utils.locationKey(map.name)) === key);
    };
  }
  const originalLocationLinkedChart = Components.locationLinkedChart.bind(Components);
  Components.locationLinkedChart = function(loc) {
    const chart = originalLocationLinkedChart(loc);
    return chart?.chartType === 'place' ? chart : ((state.maps || []).find(map => map.chartType === 'place' && Utils.locationKey(map.name) === Utils.locationKey(loc?.name) && visible(map)) || null);
  };

  // The old Place/chart collapse treated every non-World chart as a Place.
  // Keep Bastion charts distinct in note links and Connections.
  const originalDistinctMentionRefs = Utils.codexDistinctMentionRefs?.bind(Utils);
  if (originalDistinctMentionRefs) Utils.codexDistinctMentionRefs = function(refs,label='') {
    const rows = Array.isArray(refs) ? refs : [];
    const bastionMapRefs = rows.filter(ref => {
      if (ref?.type !== 'map') return false;
      return (state.maps || []).some(map => String(map.id) === String(ref.id) && map.chartType === 'bastion');
    });
    const base = originalDistinctMentionRefs(rows.filter(ref => !bastionMapRefs.includes(ref)),label);
    const result = [...(Array.isArray(base) ? base : [])];
    bastionMapRefs.forEach(ref => {
      if (!result.some(row => row.type === 'map' && String(row.id) === String(ref.id))) result.push({type:'map',id:String(ref.id)});
    });
    return result;
  };

  const originalCodexConnectionData = Utils.codexConnectionData?.bind(Utils);
  if (originalCodexConnectionData) Utils.codexConnectionData = function(ref) {
    const source = originalCodexConnectionData(ref);
    const categories = (source.categories || []).map(category => ({...category,items:(category.items || []).map(item => {
      if (item?.type !== 'map') return item;
      const map = (state.maps || []).find(row => String(row.id) === String(item.id));
      return map?.chartType === 'bastion' ? {...item,kind:'Bastion chart',status:'Bastion chart'} : item;
    })}));
    const map = ref?.type === 'map' ? (state.maps || []).find(row => String(row.id) === String(ref.id)) : null;
    let next = categories;
    if (map?.chartType === 'bastion') {
      next = categories.filter(category => !['location','locationViews'].includes(category.key));
      const bastion = bastionFor(map.bastionId);
      const item = bastion && visible(bastion) ? Utils.codexConnectionItemForRef?.('holding',bastion.id,'This chart is the Bastion floor plan',{kind:'Bastion',status:bastion.status || 'Bastion'}) : null;
      if (item) next.unshift({key:'holdings',title:'Bastion',group:'direct',tone:'gold',description:'The holding represented by this floor plan',items:[item]});
    }
    const unique = new Set(); let aliasCount = 0;
    next.forEach(category => (category.items || []).forEach(item => item?.alias ? aliasCount++ : unique.add(`${item?.type || ''}:${item?.id || ''}`)));
    return {...source,categories:next,totalRecords:unique.size,aliasCount,totalCategories:next.length,currentCount:next.filter(category => category.group !== 'past').reduce((sum,category) => sum + (category.items || []).filter(item => !item.alias).length,0),pastCount:next.filter(category => category.group === 'past').reduce((sum,category) => sum + (category.items || []).length,0)};
  };

  // Keep chart duplicate/repair identities separate across all three chart types.
  Utils.chartIdentityKey = function(nameOrMap,explicitType='') {
    const map = typeof nameOrMap === 'object' ? nameOrMap : null;
    const type = explicitType || map?.chartType || 'place';
    return `${type}:${Utils.locationKey(map ? map.name : nameOrMap)}`;
  };
  if (typeof Utils.chartRepairCandidates === 'function') {
    const originalChartRepairCandidates = Utils.chartRepairCandidates.bind(Utils);
    Utils.chartRepairCandidates = function(force=false) {
      return originalChartRepairCandidates(force).filter(candidate => {
        const target = (state.maps || []).find(map => String(map.id) === String(candidate.targetId));
        if (!target || target.chartType !== 'bastion') return true;
        return (candidate.sources || []).every(source => source.chartType === 'bastion' && String(source.bastionId || '') === String(target.bastionId || ''));
      });
    };
  }
  const originalArchiveChart = Utils.archiveChartLinkData?.bind(Utils);
  Utils.archiveChartLinkData = function(map) {
    if (map?.chartType !== 'bastion') return originalArchiveChart?.(map);
    state.chartLinkArchive = Array.isArray(state.chartLinkArchive) ? state.chartLinkArchive : [];
    const row = {
      id:String(map.id),name:clean(map.name),chartType:'bastion',bastionId:String(map.bastionId || ''),
      deletedAt:new Date().toISOString(),secret:false,
      secretKnownBy:[],
      locked:!!map.locked,pins:Utils.clone(map.pins || [])
    };
    state.chartLinkArchive = [row,...state.chartLinkArchive.filter(old => String(old.id) !== row.id)].slice(0,12);
  };

  // ---------- Map forms and actions ----------
  Forms.updateMapTypeFields = function() {
    const type = document.getElementById('mapChartType')?.value || 'place';
    const row = document.getElementById('mapBastionRow');
    if (row) row.hidden = type !== 'bastion';
    const secretPanel = document.querySelector('[data-secret-panel="mapSecret"]');
    if (secretPanel) secretPanel.hidden = type === 'bastion';
    const note = document.getElementById('mapTypeHelp');
    if (note) note.textContent = type === 'world'
      ? 'World charts use campaign-scale markers including Regions.'
      : type === 'bastion'
        ? 'Bastion charts are floor plans. Their facility markers unlock with the shared Bastion Level.'
        : 'Place charts use local markers and Location-view images.';
  };
  Forms.map = function(id='',opts={}) {
    const existing = id ? (state.maps || []).find(map => String(map.id) === String(id)) : null;
    if (id && !existing) return;
    if (existing && !visible(existing)) return App.toast('That secret chart is not shared with this profile.');
    const type = opts.chartType || existing?.chartType || 'place';
    const chosenBastionId = String(opts.bastionId || existing?.bastionId || '');
    const name = opts.name || existing?.name || '';
    const mapSrc = existing ? ImageCache.resolve('maps',existing) : '';
    const typeRow = App.isDM() ? `<div><label>Chart type</label><select id="mapChartType" onchange="Forms.updateMapTypeFields()">
      <option value="place" ${type === 'place' ? 'selected' : ''}>Place chart — island, town, dungeon, or local site</option>
      <option value="world" ${type === 'world' ? 'selected' : ''}>World chart — campaign-scale geography</option>
      <option value="bastion" ${type === 'bastion' ? 'selected' : ''}>Bastion chart — floor plan and facilities</option>
    </select><div class="row-sub" id="mapTypeHelp"></div></div>` : '';
    const bastionOptions = bastions().map(row => `<option value="${esc(row.id)}" ${String(row.id) === chosenBastionId ? 'selected' : ''}>${esc(row.name)}</option>`).join('');
    const bastionRow = App.isDM() ? `<div id="mapBastionRow" ${type === 'bastion' ? '' : 'hidden'}><label>Linked Bastion</label><select id="mapBastionId"><option value="">Choose a Bastion</option>${bastionOptions}</select><div class="row-sub">One Bastion chart can be linked to each Bastion.</div></div>` : '';
    const lockRow = (id && devMode) ? `<div class="lock-row"><label class="lock-toggle"><input type="checkbox" id="mapLocked" ${existing.locked ? 'checked' : ''}> 🔒 Lock map <span class="chip warn">dev</span></label><div class="row-sub">When locked, only developer mode can edit this chart.</div></div>` : '';
    const secret = Components.secretAccessFields ? Components.secretAccessFields(existing || {},'mapSecret') : '';
    Modal.open(id ? 'Edit Map' : 'Add Map', `<div class="form-grid">
      <div><label>Map name</label><input id="mapName" value="${esc(name)}" placeholder="e.g. Tidewater Rock Bastion" autocomplete="off"></div>
      ${typeRow}${bastionRow}
      <div><label for="mapNotes">Notes</label><textarea id="mapNotes">${esc(existing?.notes||'')}</textarea></div>
      <div><label>${id ? 'Replace image (optional)' : 'Map image'}</label><input id="mapImage" type="file" accept="image/*"></div>
      <div class="row-sub">Upload a photo, screenshot, or floor plan. Landscape images work best.</div>
      ${mapSrc ? `<div class="map-form-preview" style="background-image:url(&quot;${esc(Utils.safeImageUrl(mapSrc))}&quot;)"></div>` : ''}
      ${lockRow}
    </div>${secret}<div class="form-actions"><button class="button primary" onclick="Actions.saveMap('${esc(id)}')">Save Map</button>${id ? `<button class="button danger" onclick="Actions.deleteMap('${esc(id)}')">Delete</button>` : ''}</div>`);
    Forms.updateMapTypeFields();
  };
  Forms.bastionChart = function(bastionId) {
    const bastion = bastionFor(bastionId);
    if (!bastion || !visible(bastion)) return;
    const chart = chartForBastion(bastion);
    if (chart) { Modal.close(); MapEditor.open(chart.id); return; }
    if (!App.isDM()) return App.toast('The DM must add the Bastion chart first.');
    Forms.map('',{chartType:'bastion',bastionId:bastion.id,name:`${bastion.name} Bastion`});
  };

  Actions.saveMap = async function(id='') {
    const existing = id ? (state.maps || []).find(map => String(map.id) === String(id)) : null;
    const name = clean(document.getElementById('mapName')?.value) || 'Untitled Map';
    const file = document.getElementById('mapImage')?.files?.[0];
    let type = existing?.chartType || 'place';
    const typeEl = document.getElementById('mapChartType');
    if (typeEl && App.isDM()) type = ['world','place','bastion'].includes(typeEl.value) ? typeEl.value : 'place';
    if (!App.isDM() && type !== 'place') type = existing?.chartType || 'place';
    const bastionId = type === 'bastion' ? String(document.getElementById('mapBastionId')?.value || existing?.bastionId || '') : '';
    if (type === 'bastion' && !bastionFor(bastionId)) return App.toast('Choose the Bastion this chart belongs to.');
    if (!id && !file) return App.toast('Pick a map image first.');
    const duplicateName = (state.maps || []).find(map => String(map.id) !== String(id || '') && Utils.locationKey(map.name) === Utils.locationKey(name));
    if (duplicateName) return App.toast('A chart with that exact name already exists. Chart names must be unique.');
    if (type === 'bastion') {
      const other = (state.maps || []).find(map => String(map.id) !== String(id || '') && map.chartType === 'bastion' && String(map.bastionId) === bastionId);
      if (other) return App.toast('That Bastion already has a Bastion chart. Open or edit the existing chart instead.');
    }
    const beforeType = existing?.chartType || '';
    const beforeBastionId = existing?.bastionId || '';
    const map = existing || {id:Utils.uid('map'),createdDay:state.campaign.currentDay,pins:[],imageUrl:'',imagePath:''};
    map.name = name; map.chartType = type; map.bastionId = bastionId;
    if(document.getElementById('mapNotes'))map.notes=document.getElementById('mapNotes').value;
    map.orphanedBastionChart = false;
    if (type !== 'bastion') {
      delete map.bastionId;
      delete map.orphanedBastionChart;
      (map.pins || []).forEach(pin => {
        pin.kind = Utils.normalizeMapPinKind(pin.kind,type);
        delete pin.facilityId;
        delete pin.facilityLevel;
      });
    }
    if (file) {
      const blob = await ImageTools.compressMap(file);
      await ImageCache.set(ImageCache.cacheKey('maps',map.id),blob,await ImageCache.hashBlob(blob));
      map.hd = false;
    }
    const lockEl = document.getElementById('mapLocked');
    if (lockEl && devMode) map.locked = lockEl.checked;
    if (type !== 'bastion' && typeof Utils.readSecretAccess === 'function') Object.assign(map,Utils.readSecretAccess('mapSecret',map));
    if (type === 'bastion') {
      const bastion = bastionFor(bastionId);
      bastion.bastionChartId = map.id;
      // Bastion floor plans are shared with the party like the Bastion itself.
      map.secret = false; map.visible = true;
      map.secretKnownBy = []; map.secretCreatedBy = '';
    }
    if (beforeType === 'bastion' && (type !== 'bastion' || beforeBastionId !== bastionId)) {
      const old = bastionFor(beforeBastionId);
      if (old && String(old.bastionChartId) === String(map.id)) old.bastionChartId = '';
    }
    if (!existing) state.maps.push(map);
    Modal.close();
    await Actions.commit(existing ? 'Edited map' : 'Added map',{name,type:type === 'bastion' ? 'Bastion chart' : `${type} chart`});
    if (MapEditor.mapId === map.id) MapEditor.render();
  };

  const originalDeleteMap = Actions.deleteMap.bind(Actions);
  Actions.deleteMap = function(id) {
    const map = (state.maps || []).find(row => String(row.id) === String(id));
    if (!map || map.chartType !== 'bastion') return originalDeleteMap(id);
    if (!App.isDM()) return App.toast('Only the DM or Dev can delete a Bastion chart.');
    Modal.open('Delete Bastion chart', `<div class="form-grid"><div class="rule-note compact-rule">Delete <b>${esc(map.name)}</b>? The Bastion remains intact. Marker metadata is kept in the chart recovery archive.</div></div><div class="form-actions"><button class="button danger" onclick="Actions.confirmDeleteBastionChart('${esc(id)}')">Delete chart</button><button class="button secondary" onclick="Forms.map('${esc(id)}')">Cancel</button></div>`);
  };
  Actions.confirmDeleteBastionChart = async function(id) {
    const map = (state.maps || []).find(row => String(row.id) === String(id) && row.chartType === 'bastion');
    if (!map) return;
    Utils.archiveChartLinkData?.(map);
    const bastion = bastionFor(map.bastionId);
    if (bastion && String(bastion.bastionChartId) === String(map.id)) bastion.bastionChartId = '';
    state.maps = (state.maps || []).filter(row => String(row.id) !== String(map.id));
    if (map.imagePath) Cloud.deleteImage(map.imagePath);
    await ImageCache.delete(ImageCache.cacheKey('maps',map.id));
    if (MapEditor.mapId === map.id) MapEditor.close();
    Modal.close();
    await Actions.commit('Deleted Bastion chart',{bastion:bastion?.name || ''});
  };

  const originalMapCard = Components.mapCard.bind(Components);
  Components.mapCard = function(map,hero=false) {
    if (map.chartType !== 'bastion') return originalMapCard(map,hero);
    const visiblePins = (map.pins || []).filter(pin => !Utils.canViewMapPin || Utils.canViewMapPin(map,pin));
    const pinCount = visiblePins.length;
    const locked = map.locked ? '<span class="map-card-lock" title="Locked">🔒</span>' : '';
    const src = ImageCache.resolve('maps',map);
    const thumb = src
      ? `<div class="map-card-thumb" style="background-image:url(&quot;${esc(Utils.safeImageUrl(src))}&quot;)"></div>`
      : '';
    const dm = App.isDM();
    const pinBtn = `<button type="button" class="map-card-pin${Utils.isPinned(map) ? ' on' : ''}" aria-pressed="${Utils.isPinned(map)}" aria-label="${Utils.isPinned(map) ? 'Unpin' : 'Pin'} ${esc(map.name)}" onclick="Actions.toggleMapPin('${esc(map.id)}')"><svg viewBox="0 0 24 24"><path d="M9 4h6l-1 5 3 3v2h-4v6l-1 1-1-1v-6H7v-2l3-3z"></path></svg></button>`;
    return `<div class="map-card bastion-map-card${Utils.isPinned(map) ? ' pinned' : ''}${hero ? ' map-card-hero' : ''}"><button type="button" class="map-card-open" onclick="MapEditor.open('${esc(map.id)}')" aria-label="Open ${esc(map.name)}">${thumb}<div class="map-card-body"><div class="map-card-name">${esc(map.name)}${locked}</div><div class="map-card-sub">${Utils.isPinned(map) ? '📌 ' : ''}Bastion chart · ${pinCount} ${pinCount === 1 ? 'marker' : 'markers'}</div></div></button>${pinBtn}</div>`;
  };

  // ---------- Marker editing and marker action sheets ----------
  const originalMapPinForm = Forms.mapPin.bind(Forms);
  Forms.mapPin = function(mapId,pinId) {
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    if (!map || map.chartType !== 'bastion') return originalMapPinForm(mapId,pinId);
    const pin = (map.pins || []).find(row => String(row.id) === String(pinId));
    const bastion = bastionFor(map.bastionId);
    if (!pin || !bastion) return;
    const currentKind = Utils.normalizeMapPinKind(pin.kind,'bastion');
    const kindOptions = MapEditor.kindsForMap(map).map(kind => `<option value="${kind}" ${currentKind === kind ? 'selected' : ''}>${esc(MapEditor.kindMeta(kind).label)}</option>`).join('');
    const level = currentLevel();
    const facilityOptions = allFacilities(bastion).map(facility => {
      const locked = Number(facility.level || 5) > level;
      return `<option value="${esc(facility.id)}" ${String(pin.facilityId) === String(facility.id) ? 'selected' : ''}>${esc(facility.name)}${locked ? ` — Level ${facility.level}` : ''}</option>`;
    }).join('');
    Modal.open('Edit Bastion Marker', `<div class="form-grid">
      <div><label>Label</label><input id="pinLabel" value="${esc(pin.label)}" autocomplete="off"></div>
      <div><label>Marker type</label><select id="pinKind">${kindOptions}</select></div>
      <div><label>Linked facility</label><select id="pinFacility"><option value="">No linked facility</option>${facilityOptions}</select><div class="row-sub">Linked Special Facilities are hidden from players until the shared Bastion Level reaches their tier.</div></div>
      <div><label>Notes</label><textarea id="pinNote">${esc(pin.note)}</textarea></div>
    </div><div class="form-actions"><button class="button primary" onclick="Actions.saveMapPin('${esc(mapId)}','${esc(pinId)}')">Save Marker</button><button class="button danger" onclick="Actions.deleteMapPin('${esc(mapId)}','${esc(pinId)}')">Delete</button></div>`);
  };
  const originalSaveMapPin = Actions.saveMapPin.bind(Actions);
  Actions.saveMapPin = async function(mapId,pinId) {
    const map = (state.maps || []).find(row => String(row.id) === String(mapId));
    if (!map || map.chartType !== 'bastion') return originalSaveMapPin(mapId,pinId);
    const pin = (map.pins || []).find(row => String(row.id) === String(pinId));
    const bastion = bastionFor(map.bastionId);
    if (!pin || !bastion) return;
    pin.label = clean(document.getElementById('pinLabel')?.value) || 'Marker';
    pin.kind = Utils.normalizeMapPinKind(document.getElementById('pinKind')?.value,'bastion');
    pin.note = String(document.getElementById('pinNote')?.value || '');
    pin.facilityId = String(document.getElementById('pinFacility')?.value || '');
    const facility = facilityFor(bastion,pin.facilityId);
    pin.facilityLevel = facility ? Number(facility.level || 5) : '';
    if (facility) {
      if (!clean(document.getElementById('pinLabel')?.value)) pin.label = facility.name;
      pin.kind = facility.facilityType === 'special' ? 'special' : 'basic';
    }
    Modal.close();
    await Actions.commit('Edited Bastion marker',{label:pin.label,bastion:bastion.name});
    if (MapEditor.mapId === mapId) MapEditor.render();
  };

  Components.bastionFacilityDetail = function(bastion,facility) {
    if (!bastion || !facility) return '<div class="empty">Facility not found.</div>';
    const locked = Number(facility.level || 5) > currentLevel();
    const relatedOrders = (bastion.orders || []).filter(order => String(order.facilityId) === String(facility.id)).sort((a,b) => Utils.int(b.startDay)-Utils.int(a.startDay));
    const orderRows = relatedOrders.slice(0,5).map(order => `<div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${esc(order.order)}${order.target ? ` · ${esc(order.target)}` : ''}</span><span class="lrow-sub">Day ${order.startDay} → ${order.dueDay}${order.result ? ` · ${esc(order.result)}` : ''}</span></span></span><span class="chip ${orderStatus(order) === 'Ready' ? 'warn' : order.status === 'Completed' ? 'ok' : ''}">${esc(orderStatus(order))}</span></div>`).join('');
    return `<article class="bastion-facility-detail${locked ? ' is-locked' : ''}"><header><div><span class="holding-kind">${facility.facilityType === 'special' ? `Level ${facility.level} Special Facility` : `${facility.space} Basic Facility`}</span><h3>${esc(facility.name)}</h3></div>${locked ? `<span class="chip warn">Locked until Level ${facility.level}</span>` : ''}</header><div class="bastion-facility-chips">${facility.order ? `<span class="chip">${esc(facility.order)}</span>` : ''}${facility.source ? `<span class="chip">${esc(facility.source)}${facility.sourcePage && facility.sourcePage !== '—' ? ` · p. ${esc(facility.sourcePage)}` : ''}</span>` : ''}<span class="chip">${esc(facility.space || 'Roomy')}</span>${facility.hirelings != null ? `<span class="chip">${Utils.int(facility.hirelings)} hireling${Utils.int(facility.hirelings) === 1 ? '' : 's'}</span>` : ''}<span class="chip ${facility.status === 'Active' ? 'ok' : 'warn'}">${esc(facility.status || 'Active')}</span>${facility.haunted ? '<span class="chip warn">Haunted</span>' : ''}</div>${facility.prerequisite && facility.prerequisite !== 'None' ? `<div class="rule-note compact-rule"><b>Prerequisite:</b> ${esc(facility.prerequisite)}</div>` : ''}${facility.summary ? `<p>${esc(facility.summary)}</p>` : ''}${facility.variant ? `<p><b>Configured as:</b> ${esc(facility.variant)}</p>` : ''}${facility.notes ? `<p>${Utils.nl(facility.notes)}</p>` : ''}<section><h4>Recent orders</h4><div class="lrow-list">${orderRows || '<div class="empty empty-compact">No orders recorded for this facility.</div>'}</div></section><div class="form-actions">${facility.facilityType === 'special' ? `<button class="button primary" onclick="Forms.specialFacility('${esc(bastion.id)}','${esc(facility.id)}')">Edit Facility</button>` : ''}<button class="button secondary" onclick="Modal.back()">Back</button></div></article>`;
  };
  App.openBastionFacility = function(bastionId,facilityId) {
    const bastion = bastionFor(bastionId); const facility = facilityFor(bastion,facilityId);
    if (!bastion || !facility || !visible(bastion)) return;
    if (!App.isDM() && (Number(facility.level || 5) > currentLevel() || facility.status === 'Planned')) return App.toast('That facility is not available at the current Bastion Level.');
    App.openSheet(facility.name,Components.bastionFacilityDetail(bastion,facility));
  };

  const originalOpenPinMenu = MapEditor.openPinMenu.bind(MapEditor);
  MapEditor.openPinMenu = function(pinOrId) {
    const map = this.map(); const pin = typeof pinOrId === 'string' ? this.pin(pinOrId) : pinOrId;
    if (!map || !pin) return;
    if (map.chartType === 'bastion') {
      const bastion = bastionFor(map.bastionId);
      if (!bastion) return originalOpenPinMenu(pin);
      if (!visible(bastion)) return;
      const facility = pin.facilityId ? facilityFor(bastion,pin.facilityId) : null;
      const meta = this.kindMeta(Utils.normalizeMapPinKind(pin.kind,'bastion'));
      const actions = [
        facility ? `<button class="marker-primary-action" onclick="App.openBastionFacility('${esc(bastion.id)}','${esc(facility.id)}')"><span aria-hidden="true">▣</span><b>Open Facility</b><small>${esc(facility.name)}</small></button>` : '',
        `<button class="marker-primary-action" onclick="App.openHolding('${esc(bastion.id)}')"><span aria-hidden="true">⌂</span><b>Open Bastion</b><small>${esc(bastion.name)}</small></button>`,
        App.isDM() ? `<button class="marker-primary-action" onclick="Forms.mapPin('${esc(map.id)}','${esc(pin.id)}')"><span aria-hidden="true">✎</span><b>Edit Marker</b><small>Type, facility link, and notes</small></button>` : ''
      ].filter(Boolean).join('');
      this.highlightContextPin?.(pin.id);
      return Modal.open(pin.label || 'Bastion marker', `<article class="marker-action-sheet marker-action-sheet-v4017"><header class="marker-action-head"><span class="map-list-dot ${esc(meta.cls)}"></span><div><h3>${esc(pin.label || 'Marker')}</h3><p>${esc(map.name)}</p><div class="marker-menu-summary"><span class="marker-menu-summary-chip">${esc(meta.label)}</span>${facility ? `<span class="marker-menu-summary-chip">${esc(facility.status || 'Active')}</span>` : ''}</div></div></header><div class="marker-primary-actions">${actions}</div>${pin.note ? `<div class="rule-note compact-rule">${Utils.nl(pin.note)}</div>` : ''}</article>`);
    }
    originalOpenPinMenu(pin);
    const bastion = Components.bastionForMapPin(map,pin);
    if (!bastion) return;
    const actionWrap = document.querySelector('#modal .marker-primary-actions');
    if (actionWrap && !actionWrap.querySelector('[data-open-bastion]')) {
      actionWrap.insertAdjacentHTML('afterbegin',`<button class="marker-primary-action" data-open-bastion onclick="App.openHolding('${esc(bastion.id)}')"><span aria-hidden="true">⌂</span><b>Open Bastion</b><small>${esc(bastion.name)}</small></button>`);
    }
  };

  // ---------- Bastion cards and detail ----------
  Components.bastionCard = function(bastion) {
    const level = currentLevel();
    const activeFacilities = liveSpecial(bastion).filter(row => Number(row.level || 5) <= level && row.status !== 'Planned');
    const cap = facilityCap(level);
    const chart = chartForBastion(bastion);
    const geo = Components.bastionGeographicPin(bastion);
    const activeOrders = (bastion.orders || []).filter(order => order.status !== 'Completed');
    const ready = activeOrders.filter(order => orderStatus(order) === 'Ready').length;
    return `<article class="card compact bastion-card"><button type="button" class="holding-card-open" onclick="App.openHolding('${esc(bastion.id)}')" aria-label="Open ${esc(bastion.name)} Bastion"><div class="bastion-card-head"><div><div class="holding-kind">Bastion</div><div class="row-title clamp-title">${esc(bastion.name)}</div><div class="row-sub">${esc(bastion.status || 'Active')}${bastion.location ? ` · ${esc(bastion.location)}` : ''}</div></div><span class="holding-open-chevron" aria-hidden="true">›</span></div><div class="bastion-card-metrics"><span class="island-chip">${activeFacilities.length}/${cap} special</span><span class="island-chip">${Utils.int(bastion.defenders)} defenders</span><span class="island-chip">${Utils.int(bastion.crew)} stationed</span>${ready ? `<span class="island-chip is-ready">${ready} ready</span>` : ''}</div>${Components.bastionFacilityStrip(bastion, activeFacilities, cap)}<div class="bastion-link-strip"><span class="holding-link-chip ${geo ? 'is-linked' : 'is-unlinked'}">${geo ? `Map · ${esc(geo.pin.label)}` : 'No geographic marker'}</span><span class="holding-link-chip ${chart ? 'is-linked' : 'is-unlinked'}">${chart ? 'Bastion chart linked' : 'No Bastion chart'}</span></div></button>${bastion.notes ? `<div class="island-notes line-clamp-2" id="bastionnotes-${esc(bastion.id)}">${Utils.nl(bastion.notes)}</div><button type="button" class="notes-toggle" data-target="bastionnotes-${esc(bastion.id)}" onclick="App.toggleNotes(this)">More</button>` : ''}<div class="list-actions">${bastionTurnButton(bastion.id,true)}<button class="button small" onclick="Forms.bastion('${esc(bastion.id)}')">Edit</button></div></article>`;
  };
  Components.bastionOrdersBoard = function(bastion) {
    const orders = (bastion.orders || []).slice().sort((a,b) => (a.status === 'Completed') - (b.status === 'Completed') || Utils.int(b.startDay)-Utils.int(a.startDay));
    const rows = orders.map(order => {
      const status = orderStatus(order);
      return `<div class="bastion-order-row"><div><div class="row-title">${esc(order.order)}${order.facilityName ? ` · ${esc(order.facilityName)}` : ''}</div><div class="row-sub">Day ${order.startDay} → ${order.dueDay}${order.target ? ` · ${esc(order.target)}` : ''}${order.result ? ` · ${esc(order.result)}` : ''}</div></div><div class="bastion-order-end"><span class="chip ${status === 'Ready' ? 'warn' : status === 'Completed' ? 'ok' : ''}">${esc(status)}</span>${status !== 'Completed' ? `<button class="button mini" onclick="Forms.resolveBastionOrder('${esc(bastion.id)}','${esc(order.id)}')">Resolve</button>` : ''}</div></div>`;
    }).join('');
    return `<details class="compact-board bastion-board" ${Board.attr(`bastion-orders-${bastion.id}`,false)}><summary><span>Orders</span><span class="chip">${orders.length}</span></summary><div class="board-body"><div class="bastion-order-list">${rows || '<div class="empty empty-compact">No orders recorded.</div>'}</div></div></details>`;
  };
  Components.bastionTurnHistory = function(bastion) {
    const turns = (state.bastionTurns || []).filter(turn => (turn.entries || []).some(entry => String(entry.bastionId) === String(bastion.id))).sort((a,b) => Utils.int(b.day)-Utils.int(a.day) || String(b.at).localeCompare(String(a.at)));
    const rows = turns.slice(0,20).map(turn => {
      const actor = rosterById(turn.actorRosterId) || {name:turn.actorName,character:turn.actorCharacter};
      const entry = turn.entries.find(row => String(row.bastionId) === String(bastion.id));
      const orderNames = (entry.orderIds || []).map(id => (bastion.orders || []).find(order => String(order.id) === String(id))).filter(Boolean).map(order => `${order.order}${order.facilityName ? ` · ${order.facilityName}` : ''}`);
      const eventText = entry.maintain
        ? `${turn.automatic ? 'Automatic Maintain' : 'Maintain'} · ${entry.event ? `event: ${entry.event}` : 'Bastion Event due'}`
        : '';
      return `<button type="button" class="lrow bastion-turn-row" onclick="App.openBastionTurn('${esc(turn.id)}')"><span class="bastion-turn-avatar">${Components.secretPersonAvatar ? Components.secretPersonAvatar(actor) : esc((actor.name || '?')[0])}</span><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">Day ${turn.day} · ${esc(actorLabel(actor))}${turn.override ? ' · DM override' : ''}</span><span class="lrow-sub">${esc([eventText,...orderNames].filter(Boolean).join(' · ') || 'No orders')}</span></span></span><span class="lrow-chevron">›</span></button>`;
    }).join('');
    return `<details class="compact-board bastion-board" ${Board.attr(`bastion-turns-${bastion.id}`,false)}><summary><span>Turn History</span><span class="chip">${turns.length}</span></summary><div class="board-body"><div class="lrow-list">${rows || '<div class="empty empty-compact">No Bastion Turns recorded.</div>'}</div></div></details>`;
  };
  Components.bastionDetailCard = function(bastion) {
    const level = currentLevel(); const cap = facilityCap(level);
    const activeSpecial = liveSpecial(bastion).filter(row => Number(row.level || 5) <= level && row.status !== 'Planned');
    const lockedSpecial = liveSpecial(bastion).filter(row => Number(row.level || 5) > level || row.status === 'Planned');
    const retiredSpecial = (bastion.specialFacilities || []).filter(isRetired);
    const chart = chartForBastion(bastion); const ref = Components.holdingReference(bastion); const geo = ref.geo || ref.world;
    const basicRows = (bastion.basicFacilities || []).map(row => `<button type="button" class="bastion-facility-row" onclick="App.openBastionFacility('${esc(bastion.id)}','${esc(row.id)}')"><span><b>${esc(row.name)}</b><small>${esc(row.space)} · ${esc(row.status || 'Active')}</small></span><span class="lrow-chevron">›</span></button>`).join('');
    const specialRows = [...activeSpecial,...(App.isDM() ? lockedSpecial : [])].map(row => {
      const locked = Number(row.level || 5) > level || row.status === 'Planned';
      const lockedLabel = row.status === 'Planned' ? 'Planned' : 'Locked';
      return `<button type="button" class="bastion-facility-row${locked ? ' is-locked' : ''}" onclick="App.openBastionFacility('${esc(bastion.id)}','${esc(row.id)}')"><span><b>${esc(row.name)}</b><small>Level ${row.level} · ${esc(row.order)} · ${esc(row.status || 'Active')}</small></span>${locked ? `<span class="chip warn">${lockedLabel}</span>` : '<span class="lrow-chevron">›</span>'}</button>`;
    }).join('');
    // Facilities dropped from the catalogue are shown to the DM only, clearly
    // marked, so a campaign that used them can still see its own history.
    const retiredRows = App.isDM() && retiredSpecial.length
      ? `<div class="bastion-retired-note">${retiredSpecial.length} facilit${retiredSpecial.length === 1 ? 'y was' : 'ies were'} removed from the catalogue and retired: ${retiredSpecial.map(row => esc(row.name)).join(', ')}. They hold no slot and take no orders.</div>`
      : '';
    const connectionHub = Components.codexConnectionsHub ? Components.codexConnectionsHub({type:'holding',id:bastion.id}) : '';
    return `<article class="ship-detail-card holding-detail-card bastion-detail-card"><header class="ship-detail-head"><div><div class="holding-kind">Bastion</div><div class="ship-detail-title">${esc(bastion.name)}</div><div class="ship-detail-port">${esc(bastion.status || 'Active')}${bastion.location ? ` · ${esc(bastion.location)}` : ''}</div></div><span class="bastion-level-emblem">Level ${level}</span></header><div class="ship-detail-facts"><span class="island-chip">${activeSpecial.length}/${cap} special facilities</span><span class="island-chip">${Utils.int(bastion.defenders)} defenders</span><span class="island-chip">${Utils.int(bastion.crew)} stationed crew</span><span class="island-chip">${Utils.int(bastion.defensiveWalls)} wall squares</span></div><div class="bastion-primary-actions">${bastionTurnButton(bastion.id,false)}${geo ? `<button class="button secondary" onclick="App.openHoldingWorldMap('${esc(bastion.id)}')">Show on Map</button>` : ''}<button class="button secondary" onclick="Forms.bastionChart('${esc(bastion.id)}')">${chart ? 'Open Bastion Chart' : App.isDM() ? 'Add Bastion Chart' : 'Chart unavailable'}</button></div>${bastion.notes ? `<section class="ship-detail-notes">${Utils.codexNote(bastion.notes,{type:'holding',id:bastion.id,location:bastion.location})}</section>` : ''}<details class="compact-board bastion-board" ${Board.attr(`bastion-basic-${bastion.id}`,false)}><summary><span>Basic Facilities</span><span class="chip">${(bastion.basicFacilities || []).length}</span></summary><div class="board-body"><div class="bastion-facility-list">${basicRows || '<div class="empty empty-compact">No basic facilities recorded.</div>'}</div><div class="list-actions"><button class="button small" onclick="Forms.basicFacility('${esc(bastion.id)}')">Add Basic Facility</button></div></div></details><details class="compact-board bastion-board" ${Board.attr(`bastion-special-${bastion.id}`,false)}><summary><span>Special Facilities</span><span class="chip">${activeSpecial.length}/${cap}</span></summary><div class="board-body"><div class="bastion-facility-list">${specialRows || '<div class="empty empty-compact">No special facilities selected.</div>'}</div>${retiredRows}<div class="list-actions"><button class="button small" onclick="Forms.manageBastionFacilities('${esc(bastion.id)}')">Manage Special Facilities</button></div></div></details>${Components.bastionOrdersBoard(bastion)}${Components.bastionTurnHistory(bastion)}<details class="compact-board bastion-board" ${Board.attr(`bastion-people-${bastion.id}`,false)}><summary><span>Defences & People</span><span class="chip">${Utils.int(bastion.defenders) + Utils.int(bastion.crew)}</span></summary><div class="board-body"><div class="bastion-defence-grid"><div><span>Defenders</span><b>${Utils.int(bastion.defenders)}</b></div><div><span>Stationed crew</span><b>${Utils.int(bastion.crew)}</b></div><div><span>Defensive wall</span><b>${Utils.int(bastion.defensiveWalls)} squares</b></div><div><span>Facility hirelings</span><b>${activeSpecial.reduce((sum,row) => sum + Utils.int(row.hirelings),0)}</b></div></div>${bastion.features ? `<div class="rule-note compact-rule">${Utils.nl(bastion.features)}</div>` : ''}</div></details>${connectionHub}<div class="ship-detail-actions holding-detail-actions"><button class="button" onclick="Forms.bastion('${esc(bastion.id)}')">Edit Bastion</button>${App.isDM() ? `<button class="button danger" onclick="Actions.deleteBastion('${esc(bastion.id)}')">Delete Bastion</button>` : ''}</div></article>`;
  };

  App.openHolding = function(id) {
    const row = (state.fleet || []).find(item => String(item.id) === String(id));
    if (!row || !visible(row)) return row ? App.toast('That secret is not shared with this profile.') : undefined;
    if (isBastion(row)) return App.openSheet(row.name || 'Bastion',Components.bastionDetailCard(row));
    App.openSheet(row.name || 'Fleet Ship',Components.holdingDetailCard(row));
  };

  // ---------- Holdings screen ----------
  Components.bastionScheduleBanner = function() {
    const timing = App.bastionTurnTiming();
    const status = timing.available ? 'Available now' : `${timing.daysRemaining} campaign day${timing.daysRemaining === 1 ? '' : 's'} remaining`;
    // v41.14: the app does not roll or resolve Bastion Events. This pill only
    // says one is owed and who for; the DM rolls it at the table. Tapping it
    // opens the d100 table as a read-only reference.
    const due = timing.eventsDue || [];
    const names = due.map(bastion => bastion.name).filter(Boolean);
    const who = names.length > 2 ? `${names.slice(0,2).join(', ')} +${names.length - 2}` : names.join(' · ');
    const pending = due.length
      ? `<button type="button" class="bastion-schedule-alert" onclick="Forms.bastionEventsTable()">⚑ Bastion Event due${who ? ` · ${esc(who)}` : ''}${timing.eventTurn ? ` · Day ${timing.eventTurn.day}` : ''}</button>`
      : '';
    return `<div class="bastion-schedule-banner${timing.available ? ' is-due' : ''}"><div><span>Group Bastion Turn</span><b>Day ${timing.dueDay}</b><small>${status}. The cycle repeats every 7 campaign days; a missed turn becomes automatic Maintain when the campaign advances beyond its due day.</small>${pending}</div><div class="bastion-schedule-actions">${bastionTurnButton('',false)}<button class="button secondary" onclick="Forms.bastionEventsTable()">Events Table</button></div></div>`;
  };

  // v41.14: the d100 table is kept as a lookup only — the app neither rolls on
  // it nor records what came up. Open to everyone; it is a rulebook table, and
  // the "event due" notice it explains is visible to the whole party.
  Forms.bastionEventsTable = function() {
    const timing = App.bastionTurnTiming();
    const due = timing.eventsDue || [];
    const notice = due.length
      ? `<div class="rule-note compact-rule"><b>A Bastion Event is due</b> for ${due.map(b => esc(b.name)).join(', ')}${timing.eventTurn ? `, which ran Maintain on Day ${timing.eventTurn.day}` : ''}. Roll 1d100 and resolve it at the table.</div>`
      : '<div class="rule-note compact-rule">Nothing owed right now. An event becomes due for each Bastion that runs Maintain on a Bastion Turn.</div>';
    const rows = BASTION_EVENTS.map(([min,max,label]) =>
      `<div class="bevt-row"><span class="bevt-range">${min === max ? min : `${min}–${max}`}</span><span class="bevt-name">${esc(label)}</span></div>`).join('');
    App.openSheet('Bastion Events · d100', `<div class="bevt">
      ${notice}
      <div class="bevt-table">${rows}</div>
      <div class="bevt-foot">Outcomes are in the DMG'24 Bastion Events table. The app records neither the roll nor the result.</div>
    </div>`);
  };


  Render.holdings = function() {
    const fleet = ships(); const visibleBastions = bastions();
    const level = currentLevel(); const cap = facilityCap(level);
    const body = holdingsPane === 'fleet'
      ? `<section class="holding-section"><div class="section-title"><h3>Fleet</h3><span class="hint">${fleet.length}</span></div><div class="holding-grid">${fleet.map(row => Components.holdingCard(row)).join('') || '<div class="empty">No fleet ships yet.</div>'}</div></section>`
      : `<section class="holding-section"><div class="section-title"><h3>Bastions</h3><span class="hint">Party holdings</span></div><div class="bastion-level-banner"><div><span>Shared Bastion Level</span><b>Level ${level}</b><small>${cap} special facilities per Bastion</small></div><div class="bastion-level-actions"><button class="button small secondary" onclick="App.openFacilityReference()">Facility Reference</button>${App.isDM() ? `<button class="button small" onclick="Forms.bastionLevel()">Change Level</button>` : ''}</div></div>${Components.bastionScheduleBanner()}<div class="holding-grid bastion-grid">${visibleBastions.map(row => Components.bastionCard(row)).join('') || '<div class="empty">No Bastions yet.</div>'}</div></section>`;
    document.getElementById('screen-holdings').innerHTML = `<div class="screen-title holdings-title"><div><h2>Holdings</h2><p class="screen-intro">The party’s fleet and map-linked Bastions.</p></div><div class="button-row holding-actions">${holdingsPane === 'fleet' ? `<button class="button small primary" onclick="Forms.fleet('', 'Ship')">Add Ship</button>` : App.isDM() ? `<button class="button small primary" onclick="Forms.bastion()">Add Bastion</button>` : ''}</div></div><div class="tile-grid holdings-metrics">${Components.metric('Fleet Ships',fleet.length,'tracked vessels')}${Components.metric('Bastions',visibleBastions.length,'party locations')}${Components.metric('Bastion Level',level,`${cap} special facilities`)}</div><div class="status-chips holdings-tabs" role="tablist" aria-label="Holdings sections"><button type="button" class="fchip${holdingsPane === 'fleet' ? ' active' : ''}" onclick="App.switchHoldingsPane('fleet')">Fleet <span class="fcount">${fleet.length}</span></button><button type="button" class="fchip${holdingsPane === 'bastions' ? ' active' : ''}" onclick="App.switchHoldingsPane('bastions')">Bastions <span class="fcount">${visibleBastions.length}</span></button></div>${body}`;
    requestAnimationFrame(() => App.pruneNotesToggles());
  };

  // ---------- Bastion forms ----------
  const geographicOptions = selected => {
    const options = [];
    geographicMaps().filter(visible).forEach(map => (map.pins || []).forEach(pin => {
      if (Utils.canViewMapPin && !Utils.canViewMapPin(map,pin)) return;
      const value = `${map.id}::${pin.id}`;
      options.push(`<option value="${esc(value)}" ${selected === value ? 'selected' : ''}>${esc(pin.label || 'Unnamed marker')} — ${esc(map.name)}</option>`);
    }));
    return options.join('');
  };
  Forms.bastion = function(id='') {
    // v41.23: any player can edit an existing Bastion — crew, defenders, walls
    // and notes change at the table and shouldn't wait on the DM. Creating one
    // is still a DM act, as is deleting.
    if (!id && !App.isDM()) return App.toast('Only the DM or Dev can add a Bastion.');
    const row = id ? bastionFor(id) : null;
    const bastion = row || {name:'',status:'Active',location:'',crew:0,defenders:0,defensiveWalls:0,features:'',notes:'',linkedLocationId:'',linkedPlaceName:'',linkedMapId:'',linkedPinId:'',referenceDisabled:false};
    const selectedGeo = bastion.linkedMapId && bastion.linkedPinId ? `${bastion.linkedMapId}::${bastion.linkedPinId}` : 'auto';
    const placeOptions = (state.locations || []).filter(visible).slice().sort((a,b) => clean(a.name).localeCompare(clean(b.name),undefined,{sensitivity:'base'})).map(loc => `<option value="${esc(loc.id)}" ${String(loc.id) === String(bastion.linkedLocationId) ? 'selected' : ''}>${esc(loc.name)}</option>`).join('');
    Modal.open(id ? 'Edit Bastion' : 'Add Bastion', `<div class="modal-form-grid"><div class="span-2"><label>Name</label><input id="bastionName" value="${esc(bastion.name)}" autocomplete="off" placeholder="e.g. Tidewater Rock"></div><div><label>Status</label><input id="bastionStatus" value="${esc(bastion.status || 'Active')}"></div><div><label>Location</label><input id="bastionLocation" data-free-suggest="locations" autocomplete="off" value="${esc(bastion.location)}"></div><div><label>Stationed crew</label><input id="bastionCrew" type="number" min="0" value="${Utils.int(bastion.crew)}"></div><div><label>Bastion Defenders</label><input id="bastionDefenders" type="number" min="0" value="${Utils.int(bastion.defenders)}"></div><div><label>Defensive wall squares</label><input id="bastionWalls" type="number" min="0" value="${Utils.int(bastion.defensiveWalls)}"></div><div><label>Place record</label><select id="bastionLocationId"><option value="">Smart match by name</option>${placeOptions}</select></div><div class="span-2"><label>Geographic marker</label><select id="bastionGeo"><option value="auto" ${selectedGeo === 'auto' ? 'selected' : ''}>Smart match — exact Bastion name</option><option value="none" ${bastion.referenceDisabled ? 'selected' : ''}>No map link</option>${geographicOptions(selectedGeo)}</select><div class="field-help">A manually assigned marker stays linked if either name changes. Otherwise, an exact marker-name match links automatically.</div></div><div class="span-2"><label>Defences, hirelings, and notable features</label><textarea id="bastionFeatures">${esc(bastion.features)}</textarea></div><div class="span-2"><label>Notes</label><textarea id="bastionNotes">${esc(bastion.notes)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveBastion('${esc(id)}')">Save Bastion</button>${id ? `<button class="button secondary" onclick="Forms.manageBastionFacilities('${esc(id)}')">Special Facilities</button>` : ''}</div>`);
  };
  Actions.saveBastion = async function(id='') {
    if (!id && !App.isDM()) return;
    const name = clean(document.getElementById('bastionName')?.value);
    if (!name) return App.toast('Enter a Bastion name.');
    const duplicate = (state.fleet || []).find(row => isBastion(row) && String(row.id) !== String(id || '') && Utils.locationKey(row.name) === Utils.locationKey(name));
    if (duplicate) return App.toast('A Bastion with that exact name already exists.');
    const row = id ? bastionFor(id) : {id:Utils.uid('bastion'),kind:'Bastion',basicFacilities:[],specialFacilities:[],orders:[]};
    if (!row) return;
    const oldMapId = row.linkedMapId, oldPinId = row.linkedPinId;
    row.name = name;
    row.status = clean(document.getElementById('bastionStatus')?.value) || 'Active';
    row.location = Utils.canonicalLocation(document.getElementById('bastionLocation')?.value || name);
    row.crew = Math.max(0,Utils.int(document.getElementById('bastionCrew')?.value));
    row.defenders = Math.max(0,Utils.int(document.getElementById('bastionDefenders')?.value));
    row.defensiveWalls = Math.max(0,Utils.int(document.getElementById('bastionWalls')?.value));
    // Whether the wall fully encloses the site decides the −2 dice on attacks.
    row.wallsEnclose = document.getElementById('bastionWallsEnclose')?.checked === true;
    row.features = String(document.getElementById('bastionFeatures')?.value || '');
    row.notes = String(document.getElementById('bastionNotes')?.value || '');
    row.linkedLocationId = String(document.getElementById('bastionLocationId')?.value || '');
    row.linkedPlaceName = row.linkedLocationId ? ((state.locations || []).find(loc => String(loc.id) === row.linkedLocationId)?.name || '') : '';
    const geo = String(document.getElementById('bastionGeo')?.value || 'auto');
    row.referenceDisabled = geo === 'none'; row.linkedMapId = ''; row.linkedPinId = '';
    if (!['auto','none'].includes(geo)) [row.linkedMapId,row.linkedPinId] = geo.split('::');
    delete row.secret; delete row.visible; delete row.secretKnownBy; delete row.secretCreatedBy;
    normaliseBastion(row);
    if (!id) state.fleet.push(row);
    // Clear stale explicit pin metadata, then write the new stable assignment.
    const oldMap = (state.maps || []).find(map => String(map.id) === String(oldMapId));
    const oldPin = oldMap?.pins?.find(pin => String(pin.id) === String(oldPinId));
    if (oldPin && String(oldPin.bastionId || '') === String(row.id)) oldPin.bastionId = '';
    const newMap = (state.maps || []).find(map => String(map.id) === String(row.linkedMapId));
    const newPin = newMap?.pins?.find(pin => String(pin.id) === String(row.linkedPinId));
    if (newPin) newPin.bastionId = row.id;
    const chart = chartForBastion(row);
    if (chart) {
      chart.secret = false; chart.visible = true; chart.secretKnownBy = []; chart.secretCreatedBy = '';
    }
    Modal.close();
    await Actions.commit(id ? 'Edited Bastion' : 'Added Bastion',{name:row.name});
    holdingsPane = 'bastions';
  };
  Actions.deleteBastion = function(id) {
    if (!App.isDM()) return;
    const row = bastionFor(id); if (!row) return;
    const chart = chartForBastion(row);
    Modal.open('Delete Bastion', `<div class="form-grid"><div class="rule-note compact-rule">Delete <b>${esc(row.name)}</b>? Its Bastion Turn history and active orders will also be removed.${chart ? ' The linked Bastion chart will remain as an unlinked chart unless you delete it separately.' : ''}</div></div><div class="form-actions"><button class="button danger" onclick="Actions.confirmDeleteBastion('${esc(id)}')">Delete Bastion</button><button class="button secondary" onclick="App.openHolding('${esc(id)}')">Cancel</button></div>`);
  };
  Actions.confirmDeleteBastion = async function(id) {
    // v41.66: the confirm step is the one that actually destroys the record, so
    // it carries its own clearance check rather than trusting whoever called it.
    if (!App.isDM()) return App.toast('Only the DM can delete a Bastion.');
    const row = bastionFor(id); if (!row) return;
    (state.maps || []).forEach(map => (map.pins || []).forEach(pin => { if (String(pin.bastionId || '') === String(id)) pin.bastionId = ''; }));
    const chart = chartForBastion(row);
    if (chart) {
      chart.bastionId = '';
      chart.orphanedBastionChart = true;
      chart.chartType = 'bastion';
    }
    state.fleet = (state.fleet || []).filter(item => String(item.id) !== String(id));
    state.bastionTurns = (state.bastionTurns || []).map(turn => ({...turn,entries:(turn.entries || []).filter(entry => String(entry.bastionId) !== String(id))})).filter(turn => turn.entries.length);
    Modal.close();
    await Actions.commit('Deleted Bastion',{name:row.name});
  };

  Forms.bastionLevel = function() {
    if (!App.isDM()) return;
    const level = currentLevel();
    Modal.open('Shared Bastion Level', `<div class="form-grid"><div class="rule-note compact-rule">This campaign-wide level controls every Bastion’s active special-facility capacity, available facilities, and player-visible facility pins. Existing higher-tier facilities remain saved if the level is lowered.</div><div class="bastion-level-picker">${LEVEL_TIERS.map(tier => `<label class="bastion-level-option${tier === level ? ' is-current' : ''}"><input type="radio" name="bastionLevel" value="${tier}" ${tier === level ? 'checked' : ''}><b>Level ${tier}</b><span>${LEVEL_CAPACITY[tier]} special facilities</span></label>`).join('')}</div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveBastionLevel()">Save Level</button></div>`);
  };
  Actions.saveBastionLevel = async function() {
    if (!App.isDM()) return;
    const level = tierFor(document.querySelector('input[name="bastionLevel"]:checked')?.value || 5);
    const old = currentLevel(); state.bastionLevel = level;
    if (level > old) {
      bastions().forEach(bastion => (bastion.specialFacilities || []).forEach(facility => {
        if (facility.status === 'Planned' && Number(facility.level || 5) <= level) facility.status = 'Active';
      }));
    }
    Modal.close(); await Actions.commit('Changed shared Bastion Level',{from:old,to:level,capacity:facilityCap(level)});
    App.toast(`Bastion Level set to ${level}.`);
  };

  Forms.basicFacility = function(bastionId,facilityId='') {
    const bastion = bastionFor(bastionId); if (!bastion) return;
    const facility = facilityId ? (bastion.basicFacilities || []).find(row => String(row.id) === String(facilityId)) : {name:'Bedroom',space:'Roomy',status:'Active',notes:''};
    Modal.open(facilityId ? 'Edit Basic Facility' : 'Add Basic Facility', `<div class="form-grid"><div><label>Facility</label><select id="basicFacilityName">${BASIC_FACILITIES.map(name => `<option value="${esc(name)}" ${facility.name === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></div><div><label>Space</label><select id="basicFacilitySpace">${['Cramped','Roomy','Vast'].map(space => `<option value="${space}" ${facility.space === space ? 'selected' : ''}>${space}</option>`).join('')}</select></div><div><label>Status</label><select id="basicFacilityStatus">${['Active','Building','Damaged','Inactive'].map(status => `<option value="${status}" ${facility.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></div><div><label>Notes</label><textarea id="basicFacilityNotes">${esc(facility.notes)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveBasicFacility('${esc(bastionId)}','${esc(facilityId)}')">Save</button>${facilityId ? `<button class="button danger" onclick="Actions.deleteBasicFacility('${esc(bastionId)}','${esc(facilityId)}')">Delete</button>` : ''}</div>`);
  };
  Actions.saveBasicFacility = async function(bastionId,facilityId='') {
    const bastion = bastionFor(bastionId); if (!bastion) return;
    const facility = facilityId ? (bastion.basicFacilities || []).find(row => String(row.id) === String(facilityId)) : {id:Utils.uid('basic-facility')};
    Object.assign(facility,{name:document.getElementById('basicFacilityName')?.value || 'Bedroom',space:document.getElementById('basicFacilitySpace')?.value || 'Roomy',status:document.getElementById('basicFacilityStatus')?.value || 'Active',notes:String(document.getElementById('basicFacilityNotes')?.value || '')});
    if (!facilityId) bastion.basicFacilities.push(facility);
    Modal.close(); await Actions.commit(facilityId ? 'Edited Basic Facility' : 'Added Basic Facility',{bastion:bastion.name,facility:facility.name});
    App.openHolding(bastion.id);
  };
  Actions.deleteBasicFacility = async function(bastionId,facilityId) {
    if (!App.isDM()) return;
    const bastion = bastionFor(bastionId); if (!bastion) return;
    bastion.basicFacilities = (bastion.basicFacilities || []).filter(row => String(row.id) !== String(facilityId));
    const chart = chartForBastion(bastion); if (chart) (chart.pins || []).forEach(pin => { if (String(pin.facilityId) === String(facilityId)) { pin.facilityId=''; pin.facilityLevel=''; } });
    Modal.close(); await Actions.commit('Deleted Basic Facility',{bastion:bastion.name}); App.openHolding(bastion.id);
  };

  Forms.manageBastionFacilities = function(bastionId) {
    const bastion = bastionFor(bastionId); if (!bastion) return;
    const existingByCatalogue = new Map();
    liveSpecial(bastion).forEach(row => {
      const rows = existingByCatalogue.get(row.catalogueId) || [];
      rows.push(row); existingByCatalogue.set(row.catalogueId,rows);
    });
    const level = currentLevel(); const cap = facilityCap(level);
    const groups = LEVEL_TIERS.map(tier => {
      const rows = SPECIAL_FACILITIES.filter(item => item.level === tier).map(item => {
        const count = (existingByCatalogue.get(item.id) || []).length;
        const checked = count > 0; const locked = tier > level;
        const repeatable = REPEATABLE_FACILITIES.has(item.id);
        const control = repeatable
          ? `<input class="bastion-facility-count" type="number" min="0" max="${cap}" value="${count}" data-bastion-special-count="${esc(item.id)}" ${locked ? 'disabled' : ''} aria-label="Number of ${esc(item.name)} facilities">`
          : `<input type="checkbox" data-bastion-special value="${esc(item.id)}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''}>`;
        return `<label class="bastion-facility-option${locked ? ' is-locked' : ''}${repeatable ? ' is-repeatable' : ''}" data-facility-search="${esc(catalogueSearchKey(`${item.name} ${item.source} ${item.order} ${item.prerequisite} ${item.summary}`))}">${control}<span><b>${esc(item.name)}</b><small>${esc(item.order)} · ${esc(item.space)} · ${item.hirelings} hireling${item.hirelings === 1 ? '' : 's'}</small><em>${esc(item.summary)}</em>${item.prerequisite !== 'None' ? `<small>Prerequisite: ${esc(item.prerequisite)}</small>` : ''}</span><span class="bastion-facility-option-tags"><span class="chip">${esc(item.source)}</span>${locked ? `<span class="chip warn">Level ${tier}</span>` : repeatable ? `<span class="chip">Repeatable</span>` : ''}</span></label>`;
      }).join('');
      return `<details class="compact-board bastion-catalogue-tier" ${tier <= level ? 'open' : ''}><summary><span>Level ${tier}</span><span class="chip">${SPECIAL_FACILITIES.filter(item => item.level === tier).length}</span></summary><div class="board-body bastion-facility-options">${rows}</div></details>`;
    }).join('');
    Modal.open('Special Facilities', `<div class="form-grid"><div class="rule-note compact-rule">At Level ${level}, each Bastion can have <b>${cap}</b> active special facilities. Barracks, Gardens, Stables, and Training Areas can be selected more than once. Higher-level facilities already saved remain preserved and locked until that tier returns.</div><div><label>Find a facility</label><input id="bastionFacilitySearch" type="search" placeholder="Search name, source, order, or prerequisite" oninput="Forms.filterBastionFacilities(this.value)"></div><div class="bastion-facility-counter" id="bastionFacilityCounter"></div><div class="bastion-catalogue">${groups}</div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveBastionFacilities('${esc(bastionId)}')">Save Facilities</button><button class="button secondary" onclick="App.openHolding('${esc(bastionId)}')">Cancel</button></div>`);
    const update = () => {
      const single = [...document.querySelectorAll('[data-bastion-special]:checked')]
        .map(el => SPECIAL_BY_ID.get(el.value)).filter(item => item && item.level <= level).length;
      const repeat = [...document.querySelectorAll('[data-bastion-special-count]')]
        .reduce((sum,el) => {
          const item = SPECIAL_BY_ID.get(el.dataset.bastionSpecialCount);
          return sum + (item && item.level <= level ? Math.max(0,Utils.int(el.value)) : 0);
        },0);
      const active = single + repeat;
      const counter = document.getElementById('bastionFacilityCounter');
      if (counter) { counter.textContent = `${active} of ${cap} active facilities selected`; counter.classList.toggle('is-over',active > cap); }
    };
    document.querySelectorAll('[data-bastion-special],[data-bastion-special-count]').forEach(el => el.addEventListener('change',update)); update();
  };
  Forms.filterBastionFacilities = function(value='') {
    const query = catalogueSearchKey(value);
    document.querySelectorAll('[data-facility-search]').forEach(row => {
      row.hidden = !!query && !String(row.dataset.facilitySearch || '').includes(query);
    });
    document.querySelectorAll('.bastion-catalogue-tier').forEach(group => {
      const visibleRows = [...group.querySelectorAll('[data-facility-search]')].filter(row => !row.hidden);
      group.hidden = !visibleRows.length;
      if (query && visibleRows.length) group.open = true;
    });
  };
  Actions.saveBastionFacilities = async function(bastionId) {
    const bastion = bastionFor(bastionId); if (!bastion) return;
    const level = currentLevel(); const cap = facilityCap(level);
    const desired = new Map();
    document.querySelectorAll('[data-bastion-special]').forEach(el => desired.set(el.value,el.checked ? 1 : 0));
    document.querySelectorAll('[data-bastion-special-count]').forEach(el => desired.set(el.dataset.bastionSpecialCount,Math.max(0,Utils.int(el.value))));
    const activeCount = [...desired.entries()].reduce((sum,[id,count]) => {
      const item = SPECIAL_BY_ID.get(id); return sum + (item && item.level <= level ? count : 0);
    },0);
    if (activeCount > cap) return App.toast(`Choose no more than ${cap} active special facilities at Level ${level}.`);
    const prior = new Map();
    liveSpecial(bastion).forEach(row => {
      const rows = prior.get(row.catalogueId) || [];
      rows.push(row); prior.set(row.catalogueId,rows);
    });
    const next = [];
    SPECIAL_FACILITIES.forEach(catalogue => {
      const existing = prior.get(catalogue.id) || [];
      const wanted = Math.max(0,Utils.int(desired.get(catalogue.id) ?? existing.length));
      for (let index=0; index<wanted; index++) {
        const row = existing[index] || {id:Utils.uid('special-facility'),catalogueId:catalogue.id,status:catalogue.level > level ? 'Planned' : 'Active'};
        next.push(normaliseSpecial(row));
      }
    });
    // Retired (de-catalogued) facilities are carried through untouched.
    bastion.specialFacilities = [...next,...(bastion.specialFacilities || []).filter(isRetired)];
    normaliseBastion(bastion);
    const validIds = new Set(bastion.specialFacilities.map(row => String(row.id)));
    const chart = chartForBastion(bastion);
    if (chart) (chart.pins || []).forEach(pin => { if (pin.facilityId && !validIds.has(String(pin.facilityId)) && !(bastion.basicFacilities || []).some(row => String(row.id) === String(pin.facilityId))) { pin.facilityId=''; pin.facilityLevel=''; } });
    Modal.close(); await Actions.commit('Updated Bastion facilities',{bastion:bastion.name,active:activeCount,level}); App.openHolding(bastion.id);
  };

  Forms.specialFacility = function(bastionId,facilityId) {
    const bastion = bastionFor(bastionId);
    const facility = (bastion?.specialFacilities || []).find(row => String(row.id) === String(facilityId));
    if (!bastion || !facility) return;
    const catalogue = SPECIAL_BY_ID.get(facility.catalogueId);
    Modal.open(`Edit ${facility.name}`, `<div class="form-grid"><div class="rule-note compact-rule"><b>Level ${facility.level} ${esc(catalogue?.name || facility.name)}</b><br>${esc(facility.order)} order · ${esc(facility.prerequisite || 'No prerequisite')} · ${esc(catalogue?.source || facility.source || '')}</div><div><label>Space</label><select id="specialFacilitySpace">${['Cramped','Roomy','Vast'].map(space => `<option value="${space}" ${facility.space === space ? 'selected' : ''}>${space}</option>`).join('')}</select></div><div><label>Status</label><select id="specialFacilityStatus">${['Active','Building','Damaged','Inactive','Planned'].map(status => `<option value="${status}" ${facility.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></div><div><label>Hirelings</label><input id="specialFacilityHirelings" type="number" min="0" value="${Utils.int(facility.hirelings)}"></div><label class="check-row"><input id="specialFacilityHaunted" type="checkbox" ${facility.haunted ? 'checked' : ''} ${facility.alwaysHaunted ? 'disabled' : ''}><span>Haunted facility${facility.alwaysHaunted ? ' (always)' : ''}</span></label><div><label>Usual order duration</label><input id="specialFacilityDuration" type="number" min="0" value="${Utils.int(facility.durationDays)}"><div class="field-help">Campaign days used when this facility receives its order.</div></div><div class="span-2"><label>Configuration or selected option</label><input id="specialFacilityVariant" value="${esc(facility.variant)}" placeholder="e.g. Herb Garden, Battle Expert, Shipbuilders’ Guild"><div class="field-help">Use this for the facility’s chosen subtype, trainer, beverage, guild, reference book, tools, or similar rule option.</div></div><div class="span-2"><label>Notes</label><textarea id="specialFacilityNotes">${esc(facility.notes)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveSpecialFacility('${esc(bastionId)}','${esc(facilityId)}')">Save Facility</button><button class="button secondary" onclick="App.openBastionFacility('${esc(bastionId)}','${esc(facilityId)}')">Cancel</button></div>`);
  };
  Actions.saveSpecialFacility = async function(bastionId,facilityId) {
    const bastion = bastionFor(bastionId);
    const facility = (bastion?.specialFacilities || []).find(row => String(row.id) === String(facilityId));
    if (!bastion || !facility) return;
    facility.space = document.getElementById('specialFacilitySpace')?.value || facility.space;
    facility.status = document.getElementById('specialFacilityStatus')?.value || facility.status;
    facility.hirelings = Math.max(0,Utils.int(document.getElementById('specialFacilityHirelings')?.value));
    facility.haunted = facility.alwaysHaunted === true || document.getElementById('specialFacilityHaunted')?.checked === true;
    facility.durationDays = Math.max(0,Utils.int(document.getElementById('specialFacilityDuration')?.value));
    facility.variant = String(document.getElementById('specialFacilityVariant')?.value || '');
    facility.notes = String(document.getElementById('specialFacilityNotes')?.value || '');
    normaliseBastion(bastion);
    const chart = chartForBastion(bastion);
    if (chart) (chart.pins || []).forEach(pin => { if (String(pin.facilityId) === String(facilityId)) pin.facilityLevel = facility.level; });
    Modal.close(); await Actions.commit('Edited Special Facility',{bastion:bastion.name,facility:facility.name}); App.openBastionFacility(bastion.id,facility.id);
  };

  // ---------- Group Bastion Turns ----------
  Forms.bastionTurn = function(focusBastionId='',override=false) {
    processBastionScheduleTarget(state,state.campaign.currentDay);
    const timing = App.bastionTurnTiming();
    if (!timing.available && !(override && App.isDM())) return App.toast(`Next Bastion Turn is available on Day ${timing.dueDay}.`);
    const available = bastions();
    if (!available.length) return App.toast('No Bastions are available.');
    const current = App.currentRosterEntry?.();
    if (!App.isDM() && (!current || current.role === 'dm')) return App.toast('Choose a player profile before taking a Bastion Turn.');
    const actors = App.nonDmRoster().map(row => `<option value="${esc(row.id)}" ${String(row.id) === String(current?.id || '') ? 'selected' : ''}>${esc(actorLabel(row))}</option>`).join('');
    const actorField = App.isDM() ? `<div><label>Turn taken by</label><select id="bastionTurnActor">${actors}</select></div>` : `<input id="bastionTurnActor" type="hidden" value="${esc(current.id)}"><div class="bastion-turn-actor-card">${Components.secretPersonAvatar ? Components.secretPersonAvatar(current) : ''}<span><b>${esc(actorLabel(current))}</b><small>This group Bastion Turn will be attributed to you.</small></span></div>`;
    const level = currentLevel();
    const sections = available.map(bastion => {
      const facilities = liveSpecial(bastion).filter(row => Number(row.level || 5) <= level && !['Damaged','Inactive','Planned'].includes(row.status));
      const rows = facilities.map(facility => `<label class="bastion-turn-order"><input type="checkbox" data-turn-order data-bastion="${esc(bastion.id)}" data-facility="${esc(facility.id)}"><span><b>${esc(facility.order)} · ${esc(facility.name)}</b><small>${esc(facility.summary)}</small></span><input type="text" data-order-target="${esc(bastion.id)}::${esc(facility.id)}" placeholder="Target, item, topic, or notes (optional)" onclick="event.stopPropagation()"></label>`).join('');
      return `<details class="compact-board bastion-turn-section" ${String(bastion.id) === String(focusBastionId) ? 'open' : ''}><summary><span>${esc(bastion.name)}</span><span class="chip">${facilities.length}</span></summary><div class="board-body"><label class="bastion-maintain-option"><input type="checkbox" data-turn-maintain="${esc(bastion.id)}" onchange="Forms.toggleBastionMaintain('${esc(bastion.id)}',this.checked)"><span><b>Maintain the whole Bastion</b><small>No other facility orders can be issued here this turn. The DM resolves one Bastion Event.</small></span></label><div class="bastion-turn-orders" data-turn-orders-for="${esc(bastion.id)}">${rows || '<div class="empty empty-compact">No active special facilities are available at this level.</div>'}</div></div></details>`;
    }).join('');
    const timingNote = override && !timing.available ? `<div class="rule-note compact-rule bastion-override-note"><b>DM/Dev early-turn override:</b> the scheduled turn is Day ${timing.dueDay}, but this turn will be recorded on Day ${timing.day} and restart the seven-day cycle.</div>` : '';
    Modal.open('Take Group Bastion Turn', `<input id="bastionTurnOverride" type="hidden" value="${override ? '1' : '0'}"><div class="form-grid">${actorField}${timingNote}<div class="rule-note compact-rule">This is one party turn, not one turn per player. Each Bastion keeps its own orders, while the history records which player took the group turn.</div><div class="bastion-turn-sections">${sections}</div><div><label>Turn notes</label><textarea id="bastionTurnNotes" placeholder="What the party decided, roleplay notes, or DM guidance"></textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.saveBastionTurn()">Record Bastion Turn</button></div>`);
  };
  Forms.toggleBastionMaintain = function(bastionId,on) {
    const wrap = document.querySelector(`[data-turn-orders-for="${CSS.escape(String(bastionId))}"]`);
    if (!wrap) return;
    wrap.classList.toggle('is-disabled',on);
    wrap.querySelectorAll('input').forEach(input => { input.disabled = on; if (on && input.matches('[data-turn-order]')) input.checked = false; });
  };
  Actions.saveBastionTurn = async function() {
    processBastionScheduleTarget(state,state.campaign.currentDay);
    const timing = App.bastionTurnTiming();
    const override = document.getElementById('bastionTurnOverride')?.value === '1' && App.isDM();
    if (!timing.available && !override) return App.toast(`Next Bastion Turn is available on Day ${timing.dueDay}.`);
    const actorId = String(document.getElementById('bastionTurnActor')?.value || '');
    const actor = rosterById(actorId);
    const current = App.currentRosterEntry?.();
    if (!actor || actor.role === 'dm') return App.toast('Choose a non-DM player for this Bastion Turn.');
    if (!App.isDM() && String(current?.id || '') !== actorId) return App.toast('Players can only record a Bastion Turn as themselves.');
    const turnDay = override ? Utils.int(state.campaign.currentDay) : Utils.int(timing.dueDay);
    const turn = {id:Utils.uid('bastion-turn'),at:new Date().toISOString(),day:turnDay,scheduledDay:timing.dueDay,actorRosterId:actor.id,actorName:actor.name || '',actorCharacter:actor.character || '',automatic:false,missed:false,override,notes:String(document.getElementById('bastionTurnNotes')?.value || ''),entries:[]};
    let totalOrders = 0;
    for (const bastion of bastions()) {
      const maintain = !!document.querySelector(`[data-turn-maintain="${CSS.escape(String(bastion.id))}"]`)?.checked;
      const orderIds = [];
      if (!maintain) {
        document.querySelectorAll(`[data-turn-order][data-bastion="${CSS.escape(String(bastion.id))}"]:checked`).forEach(input => {
          const facility = facilityFor(bastion,input.dataset.facility); if (!facility || facility.facilityType !== 'special') return;
          const targetKey = `${bastion.id}::${facility.id}`;
          const targetInput = [...document.querySelectorAll('[data-order-target]')].find(el => el.dataset.orderTarget === targetKey);
          const duration = Math.max(0,Utils.int(facility.durationDays ?? SPECIAL_BY_ID.get(facility.catalogueId)?.duration ?? 7));
          const order = normaliseOrder({id:Utils.uid('bastion-order'),bastionId:bastion.id,facilityId:facility.id,facilityName:facility.name,order:facility.order,startDay:turnDay,durationDays:duration,dueDay:turnDay + duration,status:'In Progress',target:targetInput?.value || '',turnId:turn.id});
          bastion.orders.push(order); orderIds.push(order.id); totalOrders++;
        });
      }
      // Maintain rolls its Bastion Event here and now, so the party learns what
      // happened at the Bastion in the same breath as taking the turn.
      if (maintain) turn.entries.push({...maintainEntry(bastion.id),orderIds});
      else if (orderIds.length) turn.entries.push({bastionId:bastion.id,maintain:false,orderIds});
    }
    if (!turn.entries.length) return App.toast('Choose Maintain or at least one facility order.');
    state.bastionTurns.push(turn);
    state.bastionNextTurnDay = turnDay + scheduleInterval(state);
    Modal.close();
    await Actions.commit('Recorded group Bastion Turn',{player:actor.name || actor.character || 'Player',bastions:bastions().length,orders:totalOrders,day:turn.day});
    holdingsPane = 'bastions';
    App.toast(`Bastion Turn recorded for ${actorLabel(actor)}.`);
  };
  App.openBastionTurn = function(turnId) {
    const turn = (state.bastionTurns || []).find(row => String(row.id) === String(turnId)); if (!turn) return;
    const actor = rosterById(turn.actorRosterId) || {name:turn.actorName,character:turn.actorCharacter};
    const entries = (turn.entries || []).map(entry => {
      const bastion = bastionFor(entry.bastionId); if (!bastion || !visible(bastion)) return '';
      const orders = (entry.orderIds || []).map(id => (bastion.orders || []).find(order => String(order.id) === String(id))).filter(Boolean);
      const orderRows = orders.map(order => `<div class="lrow"><span class="lrow-main"><span class="lrow-text"><span class="lrow-title">${esc(order.order)} · ${esc(order.facilityName)}</span><span class="lrow-sub">${esc(order.target || `Due Day ${order.dueDay}`)}</span></span></span><span class="chip ${orderStatus(order) === 'Ready' ? 'warn' : order.status === 'Completed' ? 'ok' : ''}">${esc(orderStatus(order))}</span></div>`).join('');
      const event = entry.maintain ? `<div class="bastion-turn-event"><div><b>Maintain</b><small>A Bastion Event is due for this turn — the DM rolls it at the table.</small></div><button class="button small secondary" onclick="Forms.bastionEventsTable()">Events Table</button></div>` : '';
      return `<section class="bastion-turn-detail-section"><h3>${esc(bastion.name)}</h3>${event}<div class="lrow-list">${orderRows || (!entry.maintain ? '<div class="empty empty-compact">No facility orders.</div>' : '')}</div></section>`;
    }).join('');
    App.openSheet(`Bastion Turn · Day ${turn.day}`, `<article class="bastion-turn-detail"><header class="bastion-turn-detail-head">${Components.secretPersonAvatar ? Components.secretPersonAvatar(actor) : ''}<div><b>${esc(actorLabel(actor))}</b><small>${turn.automatic ? `Missed scheduled turn · Campaign Day ${turn.day}` : turn.at ? new Date(turn.at).toLocaleString() : `Campaign Day ${turn.day}`}${turn.override ? ' · Early-turn override' : ''}</small></div></header>${turn.notes ? `<div class="rule-note compact-rule">${Utils.nl(turn.notes)}</div>` : ''}${entries}${App.isDM() ? `<div class="form-actions"><button class="button danger" onclick="Actions.deleteBastionTurn('${esc(turn.id)}')">Delete Turn</button></div>` : ''}</article>`);
  };
  Forms.resolveBastionOrder = function(bastionId,orderId) {
    // v41.29: resolving an order is table work — it is where the quantity and
    // dice prompts live, and every other part of Bastion upkeep was opened to
    // players in v41.23-41.25. Deleting a whole turn stays DM-only.

    const bastion = bastionFor(bastionId); const order = (bastion?.orders || []).find(row => String(row.id) === String(orderId));
    if (!bastion || !order) return;
    Modal.open('Resolve Bastion Order', `<div class="form-grid"><div class="rule-note compact-rule"><b>${esc(order.order)} · ${esc(order.facilityName)}</b><br>Started Day ${order.startDay}; expected Day ${order.dueDay}.</div><div><label>Result</label><textarea id="bastionOrderResult" placeholder="Item produced, information learned, reward, failure, or other outcome">${esc(order.result)}</textarea></div></div><div class="form-actions"><button class="button primary" onclick="Actions.resolveBastionOrder('${esc(bastionId)}','${esc(orderId)}')">Mark Completed</button><button class="button secondary" onclick="App.openHolding('${esc(bastionId)}')">Cancel</button></div>`);
  };
  Actions.resolveBastionOrder = async function(bastionId,orderId) {

    const bastion = bastionFor(bastionId); const order = (bastion?.orders || []).find(row => String(row.id) === String(orderId));
    if (!bastion || !order) return;
    order.status='Completed'; order.completedDay=state.campaign.currentDay; order.result=String(document.getElementById('bastionOrderResult')?.value || 'Resolved');
    // v41.65: tick the calendar entry this order booked rather than deleting
    // it, so the day it landed stays in the campaign's history.
    const due = (state.timeEvents || []).find(row => row && String(row.bastionOrderId || '') === String(order.id));
    if (due) due.completed = true;
    Modal.close(); await Actions.commit('Resolved Bastion order',{bastion:bastion.name,order:order.order,facility:order.facilityName}); App.openHolding(bastion.id);
  };
  Actions.deleteBastionTurn = async function(turnId) {
    if (!App.isDM()) return App.toast('Only the DM can delete a Bastion Turn.');
    const turn = (state.bastionTurns || []).find(row => String(row.id) === String(turnId)); if (!turn) return;
    const orderIds = new Set((turn.entries || []).flatMap(entry => entry.orderIds || []).map(String));
    (state.fleet || []).filter(isBastion).forEach(bastion => { bastion.orders = (bastion.orders || []).filter(order => !orderIds.has(String(order.id))); });
    state.bastionTurns = (state.bastionTurns || []).filter(row => String(row.id) !== String(turnId));
    state.bastionNextTurnDay = Math.min(Utils.int(state.bastionNextTurnDay || turn.day),Utils.int(turn.scheduledDay || turn.day));
    processBastionScheduleTarget(state,state.campaign.currentDay);
    Modal.close(); await Actions.commit('Deleted Bastion Turn',{day:turn.day});
  };

  // ---------- Compatibility polish ----------
  const originalFleetForm = Forms.fleet.bind(Forms);
  Forms.fleet = function(id,defaultKind='Ship') {
    const row = id ? (state.fleet || []).find(item => String(item.id) === String(id)) : null;
    if (row && isBastion(row)) return Forms.bastion(id);
    if (defaultKind !== 'Ship') return Forms.bastion(id);
    return originalFleetForm(id,'Ship');
  };
  const originalSaveFleet = Actions.saveFleet.bind(Actions);
  Actions.saveFleet = function(id) {
    const row = id ? (state.fleet || []).find(item => String(item.id) === String(id)) : null;
    if (row && isBastion(row)) return Actions.saveBastion(id);
    return originalSaveFleet(id);
  };
  // Connections and Codex labels should describe enriched non-ship holdings as Bastions.
  const originalHoldingDetail = Components.holdingDetailCard.bind(Components);
  Components.holdingDetailCard = function(row) { return isBastion(row) ? Components.bastionDetailCard(row) : originalHoldingDetail(row); };

  // v41: expose the catalogue and internal helpers so the 24-bastion-ux layer can
  // rebuild the picker, facility detail, turn flow, projects and event resolver
  // without duplicating this file's normalisation, visibility and schedule rules.
  App.bastionCore = {
    LEVEL_TIERS, LEVEL_CAPACITY, BASIC_FACILITIES, BASTION_EVENTS,
    SPECIAL_FACILITIES, SPECIAL_BY_ID, REPEATABLE_FACILITIES,
    clean, esc, visible, isShip, isBastion, tierFor, facilityCap, orderCap, currentLevel,
    bastions, ships, bastionFor, facilityFor, allFacilities, liveSpecial, isRetired,
    chartForBastion, orderStatus, actorLabel, rosterById,
    maintainEntry, scheduleInterval, normaliseSpecial, normaliseOrder,
    normaliseBastion, bastionTurnButton,
    setHoldingsPane: pane => { holdingsPane = pane; },
    getHoldingsPane: () => holdingsPane
  };

  // Ensure nav and current screen reflect the new hierarchy on first paint.
  const originalStartApp = App.startApp.bind(App);
  App.startApp = async function(...args) {
    const result = await originalStartApp(...args);
    App.renderNav();
    return result;
  };
})();
