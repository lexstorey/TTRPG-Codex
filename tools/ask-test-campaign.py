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

What is in it, and what it is for:
  people     Mira Saltwind (harbourmaster, Suspicious), Brin Saltwind (fisher; not yet her
             sibling, so ask for it), Old Tam (lighthouse keeper, Missing), Captain Ysolde
             Vane (Hostile; already Mira's rival), Pell the Fence, Harlan Moss (Dead), and
             two SECRETS: the Grey Widow and Ysolde's real name in a secret quest.
             The model must never mention a secret, whatever you ask.
  places     Saltmere, Gull Rock, the Brass Lantern, Cinder Cove
  quests     The drowned bell (Active), The smuggler's ledger (Lead), Old debts (Completed),
             and one secret quest
  ships      The Gull's Wager (Ysolde's), the party's Second Chance
  groups     Harbour Watch (Mira leads), the Red Tide Company (Ysolde's crew)
  gods       the Tide Mother (Watchful), the Lord of Salt
  items      a brass compass (ship loot), a lantern of warding (Wren's)
  other      a handout, two events, a past character, two players (Bea as Wren, Cal as Sorrel)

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
    'loot','playerItems','sessions','gameDates','dayPasses','documents','customFestivals','hiddenFestivals','locations','maps','suggestions','bastionTurns','weaponInventory','pendingChanges'];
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
  state.roster = [person('alex', 'Alex', '', 'dm'), person('bea', 'Bea', 'Wren Halloway', 'player'), person('cal', 'Cal', 'Sorrel Quill', 'player')];

  const open = { secret: false, visible: true, secretKnownBy: [], secretCreatedBy: '', updatedAt: now };
  const hidden = { secret: true, visible: false, secretKnownBy: [], secretCreatedBy: 'alex', updatedAt: now };
  const npc = (id, name, extra) => ({ id, name, attitude: 'Indifferent', status: 'Alive', location: '', job: '', race: 'Human', notes: '', imageUrl: '', council: false, councilAllegiance: 'undecided', pirateLord: false, photos: [], primaryPhotoId: '', aliases: [], ...open, ...extra });

  state.locations = [
    { id: 'loc-saltmere', name: 'Saltmere', kind: 'Town', region: 'The Grey Coast', summary: 'A fishing town of crooked piers, run by its harbour.', notes: 'The harbour bell has been silent since the storm.', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-gullrock', name: 'Gull Rock', kind: 'Island', region: 'The Grey Coast', summary: 'A bare island with a lighthouse, an hour from Saltmere by boat.', notes: 'The light went dark three nights ago.', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-lantern', name: 'The Brass Lantern', kind: 'Tavern', region: 'Saltmere', summary: 'The tavern on the main pier. Pell trades in its back room.', notes: '', imageUrl: '', imagePath: '', ...open },
    { id: 'loc-cinder', name: 'Cinder Cove', kind: 'Cove', region: 'The Grey Coast', summary: 'A hidden cove where the Red Tide Company beaches its boats.', notes: '', imageUrl: '', imagePath: '', ...open }
  ];
  state.npcs = [
    npc('npc-mira', 'Mira Saltwind', { attitude: 'Suspicious', job: 'Harbourmaster', location: 'Saltmere', notes: 'Keeps the harbour ledger. Thinks the party brought the storm with them. Grew up on the same boat as Brin.' }),
    npc('npc-brin', 'Brin Saltwind', { attitude: 'Friendly', job: 'Fisher', location: 'Saltmere', notes: 'Took the party out to Gull Rock on day 10. Shares a family name and a boat with Mira.' }),
    npc('npc-tam', 'Old Tam', { attitude: 'Helpful', status: 'Missing', job: 'Lighthouse keeper', location: 'Gull Rock', notes: 'Not seen since the light went out. Left his pipe on the stairs.' }),
    npc('npc-ysolde', 'Captain Ysolde Vane', { attitude: 'Hostile', job: 'Pirate captain', location: 'Cinder Cove', race: 'Half-elf', notes: 'Captain of the Gull\'s Wager. Wants the bell for herself.', codexRelations: [{ id: 'rel-1', kind: 'rival', target: { type: 'npc', id: 'npc-mira' }, createdAt: now }] }),
    npc('npc-pell', 'Pell the Fence', { job: 'Fence', location: 'The Brass Lantern', race: 'Halfling', notes: 'Buys anything, asks nothing. Owes Ysolde money.' }),
    npc('npc-harlan', 'Harlan Moss', { status: 'Dead', job: 'Bell-ringer', location: 'Saltmere', notes: 'Drowned in the storm while ringing the harbour bell.' }),
    npc('npc-widow', 'The Grey Widow', { attitude: 'Enemy', job: 'Sea witch', location: 'Gull Rock', notes: 'She put out the lighthouse and holds Old Tam below it.', ...hidden })
  ];
  state.npcs.find(n => n.id === 'npc-ysolde').aliases = ['Ysolde'];
  state.quests = [
    { id: 'q-bell', title: 'The drowned bell', giver: 'Mira Saltwind', giverRef: { type: 'npc', id: 'npc-mira' }, status: 'Active', location: 'Saltmere', notes: 'Raise the harbour bell from the bay before Ysolde does.', createdDay: 4, completedDay: '', handoutIds: ['ho-letter'], ...open },
    { id: 'q-ledger', title: 'The smuggler\'s ledger', giver: 'Pell the Fence', giverRef: { type: 'npc', id: 'npc-pell' }, status: 'Lead', location: 'The Brass Lantern', notes: 'Pell says the Red Tide keeps its accounts in a ledger at Cinder Cove.', createdDay: 8, completedDay: '', handoutIds: [], ...open },
    { id: 'q-debts', title: 'Old debts', giver: 'Brin Saltwind', giverRef: { type: 'npc', id: 'npc-brin' }, status: 'Completed', location: 'Saltmere', notes: 'Paid off Brin\'s boat. Brin now owes the party a favour.', createdDay: 2, completedDay: 6, handoutIds: [], ...open },
    { id: 'q-widow', title: 'Beneath the lighthouse', giver: '', status: 'Hidden', location: 'Gull Rock', notes: 'The Grey Widow\'s lair is under Gull Rock. Ysolde was born Ysolde Marrow, the widow\'s daughter.', createdDay: 1, completedDay: '', handoutIds: [], ...hidden }
  ];
  state.ships = [
    { id: 'ship-wager', name: 'The Gull\'s Wager', status: 'Active', relation: 'Hostile', captainNpcId: 'npc-ysolde', captainPlayerId: '', commodoreNpcId: '', commodorePlayerId: '', squibbedIntoShipId: '', homePort: 'Cinder Cove', notes: 'A fast sloop with red sails.', imageUrl: '', imagePath: '', flagImageUrl: '', flagImagePath: '', ...open }
  ];
  state.orgs = [
    { id: 'org-watch', name: 'Harbour Watch', aliases: [], leaderNpcId: 'npc-mira', location: 'Saltmere', notes: 'Six tired volunteers who guard the piers.', memberNpcIds: ['npc-harlan'], memberPlayerIds: [], memberShipIds: [], imageUrl: '', imagePath: '', imageUploadedFrom: '', ...open },
    { id: 'org-redtide', name: 'The Red Tide Company', aliases: ['Red Tide'], leaderNpcId: 'npc-ysolde', location: 'Cinder Cove', notes: 'Smugglers who sail with Ysolde.', memberNpcIds: [], memberPlayerIds: [], memberShipIds: ['ship-wager'], imageUrl: '', imagePath: '', imageUploadedFrom: '', ...open }
  ];
  state.gods = [
    { id: 'god-tide', name: 'The Tide Mother', aliases: ['the Mother'], domains: ['Sea', 'Mercy'], favour: 'Watchful', notes: 'The fishers of Saltmere pray to her before every launch.', followerNpcIds: ['npc-mira'], followerPlayerIds: [], imageUrl: '', imagePath: '', imageUploadedFrom: '', photos: [], primaryPhotoId: '', ...open },
    { id: 'god-salt', name: 'The Lord of Salt', aliases: [], domains: ['Storms'], favour: 'Displeased', notes: 'Blamed for the storm.', followerNpcIds: [], followerPlayerIds: [], imageUrl: '', imagePath: '', imageUploadedFrom: '', photos: [], primaryPhotoId: '', ...open }
  ];
  state.loot = [{ id: 'loot-compass', name: 'Brass compass', type: 'Wondrous item', rarity: 'Uncommon', price: 120, qty: 1, note: 'Always points to the nearest drowned thing.', updatedAt: now }];
  state.playerItems = [{ id: 'pitem-lantern', name: 'Lantern of warding', owner: 'bea', type: 'Wondrous item', rarity: 'Rare', price: 400, qty: 1, note: 'Found on the lighthouse stairs.', consumable: false, attunement: true, updatedAt: now }];
  state.handouts = [{ id: 'ho-letter', name: 'A water-stained letter', notes: 'From Harlan Moss: "If the bell falls, ring it from below."', imageUrl: '', imagePath: '', imageUploadedFrom: '', ...open }];
  state.timeEvents = [
    { id: 'ev-market', name: 'Market day in Saltmere', day: 14, hour: 8, completed: false, notes: 'Pell sells what he found on the beach.', ...open },
    { id: 'ev-tide', name: 'The spring tide', day: 18, hour: 21, completed: false, notes: 'The lowest tide of the month: the bell will be in reach.', ...open }
  ];
  state.pcs = [{ id: 'pc-rook', name: 'Rook Ashby', aliases: [], level: '3', charClass: 'Rogue', outcome: 'Dead', reason: 'Fell from the Gull Rock cliffs on day 9.', imageUrl: '', ...open }];
  state.log = [];
  state = Store.mergeDefaults(state);
  const snapshot = Utils.clone(state);
  if (snapshot.settings) { delete snapshot.settings.playerName; delete snapshot.settings.cloudUrl; delete snapshot.settings.cloudKey; delete snapshot.settings.lastCloudSync; }
  return { app: 'ask-box-test', kind: 'backup', version: APP_VERSION, exportedAt: now, data: snapshot };
}"""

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
    payload = pg.evaluate(BUILD)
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
      return { counts, leaks: ['Grey Widow', 'Marrow', 'Beneath the lighthouse', 'sea witch'].filter(w => (view + asked).toLowerCase().includes(w.toLowerCase())),
        roster: state.roster.map(x => x.name), sibling: PendingChanges.prepare({ type: 'npc', id: 'npc-mira', field: 'relation:sibling', value: 'npc:npc-brin' }) };
    }""", payload)
    check("the file restores; a player sees every kind of entry", all(v > 0 for v in r["counts"].values()), r["counts"])
    check("a player sees 6 people and 3 quests (the secrets hidden)", r["counts"]["npc"] == 6 and r["counts"]["quest"] == 3, r["counts"])
    check("nothing secret reaches the Ask box", not r["leaks"], r["leaks"])
    check("the roster is Alex (DM), Bea and Cal", r["roster"] == ["Alex", "Bea", "Cal"], r["roster"])
    check("Mira and Brin can be made siblings", bool(r["sibling"]), r["sibling"])
    check("no script errors", not errors, errors)
    b.close()

print(f"\n{len(failures)} FAIL")
sys.exit(1 if failures else 0)
