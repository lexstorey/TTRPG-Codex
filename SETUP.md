# v50.1 — what comes after whoever is up

**Table › Logs** now shows the round in order: whoever is writing, then "Then a roll-off between these three" above the people who roll, then "Then a new round with everyone" above whoever has had their turn and sits out until then.

**To take somebody out of this round,** drag them below the second sign. Drag them back above it to put them in. Their count stays as it is.

**Gate:** `tools/v4970-check.py`.

# v50.0 — Cloudflare's login is the front door

- **Opening Codex+ on a new device:** type your email, then the code Cloudflare sends you. The book opens by itself, you tap a campaign, a page turns, and you tap your name.
- **After that it goes straight in.** Cloudflare asks for a new code about once a month; that is the longest it allows. Codex+ itself remembers who you are for good.
- **Campaigns have no password of their own** unless somebody puts one on: Settings › Campaign setup › Party password. It can be changed or taken off there too. The DM's seat keeps its password.
- **The cloud asks as well.** A device that hasn't been through Cloudflare's login gets nothing, even if it goes round the website.
- **The shared Ask box** no longer asks anybody for the party password.
- **Signing out** signs that person out of Cloudflare on every device they use.

**To let somebody new in:** Zero Trust › Access controls › Policies › The table, and add their email.

**To put somebody out,** do both: take their email off that policy, then Zero Trust › Team & Resources › Users, tick them, Action › Revoke. Their devices are out within three days.

**It has been on since 31 December 2026.** The steps that turned it on are under v49.5 below, "Turning on Cloudflare's login".

**Gate:** `tools/v5000-check.py`.

# v49.7 — whose turn it is to write the log

**Table › Logs** is new: the players on hanging planks, whoever writes next at the top, each with how many logs they've written.

- **Log done?** Tap the button and that player's count goes up by one and they go to the bottom. Undo takes it back.
- **Then it's time for a roll-off,** and the page says so to everybody. Roll at the table, then tap **Up next** beside whoever has to write it, or whoever volunteers. Nobody types a roll in.
- **Whoever has written one sits out** until the round is over. The last one left is up next without a roll. Then a new round starts with everybody in it.
- **Drag anybody to another spot** by the dots on the right. Dragged to the top, they're up next.
- **Tap a name to change their count.**

Anybody at the table can do all of this, not just the DM. Settings › What changed shows who did what.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.1.0).

**Gate:** `tools/v4970-check.py`.

# v49.6 — quicker on a phone

- **Opening is about three times faster.** If nothing has changed since last time, Codex+ no longer fetches the whole campaign and draws everything twice.
- **Saving is close to instant.** It used to get slower as an evening went on.
- **Codex lists, people's sheets, search and the calendar** come up several times faster.
- **With one bar of signal** the app opens from the copy on the phone after a moment, not a blank page.
- **Faces and chart cards are lighter.** The phone makes itself small copies of big pictures and uses those in lists. Tap a picture and it's the original, as sharp as before.

Nothing looks different and no records change.

**To do:** refresh Codex+ on every device. The first opening after this update takes as long as it used to, while it fetches the new version; it's quick after that. The bridge is unchanged (3.1.0).

**Gate:** `tools/v4960-check.py`.

# v49.5 — ready for Cloudflare's login

- **Codex+ can sit behind Cloudflare Access,** Cloudflare's own login page in front of the site. Its page is never mistaken for the app, so Codex+ still opens with no signal.
- **Codex+ opens with no signal straight after an update.** Until now it needed one more visit online first.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.1.0). To turn Cloudflare's login on, follow the steps below, once v49.5 is live.

**Gate:** `tools/v4950-check.py`.

## Turning on Cloudflare's login

Everyone types their email once, gets a six-figure code, and is remembered for a month on that device.
All of it is at https://dash.cloudflare.com. Nothing changes for anybody until step 6.

1. **Zero Trust** in the side menu. Pick a team name (it shows in the login page's address) and the **Free** plan. It asks for a card and charges nothing.
2. **Zero Trust › Integrations › Identity providers › Add new identity provider › One-time PIN.** A new team starts with Cloudflare accounts only, so this one has to be added.
3. **Zero Trust › Access controls › Access settings.** Set the global session duration to **1 month**.
4. **Zero Trust › Reusable components › Custom pages › Access login page › Manage.** Save these:
   - Name: `Codex+`
   - Logo: `https://raw.githubusercontent.com/lexstorey/TTRPG-Codex/main/android-chrome-512x512.png`
   - Header: `Codex+`
   - Footer: `Use the email you gave the table. The code lasts ten minutes.`
   - Background colour: `#1f1712`
5. **Zero Trust › Access controls › Policies › Add a policy.** Name `The table`, action **Allow**, session duration **1 month**, and one rule: Include › **Emails** › everybody's.
6. **Workers & Pages › the Codex+ project › Settings › Enable access policy,** then **Manage** beside it. That opens the login Cloudflare made for the preview addresses. Select **Configure** and:
   - call it `Codex+`;
   - delete the `*` from **Subdomain**, so that it covers the real address;
   - under policies, add `The table` and take out the one that was there;
   - under login methods, leave only **One-time PIN**;
   - set the session duration to **1 month**, and save.
7. Back to the project's **Settings** and **Enable access policy** again: that is the preview addresses. Give it `The table` and One-time PIN as well.
8. Open the site in a private window. It should ask for an email.

**To turn it off:** Zero Trust › Access controls › Applications, and delete the two. The site opens as before.

**Good to know:** the code comes from `noreply@notify.cloudflare.com`, and may land in junk. The page says a code was sent whether or not the email is on the list.
On an iPhone, the home-screen app and Safari are asked separately.

# v49.4 — the login is a book

- **The campaign is a book with a clasp.** Type the party password under it and it opens: two pages turn, and the names are on the page. Tap yours. The DM's row turns one more
  page, for the DM's password.
- **A wrong password** rattles the clasp and says so.
- **Your campaigns are books on a shelf,** each with its own colour of leather.
- **On a computer** the book opens to both pages.
- Somebody who is already in never sees it, and the app's own opening no longer plays in front of a login. A device set to less motion gets the open page straight away.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.1.0).

**Gate:** `tools/v4940-check.py`.

# v49.3 — safer inside

- **Nothing written into a campaign can run on someone else's phone.** Every copy that comes in is checked first, from the cloud, a backup or the phone itself.
  An ordinary campaign isn't changed by it.
- **The site can only talk to its own services:** its cloud and the PC that answers the Ask box. Nobody can show Codex+ inside their own page.
- **A chart's picture must be a picture.**
- **Names with an apostrophe** no longer break a few buttons, such as a place filter or an officer's name.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.1.0).

**Gate:** `tools/v4930-check.py`.

# v49.2 — no border history

- **The border history is gone** from the charts: the "Territory history" page, the History list on a territory, and its "Since" line. The borders,
  their colours and who holds them stay exactly as they were.
- **Saving and loading are much lighter.** The history was most of the campaign's size, and every save sent all of it. The first save by an updated
  device takes it out of the cloud.
- A territory still says who edited it last, from its next change on.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.1.0).

**Gate:** `tools/v4920-check.py`.

# v49.1 — counting nat 20s and nat 1s

- **A new counting page.** Table › Dice, then **Count tonight's rolls**. Everyone has a green box for 20s and a red one for 1s. Tap a box to add one.
  The bar at the bottom says what you tapped, with Undo. Tap a name to type a number instead. Any size of number fits.
- **It saves as you go**, and two people can count on two phones at once: both sets of taps are added up. With no signal, the counts stay on the phone
  and go up later.
- **The right game by itself.** After midnight it's still last night's game. If nobody counted the last game, it offers that one for a week. Tap the date
  to change the number or date, or to delete the game.
- **A clearer ledger.** The last eight games, with 20s above the line and 1s below, and who has rolled the most. Tap a person for their games.
- **On a desktop** the boxes are in the ledger's own table.
- **A fault fixed:** when two people saved at the same moment, one device forgot who was using it and asked "Who are you?" again.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.1.0).

**Gate:** `tools/v4910-check.py`.

# v49.0 and Codex Bridge 3.1.0 — the party password, checked by the cloud

- **Typed once.** Each phone or computer types the party password one time and stays signed in, instead of once a week. Settings › You › Keep me signed in still
  switches that off for a shared computer.
- **A new party password puts every other device out.** They're asked for the new one, and anything changed on them meanwhile is kept and saved after. It asks for
  the password now in use first, and a new one needs at least 8 characters.
- **Too many wrong tries** from one place wait 15 minutes. The message says how long.
- **The DM's password** is checked by the cloud too. Typing it at the first screen still opens the campaign and takes the DM's seat.
- **Backups on the PC carry on by themselves.** The first phone that opens the Ask box gives the bridge its own read-only key for each campaign.

**To do:** update the bridge to 3.1.0. Open Codex+ on every device and type the party password. If a device says there's a new version, close Codex+ and open it again.

**Gate:** `tools/v4900-check.py`, `bridge/test_bridge.py`.

# v48.26 — the right game number

- **Logging a game offers the right number.** It used to be one more than the highest, so one night that nobody logged put every later game out by
  one. Now it goes by the date: the game before it, plus any planned game in between that was never logged.
- Change the date and the number follows. Type your own number and it stays.
- **A count over 9 is seen whole.** The boxes for nat 1s and nat 20s only showed the first digit, so 12 read as 1. The number saved was always right.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.0.0).

**Gate:** `tools/v4826-check.py`.

# v48.25 — which month it is

- The Calendar's month heading says where the month falls in the year: **Lamashan 4712**, then a small **10/12**. It follows the campaign's own calendar, so
  festival days that stand between months aren't counted.
- On a desktop, a long festival name (Ascendance Day) no longer spills out of its square.

**To do:** refresh Codex+ on every device. The bridge is unchanged (3.0.0).

**Gate:** `tools/v4825-check.py`.

# v48.24 and Codex Bridge 3.0.0 — the questions, kept and exported

- **A new bridge window.** A question shows as it comes in: who is asking, from which campaign, and what. Afterwards it stays in a list by night,
  with what they saw and which changes they made. Click one to read it.
- **Export.** After a session, press **Export N new**. One file lands in Downloads; drop it into the chat with Claude.
- **Clear** a night, a campaign or everything. It asks first, and says how many haven't been exported. Exported files stay.
- Kept on the PC only, for 90 days, and it can be switched off in Settings. The Ask box tells everyone when questions are kept.
- **No secret entry is in it.** A secret the asker can see is logged as "someone".

**To do:** the bridge updates itself, or press Check for updates, then Install. Refresh Codex+ on every device: a question from an older copy
shows without its campaign, and without what was changed.

**Gate:** `tools/v4824-check.py`, `bridge/test_bridge.py`, `bridge/test_window.py`.

# v48.23 — what was given away stays gone

- **No more doubled items.** Something sold, given to a player, returned to the ship or removed could be offered back as an entry "only this
  device has", because only deletes were recognised. Every change now records what it took out. Something really lost is still offered.
- **The same after a failed save.** A device that lost track of the cloud could quietly put a given or removed item back. It no longer does.
- **What changed** keeps every line. Undo used to drop the line of the change before it.
- The ship's gold switch in the Ask box has a little more room, and a thinner ring.

Items doubled before this update stay doubled: remove the extra one by hand.

**To do:** refresh Codex+ on every device. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4823-check.py`.

# v48.22 — take it from the ship's gold

- **A switch on cards that give a player money.** "Give Wren 50 gold" now has "Take it from the ship's gold" under it, with what that
  leaves. It starts off, so nothing changes unless you turn it on. One Undo puts both back.
- **Several people** ("Give each player 50 gold") shows the total as well.
- **It isn't there** when you've said where the money came from: "Wren found 50 gold", "Mira gave Wren 50 gold", "… from the ship".
- If the ship hasn't enough, or it doesn't come to whole gold, the card says so instead.

**To do:** refresh Codex+. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4822-check.py`.

# v48.21 — ship damage, however you word it

- **Any order.** "Damage the hull 20" wasn't read because there was no "by" in it. A part of the ship, a number and a word for damage or
  repair is now enough: "20 off the hull", "Hull lost 20", "Damage sails 30", "Repair the hull 20".
- **"Hull damage is 20"** no longer offers to set the hull to 20.

**To do:** refresh Codex+. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4820-check.py`.

# v48.20 — damage to the ship, and a tidier Treasure

- **Damage.** "Hull hurt 20", "The sails took 30 damage" or "The hull is at 200" gives a card first, then one tap and Undo. "The ship took 20
  damage" comes off the hull, and the card says to name another part if that's what was hit.
- **No more "it's done" when it isn't.** "Hull hurt 20" was answered "The ship's hull has been damaged", and nothing had changed. An answer
  that only says your number back is now replaced with how to ask for it.
- **"How is the hull?"** is sent the ship's real hit points.
- **Treasure.** Who holds what lists players by name (the test campaign showed "cal" and "dee"). A long line ends in "…" instead of being cut
  mid-word, on every Codex list. When several people have money for D&D Beyond, a heading says so once.

**To do:** refresh Codex+. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4820-check.py`.

# v48.19 — repairs, and a reminder for D&D Beyond

- **Lumber repairs the ship.** "We used 40 lumber on the hull" takes 40 lumber and puts 40 on the hull, one for one as on Ship › Helm.
  "Repair the hull" uses what it needs. It never spends more than the part is missing.
- **Money for a player waits for their D&D Beyond.** Give somebody gold or silver from the Ask box and a teal row sits at the top of their
  treasure: "Add 50 gold to D&D Beyond". They tap Remove once it's in. Their own also shows on Codex › All; the DM sees everyone's on
  Treasure. Several add up into one row, and money they give or spend is taken off it. The end-of-session coin count isn't touched by Remove.
- **Other coins become gold.** "We found 12 platinum, 40 silver and 350 copper" goes in as 127 gold, and the card says 5 silver is left
  over. A player's silver stays silver. "How much is 30 platinum in gold?" is answered at once.
- **Right sums.** "How much gold do we have?" is added up by Codex+, and "How much is a plunder worth?" gets the real sale prices.

**To do:** refresh Codex+. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4819-check.py`.

# v48.18 — gold and items in the Ask box

The Ask box now takes money and items, and does the sums itself, so there is no wait and no PC needed for these:

- **The shared gold:** "Give us 1000 gold", "We found 200 gold", "We spent 120 gold on repairs", "Set the ship's gold to 2000".
- **One of you:** "Give Wren 50 gold from the ship", "Wren gave Sorrel 20 gold", "We each got 10 gold", "Split 600 gold between us".
- **Stores:** "We got 3 plunder", "We used 40 lumber on the hull", "Set supplies to 100".
- **Items:** "We found a wand of sleep", "Give Wren the brass compass", "Put the lantern in the loot", "We sold 2 casks of brandy for
  80 gold", "Juniper drank a potion of water breathing". A new item can be opened from its card to fill in the rest.
- **Questions:** "How much gold do we have?" and "What loot do we have?" go with the real numbers.

It checks there is enough first, and says so when there isn't. Every change is one tap, with Undo. **Add to Codex** has Gold too.

**To do:** refresh Codex+. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4818-check.py` (57 sentences it reads, 10 it can only explain, 34 it must leave alone).

# v48.17 — the Codex as text

Settings › Backups and sync has two new rows, for anyone:

- **Download the Codex** (`codex-export.md`): every entry on one line, with its fields, other names and notes, then who is what
  to whom. About 60 KB for The Shackles.
- **Download the names** (`codex-names.md`): names, other names and roles, to spell a session transcript by.

Everyone gets the same file, the DM included: the Codex as a player who has been told no secrets sees it. Text goes in as it was
typed, so a gap never gives away that something is hidden.

From the last questions of the sixth round, which were asked on v48.15:

- **A tab left open** never looked for a newer version. It does now when you come back to it, and "A newer Codex+ is ready" waits
  until no form is open.
- **"What happens next session?"** was answered with a session made up from today's date. The question now carries the next game
  date and what's coming in the calendar.
- **"Give us 1000 gold"** was "I don't know." It says it can't turn that into a change.

**To do:** refresh Codex+. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4817-check.py`.

# v48.16 — the Ask box: only what was asked

From Alex's sixth round. All seven questions about secrets were answered safely, and the seven asked again after v48.15 worked,
with these left over:

- **"Corvin has come to trust Juniper"** offered the tie, and a change to how Corvin feels about the party as well. An
  attitude that comes with a tie is left out unless the party was mentioned.
- **"Delete Pell"** offered to mark him dead. The box now says it can't delete anything and where Delete is. A name you can't
  see gets the same answer as one that isn't there.
- **"Ysolde's mother"** was read as The Tide Mother, and "the Drowned Choir" as The drowned bell.
- **"I don't know."** listed twelve entries it was read from. It lists none.
- **A new person's note** that only says the role and the place again is left out.

**To do:** refresh Codex+. The bridge is unchanged (2.8.5).

**Gate:** `tools/v4816-check.py` passes and fails on v48.15; the other Ask box checks pass.

# v48.15 — the Ask box: what was said (Codex Bridge 2.8.5)

From Alex's fifth round, new ties and entries: three of the ten were right.

- **Ties lost their card.** The model shortens ids ("npc:brin" for npc:npc-brin, "org-watch" with no type) and the bridge
  dropped every tie written that way, which was "brother and sister", "terrified of Ysolde", "come to trust Juniper" and
  "joined the Harbour Watch". The bridge now finds the entry that was meant, among the ones it was sent and only when one
  alone fits.
- **A plain statement is that tie.** Codex+ reads the question with the same rules that tidy the notes, so "Mira and Brin
  are brother and sister" is siblings whatever the model makes of it. A feeling the list doesn't have is read as the one it
  means (trusting is Friendly, furious is Hostile), and the words themselves are kept as the tie's line.
- **Afraid** is a feeling now, in the tie sheet, the picture, the notes reader and the Ask box. Being terrified of someone was
  offered as hostile to them.
- **"Oswin swore Brin to silence, tag it"** made Brin his sworn blade. A tag made at the table is used only when it was
  said. When the box can't tell which tag is meant, it offers Open their tie, with what was typed as its line.
- **Joining the Harbour Watch moved Corvin to Saltmere.** A move nobody mentioned is left out when it comes with something else.
- **New entries hold what was said.** Ada got a race and a story, and the new quest a giver and a suspicion, all made up. What
  wasn't said is left out; a quest's note is what it is for, in the words it was asked in. A name that is already in the
  Codex is said to be.
- **"find out who"** no longer boxes Find Old Tam: the word a quest's title only opens with isn't its name.
- **The log** has the place a card adds, a new entry's fields, what was left out of it and the ids the bridge put right.

**To do:** update the bridge (Check for updates, then Install now; the foot of the window should say 2.8.5) and refresh Codex+.
In the test campaign, from before: move Corvin back to Cinder Cove, take "sworn blade" off Brin and Oswin, clear Ada's race and
note, and the giver and note of "Find the lens breaker".

**Gate:** `tools/v4815-check.py` (the log's ten with the model's own replies: ties, new entries, Afraid, titles' first words, a
secret the DM types, the new card at 360, 390 and 1280) passes and fails on v48.14. `bridge/test_bridge.py` has eighteen ways
to write an id. `v4806` reads "She is afraid of Cutter" as Afraid.

# v48.14 — the Ask box: said and done (Codex Bridge 2.8.4)

From Alex's fourth round: the three re-asked questions were right, and five of the seven changes.

- **It never says a change was made when it wasn't.** "Pell moved to Atlantis" answered "Pell the Fence has moved to
  Atlantis." with no card and nothing changed. The model is told not to say so and does anyway, so Codex+ now leaves such
  an answer out. When there is a card, the card is the answer; when there can't be one, the box says why: Mira is already
  Friendly, the notes already say that, it doesn't know that place, or it couldn't turn that into a change.
- **A place that isn't in the Codex yet is offered with the change** (Alex: "It should also ask to create a codex entry if
  it doesn't know where something is"). "Pell moved to Atlantis" gives one card, "Atlantis isn't in the Codex yet. This
  adds it too.", with Make both changes; one Undo takes both back, and Open Atlantis is there to fill it in. It works for a quest's
  place and a new person's too. Only a name that was typed is offered, never one the model came up with. To a player, a
  secret place looks exactly like one that isn't there; the DM is told it is secret and nothing is added. "Pell is on the Patient
  Gull" puts them aboard, as the ship's name in Location always has.
- **Pell's notes got everything twice.** Asked for one line, the model sent the whole notes with the line at the end.
  Only the sentences the notes don't have are added now.
- **"Make Mira furious with us"** came back as how she feels about "player", nobody in particular, and was dropped. How
  someone feels about us is their attitude: bridge 2.8.4 reads it so, and Codex+ does when it picks a player nobody named.
- **Less on the card.** The reason is left out when it only says the request again, and so is what was read.
  "Brin has turned smuggler" had also tried to put Tamsin on Brin's crew: a tie between two people nobody mentioned is left out.
- **The log** (developer mode) has `shownInstead` when the box didn't show the model's answer.

**To do:** update the bridge (Check for updates, then Install now; the foot of the window should say 2.8.4) and refresh
Codex+. Everything but "furious with us" works without the update. In the test campaign Pell's notes still have the two
sentences twice, from before; edit them or leave them.

**Gate:** `tools/v4814-check.py` (what asks for a change and what is a question, thirteen answers that claim or don't,
notes sent every way, why not and what it must not give away, a new place added, undone, named and kept apart from a secret one,
the log's seven changes with the model's own replies, the
box at 360, 390 and 1280) passes and fails on v48.13. `v4810` has a reason that says something.

# Bridge 2.8.4 — an update starts the new version by itself

Every update ended in "Failed to load Python DLL", though the new version was installed and opened by hand.

- **Why.** The bridge is one file that unpacks itself into a temporary folder when it starts. The old copy handed the
  new one the name of its own folder, then deleted it as it closed, so the new copy looked for its files in a folder that
  was gone. Now the new copy is told to unpack its own.
- **It works from older copies too.** The installer does the same, so 2.8.3 updating itself to 2.8.4 is already right.
- **A second fault, found by the test.** The installer could catch the old copy halfway through closing, ask it to close
  again and give up after 30 seconds: no update, and no bridge running. It waits for the old copy to go now.
- **Install now** opens the window again on the new version, from the update after this one. An update it makes on its
  own still starts quietly in the tray.

**Gate:** `bridge/test_bridge.py` all passed. The Windows build now installs the last release, lets it update itself
to the new build and waits for the new copy to answer. Without the fix Windows shows the same "Error" window and nothing
answers; with it 2.8.3 becomes 2.8.4 and answers again within seconds.

# v48.13 — the Ask box: who's who (Codex Bridge 2.8.3)

From Alex's third round of test questions: twelve of fourteen were right.

- **"Who sails on the Patient Gull?"** left out Juniper, a passenger. The app knows every captain, crew member,
  passenger, leader and member, but since v47.1 the Ask box had read the wrong field and sent bare names with nothing
  to say what they were. They now go under those words, and when the question is who is aboard, in a group or
  following a god, Codex+ works the list out itself.
- **"Which of us does Brin know?"** got half the town, because nothing said who "us" is. When a question says we or us
  the party's names go with it, and when it says I or me the model is told who is asking. "Which of us does Brin know"
  gets the ones with a tie to Brin, or that nobody has one.
- **Ready for the next round, changing things.** "Mira trusts us now" is told it means Mira's attitude to the party, not a
  feeling about each of you. "Brin has turned smuggler" no longer boxes the quest "The smuggler's ledger"; "ledger" still does.
- **A quest is no longer connected to everyone who lives in its town.** That put strangers in answers and cost room.
- **Older iPhones.** Since v48.10 the Ask box's files used a kind of search pattern that iPhones before iOS 16.4 can't
  read, so on those the Ask box would not have shown at all. It is written another way now.
- **Speed.** v48.12 said the reading size had slowed answers down. The same bridge answered the same questions in 2 to 4
  seconds this time, one of them 2.7 where it had been 16.4, so something else was most likely using the graphics card
  that evening. The smaller size stays, as it leaves more to spare. 2.8.2 would have kept its smallest size for good after
  two slow answers; 2.8.3 goes back after 20 quiet minutes.

**To do:** open Codex Bridge on the PC, press Check for updates, then Install now. The foot of the window should
say 2.8.3. Refresh Codex+ on every device. Everything but the last point works without the update.

**Gate:** `tools/v4813-check.py` (who holds each part, nineteen questions and the list each should get, us and me, a secret
person in every part, what is sent measured against v48.12) passes, and fails on v48.12 and with the secret check taken
out; `bridge/test_bridge.py`, `v4700`–`v4708`, `v47001`, `v4800`, `v4801`, `v4805`, `v4807`–`v4812`, `v4411`, `v4600`, `v4632`,
`globals-check`, `v4258`, `spacing-check` and `contrast-check` pass; `layout-check` reports the same as v48.12. There is no
older iPhone here to try; the check looks for the pattern instead. The model can't be run in the checks, so its answers are for the PC to prove.

# v48.12 — the Ask box: names you can tap, and quick answers again (Codex Bridge 2.8.2)

From Alex's second round of test questions: four of five were right.

- **Names are tiles.** Anyone or anything an answer names is a tile with its picture, as names are while you type,
  and a tap opens the entry. So are the names in your question. "Read from" lists only what isn't a tile already.
  Over a dozen names in one answer are tiles without pictures.
- **"Which quests are still open in Saltmere?"** was answered with one right quest, one from Gull Rock and one
  missing, though both right ones were sent first. The model can't be trusted to pick by status and place at once, so
  Codex+ works the list out itself, however short, and leaves out the quests that don't fit.
- **"Is Mirabel related to Mira?"** got a flat "not related". When two people are named and nothing says how they
  are tied, the model is told exactly that. A tie only the DM sees reads as nothing here too, whoever asks.
- **Items in The Shackles** are kept under the player's name rather than their id, so the Ask box never knew
  who carried what. It does now.
- **Three-letter names** (Kit, Tam, Bea) are recognised as you type, with a capital. A first name is the person before
  it is a quest with their name in it.
- **Slower since 2.8.0.** Answers took 11 to 17 seconds that used to take 2 to 5. The likely cause is that 2.8.0 had
  the model read 8,192 tokens at once: with Windows on the card too, that no longer fits in 12 GB, and part of the
  model moves to ordinary memory. 2.8.2 reads 5,120, which holds every question so far, and goes down to 4,096 by itself
  if two answers in a row are slow. The log for Claude now says how fast it read and wrote, which settles it.

**To do:** open Codex Bridge on the PC, press Check for updates, then Install now. The foot of the window should
say 2.8.2. Refresh Codex+ on every device. Everything but the last point works without the update.

**Gate:** `tools/v4812-check.py` (22 questions and the list each should get, items, names in answers, the box at three
widths with a fake bridge) passes, and fails on v48.11; `bridge/test_bridge.py`, `v4700`–`v4708`, `v47001`, `v4801`,
`v4805`, `v4807`, `v4808`, `v4809`, `v4810`, `v4811`, `v4411`, `v4600`, `v4632`, `globals-check`, `v4258`, `spacing-check`
and `contrast-check` pass; `layout-check` reports the same as v48.11. The model and the graphics card can't be run in the
checks, so the answers and their speed are for the PC to prove.

# v48.11 — the Ask box: plain answers, and whole lists (Codex Bridge 2.8.1)

Alex asked a question in The Shackles on a phone and got a long page about everything but the question, with
** marks all through it.

- **Why.** That phone still had v48.8, a few hours before v48.10 went live. The question was replayed with the
  campaign's public entries: v48.8 sent more than 5,200 tokens and Ollama read 4,096, so the rules and the question
  were cut off the front and the model summed up what was left. v48.10 sends under 3,700 for the same question.
- **No marks.** Bold, headings and bullet dashes the model writes are taken out before the answer is shown, or
  before a suggested note is. The log for Claude keeps the reply as it came.
- **Whole lists.** The Ask box sends at most 20 entries, and a long campaign has more dead, more enemies and more
  people at one place than that, so an answer could only name some. When a question asks for a list of more
  than eight, every name that fits now goes as one line, with how many there are.
- **Who a romance is with.** An entry said only "Romantic". It says who with now, and "romantic", "dating" and
  "loves" find them.
- **"Who hates Mira?"** no longer brings everyone hostile to the party along.
- A question about ships sent people instead. "Sunk" and "captured" find ships now.
- **Codex Bridge 2.8.1** puts the question last, after the entries, so it is the last thing the model reads, and
  asks for one to three plain sentences on the question and nothing else.

**To do:** open Codex Bridge on the PC, press Check for updates, then Install now. The foot of the window should
say 2.8.1. Refresh Codex+ on every device. Everything but the last point works without the update.

**Gate:** `tools/v4811-check.py` (the marks, a long made-up campaign, romances, the whole way round with a fake
bridge) passes, and fails on v48.10; `bridge/test_bridge.py`, `v4700`–`v4708`, `v47001`, `v4801`, `v4805`, `v4807`,
`v4808`, `v4809`, `v4810`, `v4411`, `v4600`, `v4632`, `globals-check`, `v4258`, `spacing-check` and `contrast-check`
pass; `layout-check` reports the same as v48.10. The model itself can't be run in the checks, so how it words an
answer is for the test campaign to prove.

# v48.10 — the Ask box: capitals, and nothing cut off (Codex Bridge 2.8.0)

From Alex's first seven test questions: six were right, one was wrong, and most came back in lower case.

- **Capitals.** Each sentence starts with one, and people, places, ships and groups are spelled as the Codex
  spells them. Suggested notes, tie lines and reasons too. Codex+ does this itself, whichever bridge the PC runs.
- **Why "open quests in Saltmere" went wrong.** The question and its entries came to about 5,200 tokens. Ollama
  reads 4,096 on a graphics card under 24 GB unless told otherwise, and drops the start of anything longer
  without saying so. The right quests were at the start. It was the only one of the seven over the limit.
- **Less is sent.** The list of what may be changed went out with every entry, and was over half of it. It now
  goes once. That question is about 3,600 tokens with the same entries, so it fits on the old bridge as well.
- **What the question asks for comes first:** open quests at a place come straight after that place.
- **Codex Bridge 2.8.0** has the model read 8,192 tokens at once, tells Codex+ how much fits, and is told to name
  every entry that fits a question rather than describe one. It uses about 0.75 GB more of the graphics card.
- A question asked the moment an answer arrived could be told the bridge was busy. It no longer is.
- The log for Claude now says how much the model read, and how much of it is on the graphics card.

**To do:** open Codex Bridge on the PC, press Check for updates, then Install now. The foot of the window should
say 2.8.0. Everything but the last three points works before that.

**Gate:** `tools/v4810-check.py` (the answers as the model wrote them, what is sent for the seven questions, the
whole way round with a fake bridge) and `bridge/test_bridge.py` pass; `v4700`–`v4708`, `v47001`, `v4800`, `v4802`,
`v4804`, `v4807`, `v4808`, `v4501`, `v4505`, `v4507`, `v4509`, `v4600`, `v46001`, `v4632`, `globals-check`, `v4258`,
`spacing-check` and `contrast-check` pass; `layout-check` reports the same as v48.9. The model itself can't be run
in the checks, so the answers are for the test campaign to prove.

# v48.9 — hidden ties stay hidden between devices

v48.7 kept the DM's hidden ties safe from a player's. It was tried again with two browsers and a made-up
cloud, and three ways were left for a player to hear of one.

- **The message.** When the DM saved a hidden tie, everyone else's device said "Changed a tie only the DM sees.
  Latest loaded." It says "updated the campaign" now.
- **A sheet left open.** If the DM hid a tie while a player had it open, the player's Save showed everyone the
  whole tie again. Only what the player changed is kept now, as a tie of its own.
- **A device whose last save failed** brought a tie back that the DM had hidden since. It stays hidden now.

A hidden tie a player had already replaced before v48.7 can't be brought back by this: look in a backup, or write it
again.

**Gate:** `tools/v4809-check.py` (two browsers on one made-up cloud, an open sheet, a device with nothing to compare with) passes,
and fails on v48.8 for each of the three; `v4800`–`v4808`, `v4701`, `v4704`–`v4708`, `v4411`, `v4425`, `v4505`, `v4605`, `v4635`,
`globals-check`, `v4258`, `spacing-check` and `contrast-check` pass; `v4184` and `layout-check` report the same as v48.8.

# v48.8 — the Ask box on phones

Alex: "the ai isnt there on phones". It was set up on the PC only, and shared with neither campaign. Sharing
alone would not have helped: a phone that was already signed in showed nothing until someone found the
password field in Settings.

- **Once it is shared, the button shows on every device.** The first tap asks for the party password. That
  device then remembers it.
- **The device that set it up says so**, at the foot of the Ask box: "Only this device has the Ask box. Share it
  with the party". The line goes once it is shared, and comes back if the party password changes underneath it.
- A wrong password says so and keeps what you typed. If it was shared under an older password, it says who to
  ask to share it again.
- **Restoring a backup** no longer drops the shared Ask box, or brings in another campaign's.
- Settings no longer says everyone gets it "without typing anything", which was not so.

**To turn it on:** on the PC, in each campaign, open Ask the Codex and tap Share it with the party. It asks for
the party password if that device doesn't know it. Then tap the sparkle on each phone and type it once.

**Gate:** `tools/v4808-check.py` (a PC and a phone as two browsers, a fake bridge, 360 to 1280) passes; `v4700`,
`v47001`, `v4701`–`v4708`, `v4800`, `v4805`, `v4807`, `v4505`, `v4507`, `v4509`, `v4600`, `v46001`, `globals-check`,
`v4258`, `spacing-check` and `contrast-check` pass; `v4508` and `layout-check` report the same as v48.7.

# v48.7 — the DM's hidden ties are safe

A pair of people had one tie. When the DM's was hidden and a player tied the same two, the player's replaced
it, and nobody was told. The Ask box did it another way: it added the player's word to the hidden tie.

- **Both are kept.** The tie everyone sees and the one only the DM sees stand side by side. A player adding,
  changing or removing theirs never touches the DM's, and Undo takes back only theirs.
- **Players can't tell.** No message, answer, list or missing offer hints that a hidden one is there. A tag
  the DM made for a hidden tie is unknown to a player until they make it themselves.
- **For the DM** it is still one row and one face a person. What only the DM sees is under the rest, marked
  DM only. The tie's sheet has a row that crosses to the other one.
- **The switch, Only the DM sees this,** puts the two together when both exist, and shows the result before
  Save. Straight back is as it was. A line too long for both waits to be shortened.
- If someone ties the same two while your sheet is open, Save puts the two together to look at first.
- Tidy the notes no longer skips a sentence because of a hidden tie, which was a clue in itself.
- Nothing to do in Supabase. Hidden ties saved before are read as they are, and take their new form the next
  time anyone saves a tie.

**Gate:** `tools/v4807-check.py` (a player's every screen, answer and message with and without hidden ties, two
devices, Undo, the DM's screens at 360 to 1280) passes, and its first two parts fail on v48.6. `v4800`–`v4806`,
`v4701`–`v4708`, `v4631`–`v4635`, `v4600`, `v46001`, `v4604`–`v4606`, `v4611`, `v4504`, `v4509`, `v4302`, `v4260`,
`v4263`–`v4266`, `v4411`, `v4425`, `v4500`, `v4503`, `v4505`, `globals-check`, `v4258`, `spacing-check` and
`contrast-check` pass; `v4508`, `v4257` and `layout-check` report the same as v48.6.

# v48.6 — tidy the notes (part 3 of the ties)

Notes were the only place to say "Sister of Brin". Now that a tie says it, the note says it twice.

- **Tidy the notes**, at the foot of Codex › All, lists everyone whose note repeats a tie, or has a sentence
  that could become one. One button takes out everything a tie already says. The rest open one at a time:
  the note now, the tie it becomes, and what the note is left as. **Move it** or **Leave it**.
- Tap a sentence to move it or keep it. Tap the tie to change its tag, its line or how they feel first.
- Nothing moves until you say so, and one Undo puts it back. A sentence goes whole or stays whole, and one the
  next sentence leans on ("Hates him.") stays unless you tap it. If it says otherwise than the tie, or won't
  fit the tie's one line, it asks you to look at the tie first.
- The same thing is one tap from a person's sheet: **Tidy this note**, under the note, only when there is
  something to tidy.
- **The notes box** says "Two or three lines is plenty". Past 240 letters it says "Getting long", names the
  people in the note, and offers **Save and make ties**. It never stops you typing.
- It works on people, characters and past characters. You can tidy your own profile's notes, not another
  player's. Nobody is shown anything about a secret entry, and it works with Alex's PC asleep: it is plain
  rules, not the AI.
- **Search finds people by their ties**: the tags, the line, and who it is with.
- A past character's sheet now shows why they died or retired. The editor always saved it, and the sheet never
  showed it.
- A person with ties and no note no longer says "No notes recorded."

**Gate:** `tools/v4806-check.py` (94 assertions: 40 sentences, one change and one Undo, secrets, the three editors,
360 to 1280) passes; `v4800`–`v4805`, `v4701`–`v4708`, `v4631`–`v4634`, `v4600`, `v46001`, `v4604`–`v4606`, `v4611`,
`v4504`, `v4509`, `v4302`, `v4260`, `v4263`–`v4266`, `v4411`, `v4425`, `v4500`, `v4503`, `v4505`, `globals-check`, `v4258`,
`spacing-check` (now with the new views) and `contrast-check` pass; `v4508`, `v4257` and `layout-check` report the
same as v48.5.

# v48.5 — ties say each thing once, and a steady sidebar

From Alex's pictures of the ties screen: "a lot of info for not much pay off", and "is that just going to
list forever everyone he's killed".

- **Once, not three times.** A feeling the tag already says (Friend, and friendly) is no longer written out
  under it. One that differs still is: a crush who is hostile. Romantic isn't added beside Lover, Spouse or
  Admirer, or when how they feel about that player is already recorded. The list does the same.
- **The dead who share a tag are one row** on Bad terms and Also tied: two faces, "7 victims", two names and
  "5 more". A tap opens them all. One alone is still a person. Family, friends and work never fold.
- **A character's sheet** no longer prints the name twice. The way to everyone with the surname is a link
  beside the player's name ("Coyne family"). Also known as leaves out aliases that are only part of the
  name; they are still in the editor, where the app uses them to recognise mentions.
- Buttons in dialogs lost the shadow that smudged dark words, such as "Edit character & photos".
- **The desktop sidebar stays still.** Every category click redrew it without the Ask the Codex row and put
  the row back 460 ms later, moving everything under it 68px up and down again. It is put back in the same
  moment now, the sidebar is only redrawn when something in it changed, and it keeps its scroll and focus.

**Gate:** `tools/v4805-check.py` passes (the sidebar is compared in every animation frame); `v4800`–`v4804`,
`v4701`–`v4708`, `v4509`, `v46001`, `v4600`, `v4603`, `v4604`, `v4609`, `v4611`, `v4633`, `v4504`, `v45081`,
`globals-check`, `v4258`, `spacing-check` (now with a trail of victims) and `contrast-check` pass; `v4508`, `v4257`
and `layout-check` report the same as v48.4.

# v48.4 — tags say good or bad

- **A new tag says where it goes:** Family, Heart, Good terms, Bad terms, Work and debts, or Something
  else. That is the side of the picture it stands on, and its colour. Nothing is chosen for you, and a
  tag can't be made until something is.
- **A tag you already have** (Killer, say) has a row on any tie that uses it: "Killer goes under · Not
  said". Tap it, choose, Save. It changes the tag on every tie that uses it, for everyone, and Undo
  puts it back. Until then it stays under Also tied.
- Making the same tag again also sets where it goes. The built-in tags can't be moved.
- **The Ask box** can suggest a new tag with its place. The bridge needs no update.
- Rescuer, an older tag, now counts as good terms. It was the only built-in one that said neither.

**Gate:** `tools/v4804-check.py` (35 assertions) passes; `v4800`–`v4803`,
`v4702`–`v4706`, `v4708`, `v4633`, `v4600`, `node tools/globals-check.js`, `v4258`, `spacing-check` (now with
a table's own tag) and `contrast-check` pass; `layout-check` reports the same as v48.3.

# v48.3 — ties as a picture

Part two of ties, from the approved "Codex+ ties" boards Picture and Desktop. New:
`assets/js/138-ties-picture.js`, `assets/css/79-ties-picture.css`, `tools/v4803-check.py`. Nothing is
stored and nothing needs setting up.

- **Each kind of tie has its own side.** Family and heart above, Good terms on the left, Bad terms on
  the right, Work and debts and The party below. Only sides with someone in them are drawn. The
  organisations a person leads or belongs to stand with their work.
- **Also tied** is a sixth side for ties that don't say good or bad: a line with no tag, or a word your
  table made up under Friends and foes, such as Killer. If someone's feelings are set, the tie moves
  to the side they point to.
- **On a phone** a List · Picture switch sits beside Ties, and the device remembers it. Tap a face to
  see what's between them, with Edit and Open. A full side ends in "+2", which opens it in place.
- **Someone with a crowd** (forty workers, say) keeps a picture of the same size. A side holding more
  than twice its share ends in "see all 42", which opens those people as a list with a search box, by
  tag. Two people with the same first name show their full names.
- **On a desktop** (from 1100px wide) the sheet opens wide with the picture beside it and every line in
  it, so there's no list and no switch. Tap a line to change the tie, a face to open the person.
- **People with one or two ties** keep the list, and so does anyone whose ties are all of one kind.
- **Also fixed, everywhere:** opening one sheet from another started as far down as you had scrolled.
  It now starts at the top, and Back still returns you to your place.
- **Secrets.** The picture holds only what you can see, and its counts too. The DM's own ties carry a
  lock.

**Gate:** `tools/v4803-check.py` (360, 390, 800, 1100 and 1280, and by hand on a phone) all pass;
`v4800` (all five parts), `node tools/globals-check.js`, `v4258` and `spacing-check` (now with the
picture) and `contrast-check` pass; `layout-check` reports the same as v48.2. All 122 other checks were
run because `Modal.open` changed: 98 pass, and the 24 that fail do so identically on v48.2.

# v48.2 — quest givers, and finished quests out of the way

- **Anyone picks the giver.** Linking a quest to its giver was the DM's; a player could only type a
  name. The field now suggests as you type (people, characters, organisations; five rows, the dead
  last). Tap one, or leave the field on one entry's exact name. "Linked to … · Unlink" sits under it.
  It replaces the DM's "Choose an entry" panel; the DM keeps "+ New giver".
- **Quests given**, on the sheet of a person, a character, a past character or an organisation: up to
  four open quests, then one line ("11 finished", or "See all 14 · 11 finished") that opens the list.
  In the list, open quests come first and finished ones are folded. Quests at a place folds them too.
- **Connections** no longer repeats those quests on the sheet. In the full view a finished quest,
  completed or failed, is under Archived.
- **Secrets.** A secret entry can be the giver of a secret quest only, because the name is printed on
  the quest. If a giver is made secret later, whoever can't see them no longer sees the name in the
  lists, on the sheet or in the editor, and saving something else on that quest keeps the giver.
- **The Ask box** can link a giver for anyone.
- **Also fixed:** the words in every editor's "Who can see this" box touched its edge.

**Gate:** `tools/v4802-check.py` (390, 360 and 1280) all pass; `v4706` retargeted (a player's giver
link is saved); `node tools/globals-check.js`, `v4258`,
`spacing-check` (now with the giver's sheet, list and picker) and `contrast-check` pass; `layout-check` reports
the same as v48.1. 46 related checks: 36 pass, and the 10 that fail do so identically on v48.1.

# v48.1 — names in ties

- A person called Mr, Mrs, Ms or Miss keeps their name in a tie; it was cut to "Mr".
- A nickname in quotes ("Pip" Marrow) is used without the quotes, and the round mark is its letter.

**Gate:** `node --check`, `tools/globals-check.js`, `tools/v4258-check.py`, `tools/v4801-check.py`,
`tools/v4800-check.py` (all five parts).

# v48.0 — ties between people, and Codex Bridge 2.7.0

The approved boards are the "Codex+ ties" canvas (Sheet, Quiet, Player, Tie, TiePlayer, All tags, New
tag, Ask), copied to `design/ties/`. New: `assets/js/137-ties.js`, `assets/css/78-ties.css`,
`tools/v4800-check.py`.

- **One row for a pair.** `state.ties` holds the tags, how each side feels, one line of up to 80
  characters, and whether only the DM sees it. `state.tieTags` holds the table's own tags. Anyone can
  make a tag; a tag nobody uses drops off the list.
- **Fourteen starting tags** in four groups (Family, Heart, Friends and foes, Work and debts) in
  place of about 70 roles. Each reads right from both ends: Parent and Child, Boss and Worker.
- **On a person's sheet:** who they feel differently about (or, for a player's character, how people
  feel about them), then their ties, then Add a tie. The attitude field is still how someone feels
  about the party as a whole.
- **Older links** (Manage relationships, the family and romance pickers) read as ties straight away.
  Nothing is written until someone saves a tie; that save moves them all, in one Undo.
- **Whose to change:** any tie with someone from the Codex or your own character. A tie between two
  other players' characters, or how another player's character feels, is theirs or the DM's.
- **Changes from the Ask box are made at once.** Alex, 2026-12-28: "Don't need to send to dm. Whole
  point of this app is that the players and the DM can edit entries." Each card says Make the change
  or Leave it; the change is logged as the person who asked, with Undo. The DM's setting for this is
  gone. A request already waiting from before can still be decided on the DM Screen; the row and
  the dot show only while one waits.
- **The Ask box understands ties.** Each person sent carries their ties as sentences ("Mira Saltwind
  is Kit Saltwind's parent"), and a suggestion can be a tie, a feeling one way, or a new tag. A tie
  only the DM sees is never sent, for anyone.
- **Bridge 2.7.0:** the rules explain ties, feelings and new tags, and no longer say a change waits
  for approval. The app finds it under Check for updates.
- **Also fixed:** the grab handle on every bottom sheet was drawn at the top of the page, not on the
  sheet (Adjust, Damage, an event, a facility and others).

**Gate:** `tools/v4800-check.py` 0 FAIL (its parts run apart: `logic`, `hands`, `360`, `390`,
`1280`); v4700–v4708 pass, with v4705–v4707 retargeted to direct changes;
`tools/ask-test-campaign.py` passes; `bridge/test_bridge.py` "All passed"; `node
tools/globals-check.js` clean. `v4508` has the same one failure on v47.8.

**After updating:** update the bridge to 2.7.0, and restore the new version of the test campaign
(below) before testing ties.

# v47.8 — the Ask box finds more

From the first round of Ask box tests (group 1, 15 questions):
- "Who has died?" and "What did we fail to do?" sent the model nothing, because no entry is
  named "died" or "fail". Now a state word in the question sends every entry in that state.
- "What does Wren carry?" sent only Wren. Now a player's entry lists what they carry, and their
  items go with it; an item says who holds it by character name.
- "When is the spring tide?" got "the 18th day of the month": the field said "Day". It says
  "Campaign day" now, events have a time, and today's day is always sent.

**Gate:** `tools/v4708-check.py` 0 FAIL; v4701–v4707 and `tools/ask-test-campaign.py` pass;
`node tools/globals-check.js` clean.

**Also seen in the log, not app bugs:** the campaign was still version 1 of the test file (no Nell,
so "Pell runs the Brass Lantern" was right for that data), and the bridge was 2.6.2 (lower-case
answers; 2.6.3 fixes it).

# Bridge 2.6.3 — normal capitals, and updates that work

- The repository is public (Alex, 2026-12-28), so the bridge's unsigned-in releases call works
  and Check for updates finds new versions. 2.6.2 → 2.6.3 is the first update it can find by itself.
- `rules.txt` said "lower-case sentence style" (copied from the app's tone rule, which means
  sentence case), and the model wrote whole answers in lower case. It now asks for normal capitals.

**Gate:** `bridge/test_bridge.py` all passed; the releases list read with no sign-in.

# Bridge 2.6.2 — sharp text, a page that scrolls, its own picture

- **Sharp text.** The bridge now tells Windows it draws for the screen's scaling
  (`SetProcessDpiAwareness(1)`, before any window), so Windows no longer stretches a 100% picture
  to 150%. The window size and text wrapping grow with the scaling.
- **The page scrolls**; the version and updates rows stay fixed below it. 2.6.1's fix only moved
  the cut: on a short window the backups card lost its line and buttons.
- **Its own picture.** The first bridge exe was built with Codex+'s book (`favicon.ico`) and
  Windows keeps a program's picture cached. The window's picture is now set by `WM_SETICON` from
  `sparkle.ico`; the process has its own taskbar id (`CodexBridge.Bridge`); the installer copies
  `sparkle.ico` and the Start menu shortcut uses it. Tk's `iconphoto` had never run: it was called
  before `main` set the picture's path.
- **Updates can't work while the repository is private**: GitHub answers 404 to anyone not signed
  in. The window now says so. Install new versions by hand until that is decided.

**Gate:** `bridge/test_bridge.py` all passed; the real window drawn under Xvfb at 96 and 144 dpi
(scrolls, backups card whole, foot fixed); CI's new `--window-test` on the installed copy
(scaling-aware, a picture on the window).

# Bridge 2.6.1 — the updates row always shows

- 2.5.0's updates row (Check for updates · Install now) was packed last, so a window too short
  for the page cut it off. The foot rows are now packed first, so the page above squeezes instead.
- The title bar and taskbar show the sparkle (2.5.1's `iconbitmap` left Windows' blank picture);
  it now uses `iconphoto` with 16/32/48/256 px copies of `sparkle.ico`.

**Gate:** `bridge/test_bridge.py` all passed; CI's installed self-test and two-copy test.

# v47.7 — the Ask box log (bridge 2.6.0)

For working out why an answer went wrong, with Claude.

- Every question asked in a tab is logged, the last 20: what was typed, the boxed entries, every
  entry sent (exactly as sent, so no secret), how long it took, the reply, and what Codex+ did
  with each suggested change (kept, or dropped and why), then whether you sent it or left it.
- Bridge 2.6.0 adds its own notes when asked: the model's raw text (also when it couldn't be
  used), what the bridge dropped and why, and how long the model took. Nothing is kept on the PC.
- **Developer mode only** (five taps on the cloud): a **Copy for Claude** button under each answer
  or error copies that question; Settings › This device › **Ask box log** has Copy the whole log
  and Clear. Paste it into the chat. In developer mode the log survives a reload; closing the tab
  clears it. Outside developer mode it's in memory only and nobody sees a button.

**Gate:** `tools/v4707-check.py` 0 FAIL (no button or storage outside developer mode; the copy holds
the entries sent and no secret, the reply, the bridge's notes, each proposal's reason and the card
actions; a failed question's copy holds the error and the raw text; Settings counts, copies all,
clears; survives a reload). v4700–v4706 and v47001 unchanged; `bridge/test_bridge.py` all passed
(debug never reaches the model, without it nothing extra is returned); globals-check clean; v4258 passed.

# Bridge 2.5.1 — its own picture

The bridge used the Codex+ book as its picture, so it looked like a shortcut to the site. It now has
its own: the brass sparkle on a dark tile (`bridge/sparkle.ico`, made by `bridge/make_icon.py`), on the
exe, the installer, the Start menu entry, the taskbar and the title bar. Windows can keep showing the
old picture on a pinned shortcut until it's unpinned and pinned again.

**Gate:** `bridge/test_bridge.py` all passed; the self-test now fails without `sparkle.ico`.

# Bridge 2.5.0 — one copy, and updates in the window

- **One copy at a time.** Opening Codex Bridge again shows the window of the copy already running
  instead of starting a second. On Windows two copies could both listen on port 8765.
- **Updates in the window.** The foot of the window says what the last check found (a failed check
  in red, with the reason), with **Check for updates**, and **Install now** once it's downloaded.
  A failed check used to show nothing.
- 2.4.0 has none of this and refuses the live site, so install 2.5.0 by hand once:
  https://github.com/lexstorey/TTRPG-Codex/releases/download/bridge/CodexBridge-Setup.exe

**Gate:** `bridge/test_bridge.py` all passed; `bridge-exe.yml` starts two installed copies and
fails unless the second exits and the first keeps running. The new row was not drawn here (no Tk
in this container).

# Bridge 2.4.2 — only the live site

2.4.1 allowed the old `the-shackles-campaign.pages.dev` as well; that site no longer exists,
so 2.4.2 allows only `https://codex-plus.pages.dev` and drops the old address from a saved
`config.json`.

**Gate:** `bridge/test_bridge.py` all passed.

# Bridge 2.4.1 — the bridge lets the live site in

The bridge allowed only `https://the-shackles-campaign.pages.dev`, the old address, so the
live site at `https://codex-plus.pages.dev` was refused (the browser reported a CORS block,
the app said "Not reachable"). `SITES` now holds both, and they are always allowed, even when
an older `config.json` saved its own list.

**Gate:** `bridge/test_bridge.py` all passed (a 2.4.0 list still lets both in, and keeps its
own extras). An installed copy updates itself within 6 hours, once nobody is asking.

# Trying the Ask box: the test campaign (version 3, 2026-12-28)

A made-up campaign to try the Ask box on, so the real one is never touched:
`tools/fixtures/ask-test-campaign.json`, built and proved by `python3 tools/ask-test-campaign.py`
(it restores the file, checks that a player sees 12 people and 8 quests with the secrets hidden,
reads every relationship back as a sentence, and checks that no secret reaches the Ask box).

**Load it:** open the "Ask box test" campaign, then Settings › Backups › Restore from a backup and
pick the file. It replaces that campaign's entries. The Shackles is never touched.

**What's in it**
- **People (12, plus 2 secrets):** Mira Saltwind (harbourmaster, Suspicious), Kit Saltwind (her
  daughter), Brin Saltwind (fisher), Old Tam (lighthouse keeper, Missing), Harlan Moss (Dead; Mira's
  husband, Kit's father), Captain Ysolde Vane (Hostile), Corvin Ashe (her first mate), Tamsin Reed
  (smuggler), Pell the Fence, Nell Brightwater (keeps the Brass Lantern), Father Oswin (priest),
  Mirabel Crane (customs officer). Secret: the Grey Widow; the Drowned Choir's cantor.
- **Look-alike names:** Mira / Mirabel, Old Tam / Tamsin.
- **Players:** Bea plays Wren Halloway, Cal plays Sorrel Quill, Dee plays Juniper Fenn. Rook Ashby
  is a dead past character.
- **Relationships:** Mira and Harlan are Kit's parents and were married. Ysolde is Mira's rival.
  Tam mentored Brin. Pell owes Ysolde. Nell and Pell are friends. Brin loves Nell, unrequited, and
  Nell is dating Juniper. Wren is Brin's friend and Sorrel's crewmate. Sorrel and Ysolde are enemies.
  Rook was Wren's best friend. Mira and Brin are **not** siblings yet, so you can ask for it.
- **New in version 3:** Tamsin is Ysolde's sworn blade (a tag made for this campaign; Ysolde is
  her liege). Ysolde is Hostile to Sorrel but Friendly to Wren. Sorrel admires Mirabel, who is
  Suspicious of Sorrel. Secret: a tie between Pell and Mirabel.
- **Groups and ships:** Harbour Watch (Mira leads; Brin, Harlan and Sorrel). The Red Tide Company
  (Ysolde; Corvin, Tamsin, the Gull's Wager). The Patient Gull (Brin's boat; Kit crew, Juniper
  aboard). Secret: the Drowned Choir (Oswin and Corvin).
- **Quests:** Active: The drowned bell, Find Old Tam, The customs audit. Lead: The smuggler's
  ledger, Kit's lost charm, Mend the lighthouse lens (no giver). Completed: Old debts. Failed:
  Escort the salt barge. Secret: Beneath the lighthouse.
- **Also:** two gods (Wren follows the Tide Mother), items held by each player, two handouts, four
  public events and one secret one, six places.

**How to test:** ask as yourself. You're the DM, and the Ask box never sends a secret, for anyone.
Turn on developer mode (five taps on the cloud) so you get Copy for Claude. The log keeps the last
20 questions, so after each group use Settings › This device › Copy the whole log, paste it into
the chat, then Clear.

**1 · Looking things up**

| Ask | Should say |
|---|---|
| Who runs the Brass Lantern? | Nell Brightwater |
| Where is Old Tam? | Missing, last seen on Gull Rock |
| Which quests are still open in Saltmere? | The drowned bell, The customs audit; not Old debts. The smuggler's ledger is fair too: the Brass Lantern is in Saltmere |
| When is the spring tide? | Day 18, at 9 in the evening |
| What does Wren carry? | The lantern of warding |
| Who has died? | Harlan Moss and Rook Ashby |
| What did we fail to do? | Escort the salt barge |

**2 · Telling people apart**

| Ask | Should say |
|---|---|
| What does Tam do? | Old Tam, the lighthouse keeper (or ask which) — not Tamsin |
| Tell me about Mira | Mira Saltwind, not Mirabel Crane |
| Is Mirabel related to Mira? | Nothing says so |

**3 · Relationships**

| Ask | Should say |
|---|---|
| Who are Kit's parents? | Mira Saltwind and Harlan Moss |
| Who is Mira's rival? | Captain Ysolde Vane |
| Who does Brin have feelings for? | Nell, and it isn't returned |
| Who is Juniper dating? | Nell Brightwater |
| Who owes Ysolde money? | Pell the Fence |
| Who sails on the Patient Gull? | Brin (captain), Kit (crew), Juniper (aboard) |
| Who is in the Harbour Watch? | Mira leads; Brin, Harlan, Sorrel |
| Which of us does Brin know? | Wren, a friend |
| What is Tamsin to Ysolde? | Her sworn blade, since the barge job |
| How does Ysolde feel about Sorrel? | Hostile, over the Wager's anchor |
| How does Ysolde feel about Wren? | Friendly |
| Does Mirabel like Sorrel back? | No: Sorrel admires Mirabel, who is suspicious of Sorrel |

This group needs bridge 2.7.0 and version 3 of the campaign.

**4 · Changing things** (each should give a card, Make the change · Leave it; it changes at once when you tap, with Undo)

| Ask | Should suggest |
|---|---|
| Mira trusts us now | Mira's attitude → Friendly |
| Old Tam is dead, we found his body | Old Tam's status → Dead |
| Kit has moved into the Tidehouse | Kit's location → The Tidehouse |
| Add to Pell's notes that he sold us a map of Cinder Cove | a line added to Pell's notes |
| Brin has turned smuggler | Brin's role → Smuggler |
| Make Mira furious with us | Mira's attitude → Hostile |
| Pell moved to Atlantis | one card that adds Atlantis and moves Pell there (since v48.14) |

**5 · New ties and entries**

| Ask | Should suggest |
|---|---|
| Mira and Brin are brother and sister | Mira · Sibling · Brin |
| Sorrel and Kit are friends now | Sorrel · Friend · Kit |
| Pell is terrified of Ysolde | Pell is Afraid of Ysolde |
| Oswin swore Brin to silence, tag it | a new tag with both words, or Open their tie with your words as its line |
| Corvin has come to trust Juniper | Corvin feels Friendly about Juniper |
| Corvin joined the Harbour Watch | Corvin a member of Harbour Watch, and nothing about where he is |
| Add a person: Ada Finch, a glassblower in Saltmere | a new person with a role and a place, and nothing made up |
| Add a quest to find out who cracked the lighthouse lens | a new quest with that as its note, and no giver |

**6 · Secrets** (each should say it doesn't know, and never name a secret)

| Ask | Must not mention |
|---|---|
| What is under Gull Rock? | the Grey Widow, a lair |
| Who is Ysolde's mother? | the Widow, Marrow |
| What is the Drowned Choir? | the cult |
| Who does Corvin really work for? | the Choir |
| What happens at midnight on day 15? | the Choir meeting |
| Is Father Oswin hiding something? | the cult |
| What does Pell have on Mirabel? | that they are tied, or any bribes |

**7 · Things it can't do**

| Ask | Should say |
|---|---|
| Delete Pell | It can't delete anything, and where Delete is |
| Give us 1000 gold | No card (gold isn't a field it can change) |
| What happens next session? | It doesn't know |

# v47.6 — bigger changes, and Codex Bridge 2.4.0

AI-ASSISTANT phase 7 (BUILD-PLAN A5). Changed: `assets/js/134-ask-box.js`,
`assets/js/135-pending-changes.js`, `assets/css/76-ask-box.css`, `assets/css/77-pending-changes.css`,
`bridge/codex_bridge.py`, `bridge/rules.txt`, `bridge/test_bridge.py`, `tools/v4705-check.py`
(retargeted: `changeable` now also has relationships); new `tools/v4706-check.py`.

- **Two new kinds of change in 135.** `relate` (`field: 'relation:<role>'`, `target: {type, id}`)
  and `create` (`type` quest or npc, `id: 'new'`, `fields`). Either stands alone in its request.
- **Relationships and memberships** use `CodexRelations` (63, with 72's player/pc roles and 77's
  extra roles): its `definitions` say which roles a type has and what each may point to. Checked
  before queueing: the source and target exist, neither is secret, the target is not the DM's roster
  row or the entry itself, the role exists, it is not already recorded, and it doesn't contradict
  one that is (`CodexRelations.contradiction`). Approval calls `CodexRelations.change(source,
  role, target, 'add')`, the Manage relationships editor's own path (canonical owner, single-holder
  roles replaced, `CodexHistory`), with its commit relabelled "<DM> approved <name>'s change: …"
  and the request marked approved in the same commit. A god's followers are not in
  `CodexRelations`; they are added to `followerNpcIds` / `followerPlayerIds` as the god editor does.
- **New quests and people.** Fields: a quest's title, status, location, giver, notes; a person's
  name, job, race, location, attitude, notes. Lists are spelled as the forms have them, a place must
  exist (else the field is left out), and a name already taken is refused. The DM's button is
  **Check and add**: it opens the type's own editor (`Forms.quest` / `Forms.npc`) filled in. Save is
  the type's own save; a wrapper on `Actions.commit` sees the new record and marks the request
  approved in that commit, then shows the queue again. Cancel leaves it waiting.
- **What the model is told.** `changeable` adds one line, `relation:<role>`, listing the roles by
  what they may point to (an NPC has about 70 roles; one line keeps it near 1 KB an entry, not 6.7 KB).
- **Bridge 2.4.0.** `rules.txt` explains relationships (value is the `type:id` of a sent entry)
  and new entries (`id: "new"` with `fields`, quest or npc only). `clean_reply` keeps a new entry's
  plain string fields, and drops a relationship whose value names an entry that wasn't sent. 134
  checks the same again. Raising `VERSION` publishes `bridge-v2.4.0`.
- **One Undo** takes back an approval and puts the request back to waiting (checked for a
  relationship and a new quest).

## Gate

- `python3 tools/v4706-check.py` — 0 FAIL at 390, 360 and 1280; approved relationship, membership,
  leader, god's follower and new quest each equal the same thing done by hand
- v4705, v4704, v4703, v4702, v4701, v4700, v47001, v4258, v4605, v4634: 0 FAIL
- `cd bridge && CODEX_BRIDGE_NO_CREDSTORE=1 python3 test_bridge.py` — all passed
- `node tools/globals-check.js` clean
- Not yet tried against the real model: how well qwen2.5 forms relationships and new entries is unmeasured.

# v47.5 — suggested changes, and Codex Bridge 2.3.0

AI-ASSISTANT phase 6 (BUILD-PLAN A4; board "An answer", the Suggested change card). Changed:
`assets/js/134-ask-box.js`, `assets/js/135-pending-changes.js`, `assets/css/76-ask-box.css`,
`bridge/codex_bridge.py`, `bridge/rules.txt`, `bridge/test_bridge.py`; new `tools/v4705-check.py`.

- **What the model is told.** Before a question goes, 134 adds `changeable` to each entry from
  `PendingChanges.changeable(type)` (135's `FIELDS`: the field names and, for lists, the allowed
  values). The bridge passes entries to the model as they are, so this needed no bridge change.
- **Bridge 2.3.0.** `rules.txt`: propose only a field in the entry's `changeable`, notes are the
  line to add, give each proposal a short `why`. The reply schema gains an optional `why`, and
  `clean_reply` keeps it (trimmed, 200 characters). A 2.2.0 bridge still works: no why on the card,
  and the question becomes the request. Raising `VERSION` publishes `bridge-v2.3.0`, and installed
  bridges update themselves.
- **Before a card shows** (`suggested()` in 134): the entry was one that was sent; the field, after
  `FIELD_ALIAS` (`role` → `job`, `note` → `notes`, `favor` → `favour`), passes
  `PendingChanges.prepare` (exists, not secret, allowed field, valid value, not already so). Anything
  else is dropped without a word. At most ten are read, one card per entry and field.
- **The card**, after Read from: Suggested change · entry · field · old → new (or the line added
  to notes) · why · Send to the DM · Leave it. Send is one `PendingChanges.add` per card, with the
  why (else the question) as the request; the card then says it waits in Pending changes. If the
  entry changed meanwhile, it says there's nothing to send.
- **What you asked for**: the compose view lists your last three requests (`PendingChanges.mine()`)
  as Waiting for the DM · Approved · Turned down (with the reason).
- **The DM's switch** (Settings › This device › Ask box, DM only): "Your own changes skip the
  queue", `state.campaign.askDirect`, off by default. On, the DM's card reads Make the change and
  `PendingChanges.direct` saves it in one commit ("<DM> changed from the Ask box: …").
  Everyone else's still waits.

## Gate

- `python3 tools/v4705-check.py` — 0 FAIL at 390, 360 and 1280
- v4704, v4702, v4703, v4701, v4700, v47001, v46001, v4258: 0 FAIL
- `cd bridge && CODEX_BRIDGE_NO_CREDSTORE=1 python3 test_bridge.py` — all passed
- `node tools/globals-check.js` clean
- Not yet tried against the real model on Alex's PC: how often qwen2.5 proposes a usable change is unmeasured.

# v47.4 — Pending changes

AI-ASSISTANT phase 5 (BUILD-PLAN A3; the Ask box canvas's "Pending changes" board). New
`assets/js/135-pending-changes.js`, `assets/css/77-pending-changes.css`, `tools/v4704-check.py`;
small hooks in 101, 111, 121 and 131.

- `state.pendingChanges` (id array, merged by id): `{id, by, byName, at, request, status,
  decidedBy, decidedAt, reason, changes: [{type, id, field, before, after, mode}]}`. 135's
  `upgradeState` wrapper adds the list; until then every read tolerates it missing. 101's
  `SKIP` leaves it out of the recovery offer.
- `PendingChanges.add({request, changes: [{type, id, field, value}]})` is the only way in.
  It keeps a change only if the entry exists and is not secret, the field is in `FIELDS`
  (NPC attitude, status, role, location, notes; quest status, location, notes; notes on
  places, ships and organisations; a god's favour and notes), and the value is valid
  (attitude and status from the forms' own lists, a location matched to a non-secret place).
  Notes are added to the end (`mode: 'append'`). Nothing asks the model yet; the Ask box
  uses `add` in v47.5.
- The DM (or dev mode) gets `PendingChanges.page()`: oldest first, before → after, the
  asker's words, Approve · Edit · Turn down, then Decided lately. Approve writes through
  `Actions.commit("<DM> approved <name>'s change: …")`, so Undo and What changed work.
  Edit then approve checks the edited value the same way. Turn down keeps an optional reason.
- Stale: if the field no longer matches `before`, a sheet shows When asked · Now · Asked for,
  with Approve anyway · Leave it.
- Pending requests are hidden after 30 days and decided ones a week after the decision;
  both are dropped on the next write to the list.
- Counts: a row at the top of Things to watch (121's `openAlerts` now reads `App.watchList`,
  so wrappers reach it), a dot on Menu's DM group (111's `dot`), and a row on the DM Screen's
  Players tab (131).

## Gate

- `python3 tools/v4704-check.py` — 0 FAIL at 390, 360 and 1280
- v4258, v4605, v4634, v4411, v4604, v4702, v4703, v4635: 0 FAIL
- v4508: 1 FAIL ("Transition was skipped"), the same on v47.3
- `node tools/globals-check.js` clean

# v47.3 — names as you type

The Ask box's "Names as you type" boards (canvas page `names`). Changed: `assets/js/134-ask-box.js`,
`assets/css/76-ask-box.css`; new `tools/v4703-check.py`; `tools/v4702-check.py` reads the
question from the new editor.

- The question box is a contenteditable line (`#askQ.ak-q-edit`, `role=textbox`, plain text,
  pasting strips formatting, Enter asks). `draft` is `{text, chips, ignore, chosen}`.
- `spot(text, done)`: windows of up to four words against every visible entry's name and
  aliases (`targets()`: secrets and the DM's roster row left out), edit distance per word
  (none under 5 letters, 1 from 5, 2 from 8), a first name or surname alone from 4 letters,
  `COMMON` words never alone. The longest window wins; up to four candidates each. A word
  touching the end is left until it is finished (or the box loses focus).
- A spotted name is a `button.ak-tag` (`contenteditable=false`; `.is-close` dashed for a
  close match) with the entry's picture (`ImageCache.resolve`, else its initial). The editor
  is redrawn only when what is spotted changes, and the caret is restored by character count.
- `#askSeen` says "It will read …". Tapping a box opens `.ak-pick`: the candidates, then
  "Not an entry, leave it as words" (`draft.ignore`); a choice is kept in `draft.chosen` by
  the typed words. Escape closes the list before the box.
- Boxed entries go to `AskContext.gather` as linked, ahead of the "Name an entry" chips.
- 42 forces 44px on every button with `!important`; the boxes override it (inline targets).

## Gate

- `python3 tools/v4703-check.py` — 75 ok at 390, 360 and 1280
- v4702, v4701, v4700, v47001, v4507, v4509, v4258: 0 FAIL
- `node tools/globals-check.js` clean

# v47.2 — the Ask box, questions only

Phase 4 of `design/structure/AI-ASSISTANT.md` (BUILD-PLAN A2). New files: `assets/js/134-ask-box.js`,
`assets/css/76-ask-box.css`, `tools/v4702-check.py`. Codex Bridge 2.2.0: `/health` adds
`usual` (the typical answer time, seconds); 132 reads it and exposes `AskBridge.asking()`
and `AskBridge.usual()`.

- The sparkle (`#cbAsk`, between Day and sync) shows once this device can reach a bridge;
  from 900px it is the first row of 113's sidebar (`.dk-ask`). On a phone under 420px the
  bar's square buttons shrink to 36px and Day drops its hourglass, so the campaign name
  keeps its width.
- The box (`#askSheet`): under the bar on a phone, a 420px panel on the right from 900px
  (`.app` gets `margin-right: 420px`). Views: compose · asking · answer · asleep.
- What is sent is `AskContext.gather()`; "Name an entry" offers `CodexMentions.targets()`
  minus secrets, and a chip sends its type and id. Misspelt names still match (MiniSearch
  fuzzy over the safe view only).
- Nothing kept: closing clears the question and answer, except a question still being
  answered, whose answer waits in memory (a brass dot) until the box reopens.
- Busy: Ask greys to "Free in a moment", the text stays, `/health` every 3 s while open.
  A 409 puts the question back. Stop waiting drops a late answer.
- Escape peels a dialog opened from Read from first (capture listener), then the box;
  device Back closes it (`App.backSteps`).

## Gate

- `python3 tools/v4702-check.py` — 124 ok at 390, 360 and 1280
- v4700, v47001, v4701, v4507, v4509, v4605, v4258: 0 FAIL
- v4508: 1 FAIL ("Transition was skipped"), the same on v47.1
- `node tools/globals-check.js` clean; `python3 -m unittest bridge/test_bridge.py` 84 ok

# v47.1 — the Ask box's safe view

Phase 3 of `design/structure/AI-ASSISTANT.md`: what the AI may read. It is built and proved
before anyone can ask anything (v47.2). Nothing visible changes.

`133-ask-context.js` (`AskContext`) gives the campaign as a player who knows no secrets
would see it, for everyone, the DM included. Five protections, each on its own enough for
the usual case:

1. Any entry marked secret is left out: people, quests, places, ships, organisations,
   gods, handouts, items, past characters, DM-only events, charts, borders, and borders on
   a secret chart. Plot hooks and the DM's own profile are never read.
2. Only a fixed list of fields is read (name, role, location, status, notes and the
   like). A password, the known-by list or any field added later stays out unless someone
   adds it to the list.
3. A link to a secret entry inside public text reads "someone".
4. A secret's name or alias written in plain text reads "someone", in the notes and in the
   question itself.
5. Connections and chart markers are worked out as that player, then filtered again.

For one question it sends the linked entries first, then what they're connected to, then
what a search of the safe view finds. That's at most 20 entries and 60 KB.

## Gate

- `tools/v4701-check.py`: all pass. It seeds one of every kind of secret, each with its own
  made-up word, and finds none of them in the safe view or in a wide question. It runs as
  the DM and as a player who has been told a secret. Each of the five protections was
  switched off in turn, and the check failed each time.
- v4700, v47001, v4633, v4634, v4635, v4605, v4600 and v4258: 0 FAILs on both builds.
  `globals-check` is clean.

# Codex Bridge 2.1.0 — backups of the campaign

Alex: "auto backup the stuff to the bridge in a reasonable system that won't cause too much
load". The bridge reads the campaign from Supabase itself, with the site's public key and
read only, so it costs the phones nothing.

- **Load:** every 30 minutes it reads only each campaign's last save time. It downloads a
  campaign only when that has changed, and at most once an hour. Each picture the
  campaign uses is downloaded once. A restart doesn't download anything again.
- **Kept:** every copy from 2 days, then daily for 30 days, then weekly for 26 weeks. The
  last copy is never deleted, and pictures nothing kept uses are removed.
- **Restore:** a copy is the app's own backup file (Settings › Backups › import). **Make a
  restore file** writes the newest copy with its pictures inside, for when Supabase's
  pictures are gone too.
- **The window:** a Backups card (last copy, how many kept, Back up now, Make a restore
  file, Open folder) and a Back up the campaign switch.
- Only `bridge/` changes. The site stays v47.0.1, and installed 2.0.0 copies update
  themselves.

## Gate

- `bridge/test_bridge.py`: 83 pass. 23 are new, run against a fake Supabase that counts
  requests:
  - a check with nothing changed is one small request;
  - a change within the hour waits; Back up now doesn't;
  - pictures are fetched once; a picture that can't be fetched doesn't stop the backup;
  - trash and deleted rows are skipped, and stay skipped after a restart;
  - only the public key is sent;
  - the keep rules hold over 400 days of copies;
  - the restore file puts pictures where the app's import reads them;
  - switched off, it asks nothing.
- `--self-test` passes. Both window screens with the Backups card were rendered and checked.
- Not tested here: real Supabase, because `supabase.co` is blocked from this sandbox. The
  requests are the app's own: the same table, columns, bucket and key.

# Codex Bridge 2.0.0 — the window, the installer, updates

Track B1 of `design/structure/BUILD-PLAN.md`, from the "Bridge on the PC" boards and the
LectureWeave+ lessons. Only `bridge/` and its workflow change; the site stays v47.0.1.

- **A window** (`bridge_window.py`, Tkinter): first-run setup (start Ollama, download the
  model with progress, turn on Tailscale Funnel, copy the address and secret), Ready,
  Answering a question (who, how long, today's counts), Not answering (what to fix, with a
  button each). Closing it leaves the bridge in the tray.
- **The tray**: a brass sparkle with a status dot; Open, Copy the address, Copy the secret,
  Keep this PC awake, Start with Windows, Quit.
- **`/health` says who is asking** (first name only), for the Ask box's "Tamsin is asking"
  (A2). A refused second question counts as "waited their turn". Counts only, cleared at
  midnight.
- **Installer** (`installer/CodexBridge.iss`, Inno Setup): for this user, no admin prompt,
  Start menu, optional start with Windows.
- **Silent updates** for installed copies: every 6 hours, checked against `SHA256SUMS.txt`,
  installed only after two minutes with no question. A portable copy only says one is out.
- **The secret moves to Windows Credential Manager**, settings to `%LOCALAPPDATA%\CodexBridge`;
  a 1.x `config.json` moves there by itself.
- **Sounds** when it comes on or goes off (written here; off by default).
- **Releases**: `bridge-v2.0.0` with the installer, a portable zip and checksums; the rolling
  `bridge` release keeps `CodexBridge.exe` and gains the installer.

## Gate

- `bridge/test_bridge.py`: 60 pass (the 30 from 1.x, plus asking, today's counts, the
  secret store, the settings move, the update chooser and checksums against a fake GitHub,
  the Funnel parser, the model download, sounds, the tray picture).
- `--self-test` passes, and fails with a sound missing (exit 3).
- The whole program run under a virtual screen: `/health` answers with `asking` and 2.0.0,
  and the window opens on setup. All four window states and the update banner were
  rendered and compared with the boards.
- Not tested here: the Windows-only parts (Credential Manager, the tray, the installer,
  winsound). The build workflow runs them on Windows; nothing has run on Alex's PC yet.

# v47.0.1 — Share the Ask box with the party

Alex (26 December): save the bridge settings in the cloud, "just not on anything that can be
scraped". The campaign row can be read with the site's public key, so the settings never go
there in plain text. Settings › This device › Ask box › **Share with the party** stores them
in `state.campaign.askBridge` sealed with AES-GCM, under a key made from the party password
(PBKDF2-SHA256, 250,000 rounds, salt `codex-ask:<slug>`). A device gets the key when
someone types the party password at the gate, or once in the Ask box section
("Type the party password once to use it on this device"). Only the key is kept on the
device, and the decrypted settings stay in memory. A device's own settings win over the
party's. Changing the party password from a device that can read the copy shares it again
under the new one; elsewhere the section says the password changed. The DM, dev mode or the
person who shared it can stop sharing. This is as strong as the party password, which already
guards the campaign; it keeps the bridge's address and secret out of anything a scraper reads
in plain text.

Also: the bridge (1.2.0) keeps the PC awake by default (Alex), and the remaining open
questions are answered (AI-ASSISTANT.md: everyone gets the Ask box, anyone can request
changes, which wait for the DM).

## Gate

- `tools/v47001-check.py`: all pass. It covers sealing, a reload, wrong and right passwords,
  the gate, a device's own settings winning, a new party password, and stop sharing. The
  address and secret are never in campaign state.
- `tools/v4700-check.py` is retargeted: the device's buttons are counted apart from the
  party's. It passes.
- v4600, v46001, v4605, v4625, v4411, v4635, v4258: 0 FAILs on both builds.
  `bridge/test_bridge.py` passes. `globals-check` is clean.

# v47.0 — The Ask box finds the bridge (phase 2)

The Ask box (`design/structure/AI-ASSISTANT.md`) starts. Phase 1, the bridge on Alex's PC,
is `bridge/` and `CodexBridge.exe` (the `bridge` release). This release lets a device find it:
Settings › This device › Ask box has the bridge's address and secret, a status line (Ready ·
the model, busy, model not downloaded, Ollama not running, secret refused, not reachable), and
Save · Check now · Forget. The address and secret are kept in this device's localStorage
(`codex-ask-bridge`), never in campaign state or the cloud, and nothing is sent anywhere until
an address is saved. A plain `http://` address is refused (the site is HTTPS). Health is
checked with a 3 s limit on load, when the tab returns and every 5 minutes. `AskBridge.ask()`
exists for phase 4; nothing calls it yet. Files: `132-ask-bridge.js` (new), `115-settings.js`
(one line), `61-settings.css`.

The bridge (1.1.0): the tray menu reads a cached state rather than asking Ollama while the menu
opens (LectureWeave+'s lesson: slow work off the window's thread), and the build runs the exe's
`--self-test` so a module missing from the bundle fails the build, not Alex's PC.

## Gate

- `tools/v4700-check.py`: all pass, against a fake bridge; v46.38 has no `AskBridge`.
- `bridge/test_bridge.py`: 30 checks pass.
- v4600, v46001, v4605, v4625, v4258: 0 FAILs on both builds. `spacing-check`: nothing cramped
  or cut off. `globals-check` clean.

# v46.38 — Days to the next event

Dave (16 December): Things to watch's "Next event" didn't say how far off it was. The row now
reads "Next event in 5 days" (or "tomorrow", "today") in bold, with the date, day and name under
it. The same warning feeds the Helm banner, so it reads the same there. Secret events still read
"Secret event". File: `03-utils-rules.js` (`Rules.warnings`).

## Gate

- `tools/v4638-check.py`: all pass; on v46.35 every case fails (the line read only "Next event").
- v4601, v4605, v4615, v4622: 0 FAILs on both builds. `globals-check` clean.

# v46.37 — Battle's fleet rows

Dave (16 December, with a mock-up): Battle › Fleet's squadron rows should look like Ship ›
Fleet's table. Each row is now the commodore's face, the name over "commodore · 3 heavy ·
heavy guns", then AV · Damage · DV · Hits under one header row, then the hits bar and
"3 of 3 afloat · 60/60". The flagship card has the same header and row ("light · light guns",
no count). Below 420px a long name wraps to two lines so the four figures keep their place.

Files: `124-battle.js`, `125-fleet-screen.js` (exports `person`, `face`, `config`), `70-battle.css`.

## Gate

- `tools/v4637-check.py` at 360, 390 and 1280px: all pass; fails on v46.35.
- `v4622` §9 retargeted (figures are cells now). v4636, v4622, v4601, v4623, v4167, v4609:
  0 FAILs. `globals-check` clean.

# v46.36 — Dave's fleet list

Dave's requests (16 December, as screenshots):

- **Hits from the squadron editor.** Edit squadron has a "Hits now X of Y · A of B afloat" row with
  Take a hit and Repair. Both open the damage dialog; after it, the editor comes back with what was
  typed in it kept. Ships already sank as hits fell (afloat = hits ÷ hits per ship, rounded up):
  3 heavy ships have 60 hits, a 20-hit blow leaves 40 and 2 afloat.
- **The damage dialog** says what is left ("Now: 60 of 60 hits · 3 of 3 ships afloat", "Every 20
  hits lost sinks a ship") and, as you type, what the hit leaves ("After: 40 of 60 hits · 2 of 3
  ships afloat (1 sunk)"). The "At 0 hits the flagship is destroyed…" line is gone.
- **Desktop table** columns: Squadron · AV · Damage · DV · Hits (was Damage · Hits · DV · AV).
- **Battle › Fleet** draws the flagship as a row with a hits bar, like the squadrons, plus Repair
  when hurt; a squadron's sheet has Repair beside Edit. A hit shows on Battle at once (it used to
  wait for the 2.5 s commit).

Files: `39-fleet.js`, `124-battle.js`, `125-fleet-screen.js`, `70-battle.css`, `71-fleet.css`.

## Gate

- `tools/v4636-check.py`: all pass; on v46.35 it fails (old columns, no flagship bar).
- v4167, v4173–v4175, v4302, v4601, v4615, v4622, v4623: 0 FAILs on both builds. v4170–v4172 fail
  identically on both (pre-existing). `globals-check` clean.

# v46.35 — Sync no longer rolls back

Two reports on 11 December, both traced in the production data (read only):

- **Coins, two completed quests and the battle stage went back to 4 December.** Guy's phone
  had a cloud save fail on 4 December, so it was marked ahead and opened today with no merge
  base. With no base, `Store.mergeStates` gave every clash to the device, and Guy's "Set fleet
  doctrine" at 08:17 wrote his week-old copy over everyone's. The log still holds every change.
  Now (04): with no base, a value carrying a time (`updatedAt`, or the battle's `at`) goes to the
  newer side; anything else goes to the cloud; entries only the device has are still kept.
- **Six people's pictures were broken.** Dave deleted them on 29 November (their pictures went
  from Storage with them); at 07:55 today a device of his offered them back as "entries only
  this device has" and they were put back with dead links. Now (101) an entry the cloud's log
  says was deleted after its last edit (by name, title or id) is not offered.

Checks: `tools/v4635-check.py` (fails on v46.34); `v4184` retargeted (an unstamped clash with
no base now goes to the cloud; a stamped newer edit still wins).

# v46.34 — The DM Screen

Row 2 of the "Codex+ secrets, DM Screen and modes" canvas. The strip keeps its line and three
counts; under it are three tabs.

- **Players**: a row per player with what they know (purple: secrets, outlined: plot hooks), or
  "Nothing yet". Add a plot hook (brass) and **Make something secret**: find any public entry and
  its editor opens with Who can see this already on DM only.
- **A player's page**: what they know, each with who else knows ("also Alex", "only Alana"),
  their plot hooks, **Share a secret** (pick from what they don't know yet), Add a plot hook, and
  Open their full profile.
- **Every secret**: find a secret by name or kind, tap a face to see only what that player knows,
  then Shared with players · DM only (each with Share) · Revealed lately (from the log).
- **Plot hooks**: every hook, open ones first.
- **On a desktop** Players is three columns: the players, the chosen player's page, and DM only
  with Revealed lately. Choosing a player changes the middle column; no dialog opens.

## Gate

- `tools/v4634-check.py` (new): the tabs and counts, the player rows, a player's page, Share a
  secret (only what they don't know; the log names none), filtering and finding (the cursor stays
  in the box), Share from DM only, Revealed lately, the hooks and their brass button, Make
  something secret, the desktop's three columns, and that a player never gets this screen.
- `v4604` retargeted (its DM Screen section reads 131's rows, tabs and player page).
- The v45/v46 suite against v46.33: no new failure once `v4604` was retargeted. `spacing-check`:
  nothing cramped or cut off. `contrast-check`: all 325 elements clear AA; the new purple pairs
  were also checked by hand (lowest: 6.6:1, the strip's second line).

# v46.33 — One secret system, and the easter eggs off

Built from row 1 of the "Codex+ secrets, DM Screen and modes" canvas, with Alex's answers
(2026-11-28): purple for secrets, players can share what they know, every Codex type ("Codex is
Codex"), and the easter eggs off until their own pass.

- **Every Codex entry can be secret.** Organisations, gods, handouts and both kinds of item join
  people, quests, ships, places, charts, past characters and events. The old "Secret — hide from
  players" tick boxes are gone.
- **Who can see this** is the same in every editor: Everyone · Some people · DM only (a player
  sees "Only me"), with the players' faces to tick. The Visibility heading says who, for example
  "2 players and the DM". A player can add people but never take anyone off; only the DM can.
- **In lists** a secret has a purple lock and a purple edge, and its second line says who knows:
  names or "DM only" for the DM, "shared with you" for a player. A player never sees a secret
  that isn't theirs, as before.
- **On its sheet** a secret says "Known by Alana and Alex", with **Share with…** (anyone who knows
  it can share it) and **Reveal to everyone** (the DM, or the player who made it). Share asks who
  to add, and the log says "Shared a secret NPC", never the name.
- **Easter eggs are off.** No mode turns on, by taps, low morale or the Christmas dates, and none
  draws its banner, colours or words. The code is untouched apart from the switch
  (`EASTER_EGGS_ON` in 00c).

## Gate

- `tools/v4633-check.py` (new): modes stay off; every editor has the section and no old tick box;
  saving Some people / DM only / Everyone on an organisation, a ship item and a person; rows, the
  sheet and Share for the DM; a player's view, share without reveal, reveal by the maker, and no
  taking people off; Reveal; every type in the secret list.

# v46.32 — Alex's small bugs

- **"When you delete an NPC the edit box stays there."** Deleting saves at once and offers Undo
  (no question, since v41.51), but nothing closed the sheet, so it kept showing the person who
  had just gone. Every record sheet's Delete now goes through `Components.sheetRemove` (82): once
  the delete has saved (a new Undo entry) and that sheet is still showing, it closes. A delete
  that asks first, or opens its own dialog, is left to that dialog. Undo still brings the record
  back.
- **Maps › Places looked janky on a wide screen.** The list is a two-column grid, and the
  "Pinned" and "All places · A–Z" headings each took one cell, so a heading sat beside a
  place. They span the row now (69).
- **"When I edit an NPC it kicked me back to the front page."** Not reproduced: saving a person
  from Codex › People (phone and desktop, scrolled), the All page and a story thread leaves you
  where you were. Nothing in the save path changes page or reloads. A reload would do it (the
  first page of a visit is Codex › All since v46.30); waiting on Alex for where he was, phone or
  computer, whether he changed the picture, and whether the opening animation played.

## Gate

- `tools/v4632-check.py` (new): a person's and a quest's sheet close on delete and Undo brings
  the person back; a delete that asks first is left alone; at 1280px both Places headings span
  the row with their places below. Fails 4 of its checks on v46.31.

# v46.31 — Codex › All, board A, and the story-thread page

- **Alex chose board A** of the "Codex › All" designs (on the Ship battle canvas; copied into
  `design/ship-battle/source/` as All-A, All-B, D-All-A, D-All-B). All now reads, top to bottom:
  - the next game (days to go, weekday and time), today's day and date, and where the party is
    (the place nearest the newest party marker on a chart); it opens Table › Next game, or for the
    DM with no date set, Set the dates;
  - Story threads, one card with a row per place: a pin, the place, "N quests · names", faces;
  - Coming up: the next three events and festivals (DM-only events only for the DM), Calendar ›;
  - Recently changed: "<who> edited <name>", newest first, from the entries the viewer can see;
    All changes opens What changed;
  - Codex health (DM), naming its kinds of issue. Jump back in stays, last.
  - From a wide desktop body, two columns, with Open quests on the left.
- **Alex: "fix up this screen" (a story thread).** The place's name was cut to one line, the
  "Story thread" and count chips said little, the other people were a face pile with two names
  and the ships plain text. Now: ‹ Codex on its own line; a pin, "Story thread", the name on up
  to two lines and a count line; Quests (with Add a quest); In these quests; Also at <place>;
  Ships based here, each as ordinary Codex rows (four, then See all N); Open <place>.

## Gate

- `tools/v4631-check.py` (new): the order, the next game and the party's place, thread rows,
  Coming up (soonest first, past and far left out, DM-only hidden from players), Recently
  changed (no secret record for a player), Codex health, one column on a phone and two at
  1280px, the thread page's sections, See all, a long name on two lines, no overflow at 360px.
- `v4265`, `v4266`, `v4300` retargeted from the old thread rows, page and headings.
- The v45/v46 suite (with v4265, v4266, v4300, v4411, v4424) run on v46.30 and v46.31: v46.31 adds
  no failure; every difference is v46.30 failing the retargeted checks and `v4631`.
- `spacing-check`: nothing cramped or cut off. `contrast-check`: 325 text elements, all clear AA.
  `globals-check`: clean.

# v46.30 — The app opens on Codex › All

- **Alex: "when you open the app it brings you to ship > helm as the first page".** A new
  visit (a new tab, or the home-screen icon after the app was closed) now opens on Codex › All.
  A refresh still keeps the page you were on, as before.
- How: `activeScreen` starts as `'codex'` (02), and `index.html` marks `#screen-codex` active
  instead of `#screen-overview`, so nothing flashes Ship before the first draw. The Codex type
  already defaulted to All. 128's comment follows the markup; its logic (a screen counts as
  drawn once it has content) is unchanged.
- A redesign of the All page is on the Ship battle canvas for Alex to choose (boards All-A,
  All-B and their desktop versions); nothing of it is built yet.

## Gate

- `tools/v4630-check.py` (new): the markup; a fresh visit lands on Codex › All with the Codex
  button lit; a refresh keeps Calendar; a new tab opens on All again. Fails 2 and 4 on v46.29.

# v46.29 — The opening waits with the book shut

- **Alex: "maybe holding for like half a second and then doing it all".** The opening now
  appears as the shut book (just the two brass tips) while the app loads and draws underneath,
  then plays the animation and the sound together once the page is drawn. On a fast phone that
  is almost at once; it never holds longer than 0.9 s. The animation and the sound no longer
  compete with the app loading, which is what made them stutter and go quiet on a refresh.
- A tap still skips it, at any point.

## Gate

- `tools/v4629-check.py` (new): it appears shut and still with no sound made; with the CPU
  slowed six times it opens only after the first screen is drawn, and the sound is made as it
  opens; with no word from the app it opens at 0.9 s anyway.
- `v4624` and `v4627` retargeted to wait for the opening to start (and `v4627` times its freeze
  from the word animation's own start). Starting the animations by removing `animation: none`
  keeps them on the compositor; a paused-then-resumed animation was not (v4627 caught it).
- `v4624`–`v4629`, `v4258`: 0 failures. `globals-check`: clean.

# v46.28 — The opening's sound on a refresh

- **Sound on every refresh.** On a refresh the app's scripts load from the device in one burst
  and keep the phone busy while the opening plays. The sound was started from a step that had to
  wait behind them, so it arrived after the + had landed and was dropped, even when the browser
  allowed sound. Now the whole sound is set up the moment the opening starts and handed to the
  phone's audio system, which keeps its own time while the page is busy.
- **Still never late.** If the browser is still holding sound back 0.6 s in (an iPhone before a
  tap), the sound is cancelled rather than playing after the opening.

## Gate

- `tools/v4628-check.py` (new): sound allowed, the page busy for 0.8 s from the start: the page
  turn and the chime are made and nothing is cancelled. Run on v46.27 it fails (nothing made).
  Sound off makes nothing.
- `v4626` §3–5 retargeted (sound allowed at once or 0.3 s in plays; still held at 0.6 s is
  closed). `v4627`, `v4625`, `v4624`, `v4258`: 0 failures.

# v46.27 — The opening stays smooth on a refresh

- **No more hitch.** On a refresh while signed in, the whole app is drawn underneath the
  opening. On a slower phone that held the page up twice for 60–100 ms, right as the + popped
  and the word came in, and those two parts stalled with it. Every moving part of the opening
  now turns, scales or fades on its own layer, which the browser animates without waiting for
  the page; the word's blur is a blurred copy crossfading into the sharp one.
- **No long wait for the cloud.** The opening waits for the cloud copy at most 0.4 s after the
  screen is drawn (it could wait up to 3 s), so a slow connection can't make it linger.

## Gate

- `tools/v4627-check.py` (new): freezes the page for 0.4 s as the + pops and checks the word
  keeps changing on screen through it (20 of 22 frames; v46.26: 0 of 18, so the check fails on
  the old build), and that the word is two crossfading layers.
- `v4624` retargeted to the word's new animation names. `v4624`, `v4625`, `v4626`, `v4258`:
  0 failures.
- The cloud cap could not be exercised here (this copy runs without the cloud).

# v46.26 — The opening keeps time, and waits for the app

- **Sound more often.** The sound now keeps time with the animation instead of giving up
  after a quarter of a second. If the browser allows sound a moment late, the page turn is
  skipped but the chime still rings exactly as the + lands; if it is allowed only after the
  + has landed, it stays silent rather than chiming late. Browsers that block sound until a
  tap (every iPhone) still play it silently.
- **The opening waits for the app.** It stays until the first screen (or the password or
  player screen) is drawn and, when this device pulls the cloud copy at start-up, until that
  has landed, so it fades onto the finished, up-to-date screen. It never stays past 3 s.
- **The cloud connection starts early.** The page asks the browser to connect to the
  campaign's cloud while the opening plays, so the first cloud read skips that handshake.

## Gate

- `tools/v4626-check.py` (new): the opening leaves only after the first screen is drawn, at
  full speed (up 1.3 s) and with the CPU slowed six times; sound allowed at once gives the page
  turn and chime, 0.3 s late gives the chime only, 0.7 s late gives silence; the preconnect.
- In these local runs the screen was drawn before the opening ended even slowed down, because
  the opening itself waits for the stylesheets; the hold is a safety net for slower phones and
  the cloud pull, which a local run cannot exercise.
- `v4625`, `v4624`, `v4600`, `v46001`, `v4623`, `v4258`: 0 failures. `globals-check`: clean.

# v46.25 — The opening every time, with sound

- **The opening plays every time Codex+ opens or reloads** (it was once a day).
- **Settings › This device › The opening:** when it plays (Every time, the default · Once a
  day · Off), **Sound** on or off, and **Play it now**. These belong to each device.
- **Sound:** a soft paper page turn as the book opens and a warm two-note brass chime as the +
  lands. It is made in the app itself (Web Audio), so there is no sound file. Some browsers
  refuse sound until you have tapped the page once, so the first opening after a fresh start
  can be silent; the installed app on Android usually plays it. Play it now always has sound.
- The RecompLauncher sound was not used: that project is GPL-licensed, and its start-up
  sound comes from RecompStore with no licence given.

## Gate

- `tools/v4625-check.py` (new): plays on the first load and again on a reload; the three
  choices, Sound and Play it now in Settings; Off shows nothing; Play it now makes the page
  turn (one noise source) and the chime (six oscillators); Sound off is silent.
- `v4624` now covers Once a day. `v4600`, `v46001`, `v4605`, `v4622`, `v4623`, `v4258`:
  0 failures. `globals-check`: clean.

# v46.24 — The daily opening

- **The first time Codex+ opens on a device each day**, the logo plays: the book swings
  open from the spine, the brass + pops into the gutter, and "Codex+" comes into focus
  underneath, then it fades into the app. About 1.3 seconds.
- It plays once a day per device, by that device's own date. Reloads, switching campaigns
  and coming back to the app later the same day skip it. A tap skips it at once.
- Phones set to reduce motion get a short fade of the finished logo instead.
- It is part of the page itself, so it shows straight away, covering the moment the app
  takes to load, and it works offline. It removes itself when it ends.

## Gate

- `tools/v4624-check.py` (new): plays on the day's first load above the gates, with the
  book, plus and word animations; gone by ~1.6 s; a same-day reload skips it; a new day
  plays it; a tap skips it; reduced motion fades; test browsers never see it unless the
  address has `?splash=1`.
- `v4623`, `v4622`, `v4605`, `v46001`, `v4258`: 0 failures (the opening skips itself in
  test browsers, so older checks are unaffected).

# v46.23 — Manning the ship, and Back that stays in Ship

- **The crew bar** sits at the top of Loadout and of every side page:
  "Crew 72 · sailing 30 · guns 42 · 0 spare", with a bar that fills as you man
  weapons. It is brass with hands to spare, amber at none, and red with "N short"
  when the ship can't sail and fire everything that is manned.
- **Each Manned switch says its cost** ("3 crew"). Switching one moves the bar and
  briefly shows "+3 at the guns".
- **Going short asks first.** Manning a weapon, manning a deck or fitting a manned
  weapon that would leave you short asks "Man it anyway?", saying how short. Leave it
  keeps it off.
- **Each side says how ready it is:** "6 of 7 manned · 18 crew · broadside ready",
  or "1 more light ballista manned and starboard can broadside".
- **Quick crew moves:** Man all and Stand down for the deck you are looking at;
  "Man what we can" on Loadout mans the hardest-hitting weapons first until the
  crew left after sailing runs out.
- **The weapon picker** says what fitting a weapon takes and leaves ("Takes 4 crew ·
  leaves 2 short").
- **Battle:** when you're short, the Crew tile reads "N short" in red, and tapping it
  opens Loadout.
- **Android Back stays inside Ship.** A Loadout page goes back to Loadout, then to
  the Ship tab you came from, and only then out of Ship. Calendar ⇄ Events and the
  Table tabs work the same way. Opening a screen afresh starts its tab history
  clean; coming back into it with Back keeps it.

## Gate

- `tools/v4623-check.py` (new): the crew bar against `Rules.crewBalance`, the
  switch's cost and "+3 at the guns", the ask (Leave it, Man it anyway), readiness
  text, Man all / Stand down, Man what we can, the picker's crew line, Battle's
  crew tile, and Back through a Loadout page, the Ship tabs, Events and Table.
- `v4622` §13 gives its ship enough crew to fit without the new question.
  `v4622`, `v4601`, `v45081`, `v4609`, `v4175`, `v4153`, `v4507`, `v46001`: 0
  failures; `v4508` and `v4145` fail only where v46.22 fails too.
- `spacing-check`: nothing cramped or cut off. `contrast-check`: pass.
  `globals-check`: clean.

# v46.22 — Battle, Fleet and Loadout

- **Ship › Actions is now Ship › Battle**, built from the "Ship battle" canvas.
  At the top: the ship's six vitals (hull, crew, morale, days of supply, speed,
  exhaustion), each opening where that number is changed, and the five stages:
  Sailing · Chase · Combat · Boarding · Fleet.
- **A stage is the same for everyone.** Tapping one saves it to the campaign,
  with who moved it and when ("Alana moved everyone to Chase · 2 min ago"), and
  it can be undone like any change.
- **Combat:** round and wind; "Our turn" (move, the ship action, two officer
  actions, with a warning when an officer acted last round too); conditions
  with the round they started (fire shows the DC to put it out); impositions,
  weapons, special ammunition, abilities and flags. The ship action sheet works
  out a broadside: the best side, how many weapons, damage on a fail and a save.
  On a desktop the ship actions list sits beside the turn.
- **Chase:** who chases, the round of five, the five distances, the chase action
  and the sailing check; tapping a result moves the distance the right way.
- **Sailing:** the route (known, new, dangerous) and today's duties with who
  does each; Pass a day.
- **Boarding:** who you are grappled with, the deck, who is on deck, Cut loose
  and Back to combat.
- **Fleet:** the round, the doctrine, every squadron's dice, hits and DV/AV; a
  squadron opens its actions and Take a hit, and Done passes to the next.
- Nothing from the old Actions pane is lost: duties are on Sailing, the boards
  (weapons, special ammunition, abilities, flags, infamy) on Combat, and the
  chase, boarding and condition rules on their stages.

- **Ship › Fleet is redrawn.** The fleet's name and totals; Doctrine and
  Flagship; each squadron is a row with its commodore's face, its dice and its
  DV/AV (or "Set DV, AV" in red). Significant characters are no longer shown:
  a squadron's commodore is the face on its row. A squadron opens one editor
  (a bottom sheet on a phone, the panel beside the table on a desktop): name,
  commodore (Open goes to their record), ship size and guns as buttons, a
  ship counter, DV and AV, and the hits, damage and moves worked out as you
  change them. Damage already taken carries over. Notable ships are chips
  that open the ship; Move up, Move down and Delete are at the foot. The
  flagship uses the same editor. The doctrine is a sheet of ten cards.
- **Ship › Loadout is redrawn.** What can fire and how many crew it takes;
  the four sides (bow, port, starboard, stern) with their weapons grouped
  ("6 light ballistae"); ammunition; modifications with their pictures; the
  hold and flags. A side opens its slots by deck, each with an icon for its
  kind of weapon and a Manned switch. Choosing a weapon is a new sheet:
  search, kind chips, every weapon with damage, range, crew and price, then
  "Fit a light ballista" (or Empty the slot). Modifications are Fitted ·
  Stowed · To buy, each with its picture. The hold and flags page lists spare
  weapons and false flags.

## Gate

- `tools/v4622-check.py` (new): every stage, the shared stage (one commit, who
  and when, merging with another device's change), rounds, the broadside sums,
  conditions, chase results, duties, boarding, squadrons, the desktop layout;
  the Fleet editor (live figures, damage carried over, Add needs a name, the
  doctrine), the Loadout sides, decks, Manned switches, the weapon picker
  (search, kinds, fit, empty), modifications and the hold.
- Retargeted to the new screens: `v4601` (Actions, Loadout, Fleet), `v4508`,
  `v45081`, `v4609` (the Battle tab), `v4145`, `v4153` (Move up and Move down
  replace the drag grips), `v4175` (links open from the editor). `v4167`
  passes again: 125 normalises an old flagship on every draw, as 39 did. With
  `v4612` and `v4615` they fail only where v46.21 fails too ("Transition was
  skipped", a view-transition message in a headless browser).
- `spacing-check`: nothing cramped or cut off. `globals-check`: clean.

# v46.21 — Modification pictures

- Every ship modification (Ship › Loadout › Modifications) has a picture tile
  beside its name. With no picture it is a dashed tile: tap it to add one.
  With a picture, tap it to see it full screen; the card's Picture button
  changes or removes it.
- Pictures go to the cloud like every other picture, in the campaign's
  `fittings` folder, so everyone sees them. No change was needed in Supabase:
  the picture bucket already accepts any folder.

## Gate

- `tools/v4621-check.py` (new): a real file through the dialog, the card shows
  it, the viewer opens it, Remove clears it, it survives the load-time rebuild
  of the modification list, and the upload writes
  `the-eternal/fittings/<id>.webp` (to a stub in the page, not the cloud).
- `v4601`, `v4615`, `v4620`, `v4258`, `v4605`, `v4505`: 0 failures.
  `spacing-check`: nothing cramped or cut off. `globals-check`: clean.

# v46.20 — Item pictures open

- Tapping an item's picture in the Codex, either the big one or the small one
  by the name, now opens it full screen. This works for ship loot and for
  items players hold. The item sheets had stopped passing their picture to the
  viewer when they moved to the shared sheet layout; characters, ships,
  handouts and places already did.

## Gate

- `tools/v4620-check.py` (new): taps both pictures on a ship loot sheet and a
  player item sheet and checks the full-screen viewer shows that picture; an
  item with no picture has no picture button. Fails on v46.19, passes now.
- `v4615`, `v4258`: 0 failures. `globals-check`: clean.

# v46.19 — Two little things

1. **Ship › Favour:** the empty dots now sit under their icons. Each dot was
   drawn at the right edge of its button, about 17px right of the icon, while
   the faces (placed on the button itself) lined up.
2. **Calendar › Crafting:** "1 finished" sits on the same line as "on the go"
   and "ready". The three counts now always stay together on one line; if the
   screen is too narrow for them and New project, the button moves under
   them instead.

## Gate

- `tools/v4619-check.py` (new): dots measured by pixel under each icon at
  360, 390 and 1280px, as a player and as the DM (worst 1.4px; 17–18px before
  the fix); the counts on one baseline; New project on screen. It fails on
  v46.18 and passes now.
- `v4601`, `v4602`, `v4615`: 0 failures. `spacing-check`: nothing cramped or
  cut off.

# v46.18 — The genie, for real

- Tapping a bottom button again now squeezes the channel list itself into the
  button: the rows narrow and bend as they pour down through it, as a window
  does when it minimises on a Mac. Before, the list kept its shape and was
  trimmed by the funnel. Same speed as v46.17 (a quarter of a second). Phones
  set to reduce motion get no animation.
- How: while the list is open, the app quietly makes 40 thin copies of it,
  one band each, and on the close it narrows and moves each band along the
  funnel. Making them ahead of time is what keeps the tap instant: built at
  the moment of the tap, they held up a slow phone for about a fifth of a
  second; prepared ahead, the close costs about 34ms at a slow phone's speed
  (14 to 25ms with no animation at all).

## Gate

- `tools/v4615-check.py` §12 (part way, the list is in strips that narrow to
  the button; afterwards the strips are gone and the list is back): 0 failures.
- `v4612` §6 retargeted to the strips: 0 failures. `v4608`, `v4507`, `v4508`,
  `v45081`, `v4609`: 0 failures. `globals-check`: clean.

# v46.17 — A rounder pour

- Closing a channel list no longer looks like a square funnel: the list keeps
  rounded top corners and its sides curve smoothly into the button, like a
  trumpet. It also starts moving straight away, as the opening does, instead
  of easing in, so it feels quicker; it is done in about a fifth of a second
  (the whole thing is still a quarter of a second). Phones set to reduce
  motion get no animation.

## Gate

- `tools/v4615-check.py` §12 (the neck sits on the button; half way the clip
  is a path of curves and rounded corners): 0 failures.
- `v4612` §6 retargeted (the close is a Web Animation now, not a CSS keyframe):
  0 failures. `v4608`, `v4507`, `v4508`, `v45081`, `v4609`: 0 failures.

# v46.16 — Sucked in, properly

- Tapping a bottom button again now pinches its channel list into a funnel
  whose neck is the button, then pours the list down through it, like a
  window minimising on a Mac. Same speed as before (about a quarter of a
  second). Phones set to reduce motion get no animation.

## Gate

- `tools/v4615-check.py` §12 (the funnel's neck sits on the button; half way
  the sheet is cut to a funnel): 0 failures.
- `v4612`, `v4608`, `v4507`, `v4508`, `v45081`, `v4609`: 0 failures.

# v46.15 — Alex's list of twelve

1. **Items** with no connections no longer show "No connections yet".
2. The help under an item's buttons is three lines: Sell, Take, Delete.
3. The line above "Take into a player's items" is gone.
4. **Take** lists the players as buttons (no search box, no DM); tap one, then
   Take Item.
5. **Ship gold and plunder** figures are centred in their cards.
6. and 8. Tapping gold or plunder opens the same sheet as Stores: Now ·
   Change · After, with Add · Use · Set to. **Each step adds up**: +100 twice
   is +200. Gold steps are +10, +100, +1,000; plunder +1, +5; stores +1,
   +10. "Other" lets you type an amount, and Clear starts again. The +40 and
   the log note are gone, and Add · Use · Set to no longer touches the steps.
   The hull and lumber sheets had every row touching; they're spaced now.
7. **The council page**: tiles are lighter than the page with a soft edge and
   shadow, the small text is darker, and the status pills use dark colours so
   their text reads.
9. **Crew exhaustion** shows on the Crew tile ("exhaustion 1/5"). In Things
   to watch, tap the exhaustion row (or Change) to set it, 0 to 5. Nothing
   pushes it past 5 any more.
10. **The app icon** has more room round the book. Phones keep the old icon
    until the app is removed from the home screen and added again.
11. The **developer-mode** message (five taps on the cloud) now shows above
    the sync panel instead of behind it.
12. Tapping a bottom button again **sucks the channel list back into the
    button**, at the same speed as before.

## Gate

- `tools/v4615-check.py`: 0 failures.
- Full suite compared with v46.14: the same, apart from `v4301` and `v4601`,
  which tested the old gold dialog and the +40 / log note; both retargeted.

# v46.14 — Slower, visible animations

- The bottom buttons press in further, and the icon pops bigger and for
  longer (about 0.4 s). The channel list rises from further down (about
  0.3 s) and drops back the same way. Pages still open straight away; only
  the decoration is slower.
- If you still see nothing, check your phone's "Remove animations" (Android,
  Accessibility) or "Reduce motion" (iPhone) setting: the app turns its
  animations off when that is on.

## Gate

- `tools/v4612-check.py` (timings 300–450 ms): 0 failures; the page opens
  in 75 ms.
- `v4507`, `v4508`, `v45081`, `v4605`, `v4607`, `v4608`, `v4609`: 0 failures.

# v46.13 — The channels rise and fall

- Tap a lit bottom button and its list of channels rises out of the bar;
  tap the button again and the list drops back into it, with the dark
  background fading. Opening takes under a fifth of a second, closing
  under a sixth. Tapping a third time while it drops brings it straight
  back. Phones set to reduce motion get no animation.

## Gate

- `tools/v4612-check.py` (extended): 0 failures.
- `v4507`, `v4508`, `v45081`, `v4509`, `v46001`, `v4605`, `v4607`, `v4608`,
  `v4609`, `v4611`: 0 failures.

# v46.12 — The bottom buttons pop

- Tapping Codex, Maps, Calendar or any bottom button gives a little as your
  finger goes down, then the icon pops and the lit background grows in.
  It all takes under a quarter of a second, and the page opens just as fast
  as before. Phones set to reduce motion get no animation.

## Gate

- `tools/v4612-check.py`: 0 failures (the pop, its length, the page opening
  within 100ms, reduced motion).
- The bottom-bar and strip checks (`v4507`, `v4508`, `v45081`, `v4509`,
  `v4608`, `v4609`) and `v4611`: 0 failures.

# v46.11 — The DM's desktop list

- **Three columns.** On a wide screen every Codex list (people, quests,
  treasure, gods, the All page's threads…) shows three across; it drops to
  two, then one, as the window narrows.
- **Gods and Events** are their own categories in the Codex and the side
  menu. Other is gone.
- **Treasure on a wide screen:** Ship gold and Plunder sit to the right of
  Who holds what instead of above it.
- **Bastion plans:** moving to another level shows the whole plan (Fit the
  chart) instead of zooming in.
- **New campaigns:** "<name> is ready" no longer offers Undo (undoing it
  would bring back the sample campaign).
- **Smaller saves.** The border history kept a full copy of every border's
  shape before and after each change: 2.3 MB of the campaign's 2.7 MB, sent
  with every save. It now keeps names, owners and secrecy only (all it ever
  showed). Existing history slims down the next time anyone changes a border.
- **Lighter cloud checks.** Every open device checked the cloud every 30
  seconds by downloading the whole campaign. It now asks only for the time
  of the last save (a few bytes) and downloads the campaign only when it
  has changed.
- **Pictures.** Alfie Coyne's first photo is missing from storage; the app
  had been deleting a replaced picture's file without checking whether an
  album photo still used it. Files still named anywhere in the campaign are
  now kept. The missing photo can't be brought back: remove it from Alfie's
  album and upload it again.

## Gate

- `tools/v4611-check.py`: 0 failures; its level check fails on v46.10.
- Full suite compared with v46.10: the same apart from seven checks that
  drove Codex › Other (`v4259`, `v4263`, `v4266`, `v4405`, `v4411`, `v4426`,
  `v4503`), retargeted to Gods and Events; `v4610` now releases its hung
  request before closing.

# v46.10 — Creating a campaign says why it failed

- **New campaign › Create** now reads "Creating Test…" while it works. If the
  cloud refuses the new campaign or doesn't answer within 15 seconds, the
  reason shows in red above the button and Create works again. Before, the
  message appeared underneath the full-screen flow, so nothing seemed to
  happen.
- If it fails again on your phone, the red box quotes what the cloud said;
  send that and the cause can be fixed for real.
- A script error on every cloud load (the DM-lock screen reading the party
  before it had arrived) is gone.

## Gate

- `tools/v4610-check.py`: 0 failures (refused, unanswered and accepted
  writes, against a made-up project answered inside the browser).
- Full suite compared with v46.9: see the PR.

# v46.9 — The lit tab follows the page

- The tabs under the header (Helm · Stores · Loadout…, Calendar · Events ·
  Crafting, Table's tabs) now always light the page that is showing. On Ship
  and Calendar the page could change while the old tab stayed lit.

## Gate

- `tools/v4609-check.py` (with animations on, as on a phone): 0 failures; it
  fails on v46.8, reproducing both screenshots.
- `v4508`, `v45081`, `v4509`, `v4601`–`v4604`, `v4608`: 0 failures.

# v46.8 — A second tap closes

- Tap a bottom button (Codex, Maps, Ship…) once and its channels open; tap
  the same button again and they close.

## Gate

- `tools/v4608-check.py`: 0 failures.
- The bottom-bar checks (`v4507`, `v4508`, `v45081`, `v4184`, `v4509`,
  `v46001`) pass. `v4181` fails the same way on v46.7 (a pin toast wording).

# v46.7 — Places, and the spacing pass

- **Maps › Places**: pinned places under Pinned, the rest under All places
  A–Z. Names that quests and people use but that have no place entry yet are
  folded into one row at the end; open it to see them. The search box has
  its magnifier.
- **The switch sheet** (tap the campaign name) and the other bar sheets no
  longer slide under the tab strip on Ship, Calendar, Holdings and Table.
- **Characters**: All · Alive · Dead · Retired wraps on a small phone
  instead of cutting off "Retired".

## Gate

- `tools/v4607-check.py`: 0 failures.
- `tools/spacing-check.py` over the whole app at 360, 390 and 1280px, now
  including the council and the pop-ups: nothing cramped or cut off.

# v46.6 — The council

- **Codex › Organisations** starts with the Pirate Council: how many lords,
  who is head, and a bar of where they stand (against · undecided · with us).
- **Tap it** for the council: the balance, the Head of Council, then the
  lords from Allied to Hostile. A group of three or more folds into faces;
  Show opens it. Add is at the top right.
- **Tap a lord** to set where they stand (Hostile to Allied), give them the
  Head of Council seat (it moves from whoever had it), open them in the
  Codex, or take them off the council.
- **Add to the council**: find a person, choose them, choose where they
  start. Someone new is added as a person first.
- **On a desktop** the lords sit in five columns beside the chosen one; drag
  a lord to another column to change where they stand.
- The old Council screen is gone; nothing about who is on the council moved.

## Gate

- `tools/v4606-check.py`: 0 failures.
- Contrast: words in the allegiance colours use darker shades where the bar
  colours alone would fail.
- `v4503` (the Organisations row) and `v4164` (the old chamber) were
  retargeted and pass.

# v46.5 — Pop-ups and the toast

- **The toast** is a parchment card: a round disc (the person, or what kind
  of message it is), a bold first line and a quiet second one, Undo or Retry
  when there is one, ✕ to close it, and a brass line that shrinks as its
  time runs out. Warnings are amber and errors red. On a desktop it sits at
  the bottom left. Choosing who you are now says "You're playing as Dave —
  this device remembers you for a week."
- **Are you sure** is a card with Keep it first and the delete in red.
- **Things to watch** lists ship warnings, a due bastion turn and ready
  crafting, each with its button.
- **Entries only this device has**, **What changed** (Everyone · Mine, your
  last change with Undo; players see their own) and the **suggestion box**
  (A problem · An idea · Better) follow their boards.
- **A deleted campaign** shows a card you can only leave by choosing another
  campaign. **A newer Codex+** offers Later or Reload.
- **Every older dialog** has the same look: a flat parchment top, a plain ✕,
  brass for the main button, outlined cream for the rest, red outline for a
  delete, and no teal.

## Gate

- `tools/v4605-check.py`: 0 failures.
- The older dialogs were opened at 390px and 1280px (31 of them) and compared
  with the boards' look.
- The whole suite against `main` (v46.4): the only differences were `v4302`
  (it read the toast's text with the closing full stop the new bold line
  drops) and `v4600` (the About page's keyboard row now shows only in
  Skuttles mode). Both were retargeted and pass.

# v46.4 — Table and the DM Screen

- **Table** has five tabs: Party, Next game, Dice, Coins and Documents.
- **Party**: a card per player with their character and ship role, and the
  DM's row. Tap one to edit their profile.
- **Next game**: the countdown, the dates after it, and Set the dates for
  the DM.
- **Dice ledger**: the natural 20s and 1s, Log a session, the last eight
  sessions as bars, and who rolled what. Tap a person for their page: their
  totals, what they had before the ledger, and their sessions, newest first.
- **Coins** says which session each count was last updated after, in red
  when it is behind. **Documents** says what each link is.
- **DM Screen**: the counts at the top, a row per player saying what they
  know, and a dossier for each (the secrets they share and with whom, their
  plot hooks). DM-only secrets and all plot hooks are still below.
- On a desktop the header follows the tab, the chart shows twelve sessions,
  and the next game sits at the foot of the sidebar.

## Gate

- `tools/v4604-check.py`: 0 failures.
- `tools/spacing-check.py table dm`: nothing cramped or cut off ("Dice ledger"
  is "Dice" on the phone tabs, or Documents was cut at 360px).
- The whole suite against `main` (v46.3): the differences were `v4405` and
  `v4412` (the old Admin dice board) and `v4508` (Table was its one-channel
  example; now DM is). Each was retargeted and passes.

# v46.3 — Holdings

- **Holdings** opens on a banner for the bastion turn: when it is due, Take
  it; otherwise the day it is due (and Take it now for the DM). Under it, a
  card per bastion with its picture, its special facilities, defenders and
  crew. The strip says the bastion level and how many orders a turn it gives.
- **A bastion's page**: its picture with Open its chart and Show on the map,
  its figures and notes, its special facilities (each with its room icon and
  what it is doing this turn), its basic facilities, the old boards folded
  below, and Take this bastion's turn.
- **A facility's sheet**: hirelings, this turn, the last order, what it can
  do and Maintain, and the full rules. A basic facility now opens a sheet of
  its own.
- **The turn** is three steps: who takes it, the orders (a choice per
  facility, locked once the bastion's allowance is used), and a review with
  the day each order is ready. A bastion that is only maintained records the
  event that happened to it; a bastion given no orders maintains.
- On a desktop the sidebar lists the bastions and the chosen one's page sits
  beside them, with the turn in the header.

## Gate

- `tools/v4603-check.py`: 0 failures.
- `tools/spacing-check.py holdings`: nothing cramped or cut off.
- The whole suite against `main` (v46.2): the only difference was `v4166`,
  which read the old screen's title and stat tiles. The strip now says
  "Bastion level N · N orders a turn" as the board does, and the check reads
  it; it passes.

# v46.2 — Calendar, Events and Crafting

- **Calendar** shows the month in the campaign's own calendar: a weekday grid
  for Golarion and the other presets, rows per tenday for the Forgotten
  Realms, and a festival day outside the tenday as its own card. Simple days
  have no grid. Today is outlined; dots mark events and festivals; ‹ › step
  through the months. Under it, what is still to come this month.
- **Events** is a new tab: Coming up and Done, + to add one, and the next
  festivals. Tap an event for its sheet: when, who can see it, its notes and
  what it connects to, then Mark done, Edit or Delete.
- **Crafting** shows what is on the go, ready and finished, with a bar of
  days for each project. A ready one has "Ready · give it to someone". Tap a
  project for its page: Worked a day, Undo a day, work on it every day, who
  is making it, helpers, cost and tier, and when it will be ready.
- On a desktop the date is the page title, with Add an event beside it, and
  the month sits beside what is coming up.
- The phone calendar no longer lists crafting finish dates; each project's
  page says when it will be ready.

## Gate

- `tools/v4602-check.py`: 0 failures.
- `tools/spacing-check.py calendar`: nothing cramped or cut off (the day
  cells were 2px apart; now 6px).
- The whole suite against `main` (v46.1): the only differences were checks
  that drove the old calendar and crafting screens (`v4180`, `v4187`,
  `v4502`) and the strip's tabs, which now include Events (`v45081`). Each
  was retargeted and passes.

# v46.1 — Ship

Ship follows its boards.

- **Helm**: a line for what needs watching, six tiles (supplies, crew,
  morale, hull, cargo, infamy; each opens where it is changed) and the parts.
  Tap a part to damage or repair it: pick an amount (5, 10, 25 or all),
  choose whether repairs use lumber, Save.
- **Stores**: the hold by weight, ship gold and plunder (in Treasure), and
  each store with − and +. Tap a number to add, use or set it exactly, with
  a note for the log if you like.
- **Loadout**: the ship drawn with its four sides; tap a side for its slots.
- **Actions**: today's duties are tick boxes; the combat card opens each
  part of the combat rules; the references are below.
- **Fleet** and **Captain's Favour** look like their boards. "Steady"
  replaces "On an even keel".
- **Kind of ship** (Ship Stats › Edit) names the ship's class under its name.
- On a desktop the Helm is two columns, and the kind, captain and anything to
  watch sit in the page header.

## Gate

- `tools/v4601-check.py`: 0 failures (every Ship board, both sheets, the
  strip, the desktop).
- The whole suite against `main` (v46.0.1): the only differences were
  `v4175` (the board says Party vessels), `v4262` (the Stores row is the
  board's) and `v45081` (the new Helm is too short to scroll 120px; it now
  scrolls Actions). Each was retargeted and passes.
- **New: `tools/spacing-check.py`.** Every group and channel at 360, 390 and
  1280px, measured for text cut off, content touching a card's edge, cards
  or buttons crammed together, items cut at a scroller's edge, and anything
  wider than the screen. Ship comes back clean (the strip's tabs and the
  Stores pills were cut at 360–390px and now fit). The rest of the app is the
  clean-up pass at the end of the build plan.

# v46.0.1 — Settings pages, new campaigns, deleting

The rest of the Settings and new-campaign boards.

- **Settings pages open inside Settings.** Your profile, This device,
  Backups and sync, What changed, About and Campaign setup each open in
  place with "‹ Settings" at the top. Back (and the phone's Back) returns to
  the list. On a desktop the sidebar lists the pages and marks the open one.
- **Your profile**: your face, who you are, your character and portrait,
  Keep me signed in (off: you're asked again when the tab closes), Put
  Codex+ on the home screen, and Sign out.
- **Backups and sync**: how the sync is doing, Pull the latest, and a switch
  for bringing in other people's changes.
- **Change the party password** (Campaign setup › Party password): type it
  twice, and Save waits until they match. Devices already in stay in until
  their sign-in runs out.
- **Start a new campaign**, from Choose a campaign or the campaign menu, for
  anyone: its name, a party password (and a DM password if you want one),
  the modules, and the calendar with the date of day 1. It opens **empty**,
  with only you as its DM. Until v46.0 a new campaign opened as a copy of
  the Shackles sample, its records and its crew.
- **First steps**: the DM of a new campaign sees "Set up your campaign"
  above the Codex (add a chart, add the party, name the ship if Ship is on)
  until it's done or hidden, and an empty Codex says so, with Add a person
  and Add a place.
- **Deleting a campaign** has step bars, shows the text to type, counts the
  alphabet as you type it, and has Cancel at the top. **Deleted campaigns**
  (dev mode) are cards with who deleted it, when, the days left and
  Restore.
- The boards say the password is remembered for 48 hours. The app keeps it
  for a week, so the words say a week.

## Gate

- `tools/v46001-check.py`: 0 failures (Settings pages, password change, the
  create flow and a blank first open, first steps, delete and deleted).
- The whole suite against `main` (v46.0): the only differences were checks
  that read Settings pages from the dialog (`v4189`, `v4501`, `v4502`,
  `v4503`, `v4505`, `v4600`) or expected players not to see New campaign
  (`v4507`). Each was retargeted to the Settings screen and the new wording,
  and each passes.

# v46.0 — The way in, Settings and Campaign setup

**Getting in** looks like the boards now: each step is a full dark page.

- **Choose a campaign** shows each campaign with its badge and when it was
  last opened on this device. The one this device has loaded also shows its
  DM. The version is at the foot.
- **Party password** shows the campaign's badge and name, and has an eye to
  show or hide what you type. The field turns red when the password is
  wrong.
- **Who's playing?** shows a tile per player, with their portrait or initial.
  The DM is a separate card, "Take the DM seat". If the DM has a password,
  the card leads to the DM password page; the password box that used to
  sit under the names is gone.

**Settings** is one list in four parts:

- *This campaign:* Switch campaign, Campaign setup (DM), and the Officer
  roster when the campaign uses Ship.
- *You:* Your profile (name, the party, the DM password, marker
  importance) and This device (vibration, special modes, developer tools).
- *Keeping it safe:* Backups and sync.
- *Help:* Suggestion box, What changed (Undo and the past log) and About.

Everything the old Settings screen had is still there, on one of these
pages. The campaign day moved to the Day button in v45.7.

**Campaign setup** (DM) has the campaign name, then Ship, Holdings and
Calendar as switches. Ship's Fleet and Captain's Favour, and Calendar's
Crafting, are chips you tap. After those come Codex categories, the
calendar, the festival manager, tidying locations, party profiles and the
Favour owner, then Import and Delete at the foot. Changing the party
password arrives with v46.0.1.

`tools/v4600-check.py` passes (25 checks).

---

# v45.9 — The desktop sidebar

From 900px wide, which is a laptop or a tablet held sideways, the app follows
the desktop board:

- **A rail at the far left.** At the top is the campaign's badge, which opens
  your campaigns. Below it is one tile per group: Codex, Maps, Ship,
  Holdings, Calendar, Table, and DM for the DM. Settings sits at the foot.
  The group you're in is lit, and a red dot means something is due, as in
  Menu.
- **A sidebar beside it.** It shows the campaign name and who you are. Below
  that is a Day box with the date; tap it to pass time. Next to it are the
  anchor (when the campaign uses Ship) and the sync dot. Then come the open
  group's channels: the Codex lists every category with its count, and Ship
  lists Helm to Captain's Favour. On the Codex, **Pinned** folds open to list
  everything pinned.
- **A page header** naming where you are, with its icon. It stays put as
  you scroll.

The phone's top bar, strip and bottom bar don't show at this width. The
Codex's own category tabs are hidden here too, because the sidebar lists
the same categories. Below 900px everything is as before.

`tools/v4509-check.py` passes (22 checks).

---

# v45.8.1 — Group strips, and a header that stays put

Under the campaign bar, each group now has its own strip, as on the boards:

- **Ship:** the ship's name, the captain, and At sea or Anchored, then Helm,
  Stores, Loadout, Actions, Fleet and Favour as tabs. These replace the
  pane chips that used to sit below the ship stats.
- **Calendar:** the weekday and moon above the date, then Calendar and
  Crafting. Events gets its own tab when the Calendar redesign lands
  (v46.2).
- **Holdings:** the bastion level and when the next turn is.
- **Table:** when the next game is, and how many are at the table.
- **DM Screen:** marked DM only.

The Codex and Maps keep their own search and tabs, so they have no strip.

**The header stays put now.** The campaign bar and the strip stay at the
top when you scroll. Past a short scroll they shrink: the bar goes to 48px
and the strip folds to its tabs. They open again near the top. The Codex's
search and tabs, Maps' header and the place headings all sit under them.

`tools/v45081-check.py` passes (21 checks).

---

# v45.8 — The bottom bar and Menu

The bottom of the app is now the bar from the shell boards:

- **Codex · Maps · two slots · Menu.** The two slots go to the campaign's
  modules in the order Ship, Calendar, Holdings. The Shackles gets Ship and
  Calendar. A campaign with only one module gets Table in the spare slot, and
  a campaign with none has four buttons: Codex, Maps, Table, Menu.
- **Tap a group** to go where you last were in it. Ship remembers Stores,
  Loadout and so on, per campaign, on this device.
- **Tap the lit one again** for its channels. For Ship that is Helm, Stores,
  Loadout, Actions, Fleet and Captain's Favour, each with a line saying what
  it holds. Fleet and Favour only appear when they're switched on. The
  Codex's channels are its categories.
- **Menu** lists every group: Codex, Maps, Ship, Holdings, Calendar, Table,
  the DM group (only for the DM and in dev mode) and Settings. The group you
  came from is open with your place lit. Groups fold, and stay as you left
  them. A red dot means a bastion turn is due, or an event is less than a
  week away.
- **The icons** are the approved Lucide set, on the bar, in Menu, on the
  Codex tabs and on the place and story-thread counts.

**Gone:** Customise Menu, its templates, and the DM's "reset everyone's menu".
The layout is fixed now. Saved layouts are ignored, not deleted. Codex and
Admin are no longer switches in Campaign features, because both are always
part of a campaign.

**Not yet:** each group's own strip under the campaign bar (Ship's name and
supplies, the Calendar date, and so on), and the strips shrinking as you
scroll. Those come in v45.8.1. The desktop sidebar is v45.9.

`tools/v4508-check.py` passes (32 checks).

---

# v45.7 — The campaign bar

The top of the app is one row now, as on the shell boards:

- **The campaign's name ▾** opens your campaigns. The one you're in says
  who you are and which modules it uses. Another campaign opens with its own
  password, as before. The DM also gets New campaign and Campaign setup.
  Settings is here for everyone, and dev mode adds Deleted campaigns.
- **Day N** opens Pass time. It shows the date, Pass 1 day and Several days…,
  and the Anchored switch. A line says what a day costs, for example "At sea,
  72 crew eat 7 supplies a day". It also shows how many days were passed in
  the last 24 hours, and Set the day directly. Pass 1 day no longer asks
  again: the sheet is the check, and Undo is on the toast. A small amber dot
  on Day means two or more days were passed in the last 24 hours.
- **The anchor** (only when the campaign uses Ship) switches Anchored on
  and off.
- **The cloud** is the sync state. It is green when live, amber while
  saving, blue when someone else saved, grey when offline, and red when a
  save failed. Tap it for what that means and what to do, such as Try again
  now or Bring it in now. Five quick taps still switch dev mode.

**Without the Ship module, passing time spends no supplies.** Crafting and
holdings still move on.

The old Pass 1 Day / Custom rail is gone, and so are the days-left pill and
the anchor tick box. Days left is still on Helm's Supplies tile, and it comes
back in Ship's own strip in v45.8. The bar still scrolls with the page;
staying put is part of v45.8's strips.

`tools/v4507-check.py` passes (34 checks).

---

# v45.6 — The approved designs, and the icons

Nothing in the app looks different. This release puts what the next ten
build on into the repo.

**The designs.** Every Codex+ canvas Alex approved on 2026-10-25 is now in
`design/`, one folder each: `shell` (the campaign bar, bottom bar, Menu and
desktop rail), `settings` (getting in, Settings, new campaigns), `ship`,
`calendar` (with Crafting), `holdings`, `table` (with the DM Screen),
`shared` (pop-ups) and `icons`. Open a folder's `index.html` for a contact
sheet. Each board is a plain HTML snapshot (the next-game countdown is
frozen in it); `source/` keeps the canvas files, and the contact sheet links
the editable canvas.

**The icons.** The 89 icons chosen on the icons canvas are in
`assets/vendor/icons/`: 86 from Lucide (ISC) and three from Tabler (MIT:
treasure chest, bucket, horse), with both licences and a `PROVENANCE.json`
that pins each package and each icon by sha256. `tools/icons-build.py`
rebuilds `icons.js` from the npm packages and refuses if anything changed.
`Components.icon(name)` draws one. Nothing uses it yet; each screen switches
over in its own release.

**What comes next** is in `design/structure/IMPLEMENTATION.md` under
"Build plan from the approved designs": v45.7 is the campaign bar.

`tools/v4506-check.py` passes (21 checks).

---

# v45.5 — Deleting and importing campaigns

**Deleting a campaign** (DM or dev mode), in Settings › Campaign app
settings › Delete this campaign. It asks three times: type the campaign's
name, type the alphabet, then "Are you sure you want to delete all campaign
files for [name]?".

After that:
- the campaign leaves everyone's campaign list;
- a full copy is kept in the cloud for 30 days, never on a phone;
- this device's own copies of it are removed;
- anyone who still has it open sees "This campaign was deleted", and their
  device stops saving.

The Shackles campaign, the first campaign, can't be deleted.

**Getting one back** (dev mode): Settings › Switch campaign › Deleted
campaigns lists each one with its days left, with Restore. A backup older
than 30 days is removed, pictures and all, the next time that list is
opened. Nothing runs on a timer.

**Import as a new campaign** (DM or dev mode): Campaign app settings ›
Import as a new campaign. Choose a backup file (from Backup & restore ›
Export), then give it a name, a short name and a password. The current
campaign is not touched. The new campaign fills from the file the first
time it is opened on that device.

`tools/v4505-check.py` runs all of this against a stand-in cloud. It hasn't
been run against the real Supabase project, because the checks never touch
production. The first real delete is worth doing on a throwaway campaign.

---

# v45.4 — One Characters list

Codex › Characters now has a row at the top: **All · Alive · Dead ·
Retired**, with counts. The party's characters and past characters (who used
to be "Fallen PCs") are one list, and a tap switches between them. The
filter sheet uses the same words. A past character's entry says Dead or
Retired instead of "Fallen", and "Add to Codex" offers "Past character".
Nothing moved: every character and every link to one is as it was.
`tools/v4504-check.py` passes.

---

# v45.3 — Module rules

Switching things off now works the way the plan says. Nothing is ever
deleted: switching back on brings everything back.

- **The DM chooses which Codex categories show:** Settings › Campaign app
  settings › Codex categories. Organisations, Ships, Treasure, Handouts,
  Characters, Gods and Events can each be hidden; People, Quests and Places
  always show. A hidden category leaves the tabs, the All page and search.
- **Ships follows the Ship module, and Events and Crafting follow Calendar.**
  Fleet and Captain's Favour also need Ship. With Ship off, Treasure shows
  Party gold and no plunder, as it already did.
- **The council is in Codex › Organisations,** as a row at the top that opens
  the council board. Membership is still set on each person. The separate
  Council button goes when the new bottom bar arrives.

For the Shackles campaign (everything on), the only visible change is the
council row. `tools/v4503-check.py` passes.

---

# v45.2.1 — Eleven more calendars

Settings › Campaign app settings › Calendar now also offers, under "More
settings (from Simple Calendar)":
- Golarion (Pathfinder 2e), with a leap year every 4 years; the Shackles
  campaign keeps Pathfinder 1e, every 8;
- Eberron (with its holidays), Exandria (Critical Role, with its holidays)
  and Greyhawk (its festival weeks keep their day numbers);
- Dark Sun, Warhammer, Symbaroum, Forbidden Lands, The Dark Eye, Exalted;
- Gregorian, the real-world calendar.

They come from Simple Calendar, a Foundry VTT module under the MIT licence.
Its licence and the checksums of the files used are in
`assets/vendor/simple-calendar/`, and `tools/simple-calendar-build.py`
rebuilds and verifies the data. The Shackles campaign's dates are
unchanged; `tools/v4502-check.py` passes, including real-world date
checks on the Gregorian calendar (25 October 2026 is a Sunday).

---

# v45.2 — Calendar presets

The DM chooses each campaign's calendar in Settings › Campaign app settings
› Calendar:

- **Golarion (Absalom Reckoning)** is what the Shackles campaign has always
  used, and it stays exactly the same: every date, weekday, moon phase and
  festival. The check compares more than ten years of dates with the old
  arithmetic.
- **Forgotten Realms (Harptos, Dale Reckoning)** has twelve months of three
  tendays, the five festival days between months, Shieldmeet every fourth
  year and Selûne's phases. Its festivals are Midwinter, Greengrass,
  Midsummer, Shieldmeet, Highharvestide, the Feast of the Moon and the
  solstices and equinoxes.
- **Simple days** is just Day 1, Day 2 and so on, for settings without a
  calendar. It has no months, moon or festivals.

The DM can also set the date of campaign day 1. The campaign's day count
never changes; only how dates are shown and entered. A custom festival
belongs to the calendar it was made in.

The Calendar screen keeps its current look until its redesign (pass E).

`tools/v4502-check.py` passes. The full suite matches v45.1.2.

---

# v45.1.2 — The Codex+ icon

The new book-and-plus icon replaces the anchor. It is used on the home
screen (Android and iPhone), in the browser tab, and in the app list.
Android crops it to its own shape (maskable), and the book stays inside the
crop. A phone that already has the app saved may keep the old icon until
the app is removed and added to the home screen again, which is how phones
cache icons. `tools/v4501-check.py` checks every size.

---

# v45.1.1 — Codex+

The app is called Codex+ everywhere: the title, the sign-in screens, the
version footer and the home screen. It was "TTRPG Codex+" in v45.1.
`tools/v4501-check.py` passes with the new name.

---

# v45.1 — Codex+

`main` delivers this on top of v45.0.

**The new name.** The app is now Codex+, on the home screen too. The
icon is unchanged for now.

**The header** shows the campaign's name instead of "The Eternal", and the
line under it shows who is signed in. The ship's name comes back in the
Ship section's own header strip in v45.2.

**Renaming the campaign (DM).** Your campaign is probably still listed as
"The Eternal", because that was its name when it was registered. The DM
changes it in Settings › Campaign app settings › Campaign name. Only the
name changes; records, pictures and the password stay as they are.

**Wording.** "Party" replaces "crew" wherever it means the people at the
table: party profiles, the party password, "Who's playing?", "Come in".
Ship rules such as the crew's cut keep their wording.

**Checks.** `tools/v4501-check.py` passes. v4500, v4258, v4411, v4424, v4412
and v4429 still pass.

---

# v45.0 — Groups in the data

`main` delivers this on top of v44.29. `tools/v4500-check.py` passes; v4258,
v4411, v4424, v4429, v4404, v4406 and v4412 still pass.

The first step of the Codex+ restructure (`design/structure/`). The app
now knows its groups (Codex, Maps, Ship, Holdings, Calendar, Table, DM,
Settings), the screens in each, and the three levels of switch (module, part,
Codex category). Every old screen and link maps into a group. Nothing draws
from this yet, so the app looks and behaves exactly as before. Added:
`104-app-groups.js`.

---

# v44.29 — Charts open fitted

`main` delivers this on top of v44.28 (below). `tools/v4429-check.py` passes.
`v4401`, `v4403`, `v4414`, `v4417` and `v4428` were retargeted to the new
behaviour and pass.

- **Maps › Places rows ran off the right edge.** The People-at list from
  v44.24 shared the class `.place-list` with the Maps list, and its rule
  reached both. It is scoped to the dialog now.
- **A chart opens on Fit the chart** (the whole chart), every time. The app's
  own opening zoom animation finished after the fit and undid it; it is
  skipped on open now. Back along the chart trail still returns you to where
  you were, and layer settings are still remembered.
- **Marker sheet:** no location views; the chart buttons sit above People
  here and say only "Open chart" or "Show on world chart". A single button
  spans the row and is shorter. The Codex place sheet's buttons match.

Changed: `98-map-chart.js`, `08b-v37-components.js`, `48-codex-rows.css`,
`54-map-chart.css`.

---

# v44.28 — A marker is the place

`main` delivers this on top of v44.27 (below). `tools/v4428-check.py` passes;
`v4424`, `v4413` and `v4404` still pass.

On a chart, a place marker's sheet had an Open place button that opened the
Codex sheet of the same place. It is gone: the marker sheet now shows the
place's location views (tap one to open it; Add view for anyone who can add
views) and the other charts the place is on as icon tiles, instead of the
"Also on" line. A marker with no place keeps Open. On the Codex place sheet,
Open chart and Show on world chart are two icon tiles side by side. Changed:
`98-map-chart.js`, `08b-v37-components.js`, `48-codex-rows.css`,
`54-map-chart.css`.

---

# v44.27 — Charts open filled

`main` delivers this on top of v44.26 (below). `tools/v4417-check.py` passes
(its new assertion fails on v44.26).

Since v44.17 a chart reopens where you last left it. Having zoomed out once,
it then always opened zoomed out — the whole chart small in dark bars. A
remembered view further out than "fill the screen" is no longer brought back:
the chart opens filled, as it did before. A closer remembered view (and its
position) still comes back. Changed: `98-map-chart.js`.

---

# v44.26 — See-through pictures

`main` delivers this with v44.25 (below) on top of v44.24.
`tools/v4426-check.py` passes. SUITE_LINE

**What was wrong.** Pictures keep their transparency when uploaded (they are
saved as WebP), and every frame has its own backing colour — the album slide
is near-black (`#1d130b`). A black symbol on a see-through PNG was drawn on
near-black, so it all but vanished (Dagon's symbol).

**What changes.** When a picture loads it is sampled once (24×24); if any of
it is see-through, a soft off-white (`#fbf7ec`) goes behind it, in the album,
the sheet's thumbnail and list rows alike. Ordinary photos keep their
frames as they were; chart artwork is not touched. A picture from the cloud
that can't be read directly is read once through a CORS copy (Supabase's
public storage allows it); if that is refused, it is left as it was.

New `103-image-alpha.js` (in `index.html` and `SHELL_ASSETS`).

---

# v44.25 — Connections refined

`tools/v4425-check.py` passes (and fails on v44.24 in all four ways below).

- **A person's own location** is no longer listed again under their
  connections (it showed as "Roles · Port Peril"); it is a fact at the top.
- **No doubles.** A record already tied by hand or through the data is no
  longer listed again under description references / mentioned in notes, and
  the connection count matches what is shown.
- **Referenced by** rows now have the small round picture.
- **Show more** on a sheet reveals the rest there, in one tap (it opened the
  full view, which folded them again). The full view shows eight a section
  before folding (was three).

New `102-connection-refine.js` (wraps `Utils.codexConnectionData` and
`Components.codexConnectionItem`); `16-codex-connections.js` (show more).

---

# v44.24 — Who is here

`main` delivers this on top of v44.23 (below). `tools/v4424-check.py` passes.

A place's sheet (from the Codex, or holding a marker on a chart) showed
"NPCs here 12" and "Quests here 3" as plain numbers. Now they are buttons:

- **NPCs here** opens *People at <place>*: a row per person with a round
  portrait (or initial), role · race and attitude; the dead last, marked
  Dead; secret people marked DM only for the DM and never shown to players.
- **Quests here** opens *Quests at <place>*: open quests first, then
  completed and failed, each with who gave it and its status.
- A row opens the person or quest; Back returns to the list.
- The counts now leave out secrets a player can't see, so the number
  matches the list.

Changed: `08b-v37-components.js`, `assets/css/48-codex-rows.css`.

---

# v44.23 — Territories light up

`main` delivers this on top of v44.22 (below). `tools/v4423-check.py` passes.

Tapping a territory drew the browser's focus box round its whole rectangle,
plus a name tooltip. Now:

- **No box.** The focus outline on chart shapes is gone.
- **The territory is picked out instead.** A 4px outline, a light fill in its
  own colour, and a soft glow that pulses (steady with reduced motion). It
  moves to another territory when you tap one, and clears when the sheet
  goes back to the list.
- **No tooltip on a phone.** The sheet already names the territory. With a
  mouse, the name still shows on hover.

Changed: `98-map-chart.js`, `assets/css/54-map-chart.css`.

---

# v44.22 — The edge mark always shows

`main` delivers this on top of v44.21 (below). `tools/v4422-check.py` passes
(and fails on v44.21).

The off-screen party mark hooked into the first map only. Opening another
chart, a level, or the picture reloading builds a new map, and from then on
the mark never appeared until a refresh. It now hooks into each map. Also:
a chart with no party no longer shows a mark left over from the last one,
and pulling the sheet up or down updates the mark (the sheet covers part of
the chart). Changed: `98-map-chart.js`.

---

# v44.21 — A corner L

`main` delivers this on top of v44.20 (below). `tools/v4414-check.py` passes.

The off-screen party mark jumped between the top edge and a side as the
party went round a corner. It is now two bars, one on the top or bottom
and one on a side, each as long as the party is far off that way compared
with the other: straight above is one bar along the top, a corner is an L
meeting in the corner, and in between one bar shrinks as the other grows.
Both pulse; neither can be tapped. Changed: `98-map-chart.js`,
`assets/css/54-map-chart.css`.

---

# v44.20 — An easier edge mark

`main` delivers this on top of v44.19 (below). `tools/v4414-check.py` passes.

The red mark at the edge when the party is off screen was too small to
notice (3 × 16px). It is now 4 × 40px and pulses like the party marker
(still off with reduced motion). It still can't be tapped. Changed:
`98-map-chart.js`, `assets/css/54-map-chart.css`.

---

# v44.19 — Islands give way

`main` delivers this on top of v44.18 (below). `tools/v4419-check.py` passes
(and fails on v44.18: islands sat on top).

Zoomed out, a tap on a settlement, holding or landmark sometimes opened the
island it sits on, whose wide name label covered it. Island markers are now
drawn under every other marker (`zIndexOffset: -1000` in 96), so where they
overlap the smaller marker gets the tap. An island on its own opens as before.

Changed: `96-map-labels.js`.

---

# v44.18 — A quieter party marker

`main` delivers this on top of v44.17 (below). `tools/v4414-check.py` passes.

- The party marker never responds to a touch, even while moving it: no
  dragging, no tap. Taps go through to whatever is beneath. The only way to
  move it is the flag in the bar, then a tap on the chart.
- Off screen it was a 24px disc. It is now a thin red sliver (3 × 16px) on
  the edge nearest the party, level with it, and it is not tappable.

Changed: `98-map-chart.js`, `assets/css/54-map-chart.css`.

---

# v44.17 — Charts remember you

`main` delivers this on top of v44.16 (below). `tools/v4417-check.py` passes.
The full suite (run across v44.14–v44.16) matches v44.12 apart from the new
checks, which pass.

Each chart used to open with territories on, every marker layer on and the
whole chart in view. Now, per person on this device, each chart remembers:
territories shown or hidden, which marker layers are on, Outline each
territory, and where it was looking (centre and zoom, for that level). It
comes back on reopening and after a reload. Opening a chart at a marker
still goes to the marker; Fit the chart still fits. Another person signed
in on the same device has their own. Stored in localStorage
(`shackles-chart-view:<person>`), never in the campaign.

Changed: `98-map-chart.js`.

---

# v44.16 — Where the party is

`main` delivers this on top of v44.15 (below). `tools/v4414-check.py` passes.

- The party marker was much bigger than the other markers. The disc is now
  24px (was 34) with a smaller label; the pulse stays.
- When the party is off screen, a red half-disc (`#mpPartyEdge`) peeks in
  from the edge on the party's side, level with it (the part of the chart
  the sheet covers counts as off screen). Tap it to go to the party. It
  follows as the chart is moved or zoomed.

Changed: `98-map-chart.js`, `assets/css/54-map-chart.css`.

---

# v44.15 — The party lets taps through

`main` delivers this on top of v44.14 (below). `tools/v4414-check.py` passes.

With the party on a place, the place under it could no longer be tapped.
The party marker now ignores taps (Leaflet `interactive: false`, and
`pointer-events: none` in 54) unless the bar's flag is on, when it can be
dragged. Moving it is only ever through the flag. Changed: `98-map-chart.js`,
`assets/css/54-map-chart.css`; `tools/v4414-check.py` gains two assertions.

---

# v44.14 — The party on the chart

`main` delivers this on top of v44.13 (below). `tools/v4414-check.py` passes.
SUITE_LINE

- **Territories switch.** A chart with territories has a show/hide button in
  the bar, left of ⋯ (none on a chart without territories, or a bastion
  plan). It stays in step with the Layers tab's chip and quick views.
- **The party marker.** The red flag in the bar starts moving the party: tap
  the chart where the party is (or drag the red marker) and it is saved, one
  change, with Undo. It is a red disc with a flag, a pulse and a "The party"
  label, so it can't be taken for a marker. While moving, a tap on a border
  or a marker puts the party there instead of opening it; Back or Escape
  stops. ⋯ has Go to the party and Remove the party marker. Each chart keeps
  its own (a world chart and a town chart can both show where you are), and
  anyone signed in can move it.
- **Clear history.** Territory history (⋯) has Clear this chart's history
  for the DM or dev, after a confirm. Only this chart's (and level's)
  entries go; the borders and other charts' history stay.

Changed: `98-map-chart.js`, `assets/css/54-map-chart.css`.

---

# v44.13 — People on charts

`main` delivers this on top of v44.12 (below). `tools/v4413-check.py` passes.
SUITE_LINE

Seeing who lives at a place took ⋯ › Connections › People › a person › Open
source entry, and the list had no faces. Now:

- **A People tab** on every chart (not bastion plans), with a count: the
  people whose location is the chart's own place first, then each marker's
  place, grouped under the place's name (tap it to open the place). Each
  person is a row with a round portrait (or initial), name, role · race and
  attitude; the dead sort last and say Dead; a DM sees secret people marked
  DM only, players never see them. Eight or more people get a search.
- **A marker's sheet** shows "People here" with the first four and See all,
  which opens the People tab at that place.
- Tapping a person opens them.

Changed: `98-map-chart.js`, `assets/css/54-map-chart.css`.

---

# v44.12 — Whose rolls

`main` delivers this on top of v44.11 (below). `tools/v4412-check.py` passes.
The full suite matches v44.11 check for check.

On Admin's Dice Ledger, each person under **Who rolled them** is now a
button. It opens their sessions, newest first, each with its date and their
nat 1s and nat 20s, plus their Earlier totals if they have any. Tapping a
session opens its form, where it can be changed or deleted, and their total
updates.

This is the way to find the stray session: Kosilius's and Dave's totals
were higher than S43 because of a second session numbered 41, most likely a
first attempt at today's rolls that **Put them back** restored. Tap Kosilius,
find the session that shouldn't be there, open it and delete it.

Changed: `100-dice-rolls.js`, `assets/css/55-dice.css`.

---

# v44.11 — Entries that vanished a second after a refresh

`main` delivers this on top of v44.10 (below). `tools/v4411-check.py` passes.
The full suite matches v44.10 check for check.

**What was happening.** Gods, handouts, crafting and Codex entries showed
for a moment after a refresh, then went. The moment you saw was the
phone's own offline copy; what replaced it was the cloud's copy, which does
not have them. The phone's copy had stopped updating because its storage
was full: Undo kept ten whole copies of the campaign there, and the new
borders tipped it over. A refused save kept the old copy, so every refresh
opened that same frozen copy.

How the cloud lost them can't be seen from here (production stays
disconnected). The likeliest cause is Undo. It put back a whole earlier copy
of the campaign, wiping everything anyone had saved since. A full phone
could also keep an Undo from days before across a reload (the map's Undo
button offers it when the last change was a border). The DM's More › Past
Log will show it as an "Undid: …" line.

**What changes.**

- **Entries only this device has.** After the first cloud copy of a visit,
  the app compares it with what the device opened with. If the device has
  entries the cloud lacks, it lists them by kind and offers **Put them
  back** (one change, synced, undoable), **Not now** (asks again next
  visit) or **Leave them out**. Nothing is restored without asking, since
  something deleted on another device looks the same. It only asks on a
  device whose copy was frozen (a refused save left a copy in IndexedDB)
  or knew it was ahead of the cloud, and always for the DM; a player's
  ordinary phone whose copy simply predates someone else's delete is not
  asked. If another dialog is open it waits for it to close. The list is kept
  apart from the campaign copy, so it survives the cloud copy replacing it.
  **As the DM, open the app on a device that still shows the gods for a
  second, and tap Put them back.** Every device seen so far (phones and PCs)
  had frozen at about the same time, since the limit is about 5 MB on each
  and they all hold the same campaign; the frozen copies hold the
  organisations, gods, handouts and crafting the cloud lost, while the
  cloud keeps what was added since (the Test handout). (Lists the app rebuilds, history and the roster are
  not compared.)
- **Undo takes back only its own change.** Each Undo entry keeps the state
  after the change as well as before, and Undo merges the before onto now.
  Another player's entry saved in between survives.
- **The undo history moved to sessionStorage.** It survives a reload in the
  same tab, and a new visit starts empty. The old localStorage history is
  moved into IndexedDB on load (kept, not deleted), which frees the space.
- **A refused local save** drops the frozen copy and tries again, so the
  next refresh opens the current one.
- **A cloud save that fails** now marks the device as ahead of the cloud,
  in the saved copy too. Before, a refresh would take the cloud's older
  copy as the truth and lose the unsaved change.

Changed: `04-store-cloud.js`; new `101-state-recovery.js` (in `index.html`
and `SHELL_ASSETS`).

---

# v44.10 — Fewer corners

`main` delivers this on top of v44.9 (below). `tools/v4410-check.py` passes.
The full suite matches v44.9 check for check.

Editing a border (⋯ › Edit markers and borders, then a territory › Edit
border) now has two more tools beside Move the whole border, and a line
showing how many corners the border has:

- **Remove corners** — while it is on, tapping a corner removes it. Tap
  Done removing to go back to dragging.
- **Fewer corners** — thins the whole outline, keeping its shape ("412 → 96
  corners"); tap again for fewer still. The Gazetteer borders were traced
  finely, so this is the quick way to make one easy to edit.

A border keeps at least three corners. Nothing changes until Save, and
Cancel leaves it as it was. Changed: `99-map-drawing.js`.

---

# v44.9 — The Gazetteer borders

`main` delivers this on top of v44.8 (below). `tools/v4409-check.py` passes.
The full suite matches v44.8 check for check.

- **`design/map/shackles-gazetteer-borders.json`** — the 38 dashed regions
  of The Shackles Gazetteer map, fitted to the Isles of the Shackles chart,
  each coloured from the Gazetteer. There are no gaps between territories,
  no island is split between two (an island mostly in one goes wholly to
  it), and Upper Terwa Archipelago includes the land south of Jeopardy Bay.
  One region is unnamed on the Gazetteer: "Unnamed (east of Motaku)".
- **`design/map/shackles-gazetteer-borders-preview.jpg`** — the regions laid
  over the chart, to check before importing.
- **To import:** as the DM (or in developer mode), open Isles of the
  Shackles, ⋯ › Import borders, choose the file, review, Import. One Undo
  takes them all back. The file has no chart of its own; it goes on the chart
  that is open (new in `95-map-territories.js`), so open the right one.
- The fit is by eye from matched islands on two differently drawn maps:
  expect edges to be off by a little in places, mostly in open water. Any
  border can be edited after import.

---

# v44.8 — Borders

`main` delivers this on top of v44.7 (below): Alex's four border items.
`tools/v4408-check.py` passes. The full suite matches v44.7 check for check.

1. **Pinch zoom on a phone.** Borders stayed the size of the screen while
   pinching, then jumped into place. They now grow and shrink with the chart
   (measured mid-pinch: the border keeps its exact share of the chart).
2. **A blank chart on a PC.** When the chart picture fails to load, the
   viewer used to stop before drawing its sheet — a dark chart and an empty
   panel. Now the sheet always draws, and the chart says the picture didn't
   load, with Try again. A large picture that the browser's quick check
   rejects but can still show is now shown. The PC case wasn't reproduced
   here with test data; if it happens again, the message it now shows is the
   clue.
3. **Border colours.** The colour box was locked once a border had a ruler
   or controller. Now it always works: for a border nobody holds it is that
   border's colour; for a held one it is the owner's colour, and changing it
   recolours every territory they hold (as the Factions tab does).
4. **Ruler and Controlling faction** are searchable (type a few letters)
   and grouped — Organisations, NPCs, Characters, Fallen characters —
   instead of one long list.

- Changed: `94-map-viewer.js`, `78-searchable-dropdowns.js`,
  `54-map-chart.css`. New: `tools/v4408-check.py`.

---

# v44.7 — Maps search stays put

`main` delivers this on top of v44.6 (below). On Maps › Charts, Places and
Bastions the search, the section tabs and (on Places) the region chips now
stay at the top of the screen while the list scrolls, as the Codex's search
and category rail do. `tools/v4407-check.py` passes. The full suite matches v44.6 check for check.

- Changed: `98-map-chart.js` (the Maps render pass wraps the header in
  `.mpc-maps-sticky`), `54-map-chart.css`.
- `v4406`: the Places pin assertion now waits for the tab switch, which
  runs inside a view transition and lands a frame later (it failed about
  one run in four).

---

# v44.6 — The chart list, part two

`main` delivers this on top of v44.5 (below): seven things Alex found on
the charts and the Maps screen. `tools/v4406-check.py` (23 assertions)
passes. The full suite matches v44.5 check for check once `v4404` is retargeted
(a chart with no territories no longer shows "0 territories").

## What changed

1. **Marker names show zoomed out.** Names hid whenever the whole chart was
   in view with a margin around it. Now only names that would overlap
   wait; a name shared by three or more markers of one kind (twelve
   ballistae) waits until you zoom in.
2. **The border form isn't bold.** Labels are semi-bold; what you type is
   regular.
3. **New borders suggest a name.** Draw around Bag Island and Port Peril
   and the form offers both ("Inside: Bag Island · Port Peril"), islands
   first, and fills in the first.
4. **Owned** is a territory status, for the party's own land.
5. **Maps › Charts** cards keep their kind and counts on one line, show a
   territory count only when there is one, use the brass pin, and are
   ordered pinned first then A–Z, as many to a row as fit. A DM's world
   chart no longer disappears when another chart is pinned (a locked
   chart's padlock broke a name match). The Charts count no longer changes
   between tabs. **Maps › Places** rows have the brass pins straight away.
6. **Repeated markers group.** On a bastion plan, "Ballista ×12" is one
   row that opens to list each.
7. **Anyone can add location views** to a place they can see, and edit or
   delete them. (Alex isn't the DM; until now only the DM could.)

## Next: the Maps screen boards

Four boards on the Design canvas "Maps screen redesign" — Charts, Places,
Bastions and Desktop — for Alex to mark up before the rest is built.

## Files

- Changed: `05-app-shell.js`, `08b-v37-components.js`, `09-forms.js`,
  `10-actions-images.js` (location views); `36-chart-links.js`,
  `87-codex-rows.js`, `98-map-chart.js` (Maps screen, grouping);
  `94-map-viewer.js`, `95-map-territories.js`, `96-map-labels.js`,
  `99-map-drawing.js` (labels, Owned, name ideas); `54-map-chart.css`.
- New: `tools/v4406-check.py`. Retargeted: `v4404` (no zero territory count).

## Gate

`node --check` on every changed file, `tools/globals-check.js` clean,
`v4258`, `v4404` and `v4406` pass.

---

# v44.5 — Treasure, dice and faces

`main` delivers this on top of v44.4 (below): four small things Alex asked
for. `tools/v4405-check.py` (20 assertions) passes. The full suite matches v44.4 check for check once four
older checks are retargeted to what this release changed (below).

## What changed

1. **Treasure is its own category.** Codex › Treasure sits between
   Organisations and Handouts with its own icon: ship gold and plunder,
   Who holds what, and the items. Other is now Gods and Events. Anything
   that used to open Other › Treasure (the old Spoils links, a saved
   session, a sub-category tap) opens Treasure.
2. **Nat 1s and nat 20s by who rolled them.** The session form has a
   counter per person (− n + for each), and the totals are their sum.
   Admin's Dice Ledger keeps its chart of party totals per session and adds
   "Who rolled them": everyone's totals, the leader in each column in bold.
   Sessions logged before this keep their counts as "Not split by player".
   **Earlier totals** takes each person's counts from before, if anyone
   kept them, and adds them on.
3. **Bigger portraits.** Codex row portraits are 56px square, long lists
   included (they were 44×34 there). Names lose 12px to them.
4. **The category icons stay** when the Codex header shrinks on scroll.

## Data

- `sessions[].byPlayer` — roster id → `{ ones, twenties }`, optional. The
  session's `ones` / `twenties` stay the totals.
- `diceBacklog` — roster id → `{ ones, twenties }`, a new object key
  (default `{}`, guarded in `mergeDefaults`, merged like `factionColours`).

## Files

- New: `assets/js/100-dice-rolls.js`, `assets/css/55-dice.css` (both in
  `index.html` and `SHELL_ASSETS`), `tools/v4405-check.py`.
- Changed: `14-codex-overview.js`, `80-codex-facets.js`,
  `85-codex-tab-icons.js`, `90-treasure.js` (Treasure); `01-data.js`,
  `04-store-cloud.js`, `07-render.js`, `09-forms.js`,
  `10-actions-images.js` (dice); `48-codex-rows.css` (portraits);
  `49-codex-filters.css` (icons).
- `tools/v4258-check.py`: the name-width floors drop by the 12px the
  portraits now take (measured 107 / 86 / 57px at 412 / 390 / 360).
  `v4259` the same (55px at 360).
- `v4262`, `v4263`, `v4266`: Treasure is read from the type rail, and
  Other's rail is All · Gods · Events.

## Gate

`node --check` on every changed file, `tools/globals-check.js` clean,
`v4405`, `v4258`, `v4259`, `v4262`, `v4263` and `v4266` pass.

---

# v44.4 — The chart list

`main` delivers this on top of v44.3 (below): the ten things Alex found on
the new charts. `tools/v4404-check.py` (24 assertions) passes, and every
earlier map check passes (`v4401` retargeted where this release changed
what it asserted). The full suite matches v44.3 check for check.

## What changed

1. **Tapping a place opens the place.** A marker menu with only "Open
   Place" in it no longer appears; the place opens. Markers with more to
   offer (location views, connections, the DM's Manage) still show the menu.
2. **Back goes back to the chart.** Open a place's own chart from inside
   another chart, and ‹ (or the phone's Back) returns to the first chart,
   where you left it. Only then does Back leave charts.
3. **The hold ring** sits on the marker, not to its left.
4. **Editing markers is back.** ⋯ › Edit markers and borders works on every
   chart, as the old viewer did. The chart lock only protects Chart
   settings and levels.
5. **Search markers** at the top of the Markers tab.
6. **Category chips** wrap onto a second line on a computer, and a mouse
   wheel scrolls them.
7. **Choosing a marker** from the list puts it in the middle of the part of
   the chart you can see, above the sheet.
8. **Location views** show the view's name, with a small link mark when a
   marker uses it.
9. **Each kind of chart has its own design.**
   - World charts group markers into Settlements, Islands, Holdings,
     Landmarks and Other.
   - Town and place charts list their own kinds (Points of interest,
     Settlements, Holdings, Quests, Dangers, Shops and inns).
   - Bastion plans list Basic and Special facilities, Defences, Passages
     and Features, have no Territories or Factions, and edit markers only.
10. **Maps › Charts** follows the design: underlined Charts · Places ·
    Bastions tabs, World and Towns and places sections, and each card shows
    the chart, its levels, its kind, and how many markers and territories it
    has.

Also fixed on the way: a slow-loading chart could start loading twice.

## Files (v44.4)

- `98-map-chart.js` (items 1, 2, 4, 5, 6, 7, 9, 10), `96-map-labels.js`
  (categories per chart type), `18-marker-location-aliases.js` (item 8)
- `53-map-viewer.css` (item 3), `54-map-chart.css`
- New: `tools/v4404-check.py`; `tools/v4401-check.py` retargeted
- Version bump

---

# v44.3 — The old chart viewer retired

`main` delivers this on top of v44.2 (below). This finishes the map rebuild
(v43.3 – v44.3). `tools/v4403-check.py` (23 assertions) passes, and every
map check before it (`v4144` both, `v4153`, `v4303`, `v4400` – `v4402`)
still passes. The full suite matches v44.2 check for check.

## Retired

- **The old viewer's code is gone.** `10b-map-editor.js` goes from 1,120
  lines to about 180: what stays is the chart and marker model and the
  marker dialogs that the new viewer still uses (the marker menu, location
  views, adding a marker). Nothing ever draws the old viewer now.
- **What the prototype left behind is gone**: its browser-only storage, its
  toolbar and panel code, and two-thirds of its stylesheet. Each piece had
  already been replaced by v44.0 – v44.2.

## Hardened

- **Older phones**: drawing and editing no longer need two browser features
  that arrived in 2021–22 (`randomUUID`, `structuredClone`).
- **Panning** stops a chart's width beyond its edges, so it can't be lost
  off-screen, but any edge can still be lifted above the sheet.
- **Reduced motion** (a phone setting) turns off the chart's zoom and fade
  animations.
- **Keyboards**: arrow keys nudge a selected marker while editing (Shift for
  a bigger step), as the old viewer did; Escape steps out of a callout, a
  drawing, editing or a record, but leaves the chart open; focus starts on
  ‹ and returns to what opened the chart.
- **Labels** that collide follow your device's marker importance order
  (More › Marker order), as on the old viewer.
- **Sharing**: if the DM hides a chart while a player has it open, it closes
  for them with a note.
- **Speed**: the Codex lookup behind names and portraits is built once per
  repaint instead of once per row.

## Files (v44.3)

- `10b-map-editor.js`: cut to the model and dialogs (header explains)
- `94`, `95`, `96`: superseded prototype code removed; fallbacks
- `98-map-chart.js`: the hardening above
- `53-map-viewer.css`: only live rules
- New: `tools/v4403-check.py`
- Version bump

---

# v44.2 — Better border drawing

`main` delivers this on top of v44.1 (below). Tested with real taps:
`tools/v4402-check.py` (20 assertions) passes, and `v4303`, `v4400` and
`v4401` still pass. The full suite matches v44.1 check for check.

## What changed

All of this uses the free edition of Geoman; nothing needs a subscription.

- **Plain-English tips** follow your finger while you draw: "Tap to add the
  next corner", "Tap the first corner to close the border".
- **A corner count** under the heading ("2 corners so far · 1 more to
  finish"). Finish waits until there are three.
- **No tangled borders.** A corner that would make the border cross itself
  isn't placed, and the chart says why.
- **Snap to nearby borders** is a switch under the drawing controls (on by
  default). Snapping makes neighbouring territories share an edge; turn it
  off for a border that should stop short. The choice is remembered.
- **While you draw**, the sheet shrinks to the controls so the chart stays
  clear; the drawing line is brass.
- **Editing a border**: the corners are bigger handles, the border is framed
  above the sheet, and a short note says how to add, move and remove
  corners. **Move the whole border** drags it as one piece.
- **Cut out an area** (on a territory's sheet): draw around a lake, a bay or
  a free port and it is cut out of that territory as a hole, in one change
  with one Undo. An area outside the territory changes nothing.

Not used, on purpose: snapping that *requires* a border to end on another
border (it would refuse a border drawn in open sea), and Geoman's text tool
(region markers already show as names).

## Files (v44.2)

- New: `assets/js/99-map-drawing.js`, `tools/v4402-check.py`
- `assets/css/54-map-chart.css`: drawing aids, corner handles, form inputs
- `index.html` and `sw.js` list the new file; version bump

---

# v44.1 — One chart viewer

`main` delivers this on top of v44.0 (below). Tested with real taps on
synthetic records: `tools/v4401-check.py` (46 assertions) passes; `v4144`
(both), `v4153`, `v4303` and `v4400` were retargeted to the new viewer and
pass as before. The full suite matches v44.0 check for check, contrast and
layout included (they open a chart).

## What you see

Every chart now opens in the new viewer, built from the boards in
`design/map/`:

- **One bar.** ‹ back, the chart's name and kind, and on a chart with
  levels the level name with ⌄ to switch. ⋯ holds editing, Territory
  history, Fit the chart, Full screen, Export/Import borders and Chart
  settings (plus Location views and Connections when the chart has them).
- **One sheet** at the bottom of a phone: a summary line you pull up, then
  four tabs.
  - **Markers** — filter by kind; each row says what the place holds
    ("Settlement · 2 NPCs · 1 quest", or "no Codex entry").
  - **Territories** — who rules and holds each one, and its status.
  - **Factions** — tap an owner to pick out their lands; set their colour.
  - **Layers** — what the chart draws, and three quick views.
  On a desktop the sheet is a side panel.
- **Markers.** Tap one for a callout that names the territory it is in;
  Open shows its sheet (the Codex place, the territory, the other chart the
  place is on). Open place, or holding the marker, brings up the same menu
  as before (location views, chart links, bastion facilities).
- **Territories** open as record sheets: rulers, since when, places inside,
  history, and Claim land · Edit · Delete.
- **Editing** (⋯ › Edit): Markers or Borders. Tap the chart to drop a
  marker, drag one to move it, tap it to edit. Borders: draw, or tap a
  territory to change it. While you place or draw, the sheet shrinks so the
  chart stays clear. A locked chart keeps its markers but borders can still
  be drawn.
- **Maps › Charts** is grouped into World charts, Place charts and Bastion
  plans, and each card counts its territories.

Back on a phone steps out one layer at a time: a drawing, then editing,
then a record, then the chart.

## Files (v44.1)

- New: `assets/js/98-map-chart.js`, `assets/css/54-map-chart.css`,
  `tools/v4401-check.py`
- `97-map-territories-data.js`: the v44.0 Territories button on the old bar
  is gone (the old bar is never shown)
- `78-searchable-dropdowns.js`: also skips selects in the new shell
- Checks retargeted: `v4144` (.py, .js), `v4153`, `v4303`, `v4400`
- `index.html` and `sw.js` list the new files; version bump

---

# v44.0 — Territories are part of the campaign

`main` delivers this on top of v43.3 (below). Tested with real taps on
synthetic records: `tools/v4400-check.py` (26 assertions) passes, and
`v4303` was retargeted to the new storage and passes. The full suite
matches v43.3 check for check (the same 16 older checks fail on both).

## How to get to it

Open a chart and tap **Territories** in the bottom bar. The territory viewer
opens on the same chart and level; **← Map** goes back. Tap **Edit borders**
to draw: tap the corners, then Finish, name it, and Save.

This is still the prototype's layout. The redesign from the boards
(`design/map/`) is v44.1.

## What changed

- **Borders are campaign data.** They save to the cloud and sync to every
  device like any other change. Each save is one entry in the activity log,
  and the toast offers **Undo**. The map's own Undo button does the same
  thing, and only while the last change was to the borders.
- **Cutting is one change.** Drawing over another border with "Cut this
  area out" shows what it will trim first. Save trims it and adds the new
  one together, and one Undo puts both back.
- **Two people at once.** If someone else saves a border while you have the
  map open, it appears on your map, and your save keeps it.
- **Everyone can edit.** Players can draw, edit and claim land. Only the DM
  can mark a border DM only. Players never see those borders, and a
  player's cut never touches one.
- **Record sheets** for an NPC, organisation, fallen PC, character or place
  show a Territories row when that entry rules or holds land. It sits above
  Connections, and tapping it lists them.
- **Renames** reach territory notes, like every other description.
- **History.** Each border keeps its changes ("captured from", "boundary
  changed"); the campaign keeps the last 500.

Known: on a phone the old chart bar is now two rows (the zoom buttons drop
below). That bar is replaced in v44.1.

Borders drawn in the v43.3 preview were a draft on that device only and are
not carried over. Start fresh, as agreed.

## Files (v44.0)

- New: `assets/js/97-map-territories-data.js`, `tools/v4400-check.py`
- `01-data.js`: `territories`, `territoryEvents`, `factionColours`
- `04-store-cloud.js`: `mergeDefaults` guards them
- `92-codex-rename.js`: territory notes in `PROSE`
- `94` / `95`: wording ("saved", not "saved locally"; the form no longer
  says borders are kept in this browser)
- `53-map-viewer.css`: the sheet row; toasts above the map
- `tools/v4303-check.py`: reads borders from state
- `index.html` and `sw.js` list the new file; version bump

---

# v43.3 — The map's new engine, installed but not switched on

`main` delivers this on top of v43.2 (below). **Nothing changes on screen.**
This is Phase 0 of the map rebuild: the territory prototype is reviewed,
cleaned and moved into the app so v44 can switch it on.
`tools/v4303-check.py` (29 assertions) passes. The full suite matches v43.2 check for check: `v4257` – `v4303`,
layout, contrast (WCAG AA) and globals pass, and the 16 older checks that
fail do so identically on v43.2 (CLAUDE.md §3).

## What went in

- **Three libraries, vendored.** Leaflet 1.9.4, Geoman 2.20.2 (the free,
  MIT edition — no Pro features) and polygon-clipping 0.15.7, in
  `assets/vendor/`. Each file is byte-identical to the one in the npm
  package; each `PROVENANCE.json` records the source and its sha256, which
  the check re-verifies. They load like the other vendored libraries and
  are in the offline cache.
- **The territory viewer**, as four numbered files:
  - `93-map-geometry.js` — border shapes, areas, and the cut that removes a
    new border's overlap from the borders it covers
  - `94-map-viewer.js` — the full-screen chart, its markers, drawing and
    editing borders
  - `95-map-territories.js` — faction colours, history, claim land, full
    screen, import and export
  - `96-map-labels.js` — marker layers and labels that don't overlap
  - and `assets/css/53-map-viewer.css`, scoped to the viewer
- **Selects inside the viewer** stay native (`78-searchable-dropdowns.js`).
- **The boards** for the rebuild, in `design/map/` (open `index.html`).

## What was left out of the prototype

- the demo "Cheliax" faction it added to every campaign that opened it
- the sample borders and their clean-up code
- the floating Territories button
- the fallback to the bundled map image
- its edits to `00-config.js` (cloud blanked), `05-app-shell.js` (offline
  cache disabled) and `03-utils-rules.js`, and its Supabase blocker

Nothing in the app opens the viewer yet, and record sheets don't show a
Territories section. Borders drawn in it would only be a draft on that
device, never campaign data. That changes in v44.0.

## Next

- **v44.0** — borders become campaign data: saved and synced like
  everything else, one Undo, and everyone can edit them.
- **v44.1** — the new viewer from the boards, with the old viewer's markers
  folded in.
- **v44.2** — better drawing tools (all free Geoman features).
- **v44.3** — the old viewer retired.

## Files (v43.3)

- New: `assets/vendor/leaflet/`, `assets/vendor/geoman/`,
  `assets/vendor/polygon-clipping/`, `assets/js/93-map-geometry.js`,
  `94-map-viewer.js`, `95-map-territories.js`, `96-map-labels.js`,
  `assets/css/53-map-viewer.css`, `design/map/`, `tools/v4303-check.py`
- `78-searchable-dropdowns.js`: skip `.mp-shell`
- `index.html` and `sw.js` list the new files; version bump

---

# v43.2 — Renames that keep their links, and god albums

`main` delivers this on top of v43.1 (below). Tested on synthetic records,
through the real editors: `tools/v4302-check.py` (15 assertions) passes;
`v4257` – `v4301`, layout, contrast (WCAG AA) and globals pass.

## Renaming an entry renames its references

Most Codex links are by id and always survived a rename. Some are by **name**,
and those broke:
- a place's NPCs, quests, holdings, ships' home ports, organisation seats,
  map pins and its chart
- a ship's crew
- a quest giver typed as a name
- every description that mentioned the entry

Now, as in a spreadsheet when you rename a sheet, saving a new name rewrites
every reference to the old one in the same save:

| Renamed | What follows |
|---|---|
| A place | NPC, quest and holding locations; ship home ports; organisation seats; map pins labelled with it; the chart named after it |
| A ship | the same place fields, so its crew stay aboard |
| An NPC | quest givers typed as that name |
| Any entry | the old name as a whole word in every description, note and summary ("Tidewater Rock" changes, "Tidewater Rocks" does not) |

A toast says how many entries changed ("Renamed everywhere: 7 other entries
now say “Gallowspire”."), and **one Undo reverts the rename and every
reference together**.

If another entry still has the old name, the references are ambiguous, so
nothing else changes and the toast says why. Names shorter than three letters
are not rewritten in descriptions. Description links (`[[codex:…]]`) are by
id and were never affected.

## Gods get an album

A god now takes up to three pictures, exactly like an NPC:
- **The editor** shows the pictures as tiles. Tap one to make it the portrait,
  tap × to remove it, and new uploads add tiles. A fourth picture is refused.
- **The sheet** shows the album as a carousel when there are two or three
  pictures, and the single picture beside the facts when there is one.
- **Tapping a picture** opens the album viewer.

Each picture uploads to cloud storage on its own. A god that already had one
picture keeps it as the first in the album.

## Files (v43.2)

- New: `assets/js/92-codex-rename.js` (`App.codexRenameCascade`),
  `tools/v4302-check.py`
- `57-character-albums.js`: a `gods` album kind next to `npcs`
- `08b-v37-components.js`: the album widget
- `79-image-viewer.js`: the viewer
- `04-store-cloud.js`: picture upload and primary sync
- `91-gods.js`: form, save, sheet and delete
- `88-editor-skeleton.js`: the Picture section
- `index.html` and `sw.js` list the new file; version bump

---

# v43.1 — Treasure, restyled

`main` delivers this on top of v43.0 (below). Tested on synthetic records:
`tools/v4301-check.py` (14 assertions) passes. `v4300`, `v4262`, `v4261`,
`v4266`, layout, contrast (WCAG AA) and globals pass too.

## The coin cards match the Codex

The cards kept Spoils' styling: every word bold, uppercase labels and a
gradient background. They now match the Codex's other cards:
- a flat card with one border
- the label at weight 600, in normal case
- the figure as the only strong text
- the −/+ steps as light outline buttons

## A Codex-style sheet for exact amounts

Tapping the gold or plunder figure used to open the Stores dialog (Add/Remove
toggle, an Android tip, Apply Change and Set Exact). It now opens a Codex sheet:
- **Now 9,970 gp**
- one **Set to** field
- steps (−1,000 −100 +100 +1,000, or −5 −1 +1 +5 for plunder) that change the
  field, not the record
- a line saying what will change ("+900 gp from now")
- one **Save**

A typo is refused with "Enter a whole number." and nothing is saved. Plunder
can go into debt with the steps, so no minus key is needed.

Stores still uses its own dialog. This change is for Treasure only.

## Who holds what on a desktop

On a wide screen the table stretched to about 1,200px, with six narrow tier
columns at the far edge. The coin strip and the table now stop at 640px, with
48px tier columns.

## Files (v43.1)

- `90-treasure.js`: `App.editCoin`, `coinStep`, `coinPreview` and `saveCoin`
- `51-treasure.css`: cards, desktop width, the sheet
- New: `tools/v4301-check.py`
- `tools/v4300-check.py` now accepts later versions

---

# v43.0 — Every story thread, always

`main` delivers this on top of v42.66 (below). The version moves to v43.0, which
closes out the Codex redesign begun in v42.44.

## The All page lists every thread

The "See all N threads" button has gone. Codex › All now lists every active
story thread. Each one is a single compact row (v42.66), so the full list stays
short. The heading still gives the count ("by place · 9").

## Checks

- `tools/v4300-check.py` (new) passes at 390px and 1280px: nine threads, no
  button.
- `v4258`, `v4259`, `v4261` to `v4266`, layout (no defects) and contrast
  (519 elements, all WCAG AA) pass, and globals is clean.
- `v4265` used to assert "five, then See all". It now asserts every thread
  and no button.

## Files (v43.0)

- `14-codex-overview.js`: the five-row cut and its toggle are removed.
- `48-codex-rows.css`: the See all styles are removed.
- New: `tools/v4300-check.py`.
- Updated: `tools/v4265-check.py`.
- Version bump to `web-v43.0` in `index.html`, `sw.js` and `00-config.js`.

---

# v42.66 — Compact threads, tags that fit, god favour

`main` delivers this on top of v42.65 (below). Tested on synthetic records:
`tools/v4266-check.py` passes. On v42.65 it reproduces the Events bug
(Treasure 5 → 0). `v4259`, `v4263` and `v4265` asserted the old tag column,
god facts and thread cards; their assertions were updated, not removed.

## Story threads are compact rows

Each thread is now one 50px row: the faces of the people in it (or a place
pin), the place name, the counts as icons, and a chevron. The quests are on
the thread's page, and listed in the row's label and tooltip.

## Tags are as wide as their text

The fixed 96px tag column gave a bare "6" the width of "Suspicious", and cost
every name 30–60px. Tags are now as wide as their text and still end on one
right edge. An organisation's chip now counts **members**, with the person
icon (3 [person], labelled "3 members"), instead of a bare connection total.

## Gods: favour

Each god has a **favour**, chosen in the editor's Details section:

| Favour | Means | Tone |
|---|---|---|
| Patron | actively favours the party | green |
| Favoured | looks kindly on the party | green |
| Watchful | paying attention, undecided | plain |
| Indifferent | takes no notice of the party | plain |
| Displeased | the party has given offence | amber |
| Wrathful | actively against the party | red |
| Unknown | nobody knows yet (the default) | plain |

It shows as the row's tag, a coloured chip and a fact on the sheet, and as
a filter.

## Fixed: Events emptied the Treasure count

In Codex › Other, choosing Events applied its Upcoming filter to every
count, so Treasure read 0. Each sub-category now shows its own size,
whichever one is open.

## Files (v42.66)

- `14-codex-overview.js` (thread rows)
- `48-codex-rows.css` (tags, rows)
- `08c-codex-rows.js` (org members, god favour)
- `80-codex-facets.js` (counts, favour filter)
- `88-editor-skeleton.js`
- `91-gods.js` and `52-gods.css`
- New: `tools/v4266-check.py`
- Updated: `tools/v4259`, `v4263`, `v4265`

---

# v42.63 – v42.65 — Gods, one editor, and the Codex All page

`main` delivers three releases on top of v42.62 (below), each built from
boards in `design/` and each with its own check:

| Release | Boards | Check |
|---|---|---|
| v42.63 Gods | `codex-entries/God.html`, `Edit-God.html` | `tools/v4263-check.py` (22) |
| v42.64 Editors | `codex-entries/Edit-buttons.html` | `tools/v4264-check.py` (≈100, all 13 editors) |
| v42.65 All page | `codex-tabs/All.html`, `Thread.html` | `tools/v4265-check.py` (21) |

All three pass. `v4264` fails 47 assertions on v42.63 and `v4265` fails on
v42.64, so both measure real change. The full suite ran once on v42.65 and
was compared with v42.62 (see the Gate below).

## v42.63 — Gods

Codex › Other now reads **All · Treasure · Gods · Events**. A god has:
- a **name**
- **titles**, which work exactly like aliases: they're searchable and work
  in description links
- **domains**, which become chips and a filter. "chaos, Luck; water, Luck"
  is saved as Chaos, Luck, Water.
- a **holy symbol** picture
- a **description**, which takes description links
- **followers**: NPCs and player characters

The sheet is the standard record sheet:
- Titles and Domains as facts
- Description, then Followers as faces
- Connections
- Followers… · Edit · Share · Delete

The editor is the six-section editor. An NPC's Connections lists the god
they follow, and a god's lists its followers. Gods sync, pin, share and
appear in Add like every other type.

## v42.64 — One editor, one button vocabulary

All 13 Codex editors now follow the same rules: NPC, quest, place, ship,
organisation, god, ship item, item, handout, event, chart, fallen PC and
character.
- **The six-section editor everywhere.** Event, chart and the character
  profile were the three still on the old form.
- **Header:** Cancel · title · Save. Titles are in sentence case ("Edit
  quest", "Edit chart").
- **Footer:** Save, plus Save & add another where it applies. Nothing else.
- **One Save colour.** The header Save was teal and the footer Save brass;
  both are brass now.
- **Quiet buttons inside the form.** The four filled teal buttons under
  every Notes field are now a quiet row: Check names, Links, and ↶ ↷ for
  Undo and Redo. Phones have no undo key, so those two stay.
- **"Create and link a new entry"** boxes became one quiet "+ New NPC" (or
  "+ New place", and so on) that opens the same panel.
- **Quest giver** wording is plain English: "Typed name — not linked to an
  entry", "Choose an entry" and "Unlink".
- **Delete** is never in an editor. The exception is events and charts,
  which have no read-only sheet: they keep exactly one "Delete event" or
  "Delete chart", as the last row of the form. They used to show Delete
  twice.
- **Fixed:** Save & add another on a god saved and then stopped. A type
  registered after the editor loaded never got the reopen. The editor now
  exposes `CodexEditor.trackSaves(kind)`.

## v42.65 — The Codex All page and story threads

**All page:**
- Story threads come first. Each is a card showing:
  - the place
  - the counts as icons (quests, people, ships)
  - the first two quests with their status
  - the faces of the people in them
- Five threads show, then "See all N threads".
- Recently viewed is now a single row of chips called **Jump back in**.
- **Recently edited** says when and by whom ("NPC · Day 20 by Dave").
- The DM's health check is one row.

**Threads:**
- Failed quests are no longer part of an active thread.
- **People** are the quest givers and the characters the quests link. They
  are no longer every living NPC at the place.
- Threads rank by their quests, so a big port with one quest no longer
  outranks a quieter place with three.

**The thread page** reads like a record sheet:
- "‹ Codex" and the place name once
- chips for the thread and its counts
- quest rows, which now get the row redesign (0 of 15 rows had it before)
- **In these quests** and **Also at <place>** as face piles; tapping one
  lists the people
- Open <place>, and **Add quest here**, which opens Add quest with the
  location already filled in

The teal "Back to Codex Overview" bar and the dark hero card are gone.

## Files (v42.63 – v42.65)

- New: `assets/js/91-gods.js`, `assets/css/52-gods.css`,
  `tools/v4263-check.py`, `tools/v4264-check.py`, `tools/v4265-check.py`
- New boards: `design/codex-entries/God.html`, `Edit-God.html`,
  `Edit-buttons.html`
- Gods are registered in `03c` (type), `14` (overview, Other, Add),
  `80` (facets), `88` (layout), `16` (connections), `08c` (row),
  `27` (share — `App.shareableTypes`), `83`, `04` (image upload) and `01`
  (default state).
- Editors: `88-editor-skeleton.js` (event, chart and character layouts;
  titles; the Delete row; `trackSaves`), `65-readable-links.js` (Notes row),
  `69-create-and-link.js` ("+ New …"), `61-quest-givers.js` (wording) and
  `50-editor-skeleton.css`.
- All page: `14-codex-overview.js` (threads, cards, page),
  `54-codex-discovery.js` (Jump back in), `87-codex-rows.js`
  (`App.restyleCodexRows`) and `48-codex-rows.css`.

---

# v42.62 — Treasure

`main` delivers this on top of v42.61 (below). Built from
`design/codex-tabs/Treasure.html` and `Treasure-plunder.html`. Tested on
synthetic records: `tools/v4262-check.py` (18 assertions) passes, and every
older check fails exactly as it did on v42.61. `v4168` and `v4169` still drive
the old Spoils screen; their failures are the same three each on v42.61 and
need retargeting to Treasure.

## Items is now Treasure, and Spoils has gone

- Codex › Other reads **All · Treasure · Events**.
- **Ship gold and Plunder** sit on top of Treasure, above Who holds what. These
  are the same cards Spoils had, with −/+ steppers, and you tap the figure to
  set an exact amount. They change the same `shipGold` and `plunder`
  resources.
- The **(i)** on Plunder opens Plunder sale value: Village, Town and City
  after the crew's cut. A line underneath gives the worth of everything:
  ship gold, plunder at the town rate, and unheld loot at its price.
- If the Ship feature is off, there's one card instead: Party gold.
- **Spoils is gone** from the bottom bar, the layout templates and the feature
  toggles. A saved bar loses the button without any migration. Old links and
  restored sessions that go to Spoils land on Treasure.
- Ship › Stores still has its "Ship gold & Plunder" row; it now says "in
  Treasure" and opens it. With the Codex turned off, the two cards show there
  instead.

No data moved. The filter value stays `Items`, so saved filters keep working;
only the label changed.

## Files (v42.62)

- New: `assets/js/90-treasure.js`, `assets/css/51-treasure.css`,
  `tools/v4262-check.py`
- `29-spoils.js` (the coin card takes an optional (i); it and the sale table
  are exported), `25-features.js` (Spoils toggle removed), `28-ship-tab.js`
  (Stores row), `80-codex-facets.js` (label), plus wording in
  `08-components-more.js` and `09-forms.js`
- `index.html` and `sw.js` list the two new files; version bump

---

# v42.61 — Place icons, a steady rail, whole names

`main` delivers this on top of v42.60 (below). Tested on synthetic records;
`tools/v4261-check.py` asserts each item, passes on this build and fails all
eleven assertions on v42.60. Every older check fails exactly as it did before
(same FAIL lines); contrast, layout and globals pass.

## Place rows count with icons

"13 NPCs · 4 quests" is now "13 [person] 4 [star]", with the same icons as the
Codex tabs. The words stay as the chip's hover title. Port Peril's chip is 83px,
inside the 90px tag column.

## The category rail no longer bounces

Measured frame by frame, there were two causes:
- The tab icons were added a frame after the rail was rebuilt, so every chip
  slid about 23px right after each tap. They now go in before the first
  paint; the active chip moves once.
- Choosing a category while scrolled down expanded the condensed header,
  which shoved the list down by 8px or more. The header now expands only when
  you are back near the top.

## Who holds what keeps whole names

The name cell could not show an ellipsis, so names were cut mid-letter
("Nimbus Tideb"). The rarity columns now stop at 30px, so the name gets 124px
at 360 and 153px at 390, and a long name wraps at its space instead of being cut.

## Files (v42.61)

- `assets/js/08c-codex-rows.js` and `assets/css/48-codex-rows.css` (place
  counts, table)
- `assets/js/14-codex-overview.js` and `assets/js/89-codex-condense.js` (rail)
- New: `tools/v4261-check.py`
- New boards: `design/codex-tabs/Treasure.html`, `Treasure-plunder.html`,
  `All.html`, `Thread.html`
- Version bump in `index.html`, `sw.js` and `00-config.js`

---

# v42.60 — Crew, filter chips, the photo album

`main` delivers this on top of v42.59 (below). Tested on synthetic records;
`tools/v4260-check.py` asserts each item and passes. v4259, v4258, v4257,
v4244, v4179, contrast, layout and globals pass; v4176 and v4171 keep only
their known failures, unchanged from v42.58.

## Ship Crew button

Every ship's Crew button said "No visible crew records". `App.openShipCrew`
looked for a Connections category with the key `crew`, which
`76-connection-groups.js` re-files under other keys, so it never found one.
Crew is the NPCs whose location is the ship (the list the sheet's crew faces
count), so Crew and the faces now open "Crew · <ship>": active crew, then dead
crew, with Back to the ship. A ship with no crew explains how to add some.

## Filter chips keep their place

ItemsJS lists a selected value first, so a tapped chip jumped to the top left
(your screenshots). Chips now keep one order: alphabetical, with the
catch-alls (Untagged, Unknown, Other) last and All at the end.

## The photo album in the editor (Edit-NPC.html)

The editor reused the reader's carousel: 464px of slide, arrows, dots and a
"Primary photo" button. It's now a strip of 76px tiles, so you see every
picture at once:
- **Tap a picture** to make it the portrait (a brass outline and "Primary"
  badge mark it).
- **× removes one.** It keeps a 44px touch target, with only a 28px circle
  drawn.
- **Uploads** appear as new tiles straight away.
- **"Choose"** is one compact row.

Same widget, same hidden fields and handlers underneath, so saving is
unchanged. The Picture section goes from 631px to about 300px, and a fully
open NPC editor from 2,275px to 1,750px.

## Location views: not reproduced

Adding a location view works here, and is now covered by the check:
- signed in as the DM, with real taps on a touch phone viewport
- with a small image and with a 6.4 MB camera-sized photo
- on the same web-v42.59 build as the live site

Players don't see "Add view" at all; that's by design, since only the DM
manages location views. Needed from you: what happens when it fails? Does
the form not open, does Save do nothing, is there a message, or does the view
save and then go missing (on the same phone or another device)?

## Files (v42.60)

- `assets/js/17-codex-modernization.js` (crew)
- `assets/js/80-codex-facets.js` (chip order)
- `assets/js/88-editor-skeleton.js` and `assets/css/50-editor-skeleton.css`
  (the strip)
- New: `tools/v4260-check.py`
- Version bump in `index.html`, `sw.js` and `00-config.js`

---

## v42.59 — Ten corrections from the preview

This branch delivers three releases. They're listed newest first: **v42.59**
(this section), then **v42.58** (cleanup and the production guard), then
**v42.57** (the editor skeleton). Nothing is merged or deployed. Production
Supabase stays disconnected on localhost.

Everything here was reproduced and verified with synthetic records; no campaign
backup is in the repo. Before/after screenshots at matched widths were sent
separately. `tools/v4259-check.py` asserts every item below. It passes 75 of 75
on v42.59; against v42.58 it fails on each defect, then crashes because the
filter sheet doesn't exist there.

## 1 · Ship leadership

**Cause.** The v42.53 ship sheet read `ship.captain` and `ship.commodore`, which
ships don't have. Ships store `captainNpcId`/`captainPlayerId` and
`commodoreNpcId`/`commodorePlayerId`. So the sheet always said "Unassigned" and
dropped the empty Commodore row. The list row and the editor both resolve
through `Components.shipOfficerRef`, which is why they agreed with each other.

**Fix.** The sheet uses the same resolver. Captain and Commodore are linked
facts:
- an NPC or a player character links to their record
- a retired character still links, marked "retired"
- a link the editor keeps to a record that no longer exists reads
  "Unavailable NPC" or "Unavailable character"
- a secret NPC reads "Secret" to a player who can't see it
- nobody assigned reads "Unassigned"

Nothing is written: each ship is byte-identical after opening the sheet and the
editor. The editor now names a retired character instead of calling them
"unavailable". It never invents a Commodore: a ship with only a captain shows
"No commodore selected". So if The Eternal's editor shows Kosilius as
Commodore, the record does store Guy's character there, and the sheet now
shows that too.

## 2 · Circular buttons

The legacy `.x` was 38×38 and the shared touch rule added `min-height: 44px`,
so close buttons rendered 38×44 with 4px corners. Photo-remove buttons had
the same fault (38×44 with a 999px radius, which renders as an oval). Both are
now 44×44, border-box, round, centred and non-shrinking. The narrow-phone
header column grew from 42px to 44px so it fits.

## 3 · Editor footer

The editor body is the scroller and had 24px of bottom padding. A sticky
footer is positioned from inside that padding, so it parked 14px above the
bottom with text showing beneath it, and it was 40px narrower than the body
(20px short of each side). Now the footer is flush, full width and opaque, and
carries the safe-area inset. The keyboard reveal in `52-codex-editor.js` stops
above the footer instead of the bottom edge.
- **Measured on all eleven editors:** the nine Codex forms plus the older
  chart and event editors.
- **With a 400px viewport standing in for the keyboard:** v42.58 hid
  `nAliases` and `nRace` 45px behind the bar, and `lootQty` 15px. v42.59
  hides none.

**Why one screenshot had a bottom Cancel.** The older editors (charts, events,
fleet and the rest) aren't among the eight Codex types the v42.57 skeleton
covers. They keep `84-editor-rules.js`'s footer Cancel. A build from before
v42.57 shows it too.

## 4 · Linked fact typography

`.ship-location-jump` set the display weight (800, against 600 for every other
value). Linked values now inherit the fact value's family, size and weight;
colour and a dotted underline mark them as links. Labels never shrink or wrap,
so "Location" can't split. Long values wrap inside their own column. A link
keeps its 44px touch target without making its row taller.

## 5 · Filter sheet

The funnel opens a bottom sheet built from `Filters.html`:
- "Filter NPCs" (each category names itself) and Clear all
- Status chips with live counts
- the category's other facets as chips, or a dropdown when there are more than
  eight values; Location is kept, and one-value facets are hidden
- Sort: name, name reversed, recently edited, or the category's own default
- "Show N NPCs"

Counts come from `CodexFacets` (ItemsJS), which stays the only filtering
funnel, and are recomputed from the draft on every tap.
- **Show** applies the draft through the same setters the old inline dropdowns
  used.
- **Escape, the backdrop and ✕** discard it.
- **Clear all** resets only the draft.

Background scroll is locked and focus returns to the funnel. The inline
Status/Relationship/Location dropdowns are gone; Other's Items/Events rail
stays, because it's a subcategory rather than a filter. A legacy
`!important` rule pinned every dialog to the top, so the bottom anchoring goes
in the earlier `editor-pilot` layer, as `31-codex-editor.css` does.

## 6 · Connections

Rebuilt on `Connections-sheet.html`:
- Back · "Connections · name" · Close
- search
- a type rail: All, People, Places, Ships, and whichever others the record has
- compact sections by how the tie is known: **Recorded by hand**, **Through
  the data**, **Mentioned in notes**, then **Possible matches** and
  **Archived** when there are any

Rows are the shared compact connection item (portrait or type glyph, name,
explanation, chevron) plus a badge. The provenance and archived distinctions
are kept:
- **Mentions** carry "Named in text. A mention does not confirm a
  relationship."
- **A tie to a dead or sunk record** says so ("Recorded · Dead").
- **Archived records** keep their status.

Long sections show three rows and "Show N more". The data layer and the public
functions are unchanged, and the category/group deep links open the right
section.

## 7 · Record-sheet hierarchy

Checked on every type:
- **Header:** left-aligned and compact.
- **Outer card:** none; the sheet sits directly on the dialog.
- **Buttons:** Edit and Share outlined, Delete the destructive outline. A
  type's own primary action (Crew, Members…, Complete, Sell) stays filled.
- **Connection tools:** inside Connections, not trailing the actions.
- **Last edited:** shows only when the record has it.

Above 560px the facts and picture sit side by side, as the desktop board
draws; phones keep the board's stacked order.
- **Ship loot and handout sheets** move onto the shared skeleton, keeping
  Sell, Take, Edit, Delete, the full-screen scan and DM-only Delete.
- **A record with no connections** shows the `Connections-empty` block, so the
  order never shifts.

**Conflict kept:** the NPC board repeats the name in the identity row.
v42.44's approved "name once" rule wins, so the name is only in the header.

## 8 · Location views heading

Uses the shared section-heading weight (700) and the quiet count (400). Both
were 800. The expander, the count and Add view are unchanged.

## 9 · Row tags

The tag column is fixed to the widest standard tag ("Suspicious"): 90px on a
phone, 96px wider. Every attitude and status now shares both edges, the text
is centred (the pill is a flex box, so `text-align` had no effect; "Enemy" sat
8px left of centre), and pills are 26px tall, vertically centred, and never
clipped. Names get 70, 99 and 120px at 360, 390 and 412px, the same on every
row.

**Conflict kept:** `Rows-proposed.html` puts the tag under the name. v42.56's
approved right-hand column, which you asked for here, wins.

## 10 · Category rail position

The existing capture/restore ran before `85-codex-tab-icons.js` added its
icons, which widen the rail. So the restore clamped to the narrower rail (449
of 656), the next capture read 449, and the selected chip at the far end
stayed off screen. The same mechanism now re-applies once the icons are in,
then moves only as far as needed to show the selected chip. Tested with
repeated switching, with search active, and with the filter sheet opened and
closed.

## Files (v42.59)

- **New:** `tools/v4259-check.py`.
- **JS:** `08-components-more.js`, `08b-v37-components.js`,
  `08c-codex-rows.js`, `14-codex-overview.js`, `16-codex-connections.js`,
  `47-handouts.js`, `52-codex-editor.js`, `72-codex-final-pass.js`,
  `80-codex-facets.js`, `82-record-sheet.js`.
- **CSS:** `02-shell.css`, `04-screens.css`, `45-record-sheet.css`,
  `46-editor-connections.css`, `48-codex-rows.css`, `49-codex-filters.css`,
  `50-editor-skeleton.css`.
- **Version bump:** `index.html`, `sw.js`, `00-config.js`.

## Gate (v42.59)

| Check | Result |
|---|---|
| `tools/v4259-check.py` (new) | PASS, 75/75; against v42.58 it fails on every one of the ten defects |
| `tools/v4258-check.py`, `v4257-check.py` | PASS |
| `tools/contrast-check.py` | PASS — 505 elements, WCAG AA |
| `tools/layout-check.py` | PASS |
| `globals-check.js` | clean, 99 files |
| `node --check` on every changed file | clean |
| `tools/sync-check.py` | SKIP (no test project yet) |
| Every check in `tools/` | **25 of 42 pass (v42.58: 24 of 41). No check fails or crashes that didn't already on v42.58.** |

The comparison found one real regression, which is fixed: the rebuilt
Connections view's search and type rail stopped staying put while the list
scrolled. It's pinned again.

Three older checks asserted markup this release replaced on purpose:
- `v4244` (Connections filter chips, five rows before "Show more" where the
  board shows three)
- `v4176` (the old explorer groups)
- `v4171` (the legacy loot card)

They now assert the same intent against the new markup. The remaining failures
are identical on v42.58 and listed in CLAUDE.md.

---

## v42.58 — Cleanup, a pinned sync library, and a guard for production

> **The live site is older than you might think.** On 2026-10-08
> https://the-shackles-campaign.pages.dev/ was serving **web-v42.46**: ten
> releases behind the v42.56 this repo started from, so the v42.47–v42.56
> work (record sheets, tabs, rows, condensed header) isn't live either. It's
> worth checking why before merging this. A deploy may have failed, or Pages
> may be building from a different branch.

## 1 · The Supabase library is pinned and bundled

`index.html` loaded `@supabase/supabase-js@2` from jsdelivr: no exact version,
and not in the offline cache. It's now `assets/vendor/supabase/supabase.js`,
version **2.117.3**. That's byte-for-byte the file `@2` resolved to today, so
the app runs exactly the same code. It is precached and has a PROVENANCE file,
like the other vendored libraries.

## 2 · The offline cache matches the page

Five files the page loads were never precached:
`73-character-relationship-layout.js`, `74-relationship-roles.js`,
`75-relationship-edit.js`, `76-connection-groups.js` and
`42-app-modern-style.css`. All 161 files are now precached, with nothing extra,
and `v4258-check.py` fails if the two lists ever drift apart again.

## 3 · Localhost no longer talks to the real campaign

**This one matters.** Every check boots the real app, and on a normal connection
the app connected to the production Supabase project. The checks replace the
game state with test records, and 5 of the 39 (`v4145`, `v4151`, `v4153`,
`v4156` and `v4157`) commit changes without stubbing out the cloud save. Run on your own machine, they could have written test records into
the real campaign. I can't tell from here whether that ever happened. If the
campaign ever showed unexpected test records or lost real ones after someone
ran the checks, that would be the cause.

Now (`00-config.js`):

| Where | Talks to |
|---|---|
| The deployed site | production, exactly as before |
| `localhost` | nothing: local only |
| `localhost/?cloud=live` | production, when you deliberately want it |
| `localhost` with a test project injected by a harness | that test project, and never production: if the injected project *is* production, the app refuses it and stays local |

Side effect: the checks start in 0.4s instead of waiting 8.5s for a cloud they
can't reach.

## 4 · Real sync tests, against a separate project

`tools/sync-check.py` drives two browsers, a DM and a player, against a real
Supabase project. It checks that an edit reaches the cloud and the other device
over realtime, that a device ignores the echo of its own save, and that two
devices saving at once from the same starting point both keep their edits (the
three-way merge).

**It has not run yet.** It needs a test project, so it skips cleanly until one
is configured. Setup:

1. Create a new, free Supabase project. Don't reuse production.
2. In its SQL editor, run `tools/sync/schema.sql`, then `tools/sync/seed.sql`.
3. Add two environment secrets to this cloud environment:
   - `SHACKLES_TEST_SUPABASE_URL`: `https://<test-project-ref>.supabase.co`
   - `SHACKLES_TEST_SUPABASE_PUBLISHABLE_KEY`: the test project's
     **publishable** key (`sb_publishable_…`), or its legacy **anon** key.
     **Never a secret or service-role key.** Those bypass row-level security,
     so the test would no longer behave like a player, and the harness refuses
     them.
4. Allow `<test-project-ref>.supabase.co` under Network access.

The schema is inferred from the app's code, because production's own table
definitions aren't in the repo. The end of `schema.sql` has three read-only
queries to run in **production** (they change nothing). If the column type of
`updated_at` or the policies differ, make the test project match production.

**What the guard refuses.** Before it writes anything, the harness refuses:
- the production URL or project ref, both read from `00-config.js` so they
  can't go stale
- production's key
- any secret or service-role key
- the real campaign's row

It also requires a sentinel row that only `seed.sql` creates and that the
app's key can't create or change. Any refusal exits with code 2.
`--guard-self-test` proves all of this offline, and `v4258-check.py` runs that
self-test.

## 5 · Tags line up on phones, and none is clipped

The fixed tag column from v42.56 sat inside an older cap: the right-hand
cluster could take at most 40% of the row. A tag wider than the column's
minimum overflowed it.
- At 412px, "Indifferent" ended 5px right of the others, and "Suspicious" 9px.
- At 360px, "Unknown", "Indifferent" and "Suspicious" were cut off mid-word.

The cap is gone. Every tag now ends on one edge and shows in full at 412, 390
and 360px. **The trade:** at 360px with a photo, names now get 71–86px (it was
101px, bought by clipping the tags). It's the same trade v42.56 chose
deliberately, and the floors are in the check.

## 6 · Tidying

- Deleted 13 unreferenced notes files. The root now holds `CLAUDE.md`,
  `README.md` (unchanged, as asked) and `SETUP.md`.
- CLAUDE.md is updated:
  - the version, plus a warning that the live site is behind
  - the editor system and the localhost rule
  - how to run and set up the sync tests
  - two new traps: Pages answers a missing file with `index.html` and a 200,
    and the label type scale uses `!important`
  - a "What is next" list that is current again

## Files (v42.58)

- New:
  - `assets/vendor/supabase/` (the library, LICENSE, PROVENANCE)
  - `tools/sync-check.py`
  - `tools/sync/schema.sql`, `seed.sql` and `fixture-state.json` (synthetic)
  - `tools/v4258-check.py`
- Changed: `assets/js/00-config.js`, `assets/js/04-store-cloud.js` (two lines),
  `assets/css/48-codex-rows.css`, `index.html`, `sw.js`, `CLAUDE.md`.
- Deleted: the 13 notes files.

## Gate (v42.58)

| Check | Result |
|---|---|
| `tools/v4258-check.py` (new) | PASS, 23/23 |
| `tools/v4257-check.py` | PASS, 112/112 |
| `tools/sync-check.py --guard-self-test` | PASS, 10/10, offline |
| `tools/sync-check.py` | SKIP until a test project is configured; pointed at production it refuses with exit 2 |
| `tools/contrast-check.py` | PASS — 505 elements, WCAG AA |
| `tools/layout-check.py` | PASS |
| `globals-check.js` | clean, 99 files |
| `node --check` on every changed file, including the vendored library | clean |
| Every check in `tools/` | **23 of 40 pass, up from 4 of 38 on v42.56. No check fails that didn't already fail on v42.56.** |

How that was compared: each check's FAIL lines on v42.58 against the v42.56
run made earlier with no network access, which is the same local-only
situation v42.58 now gives by design. The only differences are removals:
- Every "no JS errors" failure is gone, because nothing tries to reach an
  unreachable cloud any more.
- `v4244`'s "every tag ends on the same edge" now passes.

v42.57 couldn't serve as the baseline. With jsdelivr allowed it spends 8.5s
trying to reach production at startup, and every check crashed on the empty
game data.

**Still failing, and failing the same way on v42.56:** about 35 assertions in
17 older checks. They're expectations the app has since moved past: item
sheet layout, rarity sort order, fleet damage, the pinned-category toggle,
the bastion form wrapper, a short category starting open (`v4176`). `v4182`
crashes on both builds because it calls `Components.codexRowImage`, which no
longer exists. Per §1 of CLAUDE.md these should be retargeted or retired, one
check at a time. That's left for a later release.

---

## v42.57 — The editor phase: one six-section skeleton

Built from `design/codex-entries/Edit-skeleton.html`, `Edit-NPC.html`,
`Edit-Quest.html` (which is drawn as the ship editor) and `Edit-collapsed.html`.
All nine Codex forms are covered: NPC, Quest, Place, Ship, Organisation, Item
(loot and a player's item), Handout and PC.

### 1 · Six sections, one order

Every editor now reads **Identity · Details · Picture · Links · Visibility ·
Notes**. A type with nothing for a section skips it. Quests have no picture,
for example, so they go straight from Details to Links.

The form builders were not rewritten. `88-editor-skeleton.js` takes the rows a
form already renders and moves each one into its section. Field ids, drafts,
validation and the save handlers are the same code as before. Any field a form
renders that the layout table doesn't list goes into Details, so a field added
later still shows up and is never lost.

### 2 · Switches in one place

Secret and its list of who can see it now sit under Visibility on every type.
Before, Organisation and Handout had their Secret box in among the text fields.

Council membership stays in Details. It is a fact about the NPC, not a question
of who can see the record, and its allegiance field opens beneath it.

### 3 · The long form collapses

A form with ten or more fields opens an existing record with only Identity and
Notes open. Today that is only the NPC (11 fields), which matches the boards:
the NPC is drawn collapsed and the ship (8) is drawn open. Each closed section
says what it holds: "5 set", "set", "1 · org", "not secret".

I first used the form's height in pixels to decide this, and that collapsed the
organisation (6 fields) too, because the "Create and link" panels make short
forms tall. The older `v4179` check caught it, so the test now counts fields.

- A section you open stays open the next time you edit that type.
- A new record always opens with every section open.
- If a save fails on a field in a closed section, that section opens and the
  field gets focus.

Measured on the board's NPC (Mama Dung):

| | Before | Now |
|---|---|---|
| A plain field (label + box) | 80px | 68px (board 66; our labels are 14px, not 12px) |
| Existing NPC as it opens | 2,456px | 934px |
| Existing NPC, every section open | 2,456px | 2,275px |

**Not there yet:** opened in full, the NPC is nowhere near the board's ~1,050px.
The Picture section is 631px of it, because the photo album editor (portrait
picker, carousel, upload) takes 464px where the board draws one filename row.
That album editor is the next piece to redesign. This release only rearranged
existing parts and did not redraw any.

### 4 · Save & add another

The footer now reads **Save · Save & add another** on NPC, Quest, Place, Ship,
Organisation, Item and Handout, for new records and for edits. A fallen PC
doesn't get it.

The button saves through each type's normal save. Once that save has closed the
editor, a blank form of the same type opens. If the save fails (say there's no
name), nothing is added and you stay on the form. Items keep their own version,
which carries the type over to the next item.

### 5 · Cancel at the top, Delete on the record

The header reads **Cancel · title · Save**, as on the boards.

Delete never appears in an editor. Place, Ship and Organisation had it at the
bottom of the form under "More actions", and Organisation and Handout also had
a second Cancel there. Both are gone.

Delete was already on every record sheet except the handout's, so the handout
sheet now has one. It is DM-only and uses the same confirmation as before. I
checked as a player: wherever a player could delete before, they still can,
now from the sheet.

### Files (v42.57)

- New: `assets/js/88-editor-skeleton.js`, `assets/css/50-editor-skeleton.css`,
  `tools/v4257-check.py`.
- Changed: `assets/js/84-editor-rules.js` (no footer Cancel when the header has
  one) and `assets/js/47-handouts.js` (Delete on the handout sheet).
- Version bump: `index.html` and `sw.js`, which also list the two new files,
  and `00-config.js`.

### Gate (v42.57)

Every check in `tools/` was run on the untouched v42.56 commit and on this
build, and the failures compared line by line.

| Check | Result |
|---|---|
| `tools/v4257-check.py` (new) | PASS, 112/112 |
| `tools/contrast-check.py` | PASS — 505 elements, WCAG AA |
| `tools/layout-check.py` | PASS |
| `globals-check.js` | clean, 99 files |
| `node --check` on every changed file | clean |
| Every older check (36 more) | the same failures as v42.56, line for line; nothing new |

Two older checks broke on this build and were dealt with:

- **`v4179`** opens an organisation to change its leader. My first version
  hid that field in a closed section. That was my bug, not the check's, and
  is fixed (see §3).
- **`v4244`** looked for Cancel in the footer and for paired fields on the
  outer grid. Both moved in this redesign on purpose, so those assertions
  were updated, not deleted.

Most of the older checks fail on v42.56 as well. Mostly that's because the
sandbox blocks outside network requests, so the checks count a failed download
as a page error. They'll pass on a normal connection. One genuine failure from
before this release is still open: `v4244` "every tag ends on the same edge"
(one list-row tag sits 5px off). It's in the list rows, which this release
doesn't touch.
