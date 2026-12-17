/**
 * knowledge.js — CS2 domain knowledge powering the built-in coach.
 * Hand-curated and referenced by the local AI engine.
 */

export const RANK_TIERS = [
  { id: "rookie",        name: "Rookie",        short: "RKE", xp: 0 },
  { id: "silver",        name: "Silver",        short: "SLV", xp: 100 },
  { id: "gold-nova",     name: "Gold Nova",     short: "GN",  xp: 300 },
  { id: "mg",            name: "Master Guard.", short: "MG",  xp: 600 },
  { id: "dmg",           name: "Distinguished", short: "DMG", xp: 1000 },
  { id: "le",            name: "Legendary",     short: "LE",  xp: 1500 },
  { id: "supreme",       name: "Supreme",       short: "SUP", xp: 2200 },
  { id: "global",        name: "Global Elite",  short: "GE",  xp: 3000 },
  { id: "elite",         name: "ELITE",         short: "ELT", xp: 4500 },
];

/* ---------- AIM DRILLS ---------- */
export const AIM_DRILLS = {
  warmup: [
    { title: "Aim_Botz — 100 headshots", desc: "Workshop map. Scout-only or USP-only. No movement, focus on snapping to the head and resetting between targets.", time: "8 min" },
    { title: "Fast Aim/Reflex Map", desc: "Workshop map. Pop-up bots at varying distances. Train pre-aim height + first-shot accuracy.", time: "6 min" },
    { title: "Recoil Master — AK & M4", desc: "30 mags each, full spray. Hold pattern at static target, then strafe-counter-strafe-spray.", time: "10 min" },
  ],
  precision: [
    { title: "Crosshair placement walk-through", desc: "Walk every common angle on your main map keeping the crosshair on head-level pre-aim spots. No firing — just movement + placement.", time: "10 min" },
    { title: "1-tap & burst on bots", desc: "AK/M4. Tap 5, burst 5, repeat. Reset to head after every shot. No spraying.", time: "10 min" },
    { title: "USP/Glock retake drill", desc: "5 bots at staggered ranges. Pistol only. Land 4/5 headshots before resetting the round.", time: "8 min" },
  ],
  reflex: [
    { title: "Pre-fire Mirage / Inferno", desc: "Workshop pre-fire maps. Do Mirage CT-side angles 3 rounds in a row clean.", time: "12 min" },
    { title: "Flick training", desc: "180° turn with mouse, then snap to a stickied target. Lower your DPI if you overshoot consistently.", time: "8 min" },
    { title: "Yprac / Strafe map", desc: "Run a strafe + check map to engrain wide-peek vs shoulder-peek timing.", time: "8 min" },
  ],
};

/* ---------- ROLE-SPECIFIC ADVICE ---------- */
export const ROLE_ADVICE = {
  entry: {
    headline: "Your job is information first, frags second.",
    points: [
      "Pre-aim every common angle on the way in — your trade-fragger will clean up if you die first.",
      "Use your flash before you peek, not after. If your support hasn't flashed, call for it before going.",
      "Take wide-peek vs CTs holding a tight angle. Take shoulder-peek vs an off-angle to bait shots.",
      "After winning the duel, immediately call the trade direction — don't push solo.",
    ],
  },
  lurker: {
    headline: "You win the round by isolating one CT and creating a 4v4 → 4v3 swing.",
    points: [
      "Time your map rotation with your team's bomb-site execute, not before. If A goes loud, you peek B 5 seconds in.",
      "Stay quiet — don't break boxes, don't pre-fire empty corners. Sound discipline is your weapon.",
      "Watch the radar. The moment a CT rotates off your side, take the kill or the territory.",
      "Save smart: if you're 1v3 with no info, plant + hide is often correct over heroic rushes.",
    ],
  },
  support: {
    headline: "You're the multiplier. Bad supports cost the round; great supports make stars look like stars.",
    points: [
      "Master flashes for 3 standard executes per map. A pop-flash before your entry's peek wins the duel 70% of the time.",
      "Never burn utility selfishly. Your smokes and flashes are for the entry's path.",
      "Trade kills are sacred — stand 1 second behind the entry, never beside them.",
      "On CT, your job is to delay and rotate. You don't need to frag — you need to keep utility alive for the retake.",
    ],
  },
  awper: {
    headline: "The AWP is a positional weapon. Bad positioning = dead AWPer = lost economy.",
    points: [
      "Pick your angle BEFORE the round starts. Don't wander with the AWP — commit.",
      "After every kill, jiggle-peek out of the same angle ONCE, then reposition. CTs will pre-aim the spot you killed from.",
      "Crouch only after you've decided to commit to the duel. Crouching to bait is fine; crouching at the wrong moment makes you a free kill.",
      "Quickscope is for close range only. Mid/long range — fully scope, hold breath, one shot.",
    ],
  },
};

/* ---------- MAP STRATEGIES ---------- */
export const MAP_STRATS = {
  mirage: {
    t: {
      name: "Mirage // T-side",
      executes: [
        {
          title: "DEFAULT A SPLIT",
          tag: "STANDARD",
          steps: [
            "Smokes: CT, Stairs, Jungle. Molly under top-mid for connector clear.",
            "1 player mid-control + AWP-check window. 3 players A ramp, 1 lurks B short.",
            "Flash over from ramp on execute call. Entry takes triple, support clears default.",
            "Plant default for triple-plant defense. Lurk rotates after first contact.",
          ],
        },
        {
          title: "FAST B EXECUTE",
          tag: "FAST",
          steps: [
            "Smokes: Van + Market doors. Flash over apartments before stairs peek.",
            "5 players go apartments. Boost if you have time, otherwise flood through bench.",
            "Plant for car/site-side. Two players watch market, one watches kitchen, AWPer plays default for flank.",
            "If you don't get the bomb down in 25s, retreat and re-plan — don't trickle in.",
          ],
        },
        {
          title: "MID-TO-B SPLIT",
          tag: "ADVANCED",
          steps: [
            "Smoke top-mid + window. 2 players take connector, 3 wait apps.",
            "Once connector is yours, flood B together — connector trade + apps flank simultaneously.",
            "Plant car so you can hold from connector AND apps for the retake.",
          ],
        },
      ],
    },
    ct: {
      name: "Mirage // CT-side",
      executes: [
        {
          title: "DEFAULT 2-1-2 SETUP",
          tag: "STANDARD",
          steps: [
            "A: AWPer window, rifle stairs/ticket. B: rifle in apps off-angle, support kitchen.",
            "Mid: rifle holds top-mid; rotates A or B based on early info.",
            "If A loses control, mid rotates A. If B opens up, kitchen smoke + delay until rotates.",
          ],
        },
        {
          title: "AGGRESSIVE A FORWARD",
          tag: "AGGRO",
          steps: [
            "Stack 3 A: jungle aggro, palace, AWP window. B plays passive 2 on apps + bench.",
            "Goal: catch a default ramp peek and get an early pick + ramp control.",
            "Reset after the first kill — don't push palace.",
          ],
        },
      ],
    },
  },

  dust2: {
    t: {
      name: "Dust II // T-side",
      executes: [
        {
          title: "LONG A TAKE",
          tag: "STANDARD",
          steps: [
            "Smokes: X-box, A-cross, CT. Molly default + pit.",
            "AWPer takes pit duel after smokes land. 3 players push long, 1 lurks short.",
            "Plant default. Hold pit, long, and goose with crossfires.",
          ],
        },
        {
          title: "B TUNNELS RUSH",
          tag: "FAST",
          steps: [
            "Smoke door + window. Flash over from upper tunnels before peek.",
            "5 players flood B. Plant car-side, hold tunnels + door for the retake.",
            "Save kits for after-plant. Don't rush — let the bomb tick down before the retake comes in.",
          ],
        },
      ],
    },
    ct: {
      name: "Dust II // CT-side",
      executes: [
        {
          title: "DEFAULT HOLD",
          tag: "STANDARD",
          steps: [
            "A: AWPer long, rifle goose, support short. B: 1 in tuns aggressive, 1 in door/site.",
            "Mid: AWP or rifle holds doors; rotates based on first contact.",
            "If long pushes early, fall back to default + smoke long doors.",
          ],
        },
      ],
    },
  },

  inferno: {
    t: {
      name: "Inferno // T-side",
      executes: [
        {
          title: "BANANA CONTROL → B",
          tag: "STANDARD",
          steps: [
            "Molly coffins + new box. Smoke CT to delay rotates.",
            "AWPer or rifle takes car after molly clears coffins. 4 push together to site.",
            "Plant for sand. Hold dark, CT, and quad with crossfires.",
          ],
        },
        {
          title: "A SPLIT (APPS + MID)",
          tag: "ADVANCED",
          steps: [
            "Smokes: CT, library, mid-arch. Flash over apps from balcony.",
            "2 players take apps, 2 mid-to-short, 1 lurks banana.",
            "Execute simultaneously — apps flash first, mid floods second.",
            "Plant default. Library player watches CT, apps player watches truck.",
          ],
        },
      ],
    },
    ct: {
      name: "Inferno // CT-side",
      executes: [
        {
          title: "BANANA AGGRESSION",
          tag: "AGGRO",
          steps: [
            "AWPer takes car aggressive with molly + flash support from second-mid.",
            "Backup with rifle on coffins. If you get a pick, fall back to default — don't push.",
            "On A: 2 players (short + pit), 1 second-mid floats.",
          ],
        },
      ],
    },
  },

  nuke: {
    t: {
      name: "Nuke // T-side",
      executes: [
        {
          title: "OUTSIDE → A",
          tag: "STANDARD",
          steps: [
            "Smokes: heaven, hut, secret. Mollies for hut + outside connector.",
            "Take outside with 4 players, 1 lurks ramp/lobby.",
            "Boost for silo or take hut directly. Plant for outside player to hold heaven + main.",
          ],
        },
        {
          title: "RAMP → B",
          tag: "ADVANCED",
          steps: [
            "Smoke main + decon. Flash over ramp before drop.",
            "Drop 3 players to vent, 2 players hold ramp/secret.",
            "Plant default B. Ramp players rotate down for retake support.",
          ],
        },
      ],
    },
    ct: {
      name: "Nuke // CT-side",
      executes: [
        {
          title: "OUTSIDE PICK",
          tag: "AGGRO",
          steps: [
            "Heaven AWP + outside rifle. Try to get an early pick on default outside push.",
            "After pick, reset to defaults: heaven, hut, ramp room, secret + lobby anchor.",
          ],
        },
      ],
    },
  },

  ancient: {
    t: {
      name: "Ancient // T-side",
      executes: [
        {
          title: "MID → B EXECUTE",
          tag: "STANDARD",
          steps: [
            "Smokes: CT, donut, B-main. Molly site default.",
            "Take mid with 3 players. AWP cave/B-main. 2 players hold T-spawn for flank.",
            "Execute B together from mid + main. Plant default, hold cave + ramp.",
          ],
        },
        {
          title: "A SPLIT VIA HEAVEN",
          tag: "ADVANCED",
          steps: [
            "Smokes: Tetris, A-main, ramp. Flash over before peek.",
            "Boost for heaven if you have utility. Otherwise standard A-main + temple split.",
            "Plant for heaven hold. AWPer plays back.",
          ],
        },
      ],
    },
    ct: {
      name: "Ancient // CT-side",
      executes: [
        {
          title: "MID PRESSURE",
          tag: "STANDARD",
          steps: [
            "AWPer mid with rifle backup. Goal: stall mid push, force them to commit utility.",
            "B anchor + cave hold. A: 1 site, 1 temple, both rotate-ready.",
          ],
        },
      ],
    },
  },

  anubis: {
    t: {
      name: "Anubis // T-side",
      executes: [
        {
          title: "MID → A SPLIT",
          tag: "STANDARD",
          steps: [
            "Smokes: connector, palace, CT. Mid control with 3.",
            "Once mid is taken, 2 push palace, 2 connector, 1 lurks B-water.",
            "Plant for palace + connector crossfire.",
          ],
        },
        {
          title: "B WATER FLOOD",
          tag: "FAST",
          steps: [
            "Smoke street + canal + heaven. Mollies for site default.",
            "Flood from water + tunnels simultaneously. Plant for canal + heaven hold.",
          ],
        },
      ],
    },
    ct: {
      name: "Anubis // CT-side",
      executes: [
        {
          title: "DEFAULT SETUP",
          tag: "STANDARD",
          steps: [
            "A: AWP street, rifle palace, support connector. B: rifle heaven, support tunnels.",
            "Mid: AWP holds connector, rotates fast.",
          ],
        },
      ],
    },
  },

  vertigo: {
    t: {
      name: "Vertigo // T-side",
      executes: [
        {
          title: "A RAMP DEFAULT",
          tag: "STANDARD",
          steps: [
            "Smoke CT + heaven. Molly site for boxes.",
            "3 push ramp, 2 mid hold for flank.",
            "Plant default. Ramp + back-site crossfire.",
          ],
        },
        {
          title: "B FAST",
          tag: "FAST",
          steps: [
            "Smoke top-mid + back-site. Flash over before peek.",
            "5 flood B from stairs. Plant car. Hold tight — retake comes from mid + ramp.",
          ],
        },
      ],
    },
    ct: {
      name: "Vertigo // CT-side",
      executes: [
        {
          title: "A FORWARD",
          tag: "AGGRO",
          steps: [
            "Push ramp early with molly + flash. Get info, then fall back.",
            "B: 2-player anchor, AWP top-mid.",
          ],
        },
      ],
    },
  },

  train: {
    t: {
      name: "Train // T-side",
      executes: [
        {
          title: "OUTER A",
          tag: "STANDARD",
          steps: [
            "Smoke ivy, popdog, sandwich. Molly headshot + ladder.",
            "4 push outer A together. AWPer holds main for backstab.",
            "Plant for ivy hold. Stack utility for retake delay.",
          ],
        },
        {
          title: "B ALT MID",
          tag: "ADVANCED",
          steps: [
            "Smoke alt-mid + ladder. Mollies upper + lower.",
            "Take alt with 3, B-halls with 2.",
            "Execute B together. Plant for halls hold.",
          ],
        },
      ],
    },
    ct: {
      name: "Train // CT-side",
      executes: [
        {
          title: "DEFAULT HOLD",
          tag: "STANDARD",
          steps: [
            "A: AWP ivy, rifle z-connector, support hell. B: rifle ladder, support pop.",
            "Mid AWP rotates aggressive when caught.",
          ],
        },
      ],
    },
  },

  overpass: {
    t: {
      name: "Overpass // T-side",
      executes: [
        {
          title: "B BANK CONTROL",
          tag: "STANDARD",
          steps: [
            "Smoke heaven + monster + connector. Molly short.",
            "Take bank with 4. AWPer plays connector. 1 lurks long A.",
            "Plant for default. Hold monster + short with crossfire.",
          ],
        },
        {
          title: "A LONG SPLIT",
          tag: "ADVANCED",
          steps: [
            "Smokes: CT, A-short, fountain. Mollies for site default.",
            "Take long with 3, short pressure with 2.",
            "Plant for short crossfire. Watch the pit on retake.",
          ],
        },
      ],
    },
    ct: {
      name: "Overpass // CT-side",
      executes: [
        {
          title: "DEFAULT 3A-2B",
          tag: "STANDARD",
          steps: [
            "A: AWP long, rifle short, support pit. B: rifle bank, support monster.",
            "Heaven floats based on first call.",
          ],
        },
      ],
    },
  },
};

/* ---------- TRAINING ROUTINES ---------- */
export const TRAINING_BLOCKS = {
  aim: AIM_DRILLS,

  movement: {
    warmup: [
      { title: "Surf_basics or kz_longjumps", desc: "10 minutes on a movement workshop map to get your air-strafing dialed.", time: "10 min" },
    ],
    precision: [
      { title: "Counter-strafe drill", desc: "Run W-tap-S, W-tap-S in front of a wall. Get used to firing exactly at the moment of stop.", time: "8 min" },
      { title: "Jiggle peek timing", desc: "Bot at angle. Practice shoulder peek (no shot) → wide peek (shoot). 30 reps each angle.", time: "10 min" },
    ],
    reflex: [
      { title: "Strafe-jump aim map", desc: "Workshop map combining strafing + targets. Trains air control + spotting.", time: "12 min" },
    ],
  },

  utility: {
    warmup: [
      { title: "Yprac map for your main map", desc: "Run through every smoke, flash, molly lineup until you can do them in under 10 seconds each.", time: "15 min" },
    ],
    precision: [
      { title: "5 standard smokes", desc: "Pick one map. Memorize 5 default smokes (3 T-side, 2 CT-side) so you can hit them blind.", time: "12 min" },
      { title: "Pop-flashes for execute", desc: "Practice 3 pop-flashes from your team's standard executes. Should pop in <1.5s after release.", time: "10 min" },
    ],
    reflex: [
      { title: "Live demo review", desc: "Watch 1 pro demo on your map. Pause every utility usage and copy the lineup.", time: "20 min" },
    ],
  },

  "game-sense": {
    warmup: [
      { title: "Demo review — your last loss", desc: "Watch your own demo at 0.5x speed. Note 3 specific decisions you'd remake.", time: "20 min" },
    ],
    precision: [
      { title: "Economy quiz", desc: "Quiz yourself on save/force/full-buy thresholds. When does the enemy's eco hit hardest?", time: "10 min" },
      { title: "Position-by-round mental model", desc: "On your main map, write down where you'd play each role for rounds 1, anti-eco, force-buy, post-plant. Stop guessing.", time: "12 min" },
    ],
    reflex: [
      { title: "Pro demo — pre-round comms", desc: "Watch a pro team's pre-round chatter on your main map. Note the call-outs and timing.", time: "15 min" },
    ],
  },
};
