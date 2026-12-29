// Roster and balance for Mana Legends. The Pages Functions bundler on this project cannot import JSON.
export default {
  "rulesVersion": "mana-legends-2.21.0-balance",
  "balance": {
    "hpPerToughness": 60,
    "atkPerPower": 8,
    "starScale": [
      1,
      1.8,
      3.2
    ],
    "baseInterval": 8,
    "intervalWeight": 0.4,
    "minInterval": 3,
    "maxInterval": 12,
    "vigilanceShield": 20,
    "deathtouchThreshold": 0.3,
    "maxTicks": 420,
    "walkStep": 4,
    "hasteStep": 3,
    "flyStep": 2
  },
  "economy": {
    "startBonus": 5,
    "incomeBase": 2,
    "incomePerRound": 1,
    "winBonus": 1,
    "startHealth": 40,
    "startLevel": 2,
    "startXp": 0,
    "roundsToWin": 8,
    "rerollCost": 2,
    "xpBuyCost": 4,
    "xpBuyAmount": 4,
    "interestStep": 10,
    "interestMax": 2,
    "shopSize": 5,
    "benchSize": 5,
    "cols": 6,
    "rows": 3,
    "xpPerRound": 2,
    "levelUps": [
      {
        "level": 2,
        "xp": 0,
        "cap": 3
      },
      {
        "level": 3,
        "xp": 2,
        "cap": 4
      },
      {
        "level": 4,
        "xp": 6,
        "cap": 5
      },
      {
        "level": 5,
        "xp": 12,
        "cap": 5
      },
      {
        "level": 6,
        "xp": 20,
        "cap": 5
      },
      {
        "level": 7,
        "xp": 30,
        "cap": 5
      }
    ],
    "shopOdds": {
      "2": [
        70,
        25,
        5,
        0,
        0
      ],
      "3": [
        55,
        30,
        15,
        0,
        0
      ],
      "4": [
        40,
        30,
        20,
        10,
        0
      ],
      "5": [
        25,
        30,
        25,
        15,
        5
      ],
      "6": [
        16,
        24,
        30,
        20,
        10
      ],
      "7": [
        10,
        15,
        25,
        30,
        20
      ]
    },
    "poolSize": {
      "1": 15,
      "2": 12,
      "3": 9,
      "4": 10,
      "5": 9
    },
    "lineup": {
      "1": 4,
      "2": 6,
      "3": 5,
      "4": 5,
      "5": 4
    }
  },
  "traits": {
    "W": {
      "name": "White",
      "flavor": "Shields",
      "thresholds": [
        {
          "count": 2,
          "shield": 38,
          "label": "Shield 38"
        },
        {
          "count": 4,
          "shield": 85,
          "label": "Shield 85"
        },
        {
          "count": 6,
          "shield": 150,
          "label": "Shield 150"
        }
      ]
    },
    "U": {
      "name": "Blue",
      "flavor": "Ability speed",
      "thresholds": [
        {
          "count": 2,
          "abilityHaste": 0.1,
          "label": "Abilities 10% sooner"
        },
        {
          "count": 4,
          "abilityHaste": 0.22,
          "label": "Abilities 22% sooner"
        },
        {
          "count": 6,
          "abilityHaste": 0.34,
          "label": "Abilities 34% sooner"
        }
      ]
    },
    "B": {
      "name": "Black",
      "flavor": "Lifesteal and execute",
      "thresholds": [
        {
          "count": 2,
          "lifesteal": 0.25,
          "label": "Lifesteal 25%"
        },
        {
          "count": 4,
          "lifesteal": 0.4,
          "execute": 0.1,
          "label": "Lifesteal 40% and execute below 10%"
        },
        {
          "count": 6,
          "lifesteal": 0.45,
          "execute": 0.2,
          "label": "Lifesteal 45% and execute below 20%"
        }
      ]
    },
    "R": {
      "name": "Red",
      "flavor": "Attack speed and damage",
      "thresholds": [
        {
          "count": 2,
          "attackSpeed": 0.15,
          "label": "Attack speed +15%"
        },
        {
          "count": 4,
          "attackSpeed": 0.3,
          "label": "Attack speed +30%"
        },
        {
          "count": 6,
          "attackSpeed": 0.3,
          "damage": 0.2,
          "label": "Attack speed +30% and damage +20%"
        }
      ]
    },
    "G": {
      "name": "Green",
      "flavor": "Health",
      "thresholds": [
        {
          "count": 2,
          "health": 0.14,
          "label": "+14% health"
        },
        {
          "count": 4,
          "health": 0.3,
          "label": "+30% health"
        },
        {
          "count": 6,
          "health": 0.5,
          "label": "+50% health"
        }
      ]
    }
  },
  "units": [
    {
      "id": "healers-hawk",
      "name": "Healer's Hawk",
      "scryfallId": "069cfaa5-bba4-4503-b54e-b98fa9f0a0fc",
      "typeLine": "Creature \u2014 Bird",
      "colors": [
        "W"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "flying",
        "lifelink"
      ],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/0/6/069cfaa5-bba4-4503-b54e-b98fa9f0a0fc.jpg?1787563133",
      "tune": {
        "hp": 1.3,
        "atk": 1.3
      }
    },
    {
      "id": "siren-stormtamer",
      "name": "Siren Stormtamer",
      "scryfallId": "073c301e-5bb6-49fa-bf61-2f662030540f",
      "typeLine": "Creature \u2014 Siren Pirate Wizard",
      "colors": [
        "U"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_shield",
        "amount": 20,
        "target": "weakest",
        "cooldown": 14
      },
      "art": "https://cards.scryfall.io/art_crop/front/0/7/073c301e-5bb6-49fa-bf61-2f662030540f.jpg?1783913883",
      "tune": {
        "hp": 0.72,
        "atk": 0.72
      }
    },
    {
      "id": "typhoid-rats",
      "name": "Typhoid Rats",
      "scryfallId": "6c37f680-770b-4d0e-8bf7-44ba3449d419",
      "typeLine": "Creature \u2014 Rat",
      "colors": [
        "B"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "deathtouch"
      ],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/c/6c37f680-770b-4d0e-8bf7-44ba3449d419.jpg?1783908707",
      "tune": {
        "hp": 2.4,
        "atk": 1.3
      }
    },
    {
      "id": "goblin-guide",
      "name": "Goblin Guide",
      "scryfallId": "3c0f5411-1940-410f-96ce-6f92513f753a",
      "typeLine": "Creature \u2014 Goblin Scout",
      "colors": [
        "R"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 2,
      "toughness": 2,
      "keywords": [
        "haste"
      ],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/c/3c0f5411-1940-410f-96ce-6f92513f753a.jpg?1783930165",
      "tune": {
        "hp": 0.8,
        "atk": 0.8
      }
    },
    {
      "id": "llanowar-elves",
      "name": "Llanowar Elves",
      "scryfallId": "6a0b230b-d391-4998-a3f7-7b158a0ec2cd",
      "typeLine": "Creature \u2014 Elf Druid",
      "colors": [
        "G"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "enter_haste",
        "amount": 1
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/a/6a0b230b-d391-4998-a3f7-7b158a0ec2cd.jpg?1783909057",
      "tune": {
        "hp": 0.82,
        "atk": 0.82
      }
    },
    {
      "id": "ornithopter",
      "name": "Ornithopter",
      "scryfallId": "305078a5-ac18-4721-bba2-3434eba5b1cf",
      "typeLine": "Artifact Creature \u2014 Thopter",
      "colors": [],
      "manaValue": 0,
      "cost": 1,
      "power": 0,
      "toughness": 2,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_shield",
        "target": "escort",
        "amount": 34,
        "cooldown": 12
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/0/305078a5-ac18-4721-bba2-3434eba5b1cf.jpg?1783918410"
    },
    {
      "id": "walking-ballista",
      "name": "Walking Ballista",
      "scryfallId": "5272436e-74f0-44c4-a291-ea8ebc3f1525",
      "typeLine": "Artifact Creature \u2014 Construct",
      "colors": [],
      "manaValue": 0,
      "cost": 1,
      "power": 0,
      "toughness": 0,
      "counters": 1,
      "range": 3,
      "keywords": [],
      "ability": {
        "kind": "enter_ping",
        "amount": 10,
        "target": "weakest",
        "cooldown": 12
      },
      "art": "https://cards.scryfall.io/art_crop/front/5/2/5272436e-74f0-44c4-a291-ea8ebc3f1525.jpg?1783930088",
      "tune": {
        "hp": 1.9,
        "atk": 1.2
      }
    },
    {
      "id": "stromkirk-noble",
      "name": "Stromkirk Noble",
      "scryfallId": "0f306c7e-cacc-4c26-a3f1-fad4f3ff7cf3",
      "typeLine": "Creature \u2014 Vampire Noble",
      "colors": [
        "R"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "grow",
        "amount": 4,
        "max": 6
      },
      "art": "https://cards.scryfall.io/art_crop/front/0/f/0f306c7e-cacc-4c26-a3f1-fad4f3ff7cf3.jpg?1783908921",
      "tune": {
        "hp": 1.1,
        "atk": 1.1
      }
    },
    {
      "id": "soul-warden",
      "name": "Soul Warden",
      "scryfallId": "d96266b3-a7cb-40ce-a328-ac13719fe5f0",
      "typeLine": "Creature \u2014 Human Cleric",
      "colors": [
        "W"
      ],
      "manaValue": 1,
      "cost": 1,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "enter_heal",
        "amount": 6,
        "target": "all"
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/9/d96266b3-a7cb-40ce-a328-ac13719fe5f0.jpg?1783936677",
      "tune": {
        "hp": 1.35,
        "atk": 1.35
      }
    },
    {
      "id": "adanto-vanguard",
      "name": "Adanto Vanguard",
      "scryfallId": "21c950d7-b4f6-4902-8c9a-98f2933f9fa5",
      "typeLine": "Creature \u2014 Vampire Soldier",
      "colors": [
        "W"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "survive_once"
      },
      "art": "https://cards.scryfall.io/art_crop/front/2/1/21c950d7-b4f6-4902-8c9a-98f2933f9fa5.jpg?1783935808",
      "tune": {
        "hp": 1.45,
        "atk": 1.45
      }
    },
    {
      "id": "child-of-night",
      "name": "Child of Night",
      "scryfallId": "3887af00-a87d-4396-b82b-38b88c084e8e",
      "typeLine": "Creature \u2014 Vampire",
      "colors": [
        "B"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 1,
      "keywords": [
        "lifelink"
      ],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/8/3887af00-a87d-4396-b82b-38b88c084e8e.jpg?1783930429",
      "tune": {
        "hp": 1.35,
        "atk": 1.35
      }
    },
    {
      "id": "viashino-pyromancer",
      "name": "Viashino Pyromancer",
      "scryfallId": "9f52ada2-cabc-46a3-99df-271833a86909",
      "typeLine": "Creature \u2014 Lizard Wizard",
      "colors": [
        "R"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "enter_ping",
        "amount": 10,
        "target": "weakest",
        "cooldown": 12
      },
      "art": "https://cards.scryfall.io/art_crop/front/9/f/9f52ada2-cabc-46a3-99df-271833a86909.jpg?1783908920"
    },
    {
      "id": "runeclaw-bear",
      "name": "Runeclaw Bear",
      "scryfallId": "d1995238-79cc-4381-9595-71ef11ea1e36",
      "typeLine": "Creature \u2014 Bear",
      "colors": [
        "G"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/1/d1995238-79cc-4381-9595-71ef11ea1e36.jpg?1783939162",
      "tune": {
        "hp": 1.1,
        "atk": 1.1
      }
    },
    {
      "id": "qasali-pridemage",
      "name": "Qasali Pridemage",
      "scryfallId": "a103646d-b363-4896-a48f-0527d746587e",
      "typeLine": "Creature \u2014 Cat Wizard",
      "colors": [
        "G",
        "W"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "exalted",
        "amount": 10
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/1/a103646d-b363-4896-a48f-0527d746587e.jpg?1783921808",
      "tune": {
        "hp": 0.9,
        "atk": 0.9
      }
    },
    {
      "id": "ice-fang-coatl",
      "name": "Ice-Fang Coatl",
      "scryfallId": "6a55cfed-e76c-4ade-ac78-a546e05fe8da",
      "typeLine": "Snow Creature \u2014 Snake",
      "colors": [
        "G",
        "U"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_haste",
        "amount": 1
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/a/6a55cfed-e76c-4ade-ac78-a546e05fe8da.jpg?1783933081",
      "tune": {
        "hp": 0.68,
        "atk": 0.68
      }
    },
    {
      "id": "young-pyromancer",
      "name": "Young Pyromancer",
      "scryfallId": "c0d74ecd-a595-4012-81b4-083264b40c94",
      "typeLine": "Creature \u2014 Human Shaman",
      "colors": [
        "R"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "spawn_on_cast",
        "token": "elemental",
        "max": 1
      },
      "art": "https://cards.scryfall.io/art_crop/front/c/0/c0d74ecd-a595-4012-81b4-083264b40c94.jpg?1783907139"
    },
    {
      "id": "thalia-guardian-of-thraben",
      "name": "Thalia, Guardian of Thraben",
      "scryfallId": "c9f8b8fb-1cd8-450e-a1fe-892e7a323479",
      "typeLine": "Legendary Creature \u2014 Human Soldier",
      "colors": [
        "W"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 1,
      "keywords": [
        "first_strike"
      ],
      "ability": {
        "kind": "tax",
        "amount": 8
      },
      "art": "https://cards.scryfall.io/art_crop/front/c/9/c9f8b8fb-1cd8-450e-a1fe-892e7a323479.jpg?1783924909"
    },
    {
      "id": "steel-overseer",
      "name": "Steel Overseer",
      "scryfallId": "7601fbf2-916f-44b2-837a-201fd8304613",
      "typeLine": "Artifact Creature \u2014 Construct",
      "colors": [],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "artifact_buff",
        "amount": 4,
        "life": 12,
        "cooldown": 14
      },
      "art": "https://cards.scryfall.io/art_crop/front/7/6/7601fbf2-916f-44b2-837a-201fd8304613.jpg?1783906018"
    },
    {
      "id": "bloodghast",
      "name": "Bloodghast",
      "scryfallId": "cee85485-598f-4dfc-aa0b-7b1de86c7788",
      "typeLine": "Creature \u2014 Vampire Spirit",
      "colors": [
        "B"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 2,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "survive_once"
      },
      "art": "https://cards.scryfall.io/art_crop/front/c/e/cee85485-598f-4dfc-aa0b-7b1de86c7788.jpg?1783903786",
      "tune": {
        "hp": 1.4,
        "atk": 1.4
      }
    },
    {
      "id": "stoneforge-mystic",
      "name": "Stoneforge Mystic",
      "scryfallId": "4d3473d0-b46f-41f5-ac1e-ba217f7747d4",
      "typeLine": "Creature \u2014 Kor Artificer",
      "colors": [
        "W"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "gear_shield",
        "amount": 18
      },
      "art": "https://cards.scryfall.io/art_crop/front/4/d/4d3473d0-b46f-41f5-ac1e-ba217f7747d4.jpg?1783930209",
      "tune": {
        "hp": 1.1,
        "atk": 1.1
      }
    },
    {
      "id": "spellstutter-sprite",
      "name": "Spellstutter Sprite",
      "scryfallId": "3899605d-2203-4ab6-9ff5-69490382eea4",
      "typeLine": "Creature \u2014 Faerie Wizard",
      "colors": [
        "U"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 1,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "counter",
        "amount": 1
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/8/3899605d-2203-4ab6-9ff5-69490382eea4.jpg?1783939994",
      "tune": {
        "hp": 1.15,
        "atk": 1.15
      }
    },
    {
      "id": "sakura-tribe-elder",
      "name": "Sakura-Tribe Elder",
      "scryfallId": "7a8b1c49-8594-426d-b585-41140235bb0e",
      "typeLine": "Creature \u2014 Snake Shaman",
      "colors": [
        "G"
      ],
      "manaValue": 2,
      "cost": 2,
      "power": 1,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "treasure_death",
        "amount": 1
      },
      "art": "https://cards.scryfall.io/art_crop/front/7/a/7a8b1c49-8594-426d-b585-41140235bb0e.jpg?1783903761",
      "tune": {
        "hp": 2.1,
        "atk": 2.1
      }
    },
    {
      "id": "phantom-warrior",
      "name": "Phantom Warrior",
      "scryfallId": "11cbdf06-f6b5-4bd8-80bf-6d7e57649684",
      "typeLine": "Creature \u2014 Illusion Warrior",
      "colors": [
        "U"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [
        "unblockable"
      ],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/1/1/11cbdf06-f6b5-4bd8-80bf-6d7e57649684.jpg?1783932908",
      "tune": {
        "hp": 1.65,
        "atk": 1.65
      }
    },
    {
      "id": "banisher-priest",
      "name": "Banisher Priest",
      "scryfallId": "df4615ca-f536-461c-b5a9-156f929d64ca",
      "typeLine": "Creature \u2014 Human Cleric",
      "colors": [
        "W"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_stun",
        "ticks": 8,
        "target": "front",
        "cooldown": 18
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/f/df4615ca-f536-461c-b5a9-156f929d64ca.jpg?1783908817"
    },
    {
      "id": "aether-adept",
      "name": "Aether Adept",
      "scryfallId": "1640b76d-15d6-4b08-a34b-c5432259d570",
      "typeLine": "Creature \u2014 Human Wizard",
      "colors": [
        "U"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_stun",
        "ticks": 10,
        "target": "weakest",
        "cooldown": 16
      },
      "art": "https://cards.scryfall.io/art_crop/front/1/6/1640b76d-15d6-4b08-a34b-c5432259d570.jpg?1783939498",
      "tune": {
        "hp": 1.1,
        "atk": 1.1
      }
    },
    {
      "id": "vampire-nighthawk",
      "name": "Vampire Nighthawk",
      "scryfallId": "7aff07f9-9528-4149-9af0-f4e3c66c9dc5",
      "typeLine": "Creature \u2014 Vampire Shaman",
      "colors": [
        "B"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 3,
      "keywords": [
        "flying",
        "deathtouch",
        "lifelink"
      ],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/7/a/7aff07f9-9528-4149-9af0-f4e3c66c9dc5.jpg?1787562825",
      "tune": {
        "hp": 1.08,
        "atk": 1.08
      }
    },
    {
      "id": "guttersnipe",
      "name": "Guttersnipe",
      "scryfallId": "f6bb1ffc-2251-4655-b8f9-4c8047dd5d5f",
      "typeLine": "Creature \u2014 Goblin Shaman",
      "colors": [
        "R"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_ping",
        "amount": 6,
        "target": "all",
        "cooldown": 15
      },
      "art": "https://cards.scryfall.io/art_crop/front/f/6/f6bb1ffc-2251-4655-b8f9-4c8047dd5d5f.jpg?1785497556"
    },
    {
      "id": "centaur-courser",
      "name": "Centaur Courser",
      "scryfallId": "e8b67ee8-3189-4426-8b1a-b540267768fd",
      "typeLine": "Creature \u2014 Centaur Warrior",
      "colors": [
        "G"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 3,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/e/8/e8b67ee8-3189-4426-8b1a-b540267768fd.jpg?1783932966",
      "tune": {
        "hp": 1.12,
        "atk": 1.12
      }
    },
    {
      "id": "mayhem-devil",
      "name": "Mayhem Devil",
      "scryfallId": "674f3a8a-4552-4289-b92a-06ce158f115c",
      "typeLine": "Creature \u2014 Devil",
      "colors": [
        "B",
        "R"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 3,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "on_death_ping",
        "amount": 6
      },
      "art": "https://cards.scryfall.io/art_crop/front/6/7/674f3a8a-4552-4289-b92a-06ce158f115c.jpg?1783906026",
      "tune": {
        "hp": 0.86,
        "atk": 0.86
      }
    },
    {
      "id": "reflector-mage",
      "name": "Reflector Mage",
      "scryfallId": "9473fe01-83f6-4432-ab01-f7953d2ca904",
      "typeLine": "Creature \u2014 Human Wizard",
      "colors": [
        "U",
        "W"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "enter_stun",
        "ticks": 8,
        "target": "front",
        "cooldown": 18
      },
      "art": "https://cards.scryfall.io/art_crop/front/9/4/9473fe01-83f6-4432-ab01-f7953d2ca904.jpg?1783937896",
      "tune": {
        "hp": 0.75,
        "atk": 0.75
      }
    },
    {
      "id": "man-o-war",
      "name": "Man-o'-War",
      "scryfallId": "a1ef40d5-c287-4229-8059-3505d9f251ca",
      "typeLine": "Creature \u2014 Jellyfish",
      "colors": [
        "U"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_stun",
        "ticks": 12,
        "target": "strongest"
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/1/a1ef40d5-c287-4229-8059-3505d9f251ca.jpg?1783918492",
      "tune": {
        "hp": 1.15,
        "atk": 1.15
      }
    },
    {
      "id": "kitchen-finks",
      "name": "Kitchen Finks",
      "scryfallId": "a844d537-df73-422d-a154-f1c6b92d0469",
      "typeLine": "Creature \u2014 Ouphe",
      "colors": [
        "G",
        "W"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 3,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_heal",
        "amount": 6,
        "target": "all",
        "persist": 0.5
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/8/a844d537-df73-422d-a154-f1c6b92d0469.jpg?1783933770",
      "tune": {
        "hp": 0.8,
        "atk": 0.8
      }
    },
    {
      "id": "eternal-witness",
      "name": "Eternal Witness",
      "scryfallId": "39704000-65d3-4d39-849e-a3b617376bbc",
      "typeLine": "Creature \u2014 Human Shaman",
      "colors": [
        "G"
      ],
      "manaValue": 3,
      "cost": 3,
      "power": 2,
      "toughness": 1,
      "keywords": [],
      "ability": {
        "kind": "regrowth",
        "restore": 0.75
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/9/39704000-65d3-4d39-849e-a3b617376bbc.jpg?1783915632",
      "tune": {
        "hp": 1.45,
        "atk": 1.45
      }
    },
    {
      "id": "hellrider",
      "name": "Hellrider",
      "scryfallId": "7bbfd905-8c71-4389-9174-6e84bcbcf05c",
      "typeLine": "Creature \u2014 Devil",
      "colors": [
        "R"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 3,
      "toughness": 3,
      "keywords": [
        "haste"
      ],
      "ability": {
        "kind": "attack_ping",
        "amount": 3
      },
      "art": "https://cards.scryfall.io/art_crop/front/7/b/7bbfd905-8c71-4389-9174-6e84bcbcf05c.jpg?1783930388"
    },
    {
      "id": "rumbling-baloth",
      "name": "Rumbling Baloth",
      "scryfallId": "93a56610-482b-4ddf-88e1-e4a2edf4fa0f",
      "typeLine": "Creature \u2014 Beast",
      "colors": [
        "G"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 4,
      "toughness": 4,
      "keywords": [],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/9/3/93a56610-482b-4ddf-88e1-e4a2edf4fa0f.jpg?1783930355"
    },
    {
      "id": "bloodbraid-elf",
      "name": "Bloodbraid Elf",
      "scryfallId": "bb6a56ec-4b16-46d4-a1fc-4688e7a89574",
      "typeLine": "Creature \u2014 Elf Berserker",
      "colors": [
        "G",
        "R"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 3,
      "toughness": 2,
      "keywords": [
        "haste"
      ],
      "ability": {
        "kind": "enter_buff",
        "amount": 10,
        "target": "ally"
      },
      "art": "https://cards.scryfall.io/art_crop/front/b/b/bb6a56ec-4b16-46d4-a1fc-4688e7a89574.jpg?1783908609"
    },
    {
      "id": "sheoldred-the-apocalypse",
      "name": "Sheoldred, the Apocalypse",
      "scryfallId": "d67be074-cdd4-41d9-ac89-0a0456c4e4b2",
      "typeLine": "Legendary Creature \u2014 Phyrexian Praetor",
      "colors": [
        "B"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 4,
      "toughness": 5,
      "keywords": [
        "deathtouch"
      ],
      "ability": {
        "kind": "enter_drain",
        "amount": 6,
        "mode": "flat",
        "target": "all"
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/6/d67be074-cdd4-41d9-ac89-0a0456c4e4b2.jpg?1783921327",
      "tune": {
        "hp": 0.75,
        "atk": 0.75
      }
    },
    {
      "id": "solemn-simulacrum",
      "name": "Solemn Simulacrum",
      "scryfallId": "daafd816-f7c1-4630-9e5c-a1e5db570a35",
      "typeLine": "Artifact Creature \u2014 Golem",
      "colors": [],
      "manaValue": 4,
      "cost": 4,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "treasure_death",
        "amount": 2
      },
      "art": "https://cards.scryfall.io/art_crop/front/d/a/daafd816-f7c1-4630-9e5c-a1e5db570a35.jpg?1783903212",
      "tune": {
        "hp": 2.1,
        "atk": 2.1
      }
    },
    {
      "id": "ravenous-chupacabra",
      "name": "Ravenous Chupacabra",
      "scryfallId": "a4dfbac0-1849-41c5-853a-1fee108d0b01",
      "typeLine": "Creature \u2014 Beast Horror",
      "colors": [
        "B"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_slay",
        "percent": [
          30,
          45,
          60
        ]
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/4/a4dfbac0-1849-41c5-853a-1fee108d0b01.jpg?1783913009",
      "tune": {
        "hp": 1.6,
        "atk": 1.6
      }
    },
    {
      "id": "restoration-angel",
      "name": "Restoration Angel",
      "scryfallId": "f17f85d3-58e5-4128-90c5-98b524256af8",
      "typeLine": "Creature \u2014 Angel",
      "colors": [
        "W"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 3,
      "toughness": 4,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_shield",
        "amount": 24,
        "target": "weakest"
      },
      "art": "https://cards.scryfall.io/art_crop/front/f/1/f17f85d3-58e5-4128-90c5-98b524256af8.jpg?1783908175"
    },
    {
      "id": "murderous-redcap",
      "name": "Murderous Redcap",
      "scryfallId": "acadf575-2076-4f0c-b66e-994898adf375",
      "typeLine": "Creature \u2014 Goblin Assassin",
      "colors": [
        "B",
        "R"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 2,
      "toughness": 2,
      "keywords": [],
      "ability": {
        "kind": "enter_ping",
        "amount": 16,
        "target": "weakest",
        "persist": 0.5
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/c/acadf575-2076-4f0c-b66e-994898adf375.jpg?1783933770"
    },
    {
      "id": "kalitas-traitor-of-ghet",
      "name": "Kalitas, Traitor of Ghet",
      "scryfallId": "17a278d0-f601-4d57-bc3d-2972f8602a69",
      "typeLine": "Legendary Creature \u2014 Vampire Warrior",
      "colors": [
        "B"
      ],
      "manaValue": 4,
      "cost": 4,
      "power": 3,
      "toughness": 4,
      "keywords": [
        "lifelink"
      ],
      "ability": {
        "kind": "foe_death_token",
        "token": "zombie",
        "max": 1
      },
      "art": "https://cards.scryfall.io/art_crop/front/1/7/17a278d0-f601-4d57-bc3d-2972f8602a69.jpg?1783937911",
      "tune": {
        "hp": 0.62,
        "atk": 0.62
      }
    },
    {
      "id": "serra-angel",
      "name": "Serra Angel",
      "scryfallId": "b8c5e74c-96e7-4a1f-93b7-14d776fe4b2d",
      "typeLine": "Creature \u2014 Angel",
      "colors": [
        "W"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 4,
      "toughness": 4,
      "keywords": [
        "flying",
        "vigilance"
      ],
      "ability": {
        "kind": "none"
      },
      "art": "https://cards.scryfall.io/art_crop/front/b/8/b8c5e74c-96e7-4a1f-93b7-14d776fe4b2d.jpg?1787563091",
      "tune": {
        "hp": 1.5,
        "atk": 1.5
      }
    },
    {
      "id": "mulldrifter",
      "name": "Mulldrifter",
      "scryfallId": "3de308cc-14ac-407e-99e7-568572ecd0e7",
      "typeLine": "Creature \u2014 Elemental",
      "colors": [
        "U"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 2,
      "toughness": 2,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "enter_haste",
        "amount": 2
      },
      "art": "https://cards.scryfall.io/art_crop/front/3/d/3de308cc-14ac-407e-99e7-568572ecd0e7.jpg?1783904564"
    },
    {
      "id": "gray-merchant-of-asphodel",
      "name": "Gray Merchant of Asphodel",
      "scryfallId": "00d001d0-fd29-4b7c-9d0e-9131b995f910",
      "typeLine": "Creature \u2014 Zombie",
      "colors": [
        "B"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 2,
      "toughness": 4,
      "keywords": [],
      "ability": {
        "kind": "enter_drain",
        "amount": 7,
        "mode": "devotion",
        "target": "all",
        "perBlack": 3
      },
      "art": "https://cards.scryfall.io/art_crop/front/0/0/00d001d0-fd29-4b7c-9d0e-9131b995f910.jpg?1783909617",
      "tune": {
        "hp": 2.5,
        "atk": 2.2
      }
    },
    {
      "id": "baneslayer-angel",
      "name": "Baneslayer Angel",
      "scryfallId": "4bd3014b-94bb-4a9f-92cf-239a2dcc7e97",
      "typeLine": "Creature \u2014 Angel",
      "colors": [
        "W"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 5,
      "toughness": 5,
      "keywords": [
        "flying",
        "first_strike",
        "lifelink",
        "vigilance",
        "protection"
      ],
      "ability": {
        "kind": "enter_shield",
        "amount": 30,
        "target": "self"
      },
      "art": "https://cards.scryfall.io/art_crop/front/4/b/4bd3014b-94bb-4a9f-92cf-239a2dcc7e97.jpg?1783930746",
      "tune": {
        "hp": 0.9,
        "atk": 0.9
      }
    },
    {
      "id": "consecrated-sphinx",
      "name": "Consecrated Sphinx",
      "scryfallId": "c9bd60fc-2777-44bc-b314-a792e8e48360",
      "typeLine": "Creature \u2014 Sphinx",
      "colors": [
        "U"
      ],
      "manaValue": 6,
      "cost": 5,
      "power": 4,
      "toughness": 6,
      "keywords": [
        "flying"
      ],
      "ability": {
        "kind": "draw_attack",
        "amount": 2
      },
      "art": "https://cards.scryfall.io/art_crop/front/c/9/c9bd60fc-2777-44bc-b314-a792e8e48360.jpg?1783921921",
      "tune": {
        "hp": 1.2,
        "atk": 1.2
      }
    },
    {
      "id": "thundermaw-hellkite",
      "name": "Thundermaw Hellkite",
      "scryfallId": "a75f6bb4-ab06-42ca-a0df-326d9a098a26",
      "typeLine": "Creature \u2014 Dragon",
      "colors": [
        "R"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 5,
      "toughness": 5,
      "keywords": [
        "flying",
        "haste"
      ],
      "ability": {
        "kind": "stun_fliers",
        "ticks": 4,
        "amount": 12
      },
      "art": "https://cards.scryfall.io/art_crop/front/a/7/a75f6bb4-ab06-42ca-a0df-326d9a098a26.jpg?1783935524"
    },
    {
      "id": "thragtusk",
      "name": "Thragtusk",
      "scryfallId": "beda7acd-e970-4222-9577-5133765d6052",
      "typeLine": "Creature \u2014 Beast",
      "colors": [
        "G"
      ],
      "manaValue": 5,
      "cost": 5,
      "power": 5,
      "toughness": 3,
      "keywords": [],
      "ability": {
        "kind": "enter_heal",
        "amount": 20,
        "target": "all",
        "onLeave": 14
      },
      "art": "https://cards.scryfall.io/art_crop/front/b/e/beda7acd-e970-4222-9577-5133765d6052.jpg?1783923239",
      "tune": {
        "hp": 1.15,
        "atk": 1.15
      }
    },
    {
      "id": "wurmcoil-engine",
      "name": "Wurmcoil Engine",
      "scryfallId": "5d275f04-cc60-4e3f-95cc-3d02bc916b82",
      "typeLine": "Artifact Creature \u2014 Phyrexian Wurm",
      "colors": [],
      "manaValue": 6,
      "cost": 5,
      "power": 6,
      "toughness": 6,
      "keywords": [
        "deathtouch",
        "lifelink"
      ],
      "ability": {
        "kind": "death_split",
        "token": "wurm"
      },
      "art": "https://cards.scryfall.io/art_crop/front/5/d/5d275f04-cc60-4e3f-95cc-3d02bc916b82.jpg?1783930088",
      "tune": {
        "hp": 0.58,
        "atk": 0.58
      }
    },
    {
      "id": "craterhoof-behemoth",
      "name": "Craterhoof Behemoth",
      "scryfallId": "276f5cee-a501-4658-bd4d-7a044bf1ccbc",
      "typeLine": "Creature \u2014 Beast",
      "colors": [
        "G"
      ],
      "manaValue": 8,
      "cost": 5,
      "power": 5,
      "toughness": 5,
      "keywords": [
        "haste"
      ],
      "ability": {
        "kind": "enter_buff",
        "amount": 1,
        "target": "all"
      },
      "art": "https://cards.scryfall.io/art_crop/front/2/7/276f5cee-a501-4658-bd4d-7a044bf1ccbc.jpg?1783907345",
      "tune": {
        "hp": 0.86,
        "atk": 0.86
      }
    }
  ]
};
