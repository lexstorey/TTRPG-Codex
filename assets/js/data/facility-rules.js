/*
  facility-rules.js — GENERATED, do not hand-edit.

  Built by tools/build-facility-rules.py from Facilities.csv. The full rules
  text for every special facility, which the app previously only had as a
  one-line summary.

  Block types:
    {t:'p', lead?, text}                 a paragraph, lead is its bold label
    {t:'table', title, head[], rows[][]} a table the CSV had lost the delimiters for
    {t:'list', items[]}                  a run-on list, likewise

  Re-run the generator after any CSV change; it fails loudly rather than
  silently dropping a facility or a hand-rebuilt table.
*/
const FACILITY_RULES = {
 "ancient-altar": {
  "blocks": [
   {
    "t": "p",
    "text": "An Ancient Altar is a solemn chamber where you can make offerings to mysterious forces."
   },
   {
    "lead": "Empower: Purge Haunted Facility.",
    "t": "p",
    "text": "You commission your hireling to lead a ritual that takes 7 days, during which time you must remain in the Bastion. At the end of the ritual, you must offer a worthy sacrifice, which can be monetary (1,000 GP) or blood (the fresh corpse of at least one Large creature or four Medium creatures that aren't Constructs or Undead). If you make a blood sacrifice, roll on the Bastion Hauntings table. Once the ritual is complete, the sacrifice is destroyed. Choose a Haunted special facility in this Bastion or in a Bastion connected to this one; that facility is no longer Haunted."
   },
   {
    "lead": "Blasphemous Charm.",
    "t": "p",
    "text": "After spending a Long Rest in your Ancient Altar, you gain a magical Charm that lasts for 7 days or until you use it."
   }
  ],
  "name": "Ancient Altar",
  "page": "",
  "source": "RHW"
 },
 "arcane-study": {
  "blocks": [
   {
    "t": "p",
    "text": "An Arcane Study is a place of quiet research that contains one or more desks and bookshelves."
   },
   {
    "lead": "Arcane Study Charm.",
    "t": "p",
    "text": "After spending a Long Rest in your Bastion, you gain a magical Charm (see \"Supernatural Gifts\" in chapter 3) that lasts for 7 days or until you use it. The Charm allows you to cast Identify without expending a spell slot or using Material components. You can't gain this Charm again while you still have it."
   },
   {
    "lead": "Craft Options.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, choose one of the following options:"
   },
   {
    "lead": "Craft: Arcane Focus.",
    "t": "p",
    "text": "You commission the facility's hireling to craft an Arcane Focus. The work takes 7 days and costs no money. The Arcane Focus remains in your Bastion until you claim it."
   },
   {
    "lead": "Craft: Book.",
    "t": "p",
    "text": "You commission the facility's hireling to craft a blank book. The work takes 7 days and costs you 10 GP. The book remains in your Bastion until you claim it."
   },
   {
    "lead": "Craft: Magic Item (Arcana).",
    "t": "p",
    "text": "If you are level 9+, you can commission the facility's hireling to craft a Common or an Uncommon magic item chosen by you from the Arcana tables in chapter 7. The facility has the tool required to craft the item, and the hireling has proficiency with that tool as well as proficiency in the Arcana skill. See the \"Crafting Magic Items\" section in chapter 7 for the time and money that must be spent to craft the item. If the item allows its user to cast any spells from it, you must craft the item yourself (the facility's hireling can assist), and you must have all those spells prepared every day you spend crafting the item."
   }
  ],
  "name": "Arcane Study",
  "page": "336",
  "source": "DMG'24"
 },
 "archive": {
  "blocks": [
   {
    "t": "p",
    "text": "An Archive is a repository of valuable books, maps, and scrolls. It is usually attached to a Library behind a locked or secret door."
   },
   {
    "lead": "Research: Helpful Lore.",
    "t": "p",
    "text": "When you issue the Research order to this facility, you commission the facility's hireling to search the Archive for helpful lore. The work takes 7 days. The hireling gains knowledge as if they had cast the Legend Lore spell, then shares this knowledge with you the next time you speak with them."
   },
   {
    "lead": "Reference Book.",
    "t": "p",
    "text": "Your Archive contains one copy of a rare and valuable reference book, which gives you a benefit while you and the book are in your Bastion. You can choose one of the following options (your DM might make more options available):"
   },
   {
    "lead": "Bigby's Handy Arcana Codex.",
    "t": "p",
    "text": "You have Advantage on any Intelligence (Arcana) check you make when you take the Study action to recall lore about spells, magic items, eldritch symbols, magical traditions, and planes of existence."
   },
   {
    "lead": "The Chronepsis Chronicles.",
    "t": "p",
    "text": "You have Advantage on any Intelligence (History) check you make when you take the Study action to recall lore about historical events, legendary people, ancient kingdoms, past disputes, wars, and lost civilizations."
   },
   {
    "lead": "Investigations of the Inquisitive.",
    "t": "p",
    "text": "You have Advantage on any Intelligence (Investigation) check you make when you take the Study action to make deductions based on clues or evidence or to recall lore about traps, ciphers, riddles, and gadgetry."
   },
   {
    "lead": "Material Musings on the Nature of the World.",
    "t": "p",
    "text": "You have Advantage on any Intelligence (Nature) check you make when you take the Study action to recall lore about terrain, plants, animals, and the weather."
   },
   {
    "lead": "The Old Faith and Other Religions.",
    "t": "p",
    "text": "You have Advantage on any Intelligence (Religion) check you make when you take the Study action to recall lore about deities, rites and prayers, hierarchies, holy symbols, and the practices of secret cults."
   },
   {
    "lead": "Enlarging the Facility.",
    "t": "p",
    "text": "You can enlarge your Archive to a Vast facility by spending 2,000 GP. If you do so, you gain two additional reference books chosen from the list above."
   }
  ],
  "name": "Archive",
  "page": "337",
  "source": "DMG'24"
 },
 "armory": {
  "blocks": [
   {
    "t": "p",
    "text": "An Armory contains mannequins for displaying armor, hooks for holding Shields, racks for storing weapons, and chests for holding ammunition."
   },
   {
    "lead": "Trade: Stock Armory.",
    "t": "p",
    "text": "When you issue the Trade order to this facility, you commission the facility's hireling to stock the Armory with armor, Shields, weapons, and ammunition. This equipment costs you 100 GP plus an extra 100 GP for each Bastion Defender in your Bastion. If your Bastion has a Smithy, the total cost is halved."
   },
   {
    "t": "p",
    "text": "While your Armory is stocked, your Bastion Defenders are harder to kill. When any event causes you to roll dice to determine if your Bastion loses one or more of its defenders (see \"Bastion Events\" at the end of this chapter), roll 1d8 in place of each d6 you would normally roll. When the event is over, the equipment in your Armory is expended regardless of how many Bastion Defenders you have or how many you lost, leaving your Armory depleted until you issue another Trade order to the facility and pay the cost to restock it."
   }
  ],
  "name": "Armory",
  "page": "339",
  "source": "DMG'24"
 },
 "barrack": {
  "blocks": [
   {
    "t": "p",
    "text": "A Bastion can have more than one Barrack, each of which is furnished to serve as sleeping quarters for up to twelve Bastion Defenders."
   },
   {
    "lead": "Recruit: Bastion Defenders.",
    "t": "p",
    "text": "Each time you issue the Recruit order to this facility, up to four Bastion Defenders are recruited to your Bastion and assigned quarters in this Barrack. The recruitment costs no money. You can't issue the Recruit order to this facility if it's fully occupied."
   },
   {
    "t": "p",
    "text": "Keep track of the Bastion Defenders housed in each of your Barracks. If you lose Bastion Defenders, deduct them from your roster. Assign names and personalities to your Bastion Defenders as you see fit."
   },
   {
    "lead": "Enlarging the Facility.",
    "t": "p",
    "text": "You can enlarge your Barrack to a Vast facility by spending 2,000 GP. A Vast Barrack can accommodate up to twenty-five Bastion Defenders."
   }
  ],
  "name": "Barrack",
  "page": "339",
  "source": "DMG'24"
 },
 "cabinet-of-curiosities": {
  "blocks": [
   {
    "t": "p",
    "text": "A Cabinet of Curiosities is a small salon, closet space, or antechamber where you can keep and catalog peculiar objects and fascinating oddities."
   },
   {
    "lead": "Trade: Acquire Curios.",
    "t": "p",
    "text": "When you issue the Trade order to this facility, you supply this facility's hireling with a certain amount of gold and commission them to purchase strange items from unusual sources. It takes 28 days for the hireling to return to the Bastion with one or more magic items for you. Your investment determines the rarity of these items, and the quantity of magic items depends on the number of Haunted special facilities in your Bastion at the time of the hireling's return, as shown on the Curio Investment and Curios Collected tables."
   },
   {
    "head": [
     "Investment",
     "Item Rarity"
    ],
    "rows": [
     [
      "150 GP",
      "Common"
     ],
     [
      "600 GP",
      "Uncommon"
     ],
     [
      "6,000 GP",
      "Rare"
     ],
     [
      "60,000 GP",
      "Very Rare"
     ]
    ],
    "t": "table",
    "title": "Curio Investment"
   },
   {
    "head": [
     "Haunted Facilities",
     "Magic Items Acquired",
     "Cursed Item Chance (1d100)"
    ],
    "rows": [
     [
      "0",
      "1",
      "1-2 (flip a coin)"
     ],
     [
      "1-2",
      "1d3",
      "01-10"
     ],
     [
      "3-5",
      "1d4",
      "01-20"
     ],
     [
      "6",
      "1d4",
      "01-25"
     ]
    ],
    "t": "table",
    "title": "Curios Collected"
   },
   {
    "t": "p",
    "text": "To determine how many magic items your hireling brings back, count the Haunted special facilities in your Bastion, then roll the die indicated in the Magic Items Acquired column on the Curios Collected table. The DM rolls on the Cursed Item Chance (1d100) column to determine whether one of the magic items carries a curse. The DM chooses which item is cursed and establishes the nature of the curse."
   },
   {
    "t": "p",
    "text": "For each magic item acquired, roll on a table in the \"Random Magic Items\" section in the Dungeon Master's Guide of the corresponding rarity to determine what the item is. (Select the treasure theme randomly.)"
   }
  ],
  "name": "Cabinet of Curiosities",
  "page": "",
  "source": "RHW"
 },
 "demiplane": {
  "blocks": [
   {
    "t": "p",
    "text": "A door up to 5 feet wide and 10 feet tall appears on a flat, solid surface in one of the other facilities in your Bastion. You choose the location. If you are in your Bastion during a Bastion turn, you can relocate this door to another facility in your Bastion."
   },
   {
    "t": "p",
    "text": "Only you and your Bastion's hirelings can open the door, which leads to a Demiplane that takes the form of a stone room. The Demiplane exists in an extradimensional space and therefore isn't attached physically to other locations in your Bastion. Neither the Demiplane nor its door can be dispelled."
   },
   {
    "lead": "Empower: Arcane Resilience.",
    "t": "p",
    "text": "When you issue the Empower order to this facility, magical runes appear on the Demiplane's walls and last for 7 days. Until the runes disappear, you gain Temporary Hit Points equal to five times your level after spending an entire Long Rest in the Demiplane."
   },
   {
    "lead": "Fabrication.",
    "t": "p",
    "text": "While in the Demiplane, you can take a Magic action to create a nonmagical object of your choice from nothing, causing it to appear in an unoccupied space in the Demiplane. The object can be no bigger than 5 feet in any dimension; can't have a value over 5 GP; and must be made of wood, stone, clay, porcelain, glass, paper, nonprecious crystal, or nonprecious metal. You must finish a Long Rest before you can take this action again."
   }
  ],
  "name": "Demiplane",
  "page": "340",
  "source": "DMG'24"
 },
 "gaming-hall": {
  "blocks": [
   {
    "t": "p",
    "text": "A Gaming Hall offers recreational activities like chess and games of darts, cards, or dice."
   },
   {
    "lead": "Trade: Gambling Hall.",
    "t": "p",
    "text": "When you issue the Trade order to this facility, the facility's hirelings turn the Gaming Hall into a gambling den for 7 days. At the end of the seventh day, roll 1d100 and consult the following table to determine your portion of the house's winnings."
   },
   {
    "head": [
     "1d100",
     "Winnings"
    ],
    "rows": [
     [
      "01-50",
      "1d6 × 10 GP"
     ],
     [
      "51-85",
      "2d6 × 10 GP"
     ],
     [
      "86-95",
      "4d6 × 10 GP"
     ],
     [
      "96-00",
      "10d6 × 10 GP"
     ]
    ],
    "t": "table",
    "title": "Gambling Hall Winnings"
   }
  ],
  "name": "Gaming Hall",
  "page": "340",
  "source": "DMG'24"
 },
 "garden": {
  "blocks": [
   {
    "t": "p",
    "text": "A Bastion can have more than one Garden. Each time you add a Garden to your Bastion, choose its type from the options in the Garden Types table."
   },
   {
    "t": "p",
    "text": "While in your Bastion, you can instruct the facility's hireling to change the Garden from one type to another. This work takes 21 days, during which time no other activity can occur in this facility."
   },
   {
    "lead": "Harvest: Garden Growth.",
    "t": "p",
    "text": "When you issue the Harvest order to this facility, you commission the facility's hireling to collect items from the Garden as noted in the Garden Types table. The work takes 7 days and costs no money."
   },
   {
    "head": [
     "Garden Type",
     "Description",
     "Harvest"
    ],
    "rows": [
     [
      "Decorative",
      "Aesthetically pleasing garden full of flowers and topiaries.",
      "Ten exquisite floral bouquets (worth 5 GP each), ten vials of Perfume, or ten Candles"
     ],
     [
      "Food",
      "Garden of delicious mushrooms or vegetables",
      "100 days' worth of Rations"
     ],
     [
      "Herb",
      "Garden of rare herbs, some of which have medicinal uses",
      "Herbs that are used to create either ten Healer's Kits or one Potion of Healing"
     ],
     [
      "Poison",
      "Garden stocked with plants and fungi from which poisons and antitoxin can be extracted",
      "Plants that are used to create either two vials of Antitoxin or one vial of Basic Poison"
     ]
    ],
    "t": "table",
    "title": "Garden Types"
   },
   {
    "lead": "Enlarging the Facility.",
    "t": "p",
    "text": "You can enlarge your Garden to a Vast facility by spending 2,000 GP. A Vast Garden is equivalent to two Roomy Gardens and can include two of the same type of Garden or two different types. When you issue the Harvest order to a Vast Garden, each component garden produces its own harvest. A Vast Garden gains one additional hireling."
   }
  ],
  "name": "Garden",
  "page": "340",
  "source": "DMG'24"
 },
 "greenhouse": {
  "blocks": [
   {
    "t": "p",
    "text": "A Greenhouse is an enclosure where rare plants and fungi are nurtured in a controlled climate."
   },
   {
    "lead": "Fruit of Restoration.",
    "t": "p",
    "text": "One plant in your Greenhouse has three magical fruits growing on it. Any creature that eats one of these fruits gains the benefit of a Lesser Restoration spell. Fruits that aren't eaten within 24 hours of being picked lose their magic. The plant replaces all picked fruits daily at dawn, and it can't be transplanted without killing it."
   },
   {
    "lead": "Harvest Options.",
    "t": "p",
    "text": "When you issue the Harvest order to this facility, choose one of the following options:"
   },
   {
    "lead": "Harvest: Healing Herbs.",
    "t": "p",
    "text": "You commission the facility's hireling to create a Potion of Healing (greater) made from healing herbs. The work takes 7 days and costs no money."
   },
   {
    "lead": "Harvest: Poison.",
    "t": "p",
    "text": "You commission the facility's hireling to extract one application of a poison from rare plants or fungi. Choose the type of poison from the following options: Assassin's Blood, Malice, Pale Tincture, or Truth Serum. See \"Poison\" in chapter 3 for each poison's effect. Once harvested, the poison can be contained in a vial. The work takes 7 days and costs no money."
   }
  ],
  "name": "Greenhouse",
  "page": "341",
  "source": "DMG'24"
 },
 "guildhall": {
  "blocks": [
   {
    "t": "p",
    "text": "A Guildhall comes with a guild, for which you are the guild master. Choose the type of guild from the options in the Sample Guilds table, or work with your DM to create a new guild. The facility is a meeting room where members of your guild can discuss important matters in your presence."
   },
   {
    "t": "p",
    "text": "Your guild has roughly fifty members made up of skilled folk who live and work outside your Bastion, usually in nearby settlements."
   },
   {
    "lead": "Recruit: Guild Assignment.",
    "t": "p",
    "text": "Each time you issue the Recruit order to this facility, you commission the facility's hireling to recruit guild members to perform a special assignment. Each guild in the Sample Guilds table specifies the nature of that assignment. With your DM's permission and help, you can create new assignments for guild members to complete."
   },
   {
    "head": [
     "Guild",
     "Symbol",
     "Assignment"
    ],
    "rows": [
     [
      "Adventurers' Guild",
      "Lit torch",
      "You send adventurers to track down a Beast that has a Challenge Rating of 2 or lower and is known to lair within 50 miles of your Bastion. The adventurers slay or capture the creature (your choice) in 1d6 + 1 days. If the creature is slain and your Bastion has a Trophy Room, you can add a trophy taken from the creature to that facility. If the creature is captured and your Bastion has a Menagerie, you can add the creature to that facility, provided the facility has space to house it."
     ],
     [
      "Bakers' Guild",
      "Pastry",
      "You assign bakers to create baked goods for a prestigious event that occurs within the next 7 days. You can receive payment in coin (500 GP) or in the form of a favor owed to you by the event's host, the details of which are left to you and the DM."
     ],
     [
      "Brewers' Guild",
      "Foaming mug",
      "You assign brewers to deliver fifty 40-gallon barrels of ale (worth 10 GP each) to your Bastion in 7 days."
     ],
     [
      "Masons' Guild",
      "Stone mask",
      "You assign masons to add a defensive wall to your Bastion at no cost. Alternatively, you can have the masons perform this work for another character's Bastion, provided their Bastion is within 1 mile of yours. Each 5-foot square of defensive wall takes 1 day to build instead of 10 (see \"Bastion Map\")."
     ],
     [
      "Shipbuilders' Guild",
      "Crossed oars",
      "You assign shipbuilders to build one of the vehicles in the Airborne and Waterborne Vehicles table of the Player's Handbook. You pay the full cost of the vehicle, and the work takes 1 day per 1,000 GP of the vehicle's cost (a Rowboat can be made in 1 day)."
     ],
     [
      "Thieves' Guild",
      "White key",
      "You assign thieves to infiltrate a location within 50 miles of your Bastion and steal a nonmagical object from it. The object can be no bigger than 5 feet in any dimension and is delivered to your Bastion in 1d6 + 1 days. The DM may decide this activity leaves you at risk of retaliation from law enforcement or the victim."
     ]
    ],
    "t": "table",
    "title": "Sample Guilds"
   }
  ],
  "name": "Guildhall",
  "page": "341",
  "source": "DMG'24"
 },
 "infirmary": {
  "blocks": [
   {
    "t": "p",
    "text": "An Infirmary provides emergency healing and continual care to injured or sick Bastion occupants."
   },
   {
    "lead": "Craft Options.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, choose one of the following options:"
   },
   {
    "lead": "Craft: Antitoxin.",
    "t": "p",
    "text": "You commission the facility's hirelings to craft two vials of Antitoxin. The work takes 7 days and costs no money. You can spend 50 GP during the creation process to enhance one of the vials of Antitoxin, or 100 GP to enhance both. An enhanced Antitoxin ends the Poisoned condition on the creature that drinks it. An enhanced Antitoxin loses this enhancement after 28 days."
   },
   {
    "lead": "Craft: Enhanced Potion of Healing.",
    "t": "p",
    "text": "You commission this facility's hirelings to increase the potency of up to two Potions of Healing. You must provide the potions to be enhanced, and the process takes 14 days to complete. A Potion of Healing becomes a Potion of Healing (greater). When you reach level 13 you can provide up to two Potions of Healing (greater), each of which becomes a Potion of Healing (superior)."
   },
   {
    "lead": "Triage.",
    "t": "p",
    "text": "When your Bastion is attacked and you roll a number of dice to determine how many Bastion Defenders are lost, you can reroll a number of those dice equal to the number of hirelings this facility has. You must use the new roll."
   },
   {
    "lead": "Enlarging the Facility.",
    "t": "p",
    "text": "You can enlarge your Infirmary to a Vast facility by spending 2,000 GP. If you do so, the Infirmary gains two hirelings, and the number of Antitoxins or Potions of Healing you can enhance at a time increases to four."
   }
  ],
  "name": "Infirmary",
  "page": "",
  "source": "RHW"
 },
 "laboratory": {
  "blocks": [
   {
    "t": "p",
    "text": "A Laboratory contains storage space for alchemical supplies and workspaces for crafting various concoctions."
   },
   {
    "lead": "Craft Options.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, choose one of the following options:"
   },
   {
    "lead": "Craft: Alchemist's Supplies.",
    "t": "p",
    "text": "The facility's hireling crafts anything that can be made with Alchemist's Supplies using the rules in the Player's Handbook and chapter 7 of this book."
   },
   {
    "lead": "Craft: Poison.",
    "t": "p",
    "text": "You commission the facility's hireling to craft a vial containing one application of a poison. The poison must be one of the following: Burnt Othur Fumes, Essence of Ether, or Torpor. This work takes 7 days, and you must pay half the poison's cost. See \"Poison\" in chapter 3 for descriptions and costs of poisons."
   }
  ],
  "name": "Laboratory",
  "page": "342",
  "source": "DMG'24"
 },
 "library": {
  "blocks": [
   {
    "t": "p",
    "text": "This Library contains a collection of books plus one or more desks and reading chairs."
   },
   {
    "lead": "Research: Topical Lore.",
    "t": "p",
    "text": "When you issue the Research order to this facility, you commission the facility's hireling to research a topic. The topic can be a legend, a known event or location, a person of significance, a type of creature, or a famous object. The work takes 7 days. When the research concludes, the hireling obtains up to three accurate pieces of information about the topic that were previously unknown to you and shares this knowledge with you the next time you speak with them. The DM determines what information you learn."
   }
  ],
  "name": "Library",
  "page": "342",
  "source": "DMG'24"
 },
 "lightning-generator": {
  "blocks": [
   {
    "t": "p",
    "text": "A Lightning Generator can transform atmospheric electricity to serve a variety of useful functions."
   },
   {
    "lead": "Charm of Electromancy.",
    "t": "p",
    "text": "After spending a Long Rest in your Lightning Generator, you take 8d6 Lightning damage and you gain a magical Charm that lasts for 7 days (see the Dungeon Master's Guide for rules on Charms). The Charm has 3 charges. You can expend 1 charge from the Charm to cast the Telekinesis spell. Once all its charges are expended, the Charm vanishes from you."
   },
   {
    "lead": "Revivification.",
    "t": "p",
    "text": "When you cast the spell Raise Dead and Resurrection while in this facility, the cost of that spell's Material components are reduced by 1,000 GP (minimum of 0)."
   },
   {
    "lead": "Empower: Lightning Life.",
    "t": "p",
    "text": "The facility's hireling channels the Generator's energy to cast Animate Objects, targeting one Large or Huge object of your choice in the Bastion. The spell's duration is 7 days and doesn't require Concentration."
   }
  ],
  "name": "Lightning Generator",
  "page": "",
  "source": "RHW"
 },
 "liminal-space": {
  "blocks": [
   {
    "t": "p",
    "text": "Your Bastion becomes connected to an unfathomable demiplane filled with vast, empty spaces and strange beings. This special facility doesn't take up space in your Bastion; instead, the entrance to this facility appears in the closets, crawlspaces, and shadows of your Bastion's other basic and special facilities. The hireling in charge of this facility protects the Bastion's inhabitants from stray entities that slip out from the demiplane. This facility always counts as Haunted."
   },
   {
    "lead": "Dark Bargains.",
    "t": "p",
    "text": "You can enter this facility and wander within for 7 days, consulting and bargaining with the strange entities there. If you leave the Bastion during this time, you gain no benefit. At the end of the seventh day, you gain a Dark Gift feat of your choice. You can only have one feat from this benefit at a time; if you use this benefit when you already have a feat from it, the feat you gain at the end of the seven days replaces any feat previously gained from use of this facility."
   },
   {
    "lead": "Recruit: Stranger.",
    "t": "p",
    "text": "When you issue the Recruit order to this facility, you instruct the facility's hireling to conduct a ritual and petition an entity from the demiplane for aid. This ritual takes 7 days and costs 1,000 GP. At the ritual's end, roll any die. On an odd number, the summoned entity refuses your request and kills the hireling, and this facility can't be used until your next Bastion turn, at which point the hireling is replaced at no cost to you; on an even number, the summoned entity agrees to your request and takes up residence in your Liminal Space."
   },
   {
    "t": "p",
    "text": "While residing in your Liminal Space, an entity counts as a Bastion Defender, and if your Bastion is attacked, each entity in your Liminal Space reduces by 1 the number of dice you roll to determine how many Bastion Defenders are lost in the attack. You can choose not to count the entity as a Bastion Defender, in which case you can't call on it to defend the Bastion; instead, the entity acts according to its nature, using the Unspeakable Horror stat block. You can have up to three entities in your Liminal Space at a time. Deduct any you lose from your Bastion Defenders roster."
   }
  ],
  "name": "Liminal Space",
  "page": "",
  "source": "RHW"
 },
 "meditation-chamber": {
  "blocks": [
   {
    "t": "p",
    "text": "A Meditation Chamber is a relaxing space that helps align one's mind, body, and spirit."
   },
   {
    "lead": "Empower: Inner Peace.",
    "t": "p",
    "text": "When you issue the Empower order to this facility, your Bastion's hirelings can use the Meditation Chamber to gain a measure of inner peace. The next time you roll for a Bastion event, you can roll twice and choose either result."
   },
   {
    "lead": "Fortify Self.",
    "t": "p",
    "text": "You can meditate in this facility over a period of 7 days. If you leave the Bastion during this time, you gain no benefit. Otherwise, at the end of the seventh day, you gain Advantage on two kinds of saving throws for the next 7 days, determined randomly by rolling on the table below. Reroll if you get a duplicate result."
   },
   {
    "head": [
     "1d6",
     "Saving Throw"
    ],
    "rows": [
     [
      "1",
      "Strength"
     ],
     [
      "2",
      "Dexterity"
     ],
     [
      "3",
      "Constitution"
     ],
     [
      "4",
      "Intelligence"
     ],
     [
      "5",
      "Wisdom"
     ],
     [
      "6",
      "Charisma"
     ]
    ],
    "t": "table",
    "title": "Meditation Focus"
   }
  ],
  "name": "Meditation Chamber",
  "page": "342",
  "source": "DMG'24"
 },
 "menagerie": {
  "blocks": [
   {
    "t": "p",
    "text": "A Menagerie has enclosures big enough to contain up to four Large creatures. Four Small or Medium creatures can occupy the same space as one Large creature there."
   },
   {
    "lead": "Recruit: Creature.",
    "t": "p",
    "text": "When you issue the Recruit order to this facility, you commission the facility's hirelings to add a creature from the Menagerie Creatures table to your Menagerie. The recruitment takes 7 days and costs you the amount listed in the table. The hirelings look after the creature."
   },
   {
    "lead": "Creatures in your Menagerie count as Bastion Defenders.",
    "t": "p",
    "text": "Deduct any you lose from your Bastion Defenders roster. You can choose not to count one or more of these creatures as Bastion Defenders, in which case they can't be called on to defend the Bastion. Instead, they act in accordance with their nature and use their stat blocks in the Monster Manual."
   },
   {
    "head": [
     "Creature",
     "Size",
     "Cost"
    ],
    "rows": [
     [
      "Ape",
      "Medium",
      "500 GP"
     ],
     [
      "Black Bear",
      "Medium",
      "500 GP"
     ],
     [
      "Brown Bear",
      "Large",
      "1,000 GP"
     ],
     [
      "Constrictor Snake",
      "Large",
      "250 GP"
     ],
     [
      "Crocodile",
      "Large",
      "500 GP"
     ],
     [
      "Dire Wolf",
      "Large",
      "1,000 GP"
     ],
     [
      "Giant Vulture",
      "Large",
      "1,000 GP"
     ],
     [
      "Hyena",
      "Medium",
      "50 GP"
     ],
     [
      "Jackal",
      "Small",
      "50 GP"
     ],
     [
      "Lion",
      "Large",
      "1,000 GP"
     ],
     [
      "Owlbear",
      "Large",
      "3,500 GP"
     ],
     [
      "Panther",
      "Medium",
      "250 GP"
     ],
     [
      "Tiger",
      "Large",
      "1,000 GP"
     ]
    ],
    "t": "table",
    "title": "Menagerie Creatures"
   },
   {
    "t": "p",
    "text": "With the DM's consent, you can add different creatures than those shown in the Menagerie Creatures table to your Menagerie. The cost of a creature depends on its Challenge Rating, as shown on the Creature Costs by Challenge Rating table. Typically only Beasts and some Monstrosities can be kept in a Menagerie, though the DM might allow other creatures."
   },
   {
    "t": "p",
    "text": "Creature Costs by Challenge RatingChallenge RatingCost0 or 1/850 GP1/4250 GP1/2500 GP11,000 GP22,000 GP33,500 GP"
   }
  ],
  "name": "Menagerie",
  "page": "343",
  "source": "DMG'24"
 },
 "observatory": {
  "blocks": [
   {
    "t": "p",
    "text": "Situated atop your Bastion, your Observatory contains a telescope aimed at the night sky."
   },
   {
    "lead": "Observatory Charm.",
    "t": "p",
    "text": "You can use your Observatory to peer into the far corners of Wildspace and the Astral Plane. After spending a Long Rest in your Observatory, you gain a magical Charm (see \"Supernatural Gifts\" in chapter 3) that lasts for 7 days or until you use it. The Charm allows you to cast Contact Other Plane without expending a spell slot. You can't gain this Charm again while you still have it."
   },
   {
    "lead": "Empower: Eldritch Discovery.",
    "t": "p",
    "text": "When you issue the Empower order to this facility, you enable yourself or the facility's hireling to explore the eldritch mysteries of the stars for 7 consecutive nights. At the end of that time, roll a die. If the number rolled is even, nothing is gained. If the number rolled is odd, an unknown power bestows one of the following Charms on you or another creature of your choice that is on the same plane of existence as you: Charm of Darkvision, Charm of Heroism, or Charm of Vitality (all described in chapter 3)."
   }
  ],
  "name": "Observatory",
  "page": "343",
  "source": "DMG'24"
 },
 "pub": {
  "blocks": [
   {
    "t": "p",
    "text": "Folks come here to consume tasty beverages and socialize. Your Pub might be a bar, coffee shop, or tea room, and it might have a colorful name, such as the Rusty Flagon or the Dragon's Loft. The facility's hireling, who serves as the bartender, maintains a network of spies scattered throughout nearby communities. These spies are useful sources of information and frequent the Pub, often incognito."
   },
   {
    "lead": "Research: Information Gathering.",
    "t": "p",
    "text": "When you issue the Research order to this facility, you commission the Pub's bartender to gather information from spies who are aware of all important events happening within 10 miles of your Bastion over the next 7 days. During that time, these spies can divulge the location of any creature that is familiar to you, provided the creature is within 50 miles of your Bastion and not hidden by magic or confined to a location that the DM deems is beyond the spy network's ability to locate. If the spies learn the target's location, they also learn where that creature has been for the previous 7 days."
   },
   {
    "lead": "Pub Special.",
    "t": "p",
    "text": "The Pub has one magical beverage on tap, chosen from the options below:"
   },
   {
    "lead": "Bigby's Burden.",
    "t": "p",
    "text": "Drinking a pint of this beverage grants you the \"enlarge\" effect of an Enlarge/Reduce spell that has a duration of 24 hours (no saving throw allowed)."
   },
   {
    "lead": "Kiss of the Spider Queen.",
    "t": "p",
    "text": "Drinking a pint of this beverage grants you the effect of a Spider Climb spell that has a duration of 24 hours."
   },
   {
    "lead": "Moonlight Serenade.",
    "t": "p",
    "text": "Drinking a pint of this beverage gives you Darkvision out to 60 feet for 24 hours. If you already have Darkvision, its range is extended by 60 feet for the same duration."
   },
   {
    "lead": "Positive Reinforcement.",
    "t": "p",
    "text": "Drinking a pint of this beverage gives you Resistance to Necrotic damage for 24 hours."
   },
   {
    "lead": "Sterner Stuff.",
    "t": "p",
    "text": "For 24 hours after drinking a pint of this beverage, you automatically succeed on saving throws to avoid or end the Frightened condition."
   },
   {
    "t": "p",
    "text": "At the start of a Bastion turn, you can switch to one of the other options. Your DM may create new options. A pint of this magical beverage loses its magic 24 hours after it's poured."
   },
   {
    "lead": "Enlarging the Facility.",
    "t": "p",
    "text": "You can enlarge your Pub to a Vast facility by spending 2,000 GP. If you do so, the Pub can have two magical beverages from the Pub Special list on tap at a time. A Vast Pub gains three additional hirelings, for a total of four. These new hirelings are servers. Assign names and personalities to them as you see fit."
   }
  ],
  "name": "Pub",
  "page": "344",
  "source": "DMG'24"
 },
 "reliquary": {
  "blocks": [
   {
    "t": "p",
    "text": "This vault holds sacred objects."
   },
   {
    "lead": "Reliquary Charm.",
    "t": "p",
    "text": "After spending a Long Rest in your Bastion, you gain a magical Charm (see \"Supernatural Gifts\" in chapter 3) that lasts for 7 days or until you use it. The Charm allows you to cast Greater Restoration once without expending a spell slot or using Material components. You can't gain this Charm again while you still have it."
   },
   {
    "lead": "Harvest: Talisman.",
    "t": "p",
    "text": "When you issue the Harvest order to this facility, you commission its hireling to produce a specially prepared talisman for your use. The talisman usually takes the form of an amulet, a rune-carved box, or a statuette, but it can be any Tiny, nonmagical object that has religious significance. The work takes 7 days and costs no money. You can use this talisman in place of one spell's Material components, provided the components have a cost of 1,000 GP or less. If the spell normally consumes its components, the talisman isn't consumed. After the talisman has been used in this way, it can't be used again until you return it to your Reliquary and use another Harvest order to prepare it."
   }
  ],
  "name": "Reliquary",
  "page": "344",
  "source": "DMG'24"
 },
 "rookery": {
  "blocks": [
   {
    "t": "p",
    "text": "A number of ravens equal to your character level roost in a Rookery. Whenever a creature enters the facility, the birds uncannily track its movement, an unfathomable intelligence behind their beady eyes."
   },
   {
    "lead": "Craft: Mist Talisman.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, you can commission the hireling to send ravens to various contacts in a Domain of Dread you have either visited previously or heard about from a creature that has been within said domain. This work takes 21 days, during which time no other activity can occur within this facility."
   },
   {
    "t": "p",
    "text": "At the end of this period, the hireling produces a Mist talisman linked to the chosen Domain of Dread."
   },
   {
    "lead": "Messenger Ravens.",
    "t": "p",
    "text": "Whenever you finish a Long Rest in your Bastion, you can send one raven bearing a written message of 25 words or fewer to a creature you have met or a creature described to you by someone who has met it. After receiving this message, the recipient can reply in a like manner, attaching their response to the raven. Regardless of whether or not the recipient responds, the raven returns to the rookery after 7 days have passed."
   },
   {
    "t": "p",
    "text": "You can send a message via raven in this way across any distance, though the message recipient must be on the same plane of existence as your Bastion or in a demiplane linked to yours by the Mists of Ravenloft. A messenger raven delivers the message regardless of any magical wards or other interposing forces, including the Mists and closed borders of a Domain of Dread. If the raven is unable to deliver your message, it returns to your rookery after 7 days with your original message still attached."
   }
  ],
  "name": "Rookery",
  "page": "",
  "source": "RHW"
 },
 "sacristy": {
  "blocks": [
   {
    "t": "p",
    "text": "A Sacristy serves as a preparation and storage room for the sacred items and religious vestments."
   },
   {
    "lead": "Craft Options.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, choose one of the following options:"
   },
   {
    "lead": "Craft: Holy Water.",
    "t": "p",
    "text": "You commission the facility's hireling to craft a flask of Holy Water. The work takes 7 days and costs no money. You can spend GP during the creation process to increase the potency of the Holy Water. For every 100 GP you spend, up to a maximum of 500 GP, the damage dealt by the Holy Water increases by 1d8."
   },
   {
    "lead": "Craft: Magic Item (Relic).",
    "t": "p",
    "text": "You commission the facility's hireling to craft a Common or an Uncommon magic item chosen by you from the Relics tables in chapter 7. The facility has the tool required to craft the item, and the hireling has proficiency with that tool as well as proficiency in the Arcana skill. See the \"Crafting Magic Items\" section in chapter 7 for the time and money that must be spent to craft the item. If the item allows its user to cast any spells from it, you must craft the item yourself (the facility's hireling can assist), and you must have all those spells prepared every day you spend crafting the item."
   },
   {
    "lead": "Spell Refreshment.",
    "t": "p",
    "text": "Having a Sacristy allows you to regain one expended spell slot of level 5 or lower after spending an entire Short Rest in your Bastion. You can't gain this benefit again until you finish a Long Rest."
   }
  ],
  "name": "Sacristy",
  "page": "344",
  "source": "DMG'24"
 },
 "sanctuary": {
  "blocks": [
   {
    "t": "p",
    "text": "Icons of your religion are displayed in this facility, which includes a quiet place for worship."
   },
   {
    "lead": "Sanctuary Charm.",
    "t": "p",
    "text": "After spending a Long Rest in your Bastion, you gain a magical Charm (see \"Supernatural Gifts\" in chapter 3) that lasts for 7 days or until you use it. The Charm allows you to cast Healing Word once without expending a spell slot. You can't gain this Charm again while you still have it."
   },
   {
    "lead": "Craft: Sacred Focus.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, you commission the facility's hireling to craft a Druidic Focus (wooden staff) or a Holy Symbol. The work takes 7 days and costs no money. The item remains in your Bastion until you claim it."
   }
  ],
  "name": "Sanctuary",
  "page": "345",
  "source": "DMG'24"
 },
 "sanctum": {
  "blocks": [
   {
    "t": "p",
    "text": "A Sanctum is a place of solace and healing."
   },
   {
    "lead": "Sanctum Charm.",
    "t": "p",
    "text": "After spending a Long Rest in your Bastion, you gain a magical Charm (see \"Supernatural Gifts\" in chapter 3) that lasts for 7 days or until you use it. The Charm allows you to cast Heal once without expending a spell slot. You can't gain this Charm again while you still have it."
   },
   {
    "lead": "Empower: Fortifying Rites.",
    "t": "p",
    "text": "When you issue the Empower order to this facility, you inspire its hirelings to perform daily rites that benefit you or another character you name. The beneficiary doesn't need to be in the Bastion when the rites are performed to gain their benefit. Each time the beneficiary finishes a Long Rest, they gain Temporary Hit Points equal to your level. This effect lasts for 7 days."
   },
   {
    "lead": "Sanctum Recall.",
    "t": "p",
    "text": "While the Sanctum exists, you always have the Word of Recall spell prepared. When you cast Word of Recall, you can make your Sanctum the destination of the spell instead of another place you have previously designated. In addition, one creature of your choice that arrives in the Sanctum via this spell gains the benefit of a Heal spell."
   }
  ],
  "name": "Sanctum",
  "page": "346",
  "source": "DMG'24"
 },
 "scriptorium": {
  "blocks": [
   {
    "t": "p",
    "text": "A Scriptorium contains desks and writing supplies."
   },
   {
    "lead": "Craft Options.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, choose one of the following options:"
   },
   {
    "lead": "Craft: Book Replica.",
    "t": "p",
    "text": "You commission the facility's hireling to make a copy of a nonmagical Book. Doing so requires a blank book. The work takes 7 days."
   },
   {
    "lead": "Craft: Spell Scroll.",
    "t": "p",
    "text": "You commission the facility's hireling to scribe a Spell Scroll containing one Cleric or Wizard spell of level 3 or lower. The facility has the necessary Calligrapher's Supplies, and the hireling meets all the prerequisites needed to scribe the scroll. The \"Crafting Equipment\" section in the Player's Handbook specifies the time needed to scribe the scroll and the cost of the scroll, which you must pay."
   },
   {
    "lead": "Craft: Paperwork.",
    "t": "p",
    "text": "You commission the facility's hireling to create up to fifty copies of a broadsheet, a pamphlet, or another loose-leaf paper product. The work takes 7 days and costs you 1 GP per copy. At no additional cost in time or money, the facility's hireling can distribute the paperwork to one or more locations within 50 miles of your Bastion."
   }
  ],
  "name": "Scriptorium",
  "page": "346",
  "source": "DMG'24"
 },
 "seance-parlor": {
  "blocks": [
   {
    "t": "p",
    "text": "The veil between the world of the living and the dead grows thin in a Séance Parlor."
   },
   {
    "lead": "Research: Fortune Telling.",
    "t": "p",
    "text": "When you issue the Research order to this facility, you commission its hireling to read your fortune by casting bones, interpreting tea leaves, performing a tarokka reading, or using some other means. After your fortune is read, you gain Heroic Inspiration. You can't gain this benefit again until you finish a Long Rest."
   },
   {
    "lead": "Speak with Dead.",
    "t": "p",
    "text": "After spending a Long Rest in your Séance Parlor, you can cast Speak with Dead immediately without expending a spell slot or needing Material components. When you cast it in this way, you can target any deceased creature whose name you know, as long as you have a piece of its remains (such as ashes or a bone) or an object that was important to the creature in life (such as a brooch or signature weapon). The target speaks through an implement in the Séance Room such as a crystal ball or spirit board."
   }
  ],
  "name": "Séance Parlor",
  "page": "",
  "source": "RHW"
 },
 "smithy": {
  "blocks": [
   {
    "t": "p",
    "text": "This Smithy contains a forge, an anvil, and other tools needed to craft weapons, armor, and other equipment."
   },
   {
    "lead": "Craft Options.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, choose one of the following options:"
   },
   {
    "lead": "Craft: Smith's Tools.",
    "t": "p",
    "text": "The facility's hirelings craft anything that can be made with Smith's Tools, using the rules in the Player's Handbook."
   },
   {
    "lead": "Craft: Magic Item (Armament).",
    "t": "p",
    "text": "If you are level 9+, you can commission the facility's hirelings to craft a Common or an Uncommon magic item chosen by you from the Armaments tables in chapter 7. The facility has the tool required to craft the item, and the hirelings have proficiency with that tool as well as proficiency in the Arcana skill. See the \"Crafting Magic Items\" section in chapter 7 for the time and money that must be spent to craft the item. If the item allows its user to cast any spells from it, you must craft the item yourself (the facility's hirelings can assist), and you must have all those spells prepared every day you spend crafting the item."
   }
  ],
  "name": "Smithy",
  "page": "347",
  "source": "DMG'24"
 },
 "spirit-vault": {
  "blocks": [
   {
    "t": "p",
    "text": "A Spirit Vault is magically warded to imprison and exorcise malevolent spirits and other supernatural forces. Haunted portraits, cursed relics, and other eerie curios line the shelves of this dark vault. This facility always counts as Haunted."
   },
   {
    "lead": "Esoteric Knowledge.",
    "t": "p",
    "text": "After spending a Long Rest in your Spirit Vault, you gain one of the following magical Charms:"
   },
   {
    "t": "p",
    "text": "Charm of ExorcismCharm of MaledictionThe Charm lasts for 7 days or until you use it. Intelligence, Wisdom, or Charisma is your spellcasting ability for the Charm's spells (choose each time you gain this Charm)."
   },
   {
    "lead": "Research: Ask the Occult.",
    "t": "p",
    "text": "When you issue the Research order to this facility, you or its hireling study the various relics and question the imprisoned entities within your Spirit Vault. This work takes 7 days. At the end of this time, roll 1d6. On a 1, the work is psychically taxing; if you did the research, you take 6d6 Psychic damage, and if the hireling did the research, they immediately die, and this facility can't be used again until your next Bastion turn. Otherwise, you or the hireling gain information as if you had successfully cast the Contact Other Plane spell. The hireling shares any information they learned with you the next time you speak."
   }
  ],
  "name": "Spirit Vault",
  "page": "",
  "source": "RHW"
 },
 "stable": {
  "blocks": [
   {
    "t": "p",
    "text": "A Bastion can have more than one Stable. Each Stable you add to your Bastion comes with one Riding Horse or Camel and two Ponies or Mules; see the Player's Handbook or the Monster Manual for these creatures' stat blocks. The facility is big enough to house three Large animals. Two Medium creatures occupy the same amount of space as one Large creature there. The facility's hireling looks after these creatures."
   },
   {
    "t": "p",
    "text": "After a Beast that can serve as a mount spends at least 14 days in this facility, all Wisdom (Animal Handling) checks made with respect to it have Advantage."
   },
   {
    "lead": "Trade: Animals.",
    "t": "p",
    "text": "When you issue the Trade order to this facility, you commission the facility's hireling to buy or sell one or more mounts at normal cost, keeping the ones you buy in your Stable. The work takes 7 days, and the DM decides what types of animals are available for purchase—horses, ponies, and mules being the most common. The Mounts and Other Animals table in the Player's Handbook gives standard prices for various mounts. You bear the total cost of any purchases."
   },
   {
    "t": "p",
    "text": "When you sell a mount from your Stable, the buyer pays you 20 percent more than the standard price; this profit increases to 50 percent when you reach level 13 and 100 percent when you reach level 17."
   },
   {
    "lead": "Enlarging the Facility.",
    "t": "p",
    "text": "You can enlarge your Stable to a Vast facility by spending 2,000 GP. If you do so, the Stable is large enough to house six Large animals."
   }
  ],
  "name": "Stable",
  "page": "347",
  "source": "DMG'24"
 },
 "storehouse": {
  "blocks": [
   {
    "t": "p",
    "text": "A Storehouse is a cool, dark space meant to contain trade goods objects from the Trade Goods table in chapter 7 and from chapter 6 of the Player's Handbook."
   },
   {
    "lead": "Trade: Goods.",
    "t": "p",
    "text": "When you issue the Trade order to this facility, its hireling spends the next 7 days procuring nonmagical items that have a total value of 500 GP or less and stores them in the Storehouse, or the hireling uses those 7 days to sell goods in the Storehouse. You bear the total cost of any purchases, and the maximum value of the items purchased increases to 2,000 GP when you reach level 9 and 5,000 GP when you reach level 13."
   },
   {
    "t": "p",
    "text": "When you sell goods from your Storehouse, the buyer pays you 10 percent more than the standard price; this profit increases to 20 percent when you reach level 9, 50 percent when you reach level 13, and 100 percent when you reach level 17."
   }
  ],
  "name": "Storehouse",
  "page": "347",
  "source": "DMG'24"
 },
 "teleportation-circle": {
  "blocks": [
   {
    "t": "p",
    "text": "Inscribed on the floor of this room is a permanent teleportation circle created by the Teleportation Circle spell."
   },
   {
    "lead": "Recruit: Spellcaster.",
    "t": "p",
    "text": "Each time you issue the Recruit order to this facility, its hireling extends an invitation to a Friendly NPC spellcaster. Roll any die. If the number rolled is odd, the invitee declines the invitation, and you gain no benefit from having issued the order. If the number rolled is even, the invitee accepts the invitation and arrives in your Bastion via your Teleportation Circle."
   },
   {
    "t": "p",
    "text": "While you are in your Bastion, you can ask the spellcaster to cast one Wizard spell of level 4 or lower; if you are level 17+, the spell's maximum level increases to 8. The spellcaster is assumed to have the spell prepared. If the spell has one or more Material components that cost money, you must pay for them before the spell can be cast."
   },
   {
    "t": "p",
    "text": "The spellcaster stays for 14 days or until they cast a spell for you. The spellcaster won't defend your Bastion and departs immediately if the Bastion is attacked (see \"Bastion Events\" at the end of the chapter)."
   }
  ],
  "name": "Teleportation Circle",
  "page": "347",
  "source": "DMG'24"
 },
 "theater": {
  "blocks": [
   {
    "t": "p",
    "text": "The Theater contains a stage, a backstage area where props and sets are kept, and a seating area for a small audience."
   },
   {
    "lead": "Empower: Theatrical Event.",
    "t": "p",
    "text": "When you issue the Empower order to this facility, its hirelings begin work on a theatrical production or concert. Rehearsals and other preparations take 14 days, followed by at least 7 days of performances. The performances can continue indefinitely until a new production gets underway."
   },
   {
    "t": "p",
    "text": "You or another character can contribute to a production in the following ways:"
   },
   {
    "lead": "Composer/Writer.",
    "t": "p",
    "text": "A character can compose music or write a script for a concert or production that hasn't started rehearsals yet. This effort takes 14 days."
   },
   {
    "lead": "Conductor/Director.",
    "t": "p",
    "text": "A character who remains in the Bastion for the entirety of the production can serve as the concert's conductor or the production's director."
   },
   {
    "lead": "Performer.",
    "t": "p",
    "text": "A character who remains in the Bastion for the entirety of the rehearsal period can be a star performer in one or more of the performances; one of the Theater's hirelings can serve as an understudy for additional performances."
   },
   {
    "t": "p",
    "text": "At the end of a rehearsal period, each character who contributed to the concert or production can make a DC 15 Charisma (Performance) check. If more of these checks succeed than fail, you and any other character who contributed to the concert or production each gain a Theater die, a d6. This die changes to a d8 when you reach level 13 and a d10 when you reach level 17. At any point after the rehearsals end, a character can expend their Theater die to roll it and add the number rolled to one D20 Test they make, immediately after rolling the d20. If a character hasn't expended their Theater die before gaining another, their first die is lost."
   }
  ],
  "name": "Theater",
  "page": "348",
  "source": "DMG'24"
 },
 "training-area": {
  "blocks": [
   {
    "t": "p",
    "text": "A Bastion can have more than one Training Area. A Training Area might be an open courtyard, a gymnasium, a music or dance hall, or a cleverly built gauntlet of traps and hazards. It might contain inanimate targets (for weapon practice), padded mats, and other equipment. One of the facility's hirelings is an expert trainer; the others serve as training partners."
   },
   {
    "t": "p",
    "text": "When a Training Area becomes part of your Bastion, choose one trainer from the Expert Trainers table. On each Bastion turn, you can replace that trainer with another one from the table."
   },
   {
    "head": [
     "Trainer Type",
     "Empower Effect"
    ],
    "rows": [
     [
      "Battle Expert",
      "When you take damage from an attack made with an Unarmed Strike or a weapon, you can take a Reaction to reduce this damage by 1d4."
     ],
     [
      "Skills Expert",
      "You gain proficiency in one of the following skills of your choice: Acrobatics, Athletics, Performance, Sleight of Hand, or Stealth."
     ],
     [
      "Tools Expert",
      "You gain proficiency with one tool of your choice."
     ],
     [
      "Unarmed Combat Expert",
      "When you hit with your Unarmed Strike and deal damage, the attack deals an extra 1d4 Bludgeoning damage."
     ],
     [
      "Weapon Expert",
      "Choose a kind of Simple or Martial weapon, such as Spear or Longbow. If you aren't proficient with the weapon, you gain proficiency with it. If you already have proficiency with the weapon, you can use its mastery property."
     ]
    ],
    "t": "table",
    "title": "Expert Trainers"
   },
   {
    "lead": "Empower: Training.",
    "t": "p",
    "text": "When you issue the Empower order to this facility, the facility’s hirelings conduct training exercises for the next 7 days. Any character who trains here for at least 8 hours on each of those days gains a benefit at the end of the training period. The benefit depends on which trainer is present in the facility, as noted in the Expert Trainers table. The benefit lasts for 7 days."
   }
  ],
  "name": "Training Area",
  "page": "348",
  "source": "DMG'24"
 },
 "trophy-room": {
  "blocks": [
   {
    "t": "p",
    "text": "This room houses a collection of mementos, such as weapons from old battles, the mounted heads of slain creatures, trinkets plucked from dungeons and ruins, and trophies passed down from ancestors."
   },
   {
    "lead": "Research Options.",
    "t": "p",
    "text": "When you issue the Research order to this facility, choose one of the following options:"
   },
   {
    "lead": "Research: Lore.",
    "t": "p",
    "text": "You commission the facility's hireling to research a topic of your choice. The topic can be a legend, any kind of creature, or a famous object. The topic need not be directly related to items on display in the room, as the trophies provide clues to research a wide variety of other subjects. The work takes 7 days. When the research concludes, the hireling obtains up to three accurate pieces of information about the topic that were previously unknown to you and shares this knowledge with you the next time you speak with them. The DM determines what information is learned."
   },
   {
    "lead": "Research: Trinket Trophy.",
    "t": "p",
    "text": "You commission the facility's hireling to search for a trinket that might be of use to you. The work takes 7 days. When the research concludes, roll any die. If the number rolled is odd, the hireling finds nothing useful. If the number rolled is even, the hireling finds a magic item. Roll on the Implements—Common table in chapter 7 to determine what it is."
   }
  ],
  "name": "Trophy Room",
  "page": "349",
  "source": "DMG'24"
 },
 "war-room": {
  "blocks": [
   {
    "t": "p",
    "text": "The War Room is where you plan military actions in consultation with an inner circle of loyal lieutenants, each one a battle-hardened Veteran Warrior (see the Monster Manual) whose alignment matches yours. You start with two lieutenants but can add more, as described below. If your Bastion lacks facilities to house your lieutenants, they secure accommodations in the inn or settlement closest to your Bastion. Lieutenants are hirelings, not Bastion Defenders; however, if your Bastion is attacked (see \"Bastion Events\" at the end of this chapter), each lieutenant housed in your Bastion reduces by 1 the number of dice you roll to determine how many Bastion Defenders are lost in the attack."
   },
   {
    "t": "p",
    "text": "The War Room contains war memorabilia plus a large table surrounded by enough chairs for you and your lieutenants."
   },
   {
    "lead": "Recruit Options.",
    "t": "p",
    "text": "When you issue the Recruit order to this facility, choose one of the following options:"
   },
   {
    "lead": "Recruit: Lieutenant.",
    "t": "p",
    "text": "You gain one new lieutenant. You can have up to ten lieutenants at any time. Assign names and personalities to them as you see fit."
   },
   {
    "lead": "Recruit: Soldiers.",
    "t": "p",
    "text": "You commission one or more of your lieutenants to assemble a small army. Each lieutenant can muster one hundred Guards (see the Monster Manual) in 7 days to fight for your cause. Reduce that number to twenty if you want them to be mounted on Riding Horses (see the Monster Manual). It costs you 1 GP per day to feed each guard and each horse in your army. Wherever the army goes, it must be led by you or at least one of your lieutenants, or else it disbands immediately. The army also disbands if it goes 1 day without being fed. Otherwise, the army remains until it is destroyed or you command it to disband. You can't issue this Recruit order again until your current army disbands or is destroyed."
   }
  ],
  "name": "War Room",
  "page": "349",
  "source": "DMG'24"
 },
 "workshop": {
  "blocks": [
   {
    "t": "p",
    "text": "This Workshop is a creative space where useful items can be crafted."
   },
   {
    "lead": "Artisan's Tools.",
    "t": "p",
    "text": "The Workshop comes equipped with six different kinds of Artisan's Tools, chosen from the following list:"
   },
   {
    "items": [
     "Carpenter's Tools",
     "Cobbler's Tools",
     "Glassblower's Tools",
     "Jeweler's Tools",
     "Leatherworker's Tools",
     "Mason's Tools",
     "Painter's Tools",
     "Potter's Tools",
     "Tinker's Tools",
     "Weaver's Tools",
     "Woodcarver's Tools"
    ],
    "t": "list"
   },
   {
    "lead": "Craft Options.",
    "t": "p",
    "text": "When you issue the Craft order to this facility, choose one of the following options:"
   },
   {
    "lead": "Craft: Adventuring Gear.",
    "t": "p",
    "text": "The facility's hirelings craft anything that can be made with the tools you chose when you added the Workshop to your Bastion (see above), using the rules in the Player's Handbook."
   },
   {
    "lead": "Craft: Magic Item (Implement).",
    "t": "p",
    "text": "If you are level 9+, you can commission the facility's hirelings to craft a Common or an Uncommon magic item chosen by you from the Implements tables in chapter 7. The facility has the tool required to craft the item, and the hirelings have proficiency with that tool as well as proficiency in the Arcana skill. See the \"Crafting Magic Items\" section in chapter 7 for the time and money that must be spent to craft the item. If the item allows its user to cast any spells from it, you must craft the item yourself (the facility's hirelings can assist), and you must have all those spells prepared every day you spend crafting the item."
   },
   {
    "lead": "Source of Inspiration.",
    "t": "p",
    "text": "After spending an entire Short Rest in your Workshop, you gain Heroic Inspiration. You can't gain this benefit again until you finish a Long Rest."
   },
   {
    "lead": "Enlarging the Facility.",
    "t": "p",
    "text": "You can enlarge your Workshop to a Vast facility by spending 2,000 GP. If you do so, the Workshop gains two additional hirelings and three additional Artisan's Tools (chosen from the list above)."
   }
  ],
  "name": "Workshop",
  "page": "349",
  "source": "DMG'24"
 }
};
