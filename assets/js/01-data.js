/*
  01-data.js
  Starter data and catalogues. Edit here when adding default weapons, NPCs, ship systems, etc.
*/

// v41.4: SEED crew only. state.roster is the source of truth for who is in
// the campaign — this list is used ONCE, to populate an empty roster on a
// brand-new save. The DM adds and removes crew in Settings → Campaign app
// settings; nothing here is re-applied to an existing roster.
const SEED_CREW = Object.freeze(['Alana', 'Alex', 'Charles', 'Dave', 'Guy', 'Nick']);
// Who holds the DM seat in a freshly seeded roster. Only ever consulted when
// SEED_CREW itself is used, i.e. on a roster with no records at all.
const SEED_DM = 'Dave';
// One-time migration only: the Captain's Favour board predates
// state.campaign.favourOwnerId and belonged to this player by name. Used once,
// on the original campaign, to convert that name into a roster id — see
// Store.upgradeState. Never consulted again, and never for a new campaign.
const SEED_FAVOUR_OWNER = 'Guy';


const ImpositionCatalogue = Object.freeze([
  {
    id: 'make-it-hold',
    name: 'Make It Hold!',
    threshold: 10,
    quote: 'I want her floating by morning or you\'re joining the wreck!',
    effect: 'The bosun’s end-of-day Repair check gains advantage and, if successful, restores an additional +4d10 HP to all damaged components.'
  },
  {
    id: 'all-hands',
    name: 'All Hands!',
    threshold: 20,
    quote: 'Move like your boots are on fire!',
    effect: 'The ship may take 1 additional Ship Action, excluding fire weapons, during a round of ship combat.'
  },
  {
    id: 'take-the-wind',
    name: 'Take the Wind',
    threshold: 30,
    quote: 'Trim the sails, stretch the canvas — we chase the horizon!',
    effect: 'For the next 24 hours of sea travel, your ship moves at double its normal speed. This does not include naval chases or combat.'
  },
  {
    id: 'break-their-line',
    name: 'Break Their Line',
    threshold: 40,
    quote: 'Cut across their line!',
    effect: 'Your ship gains advantage on initiative for one ship combat.'
  },
  {
    id: 'drag-them-in',
    name: 'Drag Them In',
    threshold: 50,
    quote: 'They’re ours now — lock it down!',
    effect: 'When your ship attempts to grapple another vessel, the check is automatically successful.'
  },
  {
    id: 'fire-for-effect',
    name: 'Fire for Effect!',
    threshold: 60,
    quote: 'Steady... aim... give them everything!',
    effect: 'For 1 round, all ship weapon attacks have advantage per attack. All broadside attacks impose disadvantage on the saving throw.'
  },
  {
    id: 'keel-of-iron',
    name: 'Keel of Iron',
    threshold: 70,
    quote: 'This ship will never sink while we continue to fight!',
    effect: 'If the ship hull is reduced to 0, instead the hull\'s HP is 50.'
  },
  {
    id: 'spiteful-volley',
    name: 'Spiteful Volley',
    threshold: 80,
    quote: 'That\'s all you have got? Fire back!',
    effect: 'The ship can immediately return fire after being hit by an attack, even if the ship\'s weapons have fired that round.'
  }
]);



const ShipModificationCatalogue = [
  { id:'churning-hull', category:'Hull Upgrade', name:'Churning Hull', cost:'8,000gp', uses:'', effect:'Water within 120 feet is difficult terrain for everything except this ship.', description:'Rune-etched iron storm chains lash the sea around the hull.' },
  { id:'death-vessel', category:'Hull Upgrade', name:'Death Vessel', cost:'10,000gp', uses:'1d4 hour recharge', effect:'Action: enemies aboard or within 200 feet make DC 14 Wisdom save or frightened for 1 minute.', description:'Shadowfell materials create an aura of dread around the ship.' },
  { id:'frost-locked-hull', category:'Hull Upgrade', name:'Frost-Locked Hull', cost:'10,000gp', uses:'', effect:'Hull and components are immune to cold, vulnerable to fire, and can move normally over ice.', description:'Supernatural ice replaces the ship hull.' },
  { id:'living-vessel', category:'Hull Upgrade', name:'Living Vessel', cost:'20,000gp', uses:'passive', effect:'+2 to ship Constitution checks/saves. If above 0 HP, regains 10 HP each minute out of combat.', description:'A living Feywild plant hull drawing sustenance from sun and water.' },
  { id:'reinforced-hull', category:'Hull Upgrade', name:'Reinforced Hull', cost:'10,000gp', uses:'passive', effect:'Hull hit point maximum should be 50% higher.', description:'Superior materials and clever design make the hull more resilient.' },
  { id:'vigilant-watch', category:'Hull Upgrade', name:'Vigilant Watch', cost:'10,000gp', uses:'passive', effect:'Invisible creatures are visible while aboard or within 120 feet of the ship.', description:'Crystal orbs mounted along the hull contain beholder eyes.' },
  { id:'clockwork-oars', category:'Movement Upgrade', name:'Clockwork Oars', cost:'8,000gp', uses:'passive', effect:'Oars require only one crew member to operate.', description:'Magic and clockwork reduce the crew needed to row.' },
  { id:'everfull-sails', category:'Movement Upgrade', name:'Ever-full Sails', cost:'15,000gp', uses:'passive', effect:'Ship moves at full speed regardless of wind direction.', description:'Cloud-stuff sails catch wind from the Elemental Plane of Air.' },
  { id:'dragon-sails', category:'Movement Upgrade', name:'Dragon Sails', cost:'10,000gp', uses:'passive', effect:'Sails gain +3 AC and resistance based on the dragon scales used.', description:'Dragon scales reinforce the sails.' },
  { id:'broad-rudder', category:'Movement Upgrade', name:'Broad Rudder', cost:'8,000gp', uses:'passive', effect:'Ship may turn up to 90 degrees per turn instead of 45 degrees.', description:'A larger engineered rudder improves maneuverability.' },
  { id:'quick-release-sails', category:'Movement Upgrade', name:'Quick-Release Sails', cost:'8,000gp', uses:'passive', effect:'Ship can start or stop movement within the same turn when using sails.', description:'Pulleys and rigging rapidly deploy or stow sails.' },
  { id:'screaming-sails', category:'Movement Upgrade', name:'Screaming Sails', cost:'15,000gp', uses:'1/day', effect:'Action near sails: hostile creatures aboard or within 300 feet make DC 14 Wisdom save or take 4d6 psychic and become frightened.', description:'Wraith and banshee energy howls through the sails.' },
  { id:'scything-oars', category:'Movement Upgrade', name:'Scything Oars', cost:'8,000gp', uses:'passive', effect:'When the ship moves with oars, nearby creatures/objects in water take 2d6 slashing on failed DC 10 Dex save, half on success.', description:'Sharpened magically reinforced oars punish close approach.' },
  { id:'magically-treated-sails', category:'Movement Upgrade', name:'Magically Treated Sails', cost:'5,000gp', uses:'passive', effect:'Sails hit point maximum should be doubled.', description:'Arcane fibers and elemental stitching make sails far more durable.' },
  { id:'arcane-artillery', category:'Weapon Upgrade', name:'Arcane Artillery', cost:'5,000gp', uses:'passive', effect:'Selected ship weapon gains +2 attack/damage and counts as magical.', description:'A weapon is imbued with destructive magical energy.' },
  { id:'concussive-rounds', category:'Weapon Upgrade', name:'Concussive Rounds', cost:'5,000gp', uses:'passive', effect:'If this weapon hits a hull, target vehicle speed decreases by 2d10 feet until attacker’s next turn.', description:'Abjuration-enhanced shots disorient enemy crews.' },
  { id:'explosive-rounds', category:'Weapon Upgrade', name:'Explosive Rounds', cost:'5,000gp', uses:'passive', effect:'When this weapon hits, it deals an extra 2d6 fire damage.', description:'Evocation energy makes the shot explode.' },
  { id:'grasping-rounds', category:'Weapon Upgrade', name:'Grasping Rounds', cost:'5,000gp', uses:'passive', effect:'On hit, target ship makes DC 14 Strength save or cannot move away until effect is ended.', description:'Spectral chains trail from the shot and restrain vessels.' },
  { id:'guardian-figurehead', category:'Figurehead Upgrade', name:'Guardian Figurehead', cost:'15,000gp', uses:'1/24h', effect:'Action: figurehead animates as an iron golem for 1 minute.', description:'An armored knight figurehead teleports back after its animation ends.' },
  { id:'red-dragon-figurehead', category:'Figurehead Upgrade', name:'Red Dragon Figurehead', cost:'10,000gp', uses:'1/minute', effect:'Action: 60-foot cone, DC 12 Dex, 21 (6d6) fire damage, half on success.', description:'A red dragon figurehead breathes flame.' },
  { id:'storm-giant-figurehead', category:'Figurehead Upgrade', name:'Storm Giant Figurehead', cost:'10,000gp', uses:'1/minute', effect:'Action: 60-foot cone, DC 12 Con, 14 (4d6) thunder and push 10 feet on failed save.', description:'A storm giant figurehead releases thunder.' },
  { id:'leviathan-figurehead', category:'Figurehead Upgrade', name:'Leviathan Figurehead', cost:'10,000gp', uses:'1/minute', effect:'Action: wave within 120 feet travels 60 feet; deals 3d8 bludgeoning and can halve enemy ship speed.', description:'A coiled sea monster figurehead commands a crushing wave.' },
  { id:'dead-mans-helm', category:'Miscellaneous Upgrade', name:'Dead Man’s Helm', cost:'—', uses:'1/day', effect:'+45 degrees turning, +1 ship Dexterity saves, and once/day double combat speed for a turn.', description:'A grim skull-decorated helm whispers dead-captain guidance.' },
  { id:'bones-endless-toil', category:'Miscellaneous Upgrade', name:'Bones of Endless Toil', cost:'10,000gp', uses:'passive', effect:'Humanoids dying aboard may rise as crew zombies on failed DC 12 Wisdom save, up to creature capacity.', description:'Runed bones emit sickly green radiance.' },
  { id:'concealed-weapon-port', category:'Miscellaneous Upgrade', name:'Concealed Weapon Port', cost:'200gp per port', uses:'passive', effect:'Hidden ports require DC 20 Perception to identify. Port must open to fire.', description:'False planks or panels hide ship weaponry.' },
  { id:'smugglers-banner', category:'Miscellaneous Upgrade', name:'Smuggler’s Banner', cost:'15,000gp', uses:'2d6 day recharge', effect:'Action: ship and friendly creatures teleport up to 3 miles to a known destination.', description:'Appears differently to viewers and enables a sudden escape.' },
  { id:'smuggling-compartments', category:'Miscellaneous Upgrade', name:'Smuggling Compartments', cost:'500gp per 5-foot compartment', uses:'passive', effect:'Hidden 5-foot cargo compartments. DC 20 Perception to locate. Two compartments hold 1 plunder.', description:'Modified bulkheads hide cargo without changing official capacity.' },
  { id:'taskmasters-drum', category:'Miscellaneous Upgrade', name:'Taskmaster’s Drum', cost:'10,000gp', uses:'1/day', effect:'Action: for 1 minute, the ship gains one additional action if it already has at least one action.', description:'Floating hammers beat a bronze drum with a thundering rhythm.' },
  { id:'binding-anchor', category:'Miscellaneous Upgrade', name:'Binding Anchor', cost:'5,000gp', uses:'1/long rest', effect:'When dropped, the ship becomes immovable until the anchor is raised.', description:'Binding runes prevent displacement, magical or physical.' },
  { id:'hold-endless-salt', category:'Miscellaneous Upgrade', name:'Hold of Endless Salt', cost:'5,000gp', uses:'passive', effect:'Organic matter does not spoil. Supplies last twice as long.', description:'A pocket dimension preserves food, plants and corpses.' },
  { id:'false-flag-upgrade', category:'Miscellaneous Upgrade', name:'A False Flag', cost:'1,000gp', uses:'1/encounter', effect:'Bonus action: Deception plus morale bonus against DC 20 to pass as another faction.', description:'Dangerously crafted faction flag for naval deception.' },
  { id:'black-flag', category:'Miscellaneous Upgrade', name:'The Black Flag', cost:'200gp', uses:'1/chase', effect:'Bonus action in chase: Intimidation DC 20 may force outmatched ship to surrender, flee or parley.', description:'A feared pirate flag unique to the ship.' },
  { id:'leviathans-fang', category:'Miscellaneous Upgrade', name:'Leviathan’s Fang', cost:'8,000gp', uses:'1/day', effect:'Supplements the ship’s naval ram: once/day a successful ram deals an additional 6d10 force damage.', description:'Fossilized leviathan tooth ram with crushing tide runes.' }
];

const DefaultState = {
  meta: { version: APP_VERSION, updatedAt: new Date().toISOString(), cloudUpdatedAt: '' },
  settings: { playerName: '', cloudUrl: '', cloudKey: '', autoPull: true, lastCloudSync: '', scavengeMode: false },
  campaign: { id: Campaign.slug, name: 'Shackles Campaign', currentDay: 23, currentHour: 0, dayLimit: 90 },
  ship: {
    name: 'The Eternal',
    stats: { STR: 20, DEX: 7, CON: 20, INT: 0, WIS: 0, CHA: 0 },
    speedWaterFt: 60, speedIntoWindFt: 30, speedWithWindFt: 90, squareFeet: 30, baseTurnDegrees: 45,
    maxCrew: 80, currentCrew: 72, operatingCrewRequired: 30, morale: 20, moraleMax: 20,
    exhaustion: 0, exhaustionMax: 5, infamy: 36, impositionUsedDay: null, impositionUsedId: '', maxCargoTons: 100
  },
  shipSystems: [
    { id: 'ram', name: 'Ram', ac: 0, maxHp: 0, hp: 0, order: 1 },
    { id: 'hull', name: 'Hull', ac: 15, maxHp: 300, hp: 223, order: 2 },
    { id: 'helm', name: 'Helm', ac: 18, maxHp: 50, hp: 50, order: 3 },
    { id: 'sails', name: 'Sails', ac: 12, maxHp: 100, hp: 100, order: 4 },
    { id: 'weapons', name: 'Weapons', ac: 15, maxHp: 50, hp: 50, order: 5 }
  ],
  resources: [
    { id: 'lumber', name: 'Lumber', qty: 190, weightPerUnit: 1/50, category: 'store', note: '50 lumber = 1 ton. 1 lumber repairs 1 Ship HP.' },
    { id: 'supplies', name: 'Supplies', qty: 143, weightPerUnit: 1/10, category: 'store', note: '10 Supplies = 1 ton. Burn is 1 Supply per 10 crew per day.' },
    { id: 'plunder', name: 'Plunder', qty: -4, weightPerUnit: 1, category: 'store', note: '1 plunder = 1 ton.' },
    { id: 'shipGold', name: 'Ship Gold', qty: 0, weightPerUnit: 0, category: 'money', note: 'No cargo weight in this tracker.' },
    { id: 'ammo1', name: 'Stones (Catapult/Treb)', qty: 35, weightPerUnit: 1/50, category: 'ammo', note: 'Ammo slot 1: 50 stones = 1 ton.' },
    { id: 'ammo2', name: 'Bolts (Ballista)', qty: 77, weightPerUnit: 0, category: 'ammo', note: 'Ammo slot 2: no tracked cargo weight.' },
    { id: 'ammo3', name: 'Magic Bolts (Ballista) x2 Range', qty: 10, weightPerUnit: 0, category: 'ammo', note: 'Ammo slot 3: no tracked cargo weight.' },
    { id: 'ammo4', name: 'Ammo Slot 4', qty: 0, weightPerUnit: 0, category: 'ammo', note: 'Ammo slot 4: no tracked cargo weight.' },
    { id: 'ammo5', name: 'Ammo Slot 5', qty: 0, weightPerUnit: 0, category: 'ammo', note: 'Ammo slot 5: no tracked cargo weight.' },
    { id: 'ammo6', name: 'Ammo Slot 6', qty: 0, weightPerUnit: 0, category: 'ammo', note: 'Ammo slot 6: no tracked cargo weight.' }
  ],
  fittings: ShipModificationCatalogue.map(m => { const owned = ['leviathans-fang','dead-mans-helm','everfull-sails'].includes(m.id); return { ...m, owned, equipped: owned }; }),
  consumables: [
    { id: 'sea-anchor', name: 'Sea Anchor', qty: 6, tag: 'Travel', description: 'Parachute.' },
    { id: 'explosive-barrels', name: 'Explosive Barrels', qty: 1, tag: 'Combat', description: '7d6 fire damage trap.' },
    { id: 'burnt-bodies', name: 'Dead Bodies (burnt)', qty: 9, tag: 'Corpse', description: 'For Za Doctor raise dead.' },
    { id: 'dead-bodies', name: 'Dead Bodies', qty: 27, tag: 'Corpse', description: 'Our dead crew.' }
  ],
  falseFlags: [
    { id: 'taldore', name: 'Taldore', current: false, notes: '' },
    { id: 'rahadami', name: 'Rahadami', current: false, notes: '' },
    { id: 'absalom', name: 'Absalom', current: false, notes: '' },
    { id: 'chellish', name: 'Chellish', current: false, notes: '' }
  ],
  weaponCatalogue: [
    { id: 'none', name: 'None', crew: 0, damage: '-', range: '-', type: '-', size: '', cost: '', ammoCost: '', special: '' },
    { id: 'ballista-gate-breaker', name: 'Ballista, gate breaker', crew: 6, damage: '30 (6d10)', range: '210/780 (7/26)', type: 'B', size: 'G', cost: '5000', ammoCost: '40', special: '' },
    { id: 'ballista-heavy', name: 'Ballista, heavy', crew: 4, damage: '20 (4d10)', range: '210/780 (7/26)', type: 'P', size: 'H', cost: '2000', ammoCost: '30', special: '' },
    { id: 'ballista-light', name: 'Ballista, light', crew: 3, damage: '10 (2d10)', range: '120/480 (4/16)', type: 'P', size: 'M', cost: '500', ammoCost: '5', special: 'Deals half damage when using Fire Broadside.' },
    { id: 'ballista-standard', name: 'Ballista, standard', crew: 3, damage: '15 (3d10)', range: '120/480 (4/16)', type: 'P', size: 'L', cost: '1500', ammoCost: '10', special: '' },
    { id: 'bombard-heavy', name: 'Bombard, heavy', crew: 6, damage: '40 (8d10)', range: '990/3990 (33/133)', type: 'B & P', size: 'G', cost: '20000', ammoCost: '20', special: "Can't hit targets within 60 feet of it. Can hit targets behind full cover." },
    { id: 'bombard-light', name: 'Bombard, light', crew: 4, damage: '20 (4d10)', range: '600/2400 (20/80)', type: 'B & P', size: 'L', cost: '7000', ammoCost: '20', special: "Can't hit targets within 60 feet of it. Can hit targets behind full cover." },
    { id: 'bombard-standard', name: 'Bombard, standard', crew: 5, damage: '30 (6d10)', range: '800/3200 (27/100)', type: 'B & P', size: 'H', cost: '10000', ammoCost: '20', special: "Can't hit targets within 60 feet of it. Can hit targets behind full cover." },
    { id: 'cannon-12-pounder', name: 'Cannon, 12 pounder', crew: 3, damage: '18 (6d6)', range: '300/1200 (10/40)', type: 'B', size: 'L', cost: '7000', ammoCost: '10', special: '' },
    { id: 'cannon-2-pounder', name: 'Cannon, 2 pounder', crew: 3, damage: '9 (3d6)', range: '300/1200 (10/40)', type: 'B', size: 'M', cost: '1500', ammoCost: '5', special: 'Deals half damage when using Fire Broadside.' },
    { id: 'cannon-long-9', name: 'Cannon, long 9', crew: 3, damage: '30 (6d10)', range: '810/3000 (27/100)', type: 'B', size: 'L', cost: '7000', ammoCost: '15', special: '' },
    { id: 'cannon-24-pounder', name: 'Cannon, 24 pounder', crew: 3, damage: '40 (8d10)', range: '600/2400 (20/80)', type: 'B', size: 'L', cost: '10000', ammoCost: '20', special: '' },
    { id: 'cannon-fiends-mouth', name: 'Cannon, fiend’s mouth', crew: 4, damage: '60 (12d10)', range: '810/3000 (27/100)', type: 'B', size: 'L', cost: '18000', ammoCost: '30', special: '' },
    { id: 'catapult-heavy', name: 'Catapult, heavy', crew: 6, damage: '40 (8d10)', range: '210/780 (7/26)', type: 'B', size: 'H', cost: '6000', ammoCost: '25', special: "Can't hit targets within 60 feet of it" },
    { id: 'catapult-light', name: 'Catapult, light', crew: 4, damage: '20 (4d10)', range: '120/480 (4/16)', type: 'B', size: 'L', cost: '2000', ammoCost: '10', special: "Can't hit targets within 60 feet of it" },
    { id: 'catapult-standard', name: 'Catapult, standard', crew: 5, damage: '25 (5d10)', range: '210/780 (7/26)', type: 'B', size: 'H', cost: '3000', ammoCost: '15', special: "Can't hit targets within 60 feet of it" },
    { id: 'firedrake', name: 'Firedrake', crew: 4, damage: '18 (6d6)', range: '60 (2)', type: 'fire', size: 'H', cost: '4000', ammoCost: '200', special: 'Can catch ship on fire.' },
    { id: 'firewyrm', name: 'Firewyrm', crew: 4, damage: '24 (8d6)', range: '120 (4)', type: 'fire', size: 'G', cost: '6000', ammoCost: '400', special: 'Can catch ship on fire.' },
    { id: 'springal-arrow', name: 'Springal, arrow', crew: 4, damage: '12 (3d8)', range: '150/600 (5/10)', type: 'P', size: 'H', cost: '1000', ammoCost: '20', special: 'Double damage to crew.' },
    { id: 'springal-rocket', name: 'Springal, rocket', crew: 4, damage: '15 (3d10)', range: '150/600 (5/10)', type: 'fire', size: 'H', cost: '6000', ammoCost: '500', special: 'Double damage to crew. Can catch ship on fire.' },
    { id: 'trebuchet-heavy', name: 'Trebuchet, heavy', crew: 6, damage: '40 (8d10)', range: '300/1200 (10/40)', type: 'B', size: 'G', cost: '7000', ammoCost: '40', special: "Can't hit targets within 60 feet of it" },
    { id: 'trebuchet-light', name: 'Trebuchet, light', crew: 4, damage: '12 (4d6)', range: '210/780 (7/26)', type: 'B', size: 'L', cost: '2500', ammoCost: '15', special: "Can't hit targets within 60 feet of it" },
    { id: 'trebuchet-standard', name: 'Trebuchet, standard', crew: 5, damage: '30 (6d10)', range: '210/780 (7/26)', type: 'B', size: 'H', cost: '4000', ammoCost: '30', special: "Can't hit targets within 60 feet of it" },
  ],
  weaponSlots: [
    { id: 'front-1', arc: 'Front', position: 'Slot 1', label: 'Front 1', weaponId: 'catapult-standard', manned: true, order: 1 },
    { id: 'front-2', arc: 'Front', position: 'Slot 2', label: 'Front 2', weaponId: 'none', manned: false, order: 2 },
    { id: 'left-top-1', arc: 'Left', position: 'Top 1', label: 'T1', weaponId: 'ballista-light', manned: true, order: 10 },
    { id: 'left-l1-1', arc: 'Left', position: 'Level 1 1', label: '1-1', weaponId: 'none', manned: false, order: 11 },
    { id: 'left-l2-1', arc: 'Left', position: 'Level 2 1', label: '2-1', weaponId: 'none', manned: false, order: 12 },
    { id: 'left-brig-1', arc: 'Left', position: 'Brig 1', label: 'B1', weaponId: 'none', manned: false, order: 13 },
    { id: 'left-top-2', arc: 'Left', position: 'Top 2', label: 'T2', weaponId: 'ballista-light', manned: true, order: 14 },
    { id: 'left-l1-2', arc: 'Left', position: 'Level 1 2', label: '1-2', weaponId: 'none', manned: false, order: 15 },
    { id: 'left-l2-2', arc: 'Left', position: 'Level 2 2', label: '2-2', weaponId: 'none', manned: false, order: 16 },
    { id: 'left-brig-2', arc: 'Left', position: 'Brig 2', label: 'B2', weaponId: 'none', manned: false, order: 17 },
    { id: 'left-top-3', arc: 'Left', position: 'Top 3', label: 'T3', weaponId: 'ballista-light', manned: true, order: 18 },
    { id: 'left-l1-3', arc: 'Left', position: 'Level 1 3', label: '1-3', weaponId: 'none', manned: false, order: 19 },
    { id: 'left-l2-3', arc: 'Left', position: 'Level 2 3', label: '2-3', weaponId: 'none', manned: false, order: 20 },
    { id: 'left-brig-3', arc: 'Left', position: 'Brig 3', label: 'B3', weaponId: 'none', manned: false, order: 21 },
    { id: 'left-top-4', arc: 'Left', position: 'Top 4', label: 'T4', weaponId: 'ballista-light', manned: true, order: 22 },
    { id: 'left-l1-4', arc: 'Left', position: 'Level 1 4', label: '1-4', weaponId: 'none', manned: false, order: 23 },
    { id: 'left-l2-4', arc: 'Left', position: 'Level 2 4', label: '2-4', weaponId: 'none', manned: false, order: 24 },
    { id: 'left-brig-4', arc: 'Left', position: 'Brig 4', label: 'B4', weaponId: 'none', manned: false, order: 25 },
    { id: 'left-top-5', arc: 'Left', position: 'Top 5', label: 'T5', weaponId: 'ballista-light', manned: true, order: 26 },
    { id: 'left-l1-5', arc: 'Left', position: 'Level 1 5', label: '1-5', weaponId: 'none', manned: false, order: 27 },
    { id: 'left-l2-5', arc: 'Left', position: 'Level 2 5', label: '2-5', weaponId: 'none', manned: false, order: 28 },
    { id: 'left-brig-5', arc: 'Left', position: 'Brig 5', label: 'B5', weaponId: 'none', manned: false, order: 29 },
    { id: 'left-top-6', arc: 'Left', position: 'Top 6', label: 'T6', weaponId: 'ballista-light', manned: true, order: 30 },
    { id: 'left-l1-6', arc: 'Left', position: 'Level 1 6', label: '1-6', weaponId: 'none', manned: false, order: 31 },
    { id: 'left-l2-6', arc: 'Left', position: 'Level 2 6', label: '2-6', weaponId: 'none', manned: false, order: 32 },
    { id: 'left-brig-6', arc: 'Left', position: 'Brig 6', label: 'B6', weaponId: 'none', manned: false, order: 33 },
    { id: 'left-top-7', arc: 'Left', position: 'Top 7', label: 'T7', weaponId: 'none', manned: false, order: 34 },
    { id: 'left-l1-7', arc: 'Left', position: 'Level 1 7', label: '1-7', weaponId: 'none', manned: false, order: 35 },
    { id: 'left-l2-7', arc: 'Left', position: 'Level 2 7', label: '2-7', weaponId: 'none', manned: false, order: 36 },
    { id: 'left-brig-7', arc: 'Left', position: 'Brig 7', label: 'B7', weaponId: 'none', manned: false, order: 37 },
    { id: 'left-top-8', arc: 'Left', position: 'Top 8', label: 'T8', weaponId: 'none', manned: false, order: 38 },
    { id: 'left-l1-8', arc: 'Left', position: 'Level 1 8', label: '1-8', weaponId: 'none', manned: false, order: 39 },
    { id: 'left-l2-8', arc: 'Left', position: 'Level 2 8', label: '2-8', weaponId: 'none', manned: false, order: 40 },
    { id: 'left-brig-8', arc: 'Left', position: 'Brig 8', label: 'B8', weaponId: 'none', manned: false, order: 41 },
    { id: 'left-top-9', arc: 'Left', position: 'Top 9', label: 'T9', weaponId: 'none', manned: false, order: 42 },
    { id: 'left-l1-9', arc: 'Left', position: 'Level 1 9', label: '1-9', weaponId: 'none', manned: false, order: 43 },
    { id: 'left-l2-9', arc: 'Left', position: 'Level 2 9', label: '2-9', weaponId: 'none', manned: false, order: 44 },
    { id: 'left-brig-9', arc: 'Left', position: 'Brig 9', label: 'B9', weaponId: 'none', manned: false, order: 45 },
    { id: 'left-top-10', arc: 'Left', position: 'Top 10', label: 'T10', weaponId: 'none', manned: false, order: 46 },
    { id: 'left-l1-10', arc: 'Left', position: 'Level 1 10', label: '1-10', weaponId: 'none', manned: false, order: 47 },
    { id: 'left-l2-10', arc: 'Left', position: 'Level 2 10', label: '2-10', weaponId: 'none', manned: false, order: 48 },
    { id: 'left-brig-10', arc: 'Left', position: 'Brig 10', label: 'B10', weaponId: 'none', manned: false, order: 49 },
    { id: 'right-top-1', arc: 'Right', position: 'Top 1', label: 'T1', weaponId: 'ballista-light', manned: true, order: 50 },
    { id: 'right-l1-1', arc: 'Right', position: 'Level 1 1', label: '1-1', weaponId: 'none', manned: false, order: 51 },
    { id: 'right-l2-1', arc: 'Right', position: 'Level 2 1', label: '2-1', weaponId: 'none', manned: false, order: 52 },
    { id: 'right-brig-1', arc: 'Right', position: 'Brig 1', label: 'B1', weaponId: 'none', manned: false, order: 53 },
    { id: 'right-top-2', arc: 'Right', position: 'Top 2', label: 'T2', weaponId: 'ballista-light', manned: true, order: 54 },
    { id: 'right-l1-2', arc: 'Right', position: 'Level 1 2', label: '1-2', weaponId: 'none', manned: false, order: 55 },
    { id: 'right-l2-2', arc: 'Right', position: 'Level 2 2', label: '2-2', weaponId: 'none', manned: false, order: 56 },
    { id: 'right-brig-2', arc: 'Right', position: 'Brig 2', label: 'B2', weaponId: 'none', manned: false, order: 57 },
    { id: 'right-top-3', arc: 'Right', position: 'Top 3', label: 'T3', weaponId: 'ballista-light', manned: true, order: 58 },
    { id: 'right-l1-3', arc: 'Right', position: 'Level 1 3', label: '1-3', weaponId: 'none', manned: false, order: 59 },
    { id: 'right-l2-3', arc: 'Right', position: 'Level 2 3', label: '2-3', weaponId: 'none', manned: false, order: 60 },
    { id: 'right-brig-3', arc: 'Right', position: 'Brig 3', label: 'B3', weaponId: 'none', manned: false, order: 61 },
    { id: 'right-top-4', arc: 'Right', position: 'Top 4', label: 'T4', weaponId: 'ballista-light', manned: true, order: 62 },
    { id: 'right-l1-4', arc: 'Right', position: 'Level 1 4', label: '1-4', weaponId: 'none', manned: false, order: 63 },
    { id: 'right-l2-4', arc: 'Right', position: 'Level 2 4', label: '2-4', weaponId: 'none', manned: false, order: 64 },
    { id: 'right-brig-4', arc: 'Right', position: 'Brig 4', label: 'B4', weaponId: 'none', manned: false, order: 65 },
    { id: 'right-top-5', arc: 'Right', position: 'Top 5', label: 'T5', weaponId: 'ballista-light', manned: true, order: 66 },
    { id: 'right-l1-5', arc: 'Right', position: 'Level 1 5', label: '1-5', weaponId: 'none', manned: false, order: 67 },
    { id: 'right-l2-5', arc: 'Right', position: 'Level 2 5', label: '2-5', weaponId: 'none', manned: false, order: 68 },
    { id: 'right-brig-5', arc: 'Right', position: 'Brig 5', label: 'B5', weaponId: 'none', manned: false, order: 69 },
    { id: 'right-top-6', arc: 'Right', position: 'Top 6', label: 'T6', weaponId: 'ballista-light', manned: false, order: 70 },
    { id: 'right-l1-6', arc: 'Right', position: 'Level 1 6', label: '1-6', weaponId: 'none', manned: false, order: 71 },
    { id: 'right-l2-6', arc: 'Right', position: 'Level 2 6', label: '2-6', weaponId: 'none', manned: false, order: 72 },
    { id: 'right-brig-6', arc: 'Right', position: 'Brig 6', label: 'B6', weaponId: 'none', manned: false, order: 73 },
    { id: 'right-top-7', arc: 'Right', position: 'Top 7', label: 'T7', weaponId: 'none', manned: false, order: 74 },
    { id: 'right-l1-7', arc: 'Right', position: 'Level 1 7', label: '1-7', weaponId: 'none', manned: false, order: 75 },
    { id: 'right-l2-7', arc: 'Right', position: 'Level 2 7', label: '2-7', weaponId: 'none', manned: false, order: 76 },
    { id: 'right-brig-7', arc: 'Right', position: 'Brig 7', label: 'B7', weaponId: 'none', manned: false, order: 77 },
    { id: 'right-top-8', arc: 'Right', position: 'Top 8', label: 'T8', weaponId: 'none', manned: false, order: 78 },
    { id: 'right-l1-8', arc: 'Right', position: 'Level 1 8', label: '1-8', weaponId: 'none', manned: false, order: 79 },
    { id: 'right-l2-8', arc: 'Right', position: 'Level 2 8', label: '2-8', weaponId: 'none', manned: false, order: 80 },
    { id: 'right-brig-8', arc: 'Right', position: 'Brig 8', label: 'B8', weaponId: 'none', manned: false, order: 81 },
    { id: 'right-top-9', arc: 'Right', position: 'Top 9', label: 'T9', weaponId: 'none', manned: false, order: 82 },
    { id: 'right-l1-9', arc: 'Right', position: 'Level 1 9', label: '1-9', weaponId: 'none', manned: false, order: 83 },
    { id: 'right-l2-9', arc: 'Right', position: 'Level 2 9', label: '2-9', weaponId: 'none', manned: false, order: 84 },
    { id: 'right-brig-9', arc: 'Right', position: 'Brig 9', label: 'B9', weaponId: 'none', manned: false, order: 85 },
    { id: 'right-top-10', arc: 'Right', position: 'Top 10', label: 'T10', weaponId: 'none', manned: false, order: 86 },
    { id: 'right-l1-10', arc: 'Right', position: 'Level 1 10', label: '1-10', weaponId: 'none', manned: false, order: 87 },
    { id: 'right-l2-10', arc: 'Right', position: 'Level 2 10', label: '2-10', weaponId: 'none', manned: false, order: 88 },
    { id: 'right-brig-10', arc: 'Right', position: 'Brig 10', label: 'B10', weaponId: 'none', manned: false, order: 89 },
    { id: 'back-1', arc: 'Back', position: 'Slot 1', label: 'Back 1', weaponId: 'catapult-light', manned: true, order: 200 },
    { id: 'back-2', arc: 'Back', position: 'Slot 2', label: 'Back 2', weaponId: 'none', manned: false, order: 201 },
  ],
  weaponInventory: [
    { id: 'inv-ballista-heavy', weaponId: 'ballista-heavy', qty: 0, notes: '' },
    { id: 'inv-cannon-12', weaponId: 'cannon-12', qty: 0, notes: '' }
  ],
  timeEvents: [
    { id: 'alfie-doc', name: 'Alfie & Doc SECRET', day: 36, hour: 0, completed: false, secret: true, visible: false, notes: '' },
    { id: 'dwarfs', name: 'Dwarfs Finish Job', day: 37, hour: 0, completed: false, secret: false, visible: true, notes: '' },
    { id: 'mermaid', name: 'Mermaid arriving', day: 45, hour: 0, completed: false, secret: false, visible: true, notes: '' },
    { id: 'wedding', name: 'Wedding', day: 55, hour: 0, completed: false, secret: false, visible: true, notes: '' }
  ],
  quests: [
    { id: 'verick', title: 'Verick Blackfin (KILL)', giver: '', status: 'Active', location: 'Port Peril', notes: 'In Port Peril, he will know what you are there for.', secret: false, visible: true, createdDay: 23, completedDay: '' },
    { id: 'artifact', title: 'Imperial Artifact', giver: 'Chelish Ship', status: 'Active', location: '', notes: 'Captain Tissarong lead.', secret: false, visible: true, createdDay: 23, completedDay: '' }
  ],
  npcs: [
    { id: 'barnabas', name: 'Barnabas Harrigan', attitude: 'Indifferent', status: 'Alive', location: 'Wormwood', job: 'Captain', race: 'Human', notes: 'Dickhead.', imageUrl: '', secret: false, visible: true, council:false, councilAllegiance:'undecided', pirateLord:false },
    { id: 'grok', name: 'Cut-Throat Grok', attitude: 'Indifferent', status: 'Alive', location: 'Wormwood', job: 'Quartermaster', race: 'Half-Orc', notes: 'Rough half-orc quartermaster.', imageUrl: '', secret: false, visible: true, council:false, councilAllegiance:'undecided', pirateLord:false }
  ],
  // v41.64: exactly one Head of Council, held as a single NPC id (or '' when
  // vacant). A scalar here — rather than a flag on every NPC — is what makes
  // two simultaneous heads impossible. Store.normaliseCouncil keeps it honest.
  councilHeadNpcId: '',
  // Codex ships are reference records rather than the mechanically tracked
  // fleet holdings. NPC crew membership is derived by matching an NPC's
  // location to the ship name, case-insensitively.
  ships: [],
  // Dead PCs: a small "obituary" board for player characters who died or
  // retired. Portrait photos are stored greyscale (see ImageTools.compressGrayscale).
  pcs: [],
  fleet: [
    { id: 'dowager', name: 'Dowager Queen', captain: 'Nimbus', crew: 30, maxCrew: 60, hp: 120, maxHp: 120, location: '', status: 'Allied Ship', notes: '', kind: 'Ship', referenceDisabled:false, linkedShipId:'', linkedLocationId:'', linkedPlaceName:'' },
    { id: 'tidewater', name: 'Tidewater Rock', captain: '', crew: 0, maxCrew: '', hp: 100, maxHp: 100, location: 'Tidewater Rock', status: 'Owned Island', notes: 'Island/base holding. Store crew stationed away from the ship here.', kind: 'Island', referenceDisabled:false, linkedShipId:'', linkedLocationId:'', linkedPlaceName:'' }
  ],
  // v41.45: the fleet combat sheet. state.fleet stays what it always was — the
  // vessels the party owns. This is the separate thing: how the fleet fights.
  // One flagship, any number of squadrons, and a squadron's HP is a single
  // pool rather than a per-ship ledger (see 39-fleet.js for the damage model).
  // v41.47: set once the Fleet nav button has been seeded into saved menus.
  // Guarded so re-hiding Fleet in the customiser is never undone on next boot.
  // v41.57: Codex handouts - the props you hand across the table. A letter, a
  // journal, a trinket, a key. Name, notes, one picture. Quests link to them
  // many-to-many, so one letter can serve two quests without duplication.
  handouts: [],
  // v41.79: Codex organisations — a crew, guild, cult or house. Membership is
  // stored here (memberNpcIds) rather than on each NPC, so a leader change
  // never disturbs it.
  orgs: [],
  gods: [],
  // v44.0: territories on charts (borders as image-fraction MultiPolygons)
  // and faction colours by owner ref. (Their history went in v49.2.)
  territories: [],
  // v48.0: one row per pair of people, and the table's own tags (137-ties.js).
  ties: [],
  tieTags: [],
  beyond: [],          // v48.19: money to type into D&D Beyond (143)
  factionColours: {},
  logTurns: {},          // v49.7: whose turn it is to write the log (146): { orderIds, doneIds, nextId, counts }
  diceBacklog: {},       // v44.5: roster id → { ones, twenties } from before sessions were split by player
  // v41.80: crafting projects — a timer, not a rules engine. Days worked are
  // logged by hand unless a project counts every day that passes.
  crafting: [],
  fleetNavSeeded: false,
  fleetSheet: {
    name: '',
    doctrine: '',
    characters: [],
    // v41.67: a one-ship squadron. Hits and damage derive from type + armament.
    flagship: { name: '', shipType: 'moderate', armament: 'medium', shipCount: 1, admiralNpcId: '', admiralName: '', movement: '', hp: 15, dv: '', av: '', notes: '' },
    squadrons: []
  },
  log: [],
  // v39.45: private player-authored threads. The owner and invited player IDs
  // can view them; the DM/developer always can.
  plotHooks: [],
  // Officer roster: which crew member holds each of the six ship roles.
  // Names are free text (usually a crew member's name). Empty = unassigned.
  officers: [
    { role: 'Captain', name: '', note: 'Issues orders. Stealth, Careening, Selling a Vessel.' },
    { role: 'First Mate', name: '', note: 'Crew morale. Raise Morale, Acquiring Crew.' },
    { role: 'Bosun', name: '', note: 'Repairs and salvage. Jury-rig, Lumber, Mods.' },
    { role: 'Quartermaster', name: '', note: 'Navigation and stores. Plot course, Supplies.' },
    { role: 'Surgeon', name: '', note: 'Crew health. Tend the Wounded, Stimulating Brew.' },
    { role: 'Cook', name: '', note: 'Crew morale. Hearty Meals, Stretch Rations.' }
  ],
  // Daily duties checklist. `done` is per-day and cleared when the day rolls
  // over (see Rules.resetDailyDutiesIfNewDay). `dutiesResetDay` tracks the last
  // campaign day the list was cleared so a remote/cloud load can re-sync it.
  dutiesResetDay: 23,
  dailyDuties: [
    { id: 'jury-rig', name: 'Jury-rig Repair', officer: 'Bosun', check: 'STR (carpenter\u2019s tools) DC 15', effect: 'Each damaged component regains 2d10 + morale modifier HP (1 lumber per HP).', done: false },
    { id: 'tend-wounded', name: 'Tend the Wounded', officer: 'Surgeon', check: 'WIS (Medicine) DC 15', effect: 'Removes 1 level of crew exhaustion. Costs 1 supply.', done: false },
    { id: 'raise-morale', name: 'Raise Morale', officer: 'First Mate', check: 'CHA (Persuasion) DC 15', effect: '+1 morale (only if morale is 10 or lower).', done: false },
    { id: 'hearty-meals', name: 'Hearty Meals', officer: 'Cook', check: 'WIS (Survival) DC 15', effect: '+1 morale (if below 10). Costs double supplies. Not with Stretch Rations.', done: false },
    { id: 'stretch-rations', name: 'Stretch Rations', officer: 'Cook', check: 'WIS (Survival) DC 15', effect: 'Half supplies today. On a failure, \u22121 morale.', done: false },
    { id: 'stimulating-brew', name: 'Stimulating Brew', officer: 'Surgeon', check: 'WIS (Medicine) DC 15', effect: 'Crew ignores 1 exhaustion level until next long rest. \u22122 morale regardless.', done: false },
    { id: 'navigate', name: 'Navigate', officer: 'Quartermaster', check: 'WIS (Survival) DC 10/15/20', effect: 'Plot the next 2-day leg. Crit success \u22121 day; failure +1 day.', done: false },
    { id: 'lookout', name: 'Ship\u2019s Lookout', officer: 'Any', check: 'WIS (Perception)', effect: 'Spot threats at sea. A second officer can assist for advantage.', done: false }
  ],
  // Maps: uploaded images (or the seeded campaign map) with points of interest.
  // Pin coordinates are stored as 0..1 fractions of the image so they stay put
  // at any display size. imageUrl is a compressed JPEG dataURL.
  // Loot: items recovered that aren't tracked elsewhere. Rarity drives the
  // colour accent (mundane = none). Sell adds the entered amount to ship gold.
  loot: [
    { id: 'loot-sample', name: 'Pearl of Power', type: 'Wondrous', rarity: 'rare', price: 6000, qty: 1, note: 'Found in the captain\u2019s safe.' }
  ],
  // Player Items (v37.7): magic/mundane items a specific player personally
  // carries, as opposed to shared ship loot. Same shape as loot rows plus an
  // `owner` (a crew member's name). Loot's "Take" action moves items here.
  playerItems: [],
  // v39: party roster. One record per crew profile — character name, role
  // (exactly one 'dm'; everyone else 'player'), and an optional portrait
  // (imageUrl/imagePath follow the same Storage-URL model as NPC photos).
  roster: [],
  // v39: Admin screen data.
  sessions: [],        // { id, number, date, ones, twenties, byPlayer? } — totals per session; byPlayer (v44.5) roster id → { ones, twenties }
  playerCoins: {},     // { [profileName]: { gold, silver, inspiration, updatedAt, updatedBy, updatedByRole } } — current totals + last-save audit
  gameDates: [],       // { id, iso } — upcoming real-world game datetimes (DM/dev set)
  dayPasses: [],       // { id, at, player, days } — recent Pass-day presses (rolling 48h, mistake detector)
  documents: [],       // { id, title, url, desc } — shared reference links
  // v39: Festivals. hiddenFestivals holds built-in festival ids the DM removed;
  // customFestivals holds DM-added ones (same shape as built-ins, plus custom:true).
  customFestivals: [],
  hiddenFestivals: [],
  // v39: per-player preferences (menu layout, marker importance, sticky
  // header) keyed by crew member name — synced so a layout follows its
  // player to any device. The access password stays on the 48h cookie.
  userPrefs: {},
  // v40.30: Guy's private Captain's Favour tracker. Values are keyed by
  // roster record id and range from 0 (Walk the Plank) to 4 (Captain's Favourite).
  captainFavor: {},
  // v39: DM overrides for the Actions reference tables. null/absent = use the
  // built-in defaults from 12-actions-screen.js.
  actionsRef: {},
  // v39.18: Gazetteer. Location records are narrative/reference entries for
  // places — the SAME name vocabulary already used by quest/NPC/fleet
  // `location` fields (Utils.canonicalLocation). A record enriches a name
  // with a kind, a region tag, a summary, and a cover photo; NPC/quest/pin
  // links are derived at render time by locationKey match, never stored.
  locations: [],   // { id, name, kind, region, summary, imageUrl, imagePath }
  maps: [
    {
      id: 'isles-of-the-shackles',
      name: 'Isles of the Shackles',
      // Bundled starter artwork lives in the SHACKLES_MAP_SEED constant
      // (01b-map-seed.js) but is intentionally NOT embedded here — imageUrl
      // is always a short string now (see 03b-image-cache.js). It gets
      // cached into IndexedDB at boot instead: Store.ensureSeedMapCached().
      imageUrl: '',
      chartType: 'world',
      createdDay: 23,
      // v41.44: chart levels. Every chart has at least one, and the first one
      // always carries the chart's OWN id — its artwork is the map record's
      // own image (imageUrl / cache key maps:<mapId>), so this base level costs
      // nothing and no existing chart re-uploads or re-downloads anything.
      // Extra levels are separate records with their own ids and images.
      levels: [{ id: 'isles-of-the-shackles', name: 'Main' }],
      primaryLevelId: 'isles-of-the-shackles',
      pins: [
        { id: 'pin-tidewater', x: 0.118, y: 0.225, label: 'Tidewater Rock', note: 'Our holding.', kind: 'holding' }
      ]
    }
  ]
};
