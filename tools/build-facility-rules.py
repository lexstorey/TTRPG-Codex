#!/usr/bin/env python3
"""
tools/build-facility-rules.py — turn Facilities.csv into assets/js/data/facility-rules.js

Why a generator and not a one-off paste
---------------------------------------
The CSV is the source of truth and will be re-exported when the rules change.
Everything here is deterministic apart from the table reconstructions below, so
a re-run reproduces the file exactly.

The table problem
-----------------
Whatever produced the CSV dropped the cell delimiters, so every table arrives as
run-on text:

    1d100Winnings01-501d6 x 10 GP51-852d6 x 10 GP86-954d6 x 10 GP96-0010d6 x 10 GP

Eight paragraphs across seven facilities are affected. A parser that guesses
where the cell boundaries are would be wrong in ways nobody would notice at the
table, so each is reconstructed by hand below and matched against the CSV by a
prefix of its run-on text. If the CSV changes and a prefix stops matching, the
build FAILS loudly rather than silently dropping a table.

Usage:  python3 tools/build-facility-rules.py [path/to/Facilities.csv]
"""
import csv
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CSV_PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'Facilities.csv')
OUT_PATH = os.path.join(ROOT, 'assets', 'js', 'data', 'facility-rules.js')
FACILITIES_JS = os.path.join(ROOT, 'assets', 'js', '23-bastions.js')

# ---------------------------------------------------------------------------
# Hand-reconstructed tables.
#
# key    — a prefix of the run-on paragraph, used to find it in the CSV
# title  — the table's caption, as printed in the source
# head   — column headers
# rows   — the cells
# before — prose that ran on BEFORE the table in the same paragraph
# after  — prose that ran on AFTER it
# ---------------------------------------------------------------------------
TABLES = [
    {
        'key': 'Curio InvestmentInvestment',
        'title': 'Curio Investment',
        'head': ['Investment', 'Item Rarity'],
        'rows': [['150 GP', 'Common'], ['600 GP', 'Uncommon'],
                 ['6,000 GP', 'Rare'], ['60,000 GP', 'Very Rare']],
        'extra': {
            'title': 'Curios Collected',
            'head': ['Haunted Facilities', 'Magic Items Acquired', 'Cursed Item Chance (1d100)'],
            'rows': [['0', '1', '1-2 (flip a coin)'],
                     ['1-2', '1d3', '01-10'],
                     ['3-5', '1d4', '01-20'],
                     ['6', '1d4', '01-25']],
        },
        'after': ('To determine how many magic items your hireling brings back, count the Haunted special '
                  'facilities in your Bastion, then roll the die indicated in the Magic Items Acquired column '
                  'on the Curios Collected table. The DM rolls on the Cursed Item Chance (1d100) column to '
                  'determine whether one of the magic items carries a curse. The DM chooses which item is '
                  'cursed and establishes the nature of the curse.'),
    },
    {
        'key': 'Garden TypesGarden Type',
        'title': 'Garden Types',
        'head': ['Garden Type', 'Description', 'Harvest'],
        'rows': [
            ['Decorative', 'Aesthetically pleasing garden full of flowers and topiaries.',
             'Ten exquisite floral bouquets (worth 5 GP each), ten vials of Perfume, or ten Candles'],
            ['Food', 'Garden of delicious mushrooms or vegetables', "100 days' worth of Rations"],
            ['Herb', 'Garden of rare herbs, some of which have medicinal uses',
             "Herbs that are used to create either ten Healer's Kits or one Potion of Healing"],
            ['Poison', 'Garden stocked with plants and fungi from which poisons and antitoxin can be extracted',
             'Plants that are used to create either two vials of Antitoxin or one vial of Basic Poison'],
        ],
        'after_lead': 'Enlarging the Facility.',
        'after': ('You can enlarge your Garden to a Vast facility by spending 2,000 GP. A Vast Garden is '
                  'equivalent to two Roomy Gardens and can include two of the same type of Garden or two '
                  'different types. When you issue the Harvest order to a Vast Garden, each component garden '
                  'produces its own harvest. A Vast Garden gains one additional hireling.'),
    },
    {
        'key': 'Sample GuildsGuild',
        'title': 'Sample Guilds',
        'head': ['Guild', 'Symbol', 'Assignment'],
        'rows': [
            ["Adventurers' Guild", 'Lit torch',
             'You send adventurers to track down a Beast that has a Challenge Rating of 2 or lower and is '
             'known to lair within 50 miles of your Bastion. The adventurers slay or capture the creature '
             '(your choice) in 1d6 + 1 days. If the creature is slain and your Bastion has a Trophy Room, '
             'you can add a trophy taken from the creature to that facility. If the creature is captured and '
             'your Bastion has a Menagerie, you can add the creature to that facility, provided the facility '
             'has space to house it.'],
            ["Bakers' Guild", 'Pastry',
             'You assign bakers to create baked goods for a prestigious event that occurs within the next 7 '
             'days. You can receive payment in coin (500 GP) or in the form of a favor owed to you by the '
             "event's host, the details of which are left to you and the DM."],
            ["Brewers' Guild", 'Foaming mug',
             'You assign brewers to deliver fifty 40-gallon barrels of ale (worth 10 GP each) to your Bastion '
             'in 7 days.'],
            ["Masons' Guild", 'Stone mask',
             'You assign masons to add a defensive wall to your Bastion at no cost. Alternatively, you can '
             "have the masons perform this work for another character's Bastion, provided their Bastion is "
             'within 1 mile of yours. Each 5-foot square of defensive wall takes 1 day to build instead of 10 '
             '(see "Bastion Map").'],
            ["Shipbuilders' Guild", 'Crossed oars',
             'You assign shipbuilders to build one of the vehicles in the Airborne and Waterborne Vehicles '
             "table of the Player's Handbook. You pay the full cost of the vehicle, and the work takes 1 day "
             "per 1,000 GP of the vehicle's cost (a Rowboat can be made in 1 day)."],
            ["Thieves' Guild", 'White key',
             'You assign thieves to infiltrate a location within 50 miles of your Bastion and steal a '
             'nonmagical object from it. The object can be no bigger than 5 feet in any dimension and is '
             'delivered to your Bastion in 1d6 + 1 days. The DM may decide this activity leaves you at risk '
             'of retaliation from law enforcement or the victim.'],
        ],
    },
    {
        'key': '1d6Saving Throw',
        'title': 'Meditation Focus',
        'head': ['1d6', 'Saving Throw'],
        'rows': [['1', 'Strength'], ['2', 'Dexterity'], ['3', 'Constitution'],
                 ['4', 'Intelligence'], ['5', 'Wisdom'], ['6', 'Charisma']],
    },
    {
        'key': 'Menagerie CreaturesCreature',
        'title': 'Menagerie Creatures',
        'head': ['Creature', 'Size', 'Cost'],
        'rows': [['Ape', 'Medium', '500 GP'], ['Black Bear', 'Medium', '500 GP'],
                 ['Brown Bear', 'Large', '1,000 GP'], ['Constrictor Snake', 'Large', '250 GP'],
                 ['Crocodile', 'Large', '500 GP'], ['Dire Wolf', 'Large', '1,000 GP'],
                 ['Giant Vulture', 'Large', '1,000 GP'], ['Hyena', 'Medium', '50 GP'],
                 ['Jackal', 'Small', '50 GP'], ['Lion', 'Large', '1,000 GP'],
                 ['Owlbear', 'Large', '3,500 GP'], ['Panther', 'Medium', '250 GP'],
                 ['Tiger', 'Large', '1,000 GP']],
        'after': ("With the DM's consent, you can add different creatures than those shown in the Menagerie "
                  'Creatures table to your Menagerie. The cost of a creature depends on its Challenge Rating, '
                  'as shown on the Creature Costs by Challenge Rating table. Typically only Beasts and some '
                  'Monstrosities can be kept in a Menagerie, though the DM might allow other creatures.'),
    },
    {
        'key': 'Expert TrainersTrainer Type',
        'title': 'Expert Trainers',
        'head': ['Trainer Type', 'Empower Effect'],
        'rows': [
            ['Battle Expert', 'When you take damage from an attack made with an Unarmed Strike or a weapon, '
                              'you can take a Reaction to reduce this damage by 1d4.'],
            ['Skills Expert', 'You gain proficiency in one of the following skills of your choice: '
                              'Acrobatics, Athletics, Performance, Sleight of Hand, or Stealth.'],
            ['Tools Expert', 'You gain proficiency with one tool of your choice.'],
            ['Unarmed Combat Expert', 'When you hit with your Unarmed Strike and deal damage, the attack '
                                      'deals an extra 1d4 Bludgeoning damage.'],
            ['Weapon Expert', 'Choose a kind of Simple or Martial weapon, such as Spear or Longbow. If you '
                              "aren't proficient with the weapon, you gain proficiency with it. If you "
                              'already have proficiency with the weapon, you can use its mastery property.'],
        ],
        'after_lead': 'Empower: Training.',
        'after': ('When you issue the Empower order to this facility, the facility\u2019s hirelings conduct '
                  'training exercises for the next 7 days. Any character who trains here for at least 8 hours '
                  'on each of those days gains a benefit at the end of the training period. The benefit '
                  'depends on which trainer is present in the facility, as noted in the Expert Trainers '
                  'table. The benefit lasts for 7 days.'),
    },
    {
        'key': '1d100Winnings',
        'title': 'Gambling Hall Winnings',
        'head': ['1d100', 'Winnings'],
        'rows': [['01-50', '1d6 \u00d7 10 GP'], ['51-85', '2d6 \u00d7 10 GP'],
                 ['86-95', '4d6 \u00d7 10 GP'], ['96-00', '10d6 \u00d7 10 GP']],
    },
    {
        # Not a table in the source — a run-on LIST of tool options.
        'key': "Carpenter's ToolsCobbler's Tools",
        'list': ["Carpenter's Tools", "Cobbler's Tools", "Glassblower's Tools", "Jeweler's Tools",
                 "Leatherworker's Tools", "Mason's Tools", "Painter's Tools", "Potter's Tools",
                 "Tinker's Tools", "Weaver's Tools", "Woodcarver's Tools"],
        'after_lead': 'Craft Options.',
        'after': 'When you issue the Craft order to this facility, choose one of the following options:',
    },
]


def facility_ids():
    """name -> id, straight out of the app's own catalogue."""
    src = open(FACILITIES_JS, encoding='utf-8').read()
    pairs = re.findall(r'\{ id:"([a-z0-9-]+)", name:"([^"]+)"', src)
    return {name: fid for fid, name in pairs}


def split_lead(para):
    """A labelled paragraph starts with a Title Case phrase or one holding a colon."""
    m = re.match(r'^([^.]{1,60}\.)\s+\S', para)
    if not m:
        return None, para
    cand = m.group(1)
    if not cand[0].isupper():
        return None, para
    if ':' not in cand:
        words = [w for w in re.findall(r"[A-Za-z']+", cand) if len(w) > 3]
        if not words:
            return None, para
        if sum(1 for w in words if w[0].isupper()) / len(words) < 0.6:
            return None, para
    return cand, para[m.end(1):].strip()


def blocks_for(text, used):
    out = []
    for para in text.split('\n'):
        para = para.strip()
        if not para:
            continue
        spec = next((t for t in TABLES if para.startswith(t['key'])), None)
        if spec:
            used.add(spec['key'])
            if spec.get('before'):
                out.append({'t': 'p', 'text': spec['before']})
            if spec.get('list'):
                out.append({'t': 'list', 'items': spec['list']})
            else:
                out.append({'t': 'table', 'title': spec['title'], 'head': spec['head'], 'rows': spec['rows']})
            if spec.get('extra'):
                e = spec['extra']
                out.append({'t': 'table', 'title': e['title'], 'head': e['head'], 'rows': e['rows']})
            if spec.get('after'):
                blk = {'t': 'p', 'text': spec['after']}
                if spec.get('after_lead'):
                    blk['lead'] = spec['after_lead']
                out.append(blk)
            continue
        lead, body = split_lead(para)
        blk = {'t': 'p', 'text': body}
        if lead:
            blk['lead'] = lead
        out.append(blk)
    return out


def main():
    ids = facility_ids()
    rows = list(csv.DictReader(open(CSV_PATH, encoding='utf-8')))
    used = set()
    data = {}
    unmatched = []

    for r in rows:
        fid = ids.get(r['Name'])
        if not fid:
            unmatched.append(r['Name'])
            continue
        data[fid] = {
            'name': r['Name'],
            'source': r['Source'],
            'page': '' if r['Page'] in ('undefined', '') else r['Page'],
            'blocks': blocks_for(r['Text'], used),
        }

    if unmatched:
        print(f"FAIL — {len(unmatched)} CSV row(s) have no facility in the app: {unmatched}")
        return 1
    missing_app = [n for n in ids if n not in {r['Name'] for r in rows}]
    if missing_app:
        print(f"FAIL — {len(missing_app)} app facilit(ies) have no CSV row: {missing_app}")
        return 1
    stale = [t['key'] for t in TABLES if t['key'] not in used]
    if stale:
        print("FAIL — reconstructed table(s) no longer match the CSV, so they would have been dropped:")
        for k in stale:
            print(f"    {k!r}")
        return 1

    body = json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True)
    header = (
        "/*\n"
        "  facility-rules.js — GENERATED, do not hand-edit.\n"
        "\n"
        "  Built by tools/build-facility-rules.py from Facilities.csv. The full rules\n"
        "  text for every special facility, which the app previously only had as a\n"
        "  one-line summary.\n"
        "\n"
        "  Block types:\n"
        "    {t:'p', lead?, text}                 a paragraph, lead is its bold label\n"
        "    {t:'table', title, head[], rows[][]} a table the CSV had lost the delimiters for\n"
        "    {t:'list', items[]}                  a run-on list, likewise\n"
        "\n"
        "  Re-run the generator after any CSV change; it fails loudly rather than\n"
        "  silently dropping a facility or a hand-rebuilt table.\n"
        "*/\n"
    )
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, 'w', encoding='utf-8') as fh:
        fh.write(header + "const FACILITY_RULES = " + body + ";\n")

    tables = sum(1 for f in data.values() for b in f['blocks'] if b['t'] == 'table')
    leads = sum(1 for f in data.values() for b in f['blocks'] if b.get('lead'))
    chars = sum(len(b.get('text', '')) for f in data.values() for b in f['blocks'])
    size = os.path.getsize(OUT_PATH)
    print(f"wrote {OUT_PATH}")
    print(f"  {len(data)} facilities · {sum(len(f['blocks']) for f in data.values())} blocks "
          f"· {leads} labelled · {tables} tables · {chars:,} chars of prose · {size:,} bytes")
    return 0


if __name__ == '__main__':
    sys.exit(main())
