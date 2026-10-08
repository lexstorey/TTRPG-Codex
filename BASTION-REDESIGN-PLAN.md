# Bastion System — Plan of Attack (v41.0)

A full replacement for the Bastion tab in *The Eternal — Shackles*. Written against the
current `assets/js/23-bastions.js` (1,325 lines) and `assets/css/06-bastions.css` (507 lines)
in build `web-v40.37`.

House rule this is built around: **Bastions are places on the map, not personal property.**
Not every player has one. The party takes **one group Bastion Turn**, and the app records
**which player took it**.

---

## 1. Diagnosis — what is actually wrong

### 1.1 The lockout ("always stuck on resolve Bastion event")

This is not a UI annoyance, it is a design deadlock with a specific cause. The chain:

`processBastionScheduleTarget()` runs a `while` loop every time campaign time moves. For each
7-day boundary crossed it calls `automaticMaintainTurn()`, which fabricates a Maintain entry
**for every Bastion in the campaign**, each hard-coded `eventStatus:'Pending'`.

`App.bastionTurnTiming()` then counts every unresolved Maintain entry across all history into
`pendingEvents`. And `bastionTurnButton()` reads that count and returns a **disabled** button
for players, or a "Resolve Bastion Events" button for the DM. `Forms.bastionTurn()` and
`Actions.saveBastionTurn()` both re-check it and bail with a toast.

So: advance the campaign eight weeks with three Bastions on the map and the app manufactures
**24 pending events**, every one of which the DM must open and clear by hand, one modal at a
time, before *anybody* can take another turn. Miss one and the Bastion tab is bricked. That is
the bug you are hitting.

Three separate mistakes stack here. Events are created *pending* instead of being rolled at the
moment Maintain is issued (the DMG says the DM rolls immediately after the order). Event
resolution is a *hard gate* on turn-taking rather than a notification. And missed weeks are
expanded one-for-one instead of being collapsed into a single "you were away for six weeks"
record.

### 1.2 The facility picker

`Forms.manageBastionFacilities()` renders all 47 catalogue entries as a flat checkbox list
inside four `<details>` tiers. Every row is the same visual weight, so the thing that actually
matters — *what order this facility lets you issue* — is set as 11px muted text between the
name and a run-on summary sentence. Repeatable facilities (Barrack, Garden, Stable, Training
Area) swap the checkbox for a bare `<input type="number">`, which is the empty vertical pill you
can see in your screenshot; it reads as a rendering fault, not a control. The "0 of 2 active
facilities selected" line is a static box with no sense of a budget being spent. On a phone this
is a 47-row scroll with no filtering by anything except a text search.

### 1.3 Orders tell the player nothing

The turn form lists `Craft · Arcane Study` plus the summary sentence and a free-text box reading
"Target, item, topic, or notes (optional)". Nowhere does the app say that an Arcane Study Craft
order can produce an Arcane Focus (7 days, free), a blank book (7 days, 10 GP) or a magic item
(level 9+). The player has to have the rules open next to the app, which defeats the point of
the app. Every duration is also pulled from a single `durationDays` field on the facility, so
the Infirmary's 14-day potion upgrade and its 7-day antitoxin are forced to share one number.

### 1.4 Everything else worth noting

Order outcomes that the rules define as dice rolls — Gaming Hall winnings, Trophy Room trinket,
Teleportation Circle acceptance, Observatory discovery, and all eleven Bastion events — are
free-text boxes the DM types into. The Armory's stocked/depleted state, which is the entire
mechanical point of the facility, is not tracked. Defender losses are typed in by hand rather
than calculated from walls, Armory, lieutenants and Infirmary triage. And the group-turn
attribution the house rule exists for is buried inside a collapsed "Turn History" accordion.

---

## 2. Catalogue pruning

The approved CSV is **37 facilities**; the app ships **47**. The difference is exactly the ten
Eberron entries, so the rule is clean: **keep `DMG'24` and `RHW`, drop `EFA` entirely.**

Removed: Dragonmark Outpost (5), Kundarak Vault (9), Navigator's Helm (9), Orien Helm (9),
Artificer's Forge (13), Inquisitive Agency (13), Lyrandar Helm (13), Manifest Zone (13),
Museum (13), Construct Forge (17).

Nothing on your list is missing from the app, so this is a pure deletion. Resulting tiers:
11 at level 5, 13 at level 9, 8 at level 13, 5 at level 17.

**Migration safety.** A saved campaign may already have an EFA facility placed in a Bastion. We
do not silently delete it. On upgrade, any facility whose `catalogueId` no longer resolves is
converted to a tombstone (`status:'Retired'`, name preserved, no longer occupying a slot, no
longer issuable) and surfaced once in a DM notice: *"2 facilities were removed from the
catalogue and retired."* Linked chart markers keep their pin but lose the facility link rather
than vanishing off the floor plan.

---

## 3. What the rules actually say about build times

You asked for build times on special facilities "if there isn't in the rules then ignore this".
Checked, and the honest answer is: **special facilities have no build time and no cost.** They
are granted by level advancement (2 at level 5, 4 at 9, 5 at 13, 6 at 17), and each level-up
lets you swap one out. Putting a construction timer on them would be inventing a rule.

But there is a real, sizeable set of timed projects in the rules that the app currently ignores
completely, and those are worth wiring to the calendar:

| Project | Cost | Time |
|---|---|---|
| Add basic facility — Cramped | 500 GP | 20 days |
| Add basic facility — Roomy | 1,000 GP | 45 days |
| Add basic facility — Vast | 3,000 GP | 125 days |
| Enlarge Cramped → Roomy | 500 GP | 25 days |
| Enlarge Roomy → Vast | 2,000 GP | 80 days |
| Defensive wall, per 5-ft square | 250 GP | 10 days (1 day via Masons' Guild) |
| Change a Garden's type | — | 21 days |
| Enlarge a special facility to Vast | 2,000 GP | not specified — treat as instant |

Special facilities enlargeable to Vast for 2,000 GP: Archive, Barrack, Garden, Infirmary, Pub,
Stable, Workshop.

So the calendar hook is real, just attached to the right things: **basic facility builds,
enlargements, defensive walls, Garden retypes, and long orders** (Rookery's 21-day Mist
talisman, the Cabinet of Curiosities' 28-day buying trip, the Theater's 14-day rehearsal, the
Infirmary's 14-day potion upgrade). DM and dev get a **"Complete now"** override on every one.

---

## 4. New data model

### 4.1 Order options — the core addition

The single biggest change. Each catalogue facility gains a structured `orders` array instead of
one summary string and one duration:

```js
{ id:'arcane-study', level:5, order:'Craft', space:'Roomy', hirelings:1,
  orders:[
    { id:'focus', label:'Arcane Focus',  days:7, cost:0,  yields:'An Arcane Focus, held until claimed.' },
    { id:'book',  label:'Blank book',    days:7, cost:10, yields:'One blank book.' },
    { id:'item',  label:'Magic item (Arcana)', minLevel:9, variable:true,
      yields:'Common or Uncommon Arcana item. Time and cost per the crafting rules.' }
  ],
  passives:[ { name:'Arcane Study Charm',
    text:'After a Long Rest in the Bastion, gain a Charm to cast Identify without a slot or components. 7 days or until used.' } ],
  enlarge:null }
```

Facilities whose outcome is a table carry it as data so the app can roll it:

```js
{ id:'gaming-hall', orders:[{ id:'den', label:'Run the gambling hall', days:7, cost:0,
  roll:{ die:100, table:[[1,50,'1d6 × 10 GP'],[51,85,'2d6 × 10 GP'],
                         [86,95,'4d6 × 10 GP'],[96,100,'10d6 × 10 GP']] } }] }
```

Facilities with a chosen subtype get a `config` block — Garden type, Training Area trainer, Pub
beverage, Archive reference book, Guildhall guild, Workshop tools, Menagerie stock. These
currently live in a single free-text `variant` field, which is why nothing can reason about them.

### 4.2 Facility instance state

Adds to each placed facility: `stocked` (Armory), `occupants` (Barrack roster against its 12/25
cap), `configId` (the chosen subtype), `retired`, and `sizeTier` so an enlarged facility is a
real state change rather than a dropdown someone remembered to set.

### 4.3 Turn and event records

`entries[]` gains `eventRoll` populated **at creation time**, `eventDetail` (the sub-roll — the
1d8 All Is Well flavour, the 1d4 Guest, the 2d4 Refugees), and `autoResolved`. Missed weeks
collapse: one entry with `missedWeeks:6` instead of six fabricated turns.

### 4.4 Projects

New `bastion.projects[]` — `{id, kind:'basic'|'enlarge'|'wall'|'retype', label, startDay,
dueDay, costGp, status}`. Each writes a linked `timeEvent` so it appears on the Calendar screen
alongside everything else, and clears itself when the day arrives.

---

## 5. The new interface

Design principle throughout: **the order verb is the loudest thing on screen.** A player scanning
a Bastion should see "Craft · Trade · Research" before they read a facility name, because the
question at the table is always "what can we *do* this week".

Six order types, six colours, used consistently everywhere — picker, facility card, turn wizard,
order list, chart markers: Craft (brass), Trade (green), Recruit (blue), Research (violet),
Harvest (olive), Empower (rose).

### 5.1 Bastions screen

A single status strip replaces the two stacked banners. It reads either **"Bastion Turn ready —
Day 84"** with one primary button, or **"Next turn Day 87 · 3 days"**. Pending events appear as
a quiet amber pill beside it that opens the batch resolver — a link, never a lock.

Bastion cards drop the link-status chips (nobody needs "No geographic marker" on every card) in
favour of a row of order chips, one per active facility, plus defenders and the soonest due
order.

### 5.2 Facility picker — the screenshot fix

Replaces the checkbox wall entirely.

A **sticky slot tracker** at the top shows filled and empty pips (◆ ◆ ◇ ◇) rather than a
sentence, turning red only when over budget. Beneath it, **filter chips by order type** and a
single **"Available now"** toggle that collapses locked tiers — that alone takes the level-5
view from 47 rows to 11.

Facilities become **tiles**, two-up on tablet and one-up on phone. Each tile leads with a
coloured order badge, then the name, then one plain-language line of what you get — "Research a
person, place or object; returns three facts you didn't know" — then space and hireling count as
small icons. A prerequisite shows only when it is *unmet*, as an amber strip. Selection is a
filled brass tile with a check, not a checkbox. Repeatables get a proper −/n/+ stepper.

An "i" on each tile opens the full rules text in a sheet. Nothing lore-dumps on the list itself.

### 5.3 Facility detail

Order badge and name at the top, then **"Orders you can issue here"** as tappable rows showing
label, duration and cost — the Arcane Study finally shows its three options. Then **passive
benefits** (charms, Workshop inspiration, Sacristy spell refresh) as short cards. Then the
enlargement offer if one exists. The verbatim rules text sits collapsed at the bottom, closed by
default.

### 5.4 Take Bastion Turn — a wizard, not a wall

Step 1, **who's taking it**: avatar picker defaulting to the current player, with the last three
turn-takers shown so rotation is visible at a glance. This is the house rule made concrete.

Step 2, **per Bastion**: a segmented **Issue Orders / Maintain** control. Under Issue Orders,
each facility is a tile; tapping opens a sheet listing that facility's concrete options with
durations and costs. Choosing one fills duration, cost and expected outcome automatically —
the free-text target box becomes optional flavour rather than the only input.

Step 3, **review**: "3 orders · 21 GP · all complete by Day 91", then confirm.

Maintain rolls its event immediately and shows the result inline, so the party sees what happened
to the Bastion while they were away in the same breath as taking the turn.

### 5.5 Event resolver

One sheet, all pending events, each pre-rolled with its flavour sub-roll already made and its
mechanical consequence pre-calculated where the rules allow it. Attack computes losses from
6d6 (d8s if the Armory is stocked), minus two dice for full walls, minus one per housed War Room
lieutenant, with Infirmary triage rerolls offered — then applies the result to the defender
roster on accept. The DM taps accept, or reroll, or edits the text. Bulk **"Accept all"** for a
backlog.

---

## 6. Explicitly *not* doing

You asked what should be added **or not**, so, deliberately out of scope:

No per-character Bastions or per-player turns — the house rule is one shared group turn, and
every "whose Bastion is this" affordance stays deleted. No verbatim rules text on any list or
card; full text lives one tap deep, always collapsed. No hireling personality manager, no NPC
records per hireling — a count and an optional name field is enough. No floor-plan builder or
square-counting grid; the existing Bastion chart with image plus markers already covers it. No
economy simulation: Storehouse and Stable profit percentages are shown as guidance text, not
modelled as an income stream. No auto-resolution of orders that need DM judgement (Library
research, Pub information) — only mechanically determinate ones (Garden harvest, Sanctuary
focus, Gaming Hall winnings) offer a one-tap resolve.

---

## 7. Build phases

**Phase 1 — data.** Prune to 37, author the order-option catalogue and passives for all of them,
add the config blocks, write the migration with EFA tombstoning. Largest single chunk of work.

**Phase 2 — unblock.** Roll events at Maintain time, collapse missed weeks, and sever
`pendingEvents` from `bastionTurnButton`, `Forms.bastionTurn` and `Actions.saveBastionTurn`.
This is the one-line-of-thinking fix for your immediate problem and lands first so the tab is
usable even mid-rebuild.

**Phase 3 — picker and detail.** New tile grid, slot pips, order filters, facility detail sheet.
Roughly half the new CSS.

**Phase 4 — turn wizard.** Three-step flow, option sheets, review screen, attribution header.

**Phase 5 — projects and calendar.** Construction board, `timeEvent` linkage, DM "Complete now".

**Phase 6 — resolvers.** Event batch sheet, dice tables, Attack calculator, Armory stocked state.

Files touched: `assets/js/23-bastions.js` (substantial rewrite), `assets/css/06-bastions.css`
(substantial rewrite), plus version stamps in `index.html`, `assets/js/00-config.js`, `sw.js`
and `README.md`. One small hook in `assets/js/10-actions-images.js` where
`App.processBastionSchedule` is called on time advance.

---

## 8. Risk and migration

The upgrade path runs inside the existing `Store.upgradeState` override, which already preserves
Bastion chart identity ahead of the older normalisation layers — that pattern is kept. Bastion
IDs, facility instance IDs, chart links, marker `facilityId` references, order history and turn
history all survive. Facilities gain new fields with defaults rather than being rebuilt.

The two things to watch: EFA tombstones must not consume facility slots or the level-5 cap will
appear to be exceeded on load, and the collapsed missed-week record must not orphan the
`bastionNextTurnDay` cursor. Both get explicit tests.

## 9. Test checklist

Catalogue count is 37 with correct tier distribution and no EFA. A campaign carrying an EFA
facility loads with it retired, not deleted, and slot counts stay correct. Advancing 60 days with
three Bastions produces one collapsed missed-turn record and never disables the turn button.
Taking a turn with a pending event succeeds. Maintain shows a rolled event immediately. Order
options write the right duration and cost. A 45-day basic facility build appears on the Calendar
and completes on the right day. DM "Complete now" closes a project early without corrupting the
schedule. Attack losses match a hand-calculation with and without walls, Armory and lieutenants.
Turn attribution survives a reload and a cloud sync.
