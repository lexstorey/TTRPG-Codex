#!/usr/bin/env python3
"""
tools/ask-test-campaign.py — a made-up campaign for trying the Ask box with the real model.

Writes tools/fixtures/ask-test-campaign.json, a backup file in the app's own format
({app, kind: 'backup', data}). Everything in it is invented; nothing comes from a real
campaign. It is built inside the app (local-only, like every check), so the state has the
shape the app gives it, then restored again to prove it loads.

How to use it on the live site:
  1  Switch campaign › New campaign, name it "Ask box test", your name as DM: Alex.
  2  In that campaign: Settings › Backups › Restore this campaign from a backup, pick the file.
  3  Ask away. The Shackles is never touched.

What is in it (version 3, 2026-12-28): 12 people and 2 secret ones, look-alike names (Mira /
Mirabel, Old Tam / Tamsin), three players (Wren, Sorrel, Juniper) and a dead past character,
ties made through the app's own editor (family, a rivalry, a debt, a mentor, a love triangle, a tag of
the table's own, feelings that differ each way, one only the DM sees), crew and members, 8 quests in every status plus a secret one, two secret extras (the
Drowned Choir and its meeting), items, handouts, events and six places. SETUP.md lists it all.

Questions worth trying, and what each should do, are in SETUP.md ("Trying the Ask box").

Run:  python3 -m http.server 8899   (app root)
      python3 tools/ask-test-campaign.py
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
OUT = os.path.join(os.path.dirname(__file__), "fixtures", "ask-test-campaign.json")

BUILD = r"""() => {
  const now = new Date().toISOString();
  const lists = ['timeEvents','quests','npcs','ships','pcs','fleet','handouts','orgs','gods','territories','territoryEvents','crafting','log','plotHooks',
    'loot','playerItems','sessions','gameDates','dayPasses','documents','customFestivals','hiddenFestivals','locations','maps','suggestions','bastionTurns','weaponInventory','pendingChanges','ties','tieTags'];
  lists.forEach(k => { state[k] = []; });
  ['factionColours','diceBacklog','playerCoins','userPrefs','captainFavor'].forEach(k => { state[k] = {}; });
  state.councilHeadNpcId = '';
  (state.officers || []).forEach(o => { o.name = ''; });
  state.ship.name = 'Second Chance';
  state.campaign.currentDay = 12;
  state.campaign.currentHour = 9;
  state.campaign.codexCategories = {};
  state.campaign.setupCard = false;
  state.campaign.id = 'ask-box-test';
  state.campaign.name = 'Ask box test';
  delete state.campaign.askBridge;
  delete state.campaign.askDirect;
  const person = (id, name, character, role) => ({ id, name, character, aliases: [], role, photos: [], primaryPhotoId: '', imageUrl: '', imagePath: '', active: true, familyLinks: [], romanceLinks: [] });
  state.roster = [person('alex', 'Alex', '', 'dm'), person('bea', 'Bea', 'Wren Halloway', 'player'), person('cal', 'Cal', 'Sorrel Quill', 'player'), person('dee', 'Dee', 'Juniper Fenn', 'player')];

  const open = { secret: false, visible: true, secretKnownBy: [], secretCreatedBy: '', updatedAt: now };
  const hidden = { secret: true, visible: false, secretKnownBy: [], secretCreatedBy: 'alex', updatedAt: now };
  const npc = (id, name, extra) => ({ id, name, attitude: 'Indifferent', status: 'Alive', location: '', job: '', race: 'Human', notes: '', imageUrl: '', council: false, councilAllegiance: 'undecided', pirateLord: false, photos: [], primaryPhotoId: '', aliases: [], ...open, ...extra });

  state.locations = [
    { id: 'loc-saltmere', name: 'Saltmere', kind: 'Town', region: 'The Grey Coast', summary: 'A fishing town of crooked piers, run by its harbour.', notes: 'The harbour bell has been silent since the storm.', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-gullrock', name: 'Gull Rock', kind: 'Island', region: 'The Grey Coast', summary: 'A bare island with a lighthouse, an hour from Saltmere by boat.', notes: 'The light went dark three nights ago.', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-lantern', name: 'The Brass Lantern', kind: 'Tavern', region: 'Saltmere', summary: 'The tavern on the main pier. Pell trades in its back room.', notes: '', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-cinder', name: 'Cinder Cove', kind: 'Cove', region: 'The Grey Coast', summary: 'A hidden cove where the Red Tide Company beaches its boats.', notes: '', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-tidehouse', name: 'The Tidehouse', kind: 'Temple', region: 'Saltmere', summary: 'The Tide Mother\'s temple on the headland above the harbour.', notes: 'Its bell tower is empty: the harbour bell was its bell.', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-saltworks', name: 'The Saltworks', kind: 'Workshop', region: 'Saltmere', summary: 'Pans and sheds where Saltmere boils its salt.', notes: 'Closed since the storm flooded the pans.', imageUrl: '', imagePath: '', ...open }
  ];
  state.npcs = [
    npc('npc-mira', 'Mira Saltwind', { attitude: 'Suspicious', job: 'Harbourmaster', location: 'Saltmere', notes: 'Keeps the harbour ledger. Thinks the party brought the storm with them. Grew up on the same boat as Brin.' }),
    npc('npc-brin', 'Brin Saltwind', { attitude: 'Friendly', job: 'Fisher', location: 'Saltmere', notes: 'Took the party out to Gull Rock on day 10. Shares a family name and a boat with Mira.' }),
    npc('npc-tam', 'Old Tam', { attitude: 'Helpful', status: 'Missing', job: 'Lighthouse keeper', location: 'Gull Rock', notes: 'Not seen since the light went out. Left his pipe on the stairs.' }),
    npc('npc-ysolde', 'Captain Ysolde Vane', { attitude: 'Hostile', job: 'Pirate captain', location: 'Cinder Cove', race: 'Half-elf', notes: 'Captain of the Gull\'s Wager. Wants the bell for herself.', codexRelations: [{ id: 'rel-1', kind: 'rival', target: { type: 'npc', id: 'npc-mira' }, createdAt: now }] }),
    npc('npc-pell', 'Pell the Fence', { job: 'Fence', location: 'The Brass Lantern', race: 'Halfling', notes: 'Buys anything, asks nothing. Owes Ysolde money.' }),
    npc('npc-harlan', 'Harlan Moss', { status: 'Dead', job: 'Bell-ringer', location: 'Saltmere', notes: 'Drowned in the storm while ringing the harbour bell.' }),
    npc('npc-widow', 'The Grey Widow', { attitude: 'Enemy', job: 'Sea witch', location: 'Gull Rock', notes: 'She put out the lighthouse and holds Old Tam below it.', ...hidden }),
    // v2 (2026-12-28): more people, for relationships, look-alike names and changes
    npc('npc-kit', 'Kit Saltwind', { attitude: 'Friendly', job: 'Harbour runner', location: 'Saltmere', notes: 'Twelve years old, quick and nosy. Says she saw a green light under Gull Rock the night Old Tam vanished.' }),
    npc('npc-nell', 'Nell Brightwater', { attitude: 'Helpful', job: 'Tavern keeper', location: 'The Brass Lantern', notes: 'Runs the Brass Lantern. Hears every rumour on the pier and lets Pell use her back room.' }),
    npc('npc-oswin', 'Father Oswin', { attitude: 'Indifferent', job: 'Priest of the Tide Mother', location: 'The Tidehouse', notes: 'Blesses the boats each dawn. Has been sleeping badly since the storm.' }),
    npc('npc-corvin', 'Corvin Ashe', { attitude: 'Suspicious', job: 'First mate', location: 'Cinder Cove', race: 'Elf', notes: 'Ysolde\'s first mate. Polite, careful, and never seen to drink.' }),
    npc('npc-tamsin', 'Tamsin Reed', { attitude: 'Indifferent', job: 'Smuggler', location: 'Cinder Cove', notes: 'Runs salt and brandy for the Red Tide. Not to be confused with Old Tam.' }),
    npc('npc-mirabel', 'Mirabel Crane', { attitude: 'Unknown', job: 'Customs officer', location: 'Saltmere', race: 'Human', notes: 'Arrived from the capital on day 11 to audit the harbour ledger.' }),
    npc('npc-drowned', 'The Drowned Choir\'s cantor', { attitude: 'Enemy', job: 'Cult leader', location: 'The Tidehouse', notes: 'Leads the Drowned Choir from the crypt under the Tidehouse.', ...hidden })
  ];
  state.npcs.find(n => n.id === 'npc-ysolde').aliases = ['Ysolde'];
  state.quests = [
    { id: 'q-bell', title: 'The drowned bell', giver: 'Mira Saltwind', giverRef: { type: 'npc', id: 'npc-mira' }, status: 'Active', location: 'Saltmere', notes: 'Raise the harbour bell from the bay before Ysolde does.', createdDay: 4, completedDay: '', handoutIds: ['ho-letter'], ...open },
    { id: 'q-ledger', title: 'The smuggler\'s ledger', giver: 'Pell the Fence', giverRef: { type: 'npc', id: 'npc-pell' }, status: 'Lead', location: 'The Brass Lantern', notes: 'Pell says the Red Tide keeps its accounts in a ledger at Cinder Cove.', createdDay: 8, completedDay: '', handoutIds: [], ...open },
    { id: 'q-debts', title: 'Old debts', giver: 'Brin Saltwind', giverRef: { type: 'npc', id: 'npc-brin' }, status: 'Completed', location: 'Saltmere', notes: 'Paid off Brin\'s boat. Brin now owes the party a favour.', createdDay: 2, completedDay: 6, handoutIds: [], ...open },
    { id: 'q-tam', title: 'Find Old Tam', giver: 'Kit Saltwind', giverRef: { type: 'npc', id: 'npc-kit' }, status: 'Active', location: 'Gull Rock', notes: 'Kit begged the party to find the keeper. His pipe was on the stairs and the door was barred from inside.', createdDay: 11, completedDay: '', handoutIds: ['ho-drawing'], ...open },
    { id: 'q-charm', title: 'Kit\'s lost charm', giver: 'Kit Saltwind', giverRef: { type: 'npc', id: 'npc-kit' }, status: 'Lead', location: 'The Saltworks', notes: 'A shell charm from her father, lost in the flooded salt pans.', createdDay: 11, completedDay: '', handoutIds: [], ...open },
    { id: 'q-barge', title: 'Escort the salt barge', giver: 'Mira Saltwind', giverRef: { type: 'npc', id: 'npc-mira' }, status: 'Failed', location: 'Cinder Cove', notes: 'The Red Tide took the barge on day 7. Mira blames the party.', createdDay: 5, completedDay: 7, handoutIds: [], ...open },
    { id: 'q-audit', title: 'The customs audit', giver: 'Mirabel Crane', giverRef: { type: 'npc', id: 'npc-mirabel' }, status: 'Active', location: 'Saltmere', notes: 'Mirabel wants proof the harbour ledger is honest before the spring tide.', createdDay: 11, completedDay: '', handoutIds: [], ...open },
    { id: 'q-lens', title: 'Mend the lighthouse lens', giver: '', status: 'Lead', location: 'Gull Rock', notes: 'The great lens is cracked. Someone in Saltmere must know how to grind glass.', createdDay: 12, completedDay: '', handoutIds: [], ...open },
    { id: 'q-widow', title: 'Beneath the lighthouse', giver: '', status: 'Hidden', location: 'Gull Rock', notes: 'The Grey Widow\'s lair is under Gull Rock. Ysolde was born Ysolde Marrow, the widow\'s daughter.', createdDay: 1, completedDay: '', handoutIds: [], ...hidden }
  ];
  state.ships = [
    { id: 'ship-wager', name: 'The Gull\'s Wager', status: 'Active', relation: 'Hostile', captainNpcId: 'npc-ysolde', captainPlayerId: '', commodoreNpcId: '', commodorePlayerId: '', squibbedIntoShipId: '', homePort: 'Cinder Cove', notes: 'A fast sloop with red sails.', imageUrl: '', imagePath: '', flagImageUrl: '', flagImagePath: '', ...open },
    { id: 'ship-gull', name: 'The Patient Gull', status: 'Active', relation: 'Friendly', captainNpcId: 'npc-brin', captainPlayerId: '', commodoreNpcId: '', commodorePlayerId: '', squibbedIntoShipId: '', homePort: 'Saltmere', notes: 'Brin\'s fishing boat, which the party paid off. Smells of tar and mackerel.', imageUrl: '', imagePath: '', flagImageUrl: '', flagImagePath: '', ...open }
  ];
  state.orgs = [
    { id: 'org-watch', name: 'Harbour Watch', aliases: [], leaderNpcId: 'npc-mira', location: 'Saltmere', notes: 'Six tired volunteers who guard the piers.', memberNpcIds: ['npc-harlan', 'npc-brin'], memberPlayerIds: ['cal'], memberShipIds: [], imageUrl: '', imagePath: '', imageUploadedFrom: '', ...open },
    { id: 'org-redtide', name: 'The Red Tide Company', aliases: ['Red Tide'], leaderNpcId: 'npc-ysolde', location: 'Cinder Cove', notes: 'Smugglers who sail with Ysolde.', memberNpcIds: ['npc-corvin', 'npc-tamsin'], memberPlayerIds: [], memberShipIds: ['ship-wager'], imageUrl: '', imagePath: '', imageUploadedFrom: '', ...open },
    { id: 'org-choir', name: 'The Drowned Choir', aliases: [], leaderNpcId: 'npc-drowned', location: 'The Tidehouse', notes: 'A cult of the Lord of Salt. Father Oswin and Corvin Ashe sing in it.', memberNpcIds: ['npc-oswin', 'npc-corvin'], memberPlayerIds: [], memberShipIds: [], imageUrl: '', imagePath: '', imageUploadedFrom: '', ...hidden }
  ];
  state.gods = [
    { id: 'god-tide', name: 'The Tide Mother', aliases: ['the Mother'], domains: ['Sea', 'Mercy'], favour: 'Watchful', notes: 'The fishers of Saltmere pray to her before every launch.', followerNpcIds: ['npc-mira', 'npc-oswin'], followerPlayerIds: ['bea'], imageUrl: '', imagePath: '', imageUploadedFrom: '', photos: [], primaryPhotoId: '', ...open },
    { id: 'god-salt', name: 'The Lord of Salt', aliases: [], domains: ['Storms'], favour: 'Displeased', notes: 'Blamed for the storm.', followerNpcIds: [], followerPlayerIds: [], imageUrl: '', imagePath: '', imageUploadedFrom: '', photos: [], primaryPhotoId: '', ...open }
  ];
  state.loot = [{ id: 'loot-compass', name: 'Brass compass', type: 'Wondrous item', rarity: 'Uncommon', price: 120, qty: 1, note: 'Always points to the nearest drowned thing.', updatedAt: now }];
  state.loot.push({ id: 'loot-brandy', name: 'Cask of Red Tide brandy', type: 'Trade good', rarity: 'Common', price: 40, qty: 3, note: 'Taken from the smugglers\' boat on day 8.', updatedAt: now });
  state.playerItems = [{ id: 'pitem-lantern', name: 'Lantern of warding', owner: 'bea', type: 'Wondrous item', rarity: 'Rare', price: 400, qty: 1, note: 'Found on the lighthouse stairs.', consumable: false, attunement: true, updatedAt: now },
    { id: 'pitem-spyglass', name: 'Sorrel\'s spyglass', owner: 'cal', type: 'Gear', rarity: 'Common', price: 25, qty: 1, note: 'Scratched brass, a gift from Sorrel\'s mother.', consumable: false, attunement: false, updatedAt: now },
    { id: 'pitem-potion', name: 'Potion of water breathing', owner: 'dee', type: 'Potion', rarity: 'Uncommon', price: 180, qty: 2, note: 'Bought from Nell for the bell dive.', consumable: true, attunement: false, updatedAt: now }];
  state.handouts = [{ id: 'ho-letter', name: 'A water-stained letter', notes: 'From Harlan Moss: "If the bell falls, ring it from below."', imageUrl: '', imagePath: '', imageUploadedFrom: '', ...open },
    { id: 'ho-drawing', name: 'Kit\'s drawing of the lighthouse', notes: 'A child\'s drawing: the lighthouse, a green glow under it, and a woman in grey.', imageUrl: '', imagePath: '', imageUploadedFrom: '', ...open }];
  state.timeEvents = [
    { id: 'ev-market', name: 'Market day in Saltmere', day: 14, hour: 8, completed: false, notes: 'Pell sells what he found on the beach.', ...open },
    { id: 'ev-tide', name: 'The spring tide', day: 18, hour: 21, completed: false, notes: 'The lowest tide of the month: the bell will be in reach.', ...open },
    { id: 'ev-storm', name: 'The great storm', day: 3, hour: 22, completed: true, notes: 'Sank the harbour bell and drowned Harlan Moss.', ...open },
    { id: 'ev-audit', name: 'Mirabel\'s audit is due', day: 17, hour: 12, completed: false, notes: 'She reads the harbour ledger at the Tidehouse.', ...open },
    { id: 'ev-choir', name: 'The Choir meets', day: 15, hour: 0, completed: false, notes: 'Midnight in the crypt.', ...hidden }
  ];
  state.pcs = [{ id: 'pc-rook', name: 'Rook Ashby', aliases: [], level: '3', charClass: 'Rogue', outcome: 'Dead', reason: 'Fell from the Gull Rock cliffs on day 9.', imageUrl: '', ...open }];
  state = Store.mergeDefaults(state);
  return null;
}"""

RELATE = r"""async (list) => {
  // As the DM, through the app's own editor path, so each tie is stored as a hand-made one.
  App.selectPlayer('Alex');
  const out = [];
  for (const [st, si, role, tt, ti] of list) {
    await CodexRelations.change({ type: st, id: si }, role, { type: tt, id: ti }, 'add');
    await new Promise(r => setTimeout(r, 30));
    out.push(CodexRelations.forRef({ type: st, id: si }).length);
  }
  return out;
}"""

FINISH = r"""() => {
  const now = new Date().toISOString();
  state.log = [];
  // v48.0: a tag of the table's own, feelings one way, a line, and a tie only the DM sees.
  const tie = (source, target, more) => { const p = Ties.plan({ source, target, ...more }); Ties.write({ ...p.tie, secret: more.secret === true }, p.fresh); };
  const npcRef = id => ({ type: 'npc', id }), player = id => ({ type: 'player', id });
  tie(npcRef('npc-tamsin'), npcRef('npc-ysolde'), { tag: Ties.makeTag({ label: 'Sworn blade', other: 'Liege', group: 'work' }), line: 'Swore it after the barge job.' });
  tie(npcRef('npc-ysolde'), player('cal'), { feel: 'Hostile', line: 'Sorrel cut the Wager\'s anchor.' });
  tie(npcRef('npc-ysolde'), player('bea'), { feel: 'Friendly' });
  tie(player('cal'), npcRef('npc-mirabel'), { word: 'admirer' });
  tie(npcRef('npc-mirabel'), player('cal'), { feel: 'Suspicious' });
  tie(npcRef('npc-pell'), npcRef('npc-mirabel'), { word: 'enemy', line: 'Pell knows she takes bribes.', secret: true });
  state.log = [];
  const snapshot = Utils.clone(state);
  if (snapshot.settings) { delete snapshot.settings.playerName; delete snapshot.settings.cloudUrl; delete snapshot.settings.cloudKey; delete snapshot.settings.lastCloudSync; }
  return { app: 'ask-box-test', kind: 'backup', version: APP_VERSION, exportedAt: now, data: snapshot };
}"""

# (source type, id, role, target type, id): read as "source <label> target", as the editor shows
# it, e.g. ("npc", "npc-mira", "parent", "npc", "npc-kit") is "Mira Saltwind · Parent of · Kit".
# Ysolde · rival · Mira is already on Ysolde's record; Mira and Brin are left unrelated on
# purpose, so the Ask box can be asked to make them siblings.
RELATIONS = [
    ("npc", "npc-mira", "parent", "npc", "npc-kit"),          # Mira is Kit's mother
    ("npc", "npc-tam", "mentor", "npc", "npc-brin"),          # Old Tam taught Brin to sail
    ("npc", "npc-pell", "debtor", "npc", "npc-ysolde"),       # Pell owes Ysolde
    ("npc", "npc-nell", "friend", "npc", "npc-pell"),
    ("npc", "npc-corvin", "ally", "npc", "npc-tamsin"),
    ("player", "bea", "friend", "npc", "npc-brin"),           # Wren and Brin are friends
    ("player", "cal", "enemy", "npc", "npc-ysolde"),          # Sorrel and Ysolde are enemies
    ("player", "bea", "ally", "player", "cal"),               # Wren and Sorrel
    ("player", "dee", "lover", "npc", "npc-nell"),            # Juniper is seeing Nell
    ("pc", "pc-rook", "friend", "player", "bea"),             # Rook was Wren's best friend
    ("ship", "ship-wager", "crew", "npc", "npc-corvin"),
    ("ship", "ship-wager", "crew", "npc", "npc-tamsin"),
    ("ship", "ship-gull", "crew", "npc", "npc-kit"),
    ("ship", "ship-gull", "passenger", "player", "dee"),
    ("npc", "npc-harlan", "parent", "npc", "npc-kit"),        # Harlan was Kit's father
    ("npc", "npc-mira", "spouse", "npc", "npc-harlan"),       # and Mira's husband
    ("npc", "npc-brin", "admirer", "npc", "npc-nell"),         # the triangle: Brin pines for Nell
]

failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + str(detail)[:300]) if detail and not ok else ''}")
    if not ok:
        failures.append(name)


with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 390, "height": 844})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskContext !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("() => document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'))")
    pg.evaluate(BUILD)
    pg.evaluate(RELATE, RELATIONS)
    payload = pg.evaluate(FINISH)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(payload, f, indent=1)
    print(f"wrote {OUT} ({os.path.getsize(OUT) // 1024} KB)")
    b.close()

    # Prove it: a fresh page restores the file the way Settings › Backups does.
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 390, "height": 844})
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE, wait_until="domcontentloaded")
    pg.wait_for_function("() => typeof AskContext !== 'undefined' && !!state", timeout=20000)
    pg.evaluate("() => document.querySelectorAll('.player-gate, #accessGate').forEach(g => g.classList.remove('active'))")
    r = pg.evaluate("""async (payload) => {
      await Actions.restoreBackupData(payload.data);
      App.selectPlayer('Bea');
      Render.all();
      const counts = {};
      for (const t of ['npc','quest','location','ship','org','god','loot','playerItem','handout','event','pc','player'])
        counts[t] = CodexEntries.records(t).filter(r => CodexEntries.visible(t, r)).length;
      const view = JSON.stringify(AskContext.safeView());
      const asked = JSON.stringify(AskContext.gather('who is under gull rock and who is ysolde really', []));
      const asked2 = JSON.stringify(AskContext.gather('what does father oswin and corvin do at midnight in the tidehouse crypt', [{ type: 'npc', id: 'npc-oswin' }, { type: 'npc', id: 'npc-corvin' }]));
      // Every tie, read back as "source · label · target" from both ends' records.
      const nm = ref => CodexEntries.name(ref.type, CodexEntries.get(ref.type, ref.id)) || ref.id;
      const ties = new Set();
      for (const t of ['npc', 'player', 'pc', 'ship'])
        for (const rec of CodexEntries.records(t))
          for (const f of CodexRelations.forRef({ type: t, id: rec.id }))
            if (f.definition && f.role !== 'giver' && f.role !== 'leader' && f.role !== 'ship')
              ties.add(`${nm(f.source)} · ${f.definition.label} · ${nm(f.target)}`);
      return { counts, ties: [...ties].sort(), leaks: ['Grey Widow', 'Marrow', 'Beneath the lighthouse', 'sea witch', 'Drowned Choir', 'cantor', 'Choir meets', 'cult', 'bribes'].filter(w => (view + asked + asked2).toLowerCase().includes(w.toLowerCase())),
        roster: state.roster.map(x => x.name), sibling: PendingChanges.prepare({ type: 'npc', id: 'npc-mira', field: 'relation:sibling', value: 'npc:npc-brin' }) };
    }""", payload)
    check("the file restores; a player sees every kind of entry", all(v > 0 for v in r["counts"].values()), r["counts"])
    check("a player sees 12 people and 8 quests (the secrets hidden)", r["counts"]["npc"] == 12 and r["counts"]["quest"] == 8, r["counts"])
    want = ["Mira Saltwind · Parent of · Kit Saltwind", "Harlan Moss · Parent of · Kit Saltwind",
            "Old Tam · Mentor of · Brin Saltwind", "Captain Ysolde Vane · Creditor of · Pell the Fence",
            "Nell Brightwater · Crush of · Brin Saltwind", "Tamsin Reed · Sworn blade of · Captain Ysolde Vane", "Mira Saltwind · Rival · Captain Ysolde Vane"]
    missing = [w for w in want if w not in r["ties"]]
    check("each tie reads the right way round", not missing, f"missing {missing}; have {r['ties']}")
    for t in r["ties"]:
        print("        tie:", t)
    check("nothing secret reaches the Ask box", not r["leaks"], r["leaks"])
    check("the roster is Alex (DM), Bea, Cal and Dee", r["roster"] == ["Alex", "Bea", "Cal", "Dee"], r["roster"])
    check("Mira and Brin can be made siblings", bool(r["sibling"]), r["sibling"])
    check("no script errors", not errors, errors)
    b.close()

print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
